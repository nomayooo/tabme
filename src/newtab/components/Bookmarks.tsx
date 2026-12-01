import React, { useContext, useEffect, useRef, useState } from "react"
import { IFolderItem } from "../helpers/types"
import { blurSearch, findDuplicateItemIds, findItemById, genUniqId, getRandomHEXColor, hasArchivedItems, hasItemsToHighlight, isCustomActionItem } from "../helpers/utils"
import { Action, DispatchContext, executeCustomAction, getSpaceFolders, IAppState, isFilteringActive } from "../state"
import { bindDADItemEffect } from "../helpers/dragAndDropItem"
import { createFolder, getCanDragChecker, showMessage, showMessageWithUndo } from "../helpers/actions"
import { clearPressedKeys } from "../helpers/keyboardManager"
import { Folder } from "./Folder"
import { DropdownMenu } from "./DropdownMenu"
import { SpacesBar } from "./SpacesBar"
import { InlineInput } from "./InlineInput"
import { MenuItem } from "./MenuItem"
import { ShortcutsModal } from "./ShortcutsModal"
import {
  IconArchive, IconBook, IconBookmarks, IconBroom, IconClock, IconCode, IconCollapse, IconExpand, IconExport, IconFolderPlus,
  IconHelp, IconImport, IconKeyboard, IconMail, IconMoon, IconNewTab, IconNote, IconPin, IconSettings, IconSun, IconSystemTheme, IconTag
} from "./Icons"
import { TagsManager } from "./TagsManager"
import { createStickyNote, StickyNotes } from "./StickyNotes"
import {
  downloadFile, exportAsCSV, exportAsHTML, exportAsJSON, exportAsTXT, getExportFileName, ImportedFolder, isBackupData,
  parseCSVBookmarks, parseHTMLBookmarks, parseTXTBookmarks, readFileAsText
} from "../helpers/importExport"
import { IFolder } from "../helpers/types"

