import { getWatchedUrls } from "../helpers/watch"
import { checkPagesNow, formatWatchDate, getLastCheck, useWatchState } from "../helpers/watchUi"
import { isInlineApp, openBookmarkUrl } from "../helpers/inlineApp"
import React, { useContext, useEffect, useRef, useState } from "react"
import { IFolderItem } from "../helpers/types"
import { blurSearch, findDuplicateItemIds, findItemById, genUniqId, getRandomHEXColor, hasItemsToHighlight, isCustomActionItem } from "../helpers/utils"
import {
  Action, DEFAULT_COLUMN_SPAN, DispatchContext, estimateFolderHeight, executeCustomAction, folderMatchesFilter, getColumnSpan, getCurrentSpace, getSpaceFolders, IAppState,
  isFilteringActive, MAX_COLUMN_SPAN, MIN_COLUMN_SPAN, retrySaving,
  isLocalPanelHidden
} from "../state"
import { fitSections, IFit, IFitBlock, IFitRow } from "../helpers/fitSections"
import { runGridFolderDrag } from "../helpers/gridDragAndDrop"
import { bindDADItemEffect } from "../helpers/dragAndDropItem"
import { createFolder, getCanDragChecker, getFolderForSpaceDrop, getSpaceIdOfDropZone, showMessage, showMessageWithUndo } from "../helpers/actions"
import { clearPressedKeys } from "../helpers/keyboardManager"
import { Folder } from "./Folder"
import { getSectionBackground, getSectionColorVar, SectionHeader, SectionResizeHandle } from "./SectionHeader"
import { DropdownMenu } from "./DropdownMenu"
import { SpacesBar } from "./SpacesBar"
import { InlineInput } from "./InlineInput"
import { MenuItem } from "./MenuItem"
import { ShortcutsModal } from "./ShortcutsModal"
import { SettingsWindow } from "./SettingsWindow"
import { KeyboardNavigation } from "./KeyboardNavigation"
import {
  IconBook, IconBroom, IconClock, IconCollapse, IconExpand, IconEye, IconFolderPlus, IconPlus, IconSection,
  IconHelp, IconImport, IconSearch, IconKeyboard, IconMail, IconMoon, IconNote, IconSettings, IconSun, IconSystemTheme, IconTag
} from "./Icons"
import { TagsManager } from "./TagsManager"
import { createStickyNote, StickyNotes } from "./StickyNotes"
import {
  downloadFile, exportAsCSV, exportAsHTML, exportAsJSON, exportAsTXT, getBackupWatchDomains, getExportFileName, ImportedFolder, isBackupData,
  parseCSVBookmarks, parseHTMLBookmarks, parseTXTBookmarks, readFileAsText
} from "../helpers/importExport"
import { IFolder } from "../helpers/types"