export function Bookmarks(props: {
  appState: IAppState;
}) {

  const { dispatch } = useContext(DispatchContext)
  const [moreButtonsVisibility, setMoreButtonsVisibility] = useState<boolean>(false)
  const [exportMenuVisibility, setExportMenuVisibility] = useState<boolean>(false)
  const [creatingFolder, setCreatingFolder] = useState<boolean>(false)
  const [helpVisibility, setHelpVisibility] = useState<boolean>(false)
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false)

  useEffect(() => {
    if (creatingFolder) {
      document.querySelector(".folder--new")?.scrollIntoView({ block: "nearest", behavior: "smooth" })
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

          dispatch({
            type: Action.DeleteFolderItem,
            itemId: targetId
          })

          dispatch({
            type: Action.AddBookmarkToFolder,
            folderId,
            itemIdInsertAfter,
            item: targetItem
          })
        }
        setMouseDownEvent(undefined)
      }
      const onDropFolder = (folderId: number, insertBeforeFolderId: number) => {
        dispatch({
          type: Action.MoveFolder,
          folderId,
          insertBeforeFolderId
        })

        setMouseDownEvent(undefined)
      }
      const onCancel = () => {
        setMouseDownEvent(undefined)
      }
      const onClick = (targetId: number) => {
        const targetItem = findItemById(props.appState, targetId)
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
            const tab = props.appState.tabs.find(t => t.url === targetItem.url)
            if (tab && tab.id) {
              chrome.tabs.update(tab.id, { active: true })
              chrome.windows.update(tab.windowId, { focused: true })
            } else if (props.appState.openBookmarksInNewTab) {
              chrome.tabs.create({ url: targetItem.url })
            } else {
              chrome.tabs.getCurrent(t => {
                chrome.tabs.update(t?.id!, { url: targetItem.url })
              })
            }
          }
          clearPressedKeys()
        }
      }

      const canDrag = getCanDragChecker(props.appState.search || (props.appState.tagFilter ? "#" + props.appState.tagFilter : ""), dispatch)
      return bindDADItemEffect(mouseDownEvent,
        {
          isFolderItem: true,
          onDrop: onDropItem,
          onCancel,
          onClick,
          onDragStarted: canDrag
        },
        {
          onDrop: onDropFolder,
          onCancel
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
    if (props.appState.itemInEdit === undefined) {
      setMouseDownEvent(e)
      blurSearch(e)
    }
  }

  // the name of a new folder is typed right in the "New folder" box
  function onStartCreatingFolder() {
    setCreatingFolder(true)
  }

  function onCreateFolder(title: string) {
    setCreatingFolder(false)
    if (title.trim() !== "") {
      createFolder(dispatch, title.trim())
    }
  }

  const spaceFolders = getSpaceFolders(props.appState)

  function onToggleHidden() {
    if (hasArchivedItems(spaceFolders)) {
      dispatch({ type: Action.UpdateShowArchivedItems, value: !props.appState.showArchived })
      const message = !props.appState.showArchived ? "Archived items are visible" : "Archived items are hidden"
      showMessage(message, dispatch)
    } else {
      showMessage(`There are no archived items yet`, dispatch)
    }
  }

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
    setExportMenuVisibility(false)
    setHelpVisibility(false)
  }

  function closeSettings() {
    setMoreButtonsVisibility(false)
    setExportMenuVisibility(false)
  }

  // ---- export ----

  function onExport(format: "json" | "html" | "csv" | "txt") {
    const { spaces, folders, notes } = props.appState
    switch (format) {
      case "json":
        downloadFile(exportAsJSON(spaces, folders, notes), getExportFileName("json"), "application/json")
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
      dispatch({ type: Action.ImportBackup, folders, spaces: data.spaces, notes: data.notes ?? [] })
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

  function onRemoveDuplicates() {
    closeSettings()
    const ids = findDuplicateItemIds(spaceFolders)
    if (ids.length === 0) {
      showMessage("No duplicate bookmarks found in this space", dispatch)
      return
    }
    dispatch({ type: Action.DeleteFolderItems, itemIds: ids })
    showMessageWithUndo(`${ids.length} duplicate bookmark(s) removed`, dispatch)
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
    if (e.target !== e.currentTarget) {
      return
    }
    const el = e.currentTarget as HTMLElement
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

  function onToggleOpenInNewTab() {
    dispatch({ type: Action.UpdateAppState, newState: { openBookmarksInNewTab: !props.appState.openBookmarksInNewTab } })
  }

  function onToggleHidePinned() {
    dispatch({ type: Action.UpdateAppState, newState: { hidePinnedTabs: !props.appState.hidePinnedTabs } })
  }

  function onToggleHelp() {
    setHelpVisibility(!helpVisibility)
    closeSettings()
  }

  function onAdvanced() {
    dispatch({ type: Action.UpdateAppState, newState: { devMode: !props.appState.devMode } })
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

  const folders = props.appState.showArchived ? spaceFolders : spaceFolders.filter(f => !f.archived)
  const allCollapsed = spaceFolders.length > 0 && spaceFolders.every(f => f.collapsed)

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
              <MenuItem icon={themeIcon} onClick={onToggleMode}>{toggleModeText}</MenuItem>
              <MenuItem icon={<IconArchive/>} switchOn={props.appState.showArchived} onClick={onToggleHidden}>Show archived</MenuItem>
              <MenuItem icon={<IconNewTab/>} switchOn={props.appState.openBookmarksInNewTab} onClick={onToggleOpenInNewTab}>Open bookmarks in new tab</MenuItem>
              <MenuItem icon={<IconPin/>} switchOn={props.appState.hidePinnedTabs} onClick={onToggleHidePinned}>Hide pinned tabs in the sidebar</MenuItem>
              <div className="dropdown-menu__separator"/>
              <MenuItem icon={<IconBookmarks/>} onClick={onImportExistingBookmarks}>Import browser bookmarks</MenuItem>
              <MenuItem icon={<IconImport/>} onClick={onImportFileClick}>Import from file</MenuItem>
              <MenuItem icon={<IconExport/>} onClick={() => setExportMenuVisibility(!exportMenuVisibility)}>Export &amp; backup {exportMenuVisibility ? "▴" : "▾"}</MenuItem>
              {exportMenuVisibility ? <button className="dropdown-menu__button dropdown-menu__button--sub" onClick={() => onExport("json")}>Full backup (JSON)</button> : null}
              {exportMenuVisibility ? <button className="dropdown-menu__button dropdown-menu__button--sub" onClick={() => onExport("html")}>Bookmarks file (HTML)</button> : null}
              {exportMenuVisibility ? <button className="dropdown-menu__button dropdown-menu__button--sub" onClick={() => onExport("csv")}>Spreadsheet (CSV)</button> : null}
              {exportMenuVisibility ? <button className="dropdown-menu__button dropdown-menu__button--sub" onClick={() => onExport("txt")}>List of URLs (TXT)</button> : null}
              <div className="dropdown-menu__separator"/>
              <MenuItem icon={<IconCode/>} switchOn={props.appState.devMode} onClick={onAdvanced}>Advanced mode</MenuItem>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      <div className="bookmarks" onMouseDown={onMouseDown} onDoubleClick={onBoardDoubleClick}>

        {folders.map((folder) => (
          <Folder
            appState={props.appState}
            key={folder.id}
            folder={folder}
          />
        ))}

        {
          !isFilteringActive(props.appState)
            ? (
              <div className="folder folder--new">
                {
                  creatingFolder
                    ? <h2 className="folder--new__editing">
                      <InlineInput className="folder-title__input"
                                   initValue=""
                                   placeholder="Type folder name and press Enter"
                                   onSave={onCreateFolder}
                                   onCancel={() => setCreatingFolder(false)}/>
                    </h2>
                    : <h2 onClick={onStartCreatingFolder}>New folder <span>+ Click to add</span></h2>
                }
                <div className="folder-items-box" data-folder-id="-1"/>
              </div>
            )
            : null
        }

        <StickyNotes appState={props.appState}/>
      </div>
      {props.appState.showTagsManager ? <TagsManager appState={props.appState}/> : null}
      {showShortcuts ? <ShortcutsModal onClose={() => setShowShortcuts(false)}/> : null}
      <div className="board-toolbar">
        <button className="btn__icon" title="New folder" onClick={onStartCreatingFolder}><IconFolderPlus size={22}/></button>
        <button className="btn__icon" title="New sticky note (Alt+N)" onClick={onAddNote}><IconNote size={22}/></button>
      </div>
    </div>
  )
}