export function Bookmarks(props: {
  appState: IAppState;
}) {

  const { dispatch } = useContext(DispatchContext)
  const [moreButtonsVisibility, setMoreButtonsVisibility] = useState<boolean>(false)
  const [creatingFolder, setCreatingFolder] = useState<boolean>(false)
  // with sections: the row (section) where the new folder is being created
  const [sectionMenu, setSectionMenu] = useState<{ row: number, x: number, y: number } | undefined>(undefined)
  const [creatingFolderRow, setCreatingFolderRow] = useState<number | undefined>(undefined)
  const [helpVisibility, setHelpVisibility] = useState<boolean>(false)
  // "Check now" in the top bar: checks all watched pages for changes (shown when some links are watched)
  const watchState = useWatchState()
  const [checking, setChecking] = useState(false)
  const watchedKeys = Array.from(getWatchedUrls(props.appState.folders, props.appState.watchDomains).keys())
  const changedCount = watchedKeys.filter(key => watchState[key]?.changedAt).length
  const lastCheck = getLastCheck(watchState, watchedKeys)
  const [boardMenu, setBoardMenu] = useState<{ x: number, y: number, noteX: number, noteY: number } | undefined>(undefined)

  // folders without a place in the Grid (new, imported, from older versions) get one
  useEffect(() => {
    const spaceId = props.appState.currentSpaceId
    if (props.appState.folders.some(f => f.spaceId === spaceId && !f.grid)) {
      // measured from the window, because the panel may still be sliding in
      const panelWidth = isLocalPanelHidden(props.appState) ? 0 : (document.querySelector(".app-sidebar") as HTMLElement | null)?.offsetWidth ?? PANEL_WIDTH
      const width = window.innerWidth - panelWidth
      dispatch({ type: Action.EnsureGrid, spaceId, capacity: Math.floor((width - 40) / (COLUMN_BASE_WIDTH + DEFAULT_COLUMN_SPAN * COLUMN_SPAN_STEP)) })
    }
  })
  const boardRef = useRef<HTMLDivElement>(null)
  const [boardWidth, setBoardWidth] = useState<number>(window.innerWidth - 360)

  useEffect(() => {
    // the number of columns in the Grid layout depends on the board width
    const el = boardRef.current
    const ResizeObserverClass = (window as any).ResizeObserver // not in TypeScript 3.8 types
    if (!el || !ResizeObserverClass) {
      return
    }
    const observer = new ResizeObserverClass(() => setBoardWidth(el.clientWidth))
    observer.observe(el)
    setBoardWidth(el.clientWidth)
    return () => observer.disconnect()
  }, [])
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false)

  useEffect(() => {
    if (creatingFolder) {
      document.querySelector(".folder--new__editing")?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    }
  }, [creatingFolder])
  const [mouseDownEvent, setMouseDownEvent] = useState<React.MouseEvent | undefined>(undefined)

  const fileInput = useRef(null)

  useEffect(() => {
    if (mouseDownEvent) {
      const onDropItem = (folderId: number, itemIdInsertAfter: number | undefined, targetId: number) => {
        const targetItem = findItemById(props.appState, targetId)
        if (targetItem) {

          if (folderId === -1) { // we need to create new folder first
            folderId = createFolder(dispatch)
          }
          const targetSpaceId = getSpaceIdOfDropZone(folderId)
          if (targetSpaceId !== undefined) { // dropped onto the tab of another space
            folderId = getFolderForSpaceDrop(props.appState, targetSpaceId, dispatch)
            const space = props.appState.spaces.find(s => s.id === targetSpaceId)
            showMessageWithUndo(`Moved to "${space?.title}"`, dispatch)
          }

          // all selected bookmarks are moved together; a group moves with its bookmarks
          const selection = props.appState.selectedItemIds
          const itemIds = selection.includes(targetId) && selection.length > 1 ? selection : [targetId]
          dispatch({
            type: Action.MoveItems,
            itemIds,
            folderId,
            insertBeforeItemId: itemIdInsertAfter
          })
        }
        setMouseDownEvent(undefined)
      }
      const onCancel = () => {
        setMouseDownEvent(undefined)
      }
      const onClick = (targetId: number) => {
        const targetItem = findItemById(props.appState, targetId)
        if (mouseDownEvent.shiftKey && targetItem && !targetItem.isSection) {
          // Shift+click selects several bookmarks
          const selection = props.appState.selectedItemIds
          dispatch({
            type: Action.UpdateAppState,
            newState: { selectedItemIds: selection.includes(targetId) ? selection.filter(id => id !== targetId) : [...selection, targetId] }
          })
          setMouseDownEvent(undefined)
          return
        }
        if (props.appState.selectedItemIds.length > 0) {
          dispatch({ type: Action.UpdateAppState, newState: { selectedItemIds: [] } })
        }
        if (targetItem?.isSection) {
          onRenameSection(targetItem)
        } else if (isCustomActionItem(targetItem) && targetItem?.url) {
          executeCustomAction(targetItem.url, dispatch)
        } else if (targetItem) {
          if (mouseDownEvent.metaKey || mouseDownEvent.ctrlKey || mouseDownEvent.button === 1) {
            // open in new tab
            chrome.tabs.create({ url: targetItem.url })
            //TODO fix bug of not updating bold items when move to new tab in new window
          } else {
            // open in the same tab or switch to already opened
            openBookmarkUrl(targetItem.url!, props.appState.tabs, props.appState.openBookmarksInNewTab)
          }
          clearPressedKeys()
        }
      }

      const canDrag = getCanDragChecker(props.appState.search || (props.appState.tagFilter ? "#" + props.appState.tagFilter : ""), dispatch)
      // folders are dragged by their title within the Grid
      const target = mouseDownEvent.target as HTMLElement
      const folderHeader = target.closest(".draggable-folder") as HTMLElement | null
      const onHeaderControl = !!target.closest(".folder-title__button, input, .dropdown-menu")
      if (folderHeader && !onHeaderControl && mouseDownEvent.button === 0) {
        if (!canDrag()) {
          setMouseDownEvent(undefined)
          return
        }
        return runGridFolderDrag(mouseDownEvent, folderHeader, (folderId, gridTarget) => {
          dispatch({ type: Action.MoveFolderInGrid, folderId, target: gridTarget })
          if (gridTarget.kind === "space") {
            const space = props.appState.spaces.find(s => s.id === gridTarget.spaceId)
            showMessageWithUndo(`Folder has been moved to "${space?.title}"`, dispatch)
          }
          setMouseDownEvent(undefined)
        }, onCancel)
      }
      return bindDADItemEffect(mouseDownEvent,
        {
          isFolderItem: true,
          onDrop: onDropItem,
          onCancel,
          onClick,
          onDragStarted: canDrag
        }
      )
    }
  }, [mouseDownEvent])

  function onRenameSection(targetItem: IFolderItem) {
    dispatch({
      type: Action.UpdateAppState,
      newState: { itemInEdit: targetItem.id }
    })
  }

  function onMouseDown(e: React.MouseEvent) {
    // a click on an empty part of the board clears the selection of bookmarks
    const target = e.target as HTMLElement
    if (!e.shiftKey && props.appState.selectedItemIds.length > 0 && !target.closest(".folder-item, .dropdown-menu")) {
      dispatch({ type: Action.UpdateAppState, newState: { selectedItemIds: [] } })
    }
    if (props.appState.itemInEdit === undefined) {
      setMouseDownEvent(e)
      blurSearch(e)
    }
  }

  // the name of a new folder is typed right in the "New folder" box
  function onStartCreatingFolder(row?: number) {
    setCreatingFolderRow(row)
    setCreatingFolder(true)
  }

  function onCreateFolder(title: string) {
    setCreatingFolder(false)
    if (title.trim() !== "") {
      // with sections the folder is created in the chosen section, by default outside of sections
      createFolder(dispatch, title.trim(), undefined, sections ? creatingFolderRow ?? defaultRow : undefined)
    }
    setCreatingFolderRow(undefined)
  }

  function onAddSection() {
    const space = getCurrentSpace(props.appState)
    if (!space) {
      return
    }
    const sectionId = genUniqId()
    dispatch({ type: Action.AddSection, spaceId: space.id, sectionId })
    dispatch({ type: Action.UpdateAppState, newState: { itemInEdit: sectionId } })
    setTimeout(() => document.querySelector(`[data-section-id="${sectionId}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50)
  }

  const spaceFolders = getSpaceFolders(props.appState)

  function onToggleNotUsed() {
    if (hasItemsToHighlight(spaceFolders, props.appState.historyItems)) {
      dispatch({ type: Action.UpdateShowNotUsedItems, value: !props.appState.showNotUsed })
      const message = !props.appState.showNotUsed ? "Unused items for the past 60 days are highlighted" : "Highlighting canceled"
      showMessage(message, dispatch)
    } else {
      showMessage(`There are no unused items to highlight`, dispatch)
    }
  }

  function onToggleMore() {
    setMoreButtonsVisibility(!moreButtonsVisibility)
    setHelpVisibility(false)
  }

  function closeSettings() {
    setMoreButtonsVisibility(false)
  }

  // ---- export ----

  function onExport(format: "json" | "html" | "csv" | "txt") {
    const { spaces, folders, notes, watchDomains } = props.appState
    switch (format) {
      case "json":
        downloadFile(exportAsJSON(spaces, folders, notes, watchDomains ?? []), getExportFileName("json"), "application/json")
        break
      case "html":
        downloadFile(exportAsHTML(spaces, folders), getExportFileName("html"), "text/html")
        break
      case "csv":
        downloadFile(exportAsCSV(spaces, folders), getExportFileName("csv"), "text/csv")
        break
      case "txt":
        downloadFile(exportAsTXT(spaces, folders), getExportFileName("txt"), "text/plain")
        break
    }
    closeSettings()
  }

  // ---- import ----

  function onImportFileClick() {
    closeSettings()
    ;(fileInput.current as HTMLInputElement | null)?.click()
  }

  async function onImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = "" // allow to import the same file again
    if (!file) {
      return
    }
    try {
      const text = await readFileAsText(file)
      const name = file.name.toLowerCase()
      if (name.endsWith(".json")) {
        importJSON(text)
      } else if (name.endsWith(".csv")) {
        addImportedFolders(parseCSVBookmarks(text), "CSV bookmarks imported")
      } else if (name.endsWith(".txt")) {
        addImportedFolders(parseTXTBookmarks(text), "TXT bookmarks imported")
      } else if (name.endsWith(".html") || name.endsWith(".htm") || /<dl|<a\s/i.test(text)) {
        addImportedFolders(parseHTMLBookmarks(text), "HTML bookmarks imported")
      } else {
        addImportedFolders(parseTXTBookmarks(text), "Bookmarks imported")
      }
    } catch (e) {
      console.error(e)
      showMessage("Failed to import the file", dispatch)
    }
  }

  function importJSON(text: string) {
    const data = JSON.parse(text)
    let folders: IFolder[]
    if (Array.isArray(data)) { // backup of old versions (only folders)
      folders = data
    } else if (isBackupData(data)) {
      folders = data.folders
    } else {
      showMessage("Unknown backup format", dispatch)
      return
    }
    if (!confirm("Replace all current spaces, folders and notes with the data from the backup? You can undo it right after importing.")) {
      return
    }
    if (isBackupData(data) && Array.isArray(data.spaces) && data.spaces.length > 0) {
      dispatch({ type: Action.ImportBackup, folders, spaces: data.spaces, notes: data.notes ?? [], watchDomains: getBackupWatchDomains(data) })
    } else {
      // old backup: put all folders into the current space
      dispatch({
        type: Action.ImportBackup,
        folders: folders.map(f => ({ ...f, spaceId: props.appState.currentSpaceId })),
        notes: props.appState.notes.filter(n => n.spaceId !== props.appState.currentSpaceId)
      })
    }
    showMessageWithUndo("Backup has been imported", dispatch)
  }

  function addImportedFolders(folders: ImportedFolder[], message: string) {
    const nonEmpty = folders.filter(f => f.items.length > 0)
    if (nonEmpty.length === 0) {
      showMessage("No bookmarks found in the file", dispatch)
      return
    }
    nonEmpty.forEach(f => {
      dispatch({ type: Action.CreateFolder, newFolderId: genUniqId(), title: f.title, items: f.items, color: getRandomHEXColor() })
    })
    const count = nonEmpty.reduce((acc, f) => acc + f.items.filter(i => !i.isSection).length, 0)
    showMessage(`${message}: ${count} bookmark(s) in ${nonEmpty.length} folder(s)`, dispatch)
  }

  // ---- other settings ----

  // duplicates are highlighted first, then removed after confirmation
  function onRemoveDuplicates() {
    closeSettings()
    const ids = findDuplicateItemIds(spaceFolders)
    if (ids.length === 0) {
      showMessage("No duplicate bookmarks found in this space", dispatch)
      return
    }
    dispatch({ type: Action.UpdateAppState, newState: { duplicateIds: ids } })
  }

  function onConfirmRemoveDuplicates() {
    const ids = props.appState.duplicateIds
    dispatch({ type: Action.DeleteFolderItems, itemIds: ids })
    dispatch({ type: Action.UpdateAppState, newState: { duplicateIds: [] } })
    showMessageWithUndo(`${ids.length} duplicate bookmark(s) removed`, dispatch)
  }

  // right click on a section (its title bar or the empty space around its folders): the section menu at the pointer
  function onSectionContextMenu(e: React.MouseEvent, row: number) {
    const target = e.target as HTMLElement
    if (target.closest(".folder, input, textarea, .dropdown-menu, .grid-section__btn")) {
      return
    }
    e.preventDefault()
    e.stopPropagation()
    setSectionMenu({
      row,
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 300)),
      y: Math.max(8, Math.min(e.clientY, window.innerHeight - 380))
    })
  }

  function onBoardContextMenu(e: React.MouseEvent) {
    const target = e.target as HTMLElement
    if (target !== e.currentTarget && !target.matches(".grid, .grid-row, .grid-column, .grid-gutter, .grid-section, .grid-plain-row, .grid-section-stack")) {
      return
    }
    e.preventDefault()
    const el = boardRef.current!
    const rect = el.getBoundingClientRect()
    setBoardMenu({
      x: Math.min(e.clientX, window.innerWidth - 220),
      y: Math.min(e.clientY, window.innerHeight - 120),
      noteX: e.clientX - rect.left + el.scrollLeft - 20,
      noteY: e.clientY - rect.top + el.scrollTop - 12
    })
  }

  function onCollapseAll(collapsed: boolean) {
    closeSettings()
    dispatch({ type: Action.SetAllFoldersCollapsed, collapsed })
  }

  function onAddNote() {
    closeSettings()
    createStickyNote(props.appState, dispatch)
  }

  function onBoardDoubleClick(e: React.MouseEvent) {
    // double click on empty area of the board creates a sticky note
    const target = e.target as HTMLElement
    if (target !== e.currentTarget && !target.matches(".grid, .grid-row, .grid-column, .grid-gutter, .grid-section, .grid-plain-row, .grid-section-stack")) {
      return
    }
    // notes are positioned relative to the board, also when clicking an empty part of a Grid column
    const el = boardRef.current ?? (e.currentTarget as HTMLElement)
    const rect = el.getBoundingClientRect()
    createStickyNote(props.appState, dispatch, e.clientX - rect.left + el.scrollLeft - 20, e.clientY - rect.top + el.scrollTop - 12)
  }

  function onManageTags() {
    closeSettings()
    dispatch({ type: Action.UpdateAppState, newState: { showTagsManager: true } })
  }

  function onClearTagFilter() {
    dispatch({ type: Action.UpdateAppState, newState: { tagFilter: undefined } })
  }

  function onShowShortcuts() {
    setHelpVisibility(false)
    setShowShortcuts(true)
  }

  function onReportBug() {
    setHelpVisibility(false)
    chrome.tabs.create({ url: "mailto:gettabme@gmail.com?subject=Tabme%20feedback", active: true })
  }

  function onHowToUse() {
    setHelpVisibility(false)
    chrome.tabs.create({ url: "https://gettabme.com/guide.html", active: true })
  }

  function onImportExistingBookmarks() {
    dispatch({ type: Action.UpdateAppState, newState: { page: "import" } })
  }

  function onToggleMode() {
    dispatch({ type: Action.ToggleDarkMode })
  }

  function onOpenSettings() {
    closeSettings()
    dispatch({ type: Action.UpdateAppState, newState: { showSettings: true } })
  }

  function onToggleHelp() {
    setHelpVisibility(!helpVisibility)
    closeSettings()
  }

  let toggleModeText = "Theme: System"
  let themeIcon = <IconSystemTheme/>
  if (props.appState.colorTheme === "dark") {
    toggleModeText = "Theme: Dark"
    themeIcon = <IconMoon/>
  } else if (props.appState.colorTheme === "light") {
    toggleModeText = "Theme: Light"
    themeIcon = <IconSun/>
  }

  // while searching (or filtering by tag) folders without matching bookmarks are hidden
  const folders = spaceFolders.filter(f => folderMatchesFilter(f, props.appState))
  const allCollapsed = spaceFolders.length > 0 && spaceFolders.every(f => f.collapsed)

  const searchLC = props.appState.search.trim().toLowerCase()
  const nothingFound = searchLC !== "" && !props.appState.searchShowAll && folders.length === 0

  const newFolderBox = (row?: number) => isFilteringActive(props.appState)
    ? null
    : (
              <div className="folder folder--new">
                {
                  creatingFolder && (row === undefined || row === creatingFolderRowShown)
                    ? <h2 className="folder--new__editing">
                      <InlineInput className="folder-title__input"
                                   initValue=""
                                   placeholder="Type folder name and press Enter"
                                   onSave={onCreateFolder}
                                   onCancel={() => {
                                     setCreatingFolder(false)
                                     setCreatingFolderRow(undefined)
                                   }}/>
                    </h2>
                    : <h2 onClick={() => onStartCreatingFolder(row)}>New folder <span>+ Click to add</span></h2>
                }
                <div className="folder-items-box" data-folder-id="-1"/>
              </div>
    )

  // Grid: folders are in columns, columns are in rows
  const space = getCurrentSpace(props.appState)
  const rowsMap = new Map<number, Map<number, IFolder[]>>()
  const unplaced = folders.filter(f => !f.grid)
  folders.filter(f => f.grid).forEach(f => {
    const cols = rowsMap.get(f.grid!.row) ?? new Map<number, IFolder[]>()
    cols.set(f.grid!.col, [...(cols.get(f.grid!.col) ?? []), f])
    rowsMap.set(f.grid!.row, cols)
  })
  const rows = Array.from(rowsMap.keys()).sort((a, b) => a - b)
  const lastRow = rows.length > 0 ? rows[rows.length - 1] : 0
  const sections = space?.sections
  // with sections, new folders (and folders without a place) go to the last row that is not a section,
  // or to a new row after everything
  // (not to folders next to a section)
  const besideRows = space?.besideRows ?? []
  const underRows = space?.underRows ?? []
  const isSmallSection = (row: number) => !!sections?.[row] && sections[row]!.columns !== undefined
  // folders right under a small section, in its column
  const isUnder = (row: number) => underRows.includes(row) && !sections?.[row] && isSmallSection(row - 1)
  // folders next to a small section (and the folders under it)
  const isBeside = (row: number) => besideRows.includes(row) && !sections?.[row]
    && (isSmallSection(row - 1) || (isUnder(row - 1) && isSmallSection(row - 2)))
  const plainRows = rows.filter(r => !sections?.[r] && !isBeside(r) && !isUnder(r))
  const rowsCount = Math.max(sections?.length ?? 0, rows.length > 0 ? lastRow + 1 : 0)
  const defaultRow = sections ? plainRows.length > 0 ? plainRows[plainRows.length - 1] : rowsCount : lastRow
  const unplacedRow = defaultRow
  // the "New folder" box is in the section where the folder is created
  const creatingFolderRowShown = sections ? creatingFolderRow ?? defaultRow : undefined
  // the "New folder" box is shown in the shortest column of the last row
  let newFolderCol = 0
  if (rowsMap.has(lastRow)) {
    let best = Infinity
    Array.from(rowsMap.get(lastRow)!.entries()).forEach(([col, list]) => {
      const height = list.reduce((acc, f) => acc + estimateFolderHeight(f), 0)
      if (height < best) {
        best = height
        newFolderCol = col
      }
    })
  }

  // the column of a row with the least content
  function getShortestColumn(row: number): number {
    let best = 0
    let bestHeight = Infinity
    Array.from(rowsMap.get(row)?.entries() ?? []).forEach(([col, list]) => {
      const height = list.reduce((acc, f) => acc + estimateFolderHeight(f), 0)
      if (height < bestHeight) {
        bestHeight = height
        best = col
      }
    })
    return best
  }

  // minColumns: a section with a width shows its empty columns too (they are drop targets)
  function renderRow(row: number, boxCol: number | undefined, box: React.ReactNode, minColumns = 1, stacked = false) {
    const cols = rowsMap.get(row)
    const colIds = cols ? Array.from(cols.keys()).sort((a, b) => a - b) : []
    const extraCol = row === unplacedRow && unplaced.length > 0 ? (colIds[colIds.length - 1] ?? -1) + 1 : undefined
    const count = Math.max(minColumns, colIds.length + (extraCol !== undefined ? 1 : 0))
    const emptyCols = Array.from({ length: Math.max(0, count - colIds.length - (extraCol !== undefined ? 1 : 0)) },
      (_v, i) => colIds.length + (extraCol !== undefined ? 1 : 0) + i)
    return <div className={"grid-row" + (stacked ? " grid-row--stacked" : "")} key={row} data-row={row}>
      <div className="grid-gutter" data-row={row} data-col={0}/>
      {colIds.map(col => renderColumn(row, col, cols!.get(col)!, col === boxCol ? box : undefined))}
      {extraCol !== undefined ? renderColumn(row, extraCol, unplaced) : null}
      {emptyCols.map(col => renderColumn(row, col, [], col === boxCol ? box : undefined))}
    </div>
  }

  // the widths of the columns of a row next to or in a small section, as renderRow shows them
  function getFitRow(row: number, padding: number, minColumns: number, boxCol = -1): IFitRow {
    const colIds = Array.from(rowsMap.get(row)?.keys() ?? []).sort((a, b) => a - b)
    if (row === unplacedRow && unplaced.length > 0) {
      colIds.push((colIds[colIds.length - 1] ?? -1) + 1)
    }
    const used = Math.max(1, colIds.length, boxCol + 1)
    for (let col = colIds.length; col < Math.max(minColumns, used); col++) {
      colIds.push(col)
    }
    return { padding, used, widths: colIds.map(col => COLUMN_BASE_WIDTH + getColumnSpan(space, row, col) * COLUMN_SPAN_STEP + GUTTER_WIDTH) }
  }

  // in a window narrower than the screen: sections with fewer columns next to each other, by row
  function getSectionFits(count: number, filtering: boolean): Map<number, IFit> {
    const blockRows: number[] = []
    const blocks: IFitBlock[] = []
    for (let row = 0; row < count; row++) {
      const section = sections![row]
      const isEmpty = !rowsMap.has(row) && !(row === unplacedRow && unplaced.length > 0)
      if (isUnder(row) || (isEmpty && (filtering || (!section && row !== creatingFolderRowShown)))) {
        continue // not shown, or with its section
      }
      blockRows.push(row)
      if (section ? section.columns === undefined : !isBeside(row)) {
        blocks.push({ rows: [], wholeLine: true })
      } else if (!section) {
        blocks.push({ rows: [getFitRow(row, BESIDE_PADDING, 1)] })
      } else {
        const usedCols = rowsMap.get(row)?.size ?? 0
        const boxInEmptyCol = (row === creatingFolderRowShown || isEmpty) && usedCols < section.columns!
        const fitRows = [getFitRow(row, SECTION_PADDING, filtering ? 1 : section.columns!, boxInEmptyCol ? usedCols : -1)]
        if (isUnder(row + 1) && rowsMap.has(row + 1)) {
          fitRows.push(getFitRow(row + 1, UNDER_PADDING, 1))
        }
        blocks.push({ rows: fitRows })
      }
    }
    // in a full-size window the board is wider by as much as the window
    const fullWidth = boardWidth + Math.max(0, window.screen.availWidth - window.innerWidth)
    const fits = fitSections(blocks, boardWidth - BOARD_PADDING, fullWidth - BOARD_PADDING)
    return new Map(blockRows.map((row, i) => [row, fits[i]] as [number, IFit]))
  }

  function renderSections() {
    const filtering = isFilteringActive(props.appState)
    // the row after everything is shown only when it has the "New folder" box or folders without a place
    const count = Math.max(rowsCount, (unplaced.length > 0 || creatingFolderRowShown === rowsCount) && !filtering ? rowsCount + 1 : 0)
    const fits = getSectionFits(count, filtering)
    const renderLine = (row: number) => {
      const el = renderBlock(row, filtering, fits.get(row) ?? {})
      return el && fits.get(row)?.lineBreak
        ? <React.Fragment key={`line-${row}`}><div className="grid-line-break"/>{el}</React.Fragment>
        : el
    }
    return Array.from({ length: count }, (_v, row) => renderLine(row))
  }

  function renderBlock(row: number, filtering: boolean, fit: IFit) {
    const stacked = fit.columns !== undefined
    const section = sections![row]
    const isEmpty = !rowsMap.has(row) && !(row === unplacedRow && unplaced.length > 0)
    if (filtering && isEmpty) {
      return null // while searching, sections without results are hidden
    }
    if (!section) {
      // folders outside of sections
      if (isUnder(row) || (isEmpty && row !== creatingFolderRowShown)) {
        return null // (folders under a section are shown with it)
      }
      const showBox = row === creatingFolderRowShown
      // folders next to the (small) section before them, outside of it
      return <div className={"grid-plain-row" + (isBeside(row) ? " grid-plain-row--beside" : "")} key={`row-${row}`} data-row={row} style={{ width: fit.width }}>
        {renderRow(row, showBox ? getShortestColumn(row) : undefined, showBox ? newFolderBox(row) : null, 1, stacked)}
      </div>
    }
    const showBox = row === creatingFolderRowShown || isEmpty
    // the box is in the first empty column of a section with a width, otherwise in its shortest column
    const usedCols = rowsMap.get(row)?.size ?? 0
    const boxCol = section.columns !== undefined && usedCols < section.columns ? usedCols : getShortestColumn(row)
    const sectionEl = <div className={"grid-section" + (section.columns === undefined ? " grid-section--full" : "")}
                key={section.id}
                data-section-id={section.id}
                data-row={row}
                style={{ background: getSectionBackground(section.color), minHeight: section.minHeight, width: fit.width, ...getSectionColorVar(section.color) }}
                onContextMenu={e => onSectionContextMenu(e, row)}>
      <SectionHeader section={section}
                     spaceId={space!.id}
                     row={row}
                     rowsCount={rowsCount}
                     inEdit={props.appState.itemInEdit === section.id}
                     draggable={!filtering}
                     contextMenuAt={sectionMenu?.row === row ? sectionMenu : undefined}
                     onCloseContextMenu={() => {
                       // only this menu: a right click elsewhere already opened a new one
                       const closing = sectionMenu
                       setSectionMenu(current => current === closing ? undefined : current)
                     }}
                     onAddFolder={() => onStartCreatingFolder(row)}/>
      {renderRow(row, showBox ? boxCol : undefined, showBox ? newFolderBox(row) : null, filtering ? 1 : fit.columns ?? section.columns ?? 1, stacked)}
      {/* (with fewer columns than its own, resizing would save the narrow width) */}
      {filtering || stacked ? null : <SectionResizeHandle section={section} spaceId={space!.id} row={row}/>}
    </div>
    // folders right under a small section: in its column, under it (the columns of the board don't line up)
    if (isUnder(row + 1) && !(filtering && !rowsMap.has(row + 1))) {
      return <div className="grid-section-stack" key={`stack-${section.id}`} data-row={row} style={{ width: fit.width }}>
        {sectionEl}
        <div className="grid-plain-row grid-plain-row--under" data-row={row + 1}>
          {renderRow(row + 1, undefined, null, 1, stacked)}
        </div>
      </div>
    }
    return sectionEl
  }

  function renderColumn(row: number, col: number, list: IFolder[], extra?: React.ReactNode) {
    const span = getColumnSpan(space, row, col)
    return <React.Fragment key={`${row}:${col}`}>
      <div className="grid-column" data-row={row} data-col={col} style={{ width: COLUMN_BASE_WIDTH + span * COLUMN_SPAN_STEP }}>
        {list.map(folder => <Folder appState={props.appState} key={folder.id} folder={folder}/>)}
        {extra}
        <ColumnResizeHandle row={row} col={col} span={span} title={list[0]?.title ?? "New folder"}
                            onChange={(newSpan) => space && dispatch({ type: Action.SetColumnSpan, spaceId: space.id, row, col, span: newSpan })}/>
      </div>
      <div className="grid-gutter" data-row={row} data-col={col + 1}/>
    </React.Fragment>
  }

  return (
    <div className="bookmarks-box">
      <div className="bookmarks-menu">
        <SpacesBar appState={props.appState}/>

        <div className="menu-buttons">
          {
            props.appState.tagFilter
              ? <button className="btn__setting btn__setting--active btn__tag-filter"
                        title="Clear tag filter"
                        onClick={onClearTagFilter}>{props.appState.tagFilter} ✕</button>
              : null
          }
          {
            props.appState.devMode ?
              <>
                <button className={"btn__setting"} onClick={() => onExport("json")}>Export</button>
                <button className={"btn__setting"} onClick={onImportFileClick}>Import</button>
              </>
              : null
          }
          <input type="file"
                 accept=".json,.html,.htm,.csv,.txt"
                 style={{ display: "none" }}
                 ref={fileInput}
                 onChange={onImportFile}/>
          {watchedKeys.length > 0
            ? <button className={"btn__setting btn__check-now" + (changedCount > 0 ? " btn__check-now--changed" : "")}
                      disabled={checking}
                      title={`Check all ${watchedKeys.length} watched ${watchedKeys.length === 1 ? "page" : "pages"} for changes`
                        + (lastCheck ? ` · last checked ${formatWatchDate(lastCheck)}` : "")
                        + (changedCount > 0 ? ` · ${changedCount} changed` : "")}
                      onClick={() => {
                        setChecking(true)
                        checkPagesNow(dispatch).then(() => setChecking(false))
                      }}>
              <IconEye size={18}/>{checking ? "Checking…" : "Check now"}
            </button>
            : null}
          <div className="search-box search-box--board">
            <IconSearch size={16} className="search-box__icon"/>
            <input className="search"
                   autoFocus={!isInlineApp /* Alt+I would type an "i" into it: typing on the board searches too */}
                   type="text"
                   placeholder="Search saved tabs"
                   value={props.appState.search}
                   onChange={e => dispatch({ type: Action.UpdateSearch, value: e.target.value })}/>
            {
              props.appState.search !== ""
                ? <button className="btn__clear-search" title="Clear search (Esc)" onClick={() => dispatch({ type: Action.UpdateSearch, value: "" })}>✕</button>
                : null
            }
          </div>
          {props.appState.search !== ""
            ? <div className="segmented segmented--small" title="What to show while searching">
              <button className={"segmented__item" + (!props.appState.searchShowAll ? " segmented__item--active" : "")}
                      onClick={() => dispatch({ type: Action.UpdateAppState, newState: { searchShowAll: false } })}>Show only search results</button>
              <button className={"segmented__item" + (props.appState.searchShowAll ? " segmented__item--active" : "")}
                      onClick={() => dispatch({ type: Action.UpdateAppState, newState: { searchShowAll: true } })}>Show all bookmarks</button>
            </div>
            : null}
          <button className={`btn__icon ${helpVisibility ? "btn__icon--active" : ""}`}
                  title="Help"
                  onClick={onToggleHelp}><IconHelp size={22}/></button>
          {helpVisibility ? (
            <DropdownMenu onClose={() => setHelpVisibility(false)} className={"dropdown-menu--settings dropdown-menu--help"}>
              <MenuItem icon={<IconBook/>} onClick={onHowToUse}>Guide: How to use</MenuItem>
              <MenuItem icon={<IconKeyboard/>} onClick={onShowShortcuts}>Keyboard shortcuts</MenuItem>
              <MenuItem icon={<IconMail/>} onClick={onReportBug}>Report issue</MenuItem>
            </DropdownMenu>
          ) : null}
          <button className={`btn__icon ${moreButtonsVisibility ? "btn__icon--active" : ""}`}
                  title="Settings"
                  onClick={onToggleMore}><IconSettings size={22}/></button>
          {moreButtonsVisibility ? (
            <DropdownMenu onClose={closeSettings} className={"dropdown-menu--settings"}>
              <MenuItem icon={allCollapsed ? <IconExpand/> : <IconCollapse/>}
                        onClick={() => onCollapseAll(!allCollapsed)}>{allCollapsed ? "Expand all folders" : "Collapse all folders"}</MenuItem>
              <MenuItem icon={<IconClock/>} switchOn={props.appState.showNotUsed} onClick={onToggleNotUsed}>Show unused bookmarks</MenuItem>
              <MenuItem icon={<IconBroom/>} onClick={onRemoveDuplicates}>Remove duplicated bookmarks</MenuItem>
              <MenuItem icon={<IconTag/>} onClick={onManageTags}>Edit tags</MenuItem>
              <div className="dropdown-menu__separator"/>
              <MenuItem icon={<IconImport/>} onClick={onImportExistingBookmarks}>Import bookmarks</MenuItem>
              <MenuItem icon={themeIcon} onClick={onToggleMode}>{toggleModeText}</MenuItem>
              <MenuItem icon={<IconSettings/>} onClick={onOpenSettings}>Settings</MenuItem>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      <div className="bookmarks bookmarks--grid"
           ref={boardRef}
           onMouseDown={onMouseDown}
           onContextMenu={onBoardContextMenu}
           onDoubleClick={onBoardDoubleClick}>

        {nothingFound ? <div className="board-empty-search">No saved tabs found</div> : null}

        <div className={"grid" + (sections ? " grid--sections" : "")}>
          {sections
            ? renderSections()
            : rows.length === 0
              ? renderRow(0, 0, newFolderBox())
              : rows.map(row => renderRow(row, row === lastRow ? newFolderCol : undefined, row === lastRow ? newFolderBox() : null))}
          <div className="grid-new-row">Add in a new row</div>
          {isFilteringActive(props.appState)
            ? null
            : <button className="grid-add-section" onClick={onAddSection}><IconPlus size={16}/> Add section</button>}
        </div>

        <StickyNotes appState={props.appState}/>
      </div>
      {props.appState.showTagsManager ? <TagsManager appState={props.appState}/> : null}
      {showShortcuts ? <ShortcutsModal onClose={() => setShowShortcuts(false)}/> : null}
      {boardMenu
        ? <DropdownMenu onClose={() => setBoardMenu(undefined)} className="dropdown-menu--context" style={{ left: boardMenu.x, top: boardMenu.y }}>
          <button className="dropdown-menu__button" onClick={() => {
            createStickyNote(props.appState, dispatch, boardMenu.noteX, boardMenu.noteY)
            setBoardMenu(undefined)
          }}>Add Sticky Note</button>
          <button className="dropdown-menu__button" onClick={() => {
            setBoardMenu(undefined)
            onStartCreatingFolder()
          }}>New folder</button>
          <button className="dropdown-menu__button" onClick={() => {
            setBoardMenu(undefined)
            onAddSection()
          }}>Add section</button>
        </DropdownMenu>
        : null}
      {props.appState.duplicateIds.length > 0
        ? <div className="confirm-bar" role="alertdialog">
          <span>Remove {props.appState.duplicateIds.length} highlighted duplicates?</span>
          <button className="btn__setting primary" onClick={onConfirmRemoveDuplicates}>Remove</button>
          <button className="btn__setting" onClick={() => dispatch({ type: Action.UpdateAppState, newState: { duplicateIds: [] } })}>Cancel</button>
        </div>
        : null}
      {props.appState.showSettings
        ? <SettingsWindow appState={props.appState}
                          onImportBrowserBookmarks={onImportExistingBookmarks}
                          onImportFile={onImportFileClick}
                          onExport={onExport}/>
        : null}
      {props.appState.saveFailed
        ? <div className="save-warning" role="alert">
          <div>
            <b>Changes could not be saved on this device.</b><br/>
            Keep Tabme open. Retry saving or download a backup of your current bookmarks.
          </div>
          <button className="btn__setting primary" onClick={() => retrySaving()}>Retry saving</button>
          <button className="btn__setting" onClick={() => onExport("json")}>Download backup</button>
        </div>
        : null}
      <KeyboardNavigation appState={props.appState}/>
      <div className="board-toolbar">
        <button className="btn__icon" title="New folder" onClick={() => onStartCreatingFolder()}><IconFolderPlus size={22}/></button>
        <button className="btn__icon" title="New section" onClick={onAddSection}><IconSection size={22}/></button>
        <button className="btn__icon" title="New sticky note (Alt+N)" onClick={onAddNote}><IconNote size={22}/></button>
      </div>
    </div>
  )
}


const PANEL_WIDTH = 360 // the Open tabs panel
const COLUMN_BASE_WIDTH = 252
const COLUMN_SPAN_STEP = 60 // width of a column is COLUMN_BASE_WIDTH + span * COLUMN_SPAN_STEP
// for fitting sections into a narrow window, as in style.css: paddings, borders, the negative margin of rows and the first gutter
const GUTTER_WIDTH = 8
const BOARD_PADDING = 32 + 12
const SECTION_PADDING = 10 - 40 + GUTTER_WIDTH
const BESIDE_PADDING = -40 + GUTTER_WIDTH
const UNDER_PADDING = -56 + GUTTER_WIDTH

/**
 * Handle at the right edge of a Grid column that changes its width (mouse or arrow keys).
 */
function ColumnResizeHandle(props: { row: number, col: number, span: number, title: string, onChange: (span: number) => void }) {
  function onMouseDown(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    const startX = e.clientX
    const startSpan = props.span
    document.body.classList.add("col-resizing")
    const onMove = (ev: MouseEvent) => {
      const span = Math.min(MAX_COLUMN_SPAN, Math.max(MIN_COLUMN_SPAN, startSpan + Math.round((ev.clientX - startX) / COLUMN_SPAN_STEP)))
      if (span !== props.span) {
        props.onChange(span)
      }
    }
    const onUp = () => {
      document.body.classList.remove("col-resizing")
      document.removeEventListener("mousemove", onMove)
      document.removeEventListener("mouseup", onUp)
    }
    document.addEventListener("mousemove", onMove)
    document.addEventListener("mouseup", onUp)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault()
      e.stopPropagation()
      props.onChange(Math.min(MAX_COLUMN_SPAN, Math.max(MIN_COLUMN_SPAN, props.span + (e.key === "ArrowRight" ? 1 : -1))))
    }
  }

  return <div className="grid-column__resize"
              role="separator"
              aria-orientation="vertical"
              aria-valuenow={props.span}
              aria-valuemin={MIN_COLUMN_SPAN}
              aria-valuemax={MAX_COLUMN_SPAN}
              aria-label={`Resize ${props.title} column`}
              title={`Column width: ${props.span}. Drag or use arrow keys.`}
              tabIndex={0}
              onMouseDown={onMouseDown}
              onKeyDown={onKeyDown}
              onDoubleClick={e => e.stopPropagation()}/>
}
