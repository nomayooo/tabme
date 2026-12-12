import { isItemWatched } from "../helpers/watch"
import { checkPagesNow, ensureWebsiteAccess, getWatchedPage, useWatchState } from "../helpers/watchUi"
import React, { useContext, useRef, useState } from "react"
import { InlineInput } from "./InlineInput"
import { IconEye, IconPlus } from "./Icons"
import { IFolder } from "../helpers/types"
import { createNewSection, DEFAULT_FOLDER_COLOR, EMPTY_FOLDER_COLOR, getFolderGradient, isCustomActionItem, openAllInNewTabs, openAsTabGroup } from "../helpers/utils"
import { Action, DispatchContext, getMatchingItems, IAppState, isFilteringActive } from "../state"
import { DropdownMenu } from "./DropdownMenu"
import { showMessage, showMessageWithUndo } from "../helpers/actions"
import { FolderItem } from "./FolderItem"
import { isInlineApp, useHostPage } from "../helpers/inlineApp"
import { convertTabToItem, normalizeUrlForComparison } from "../helpers/utils"

export function Folder(props: {
  appState: IAppState;
  folder: IFolder;
}) {
  const { dispatch } = useContext(DispatchContext)
  const hostPage = useHostPage() // the web page under the inline Tabme
  // links watched for changes (see helpers/watch.ts)
  const watchState = useWatchState()
  const watchedUrls = props.folder.items.filter(i => isItemWatched(i, props.folder, props.appState.watchDomains)).map(i => i.url)
  const changedCount = watchedUrls.filter(url => getWatchedPage(watchState, url)?.changedAt).length
  const [showMenu, setShowMenu] = useState<boolean>(false)
  // the menu opened by a right click is at the pointer, the one of the "⋯" button under the title
  const [menuAt, setMenuAt] = useState<{ x: number, y: number } | undefined>(undefined)
  const [showSpaces, setShowSpaces] = useState<boolean>(false)
  const [showSections, setShowSections] = useState<boolean>(false)
  const [hoveredGroupId, setHoveredGroupId] = useState<number | undefined>(undefined)

  // right click anywhere on the folder (title, empty space, "drop an item" tip), except its bookmarks: the folder menu
  function onFolderContextMenu(e: React.MouseEvent) {
    const target = e.target as HTMLElement
    if (target.closest(".folder-item, input, textarea, .dropdown-menu")) {
      return
    }
    e.preventDefault()
    e.stopPropagation()
    setShowSpaces(false)
    setShowSections(false)
    setMenuAt({
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 240)),
      y: Math.max(8, Math.min(e.clientY, window.innerHeight - 420))
    })
    setShowMenu(true)
  }

  function closeMenu() {
    setMenuAt(undefined)
    setShowMenu(false)
    setShowSpaces(false)
    setShowSections(false)
  }

  function onDelete() {
    dispatch({
      type: Action.DeleteFolder,
      folderId: props.folder.id
    })
    showMessageWithUndo("Folder has been deleted", dispatch)
  }

  function onEditTitle() {
    dispatch({
      type: Action.UpdateAppState,
      newState: { itemInEdit: props.folder.id }
    })
    closeMenu()
  }

  function onSaveTitle(title: string) {
    dispatch({
      type: Action.UpdateFolderTitle,
      folderId: props.folder.id,
      title
    })
    onStopEditingTitle()
  }

  function onStopEditingTitle() {
    dispatch({
      type: Action.UpdateAppState,
      newState: { itemInEdit: undefined }
    })
  }

  function onAddSection() {
    const newSection = createNewSection("Group title")
    dispatch({
      type: Action.AddBookmarkToFolder,
      folderId: props.folder.id,
      itemIdInsertAfter: undefined,
      item: newSection
    })

    if (props.folder.collapsed) {
      dispatch({ type: Action.ToggleFolderCollapsed, folderId: props.folder.id })
    }

    dispatch({
      type: Action.UpdateAppState,
      newState: { itemInEdit: newSection.id }
    })

    closeMenu()
  }

  function onToggleWatch() {
    const watch = !props.folder.watch
    const apply = () => {
      dispatch({ type: Action.UpdateFolderWatch, folderId: props.folder.id, watch })
      showMessage(watch ? "Watching all links of this folder: a dot shows when a page changes" : "Stopped watching the links of this folder", dispatch)
    }
    closeMenu()
    if (!watch) {
      apply()
      return
    }
    // the pages are downloaded to be checked
    ensureWebsiteAccess().then(granted => granted
      ? apply()
      : showMessage("Watching pages needs access to websites", dispatch))
  }

  function onColorChange(color: string) {
    dispatch({
      type: Action.UpdateFolderColor,
      folderId: props.folder.id,
      color
    })
  }

  function onOpenInNewWindow() {
    const urls = props.folder.items
      .filter(i => !i.isSection && !i.archived && i.url && !isCustomActionItem(i))
      .map(i => i.url)
    if (urls.length > 0) {
      chrome.windows.create({ url: urls, focused: true })
    } else {
      showMessage("There are no links to open", dispatch)
    }
    closeMenu()
  }

  function onOpenAll() {
    openAllInNewTabs(props.folder.items)
    closeMenu()
  }

  function onOpenAsTabGroup() {
    openAsTabGroup(props.folder.items, props.folder.title, props.folder.color)
    closeMenu()
  }

  function onToggleCollapsed(e?: React.MouseEvent) {
    e?.stopPropagation()
    dispatch({ type: Action.ToggleFolderCollapsed, folderId: props.folder.id })
    closeMenu()
  }

  // a click on the folder header collapses or expands the folder (Rename is in the folder menu)
  const headerMouseDown = useRef<{ x: number, y: number } | undefined>(undefined)

  function onHeaderMouseDown(e: React.MouseEvent) {
    headerMouseDown.current = { x: e.clientX, y: e.clientY }
  }

  function onHeaderClick(e: React.MouseEvent) {
    const target = e.target as HTMLElement
    if (target.closest(".folder-title__button, input, .dropdown-menu") || props.appState.itemInEdit === props.folder.id) {
      return
    }
    // the end of dragging the folder is not a click
    const down = headerMouseDown.current
    if (down && (Math.abs(e.clientX - down.x) > 4 || Math.abs(e.clientY - down.y) > 4)) {
      return
    }
    onToggleCollapsed(e)
  }

  function onDuplicate() {
    dispatch({ type: Action.DuplicateFolder, folderId: props.folder.id })
    showMessageWithUndo("Folder has been duplicated", dispatch)
    closeMenu()
  }

  function onMoveToSpace(spaceId: number) {
    const space = props.appState.spaces.find(s => s.id === spaceId)
    dispatch({ type: Action.MoveFolderToSpace, folderId: props.folder.id, spaceId })
    showMessageWithUndo(`Folder has been moved to '${space?.title}'`, dispatch)
    closeMenu()
  }

  // row: a section of the dashboard (its row of the Grid), undefined: out of sections
  function onMoveToSection(row: number | undefined, title: string) {
    dispatch({ type: Action.MoveFolderToSection, folderId: props.folder.id, row })
    showMessageWithUndo(row === undefined ? "Folder has been moved out of the section" : `Folder has been moved to '${title}'`, dispatch)
    closeMenu()
  }

  const filtering = isFilteringActive(props.appState)
  // with "Show all bookmarks" the search only highlights matches
  let folderItems = getMatchingItems(props.folder, props.appState)

  // hide items of collapsed groups (except during search, so found items are visible)
  if (!filtering) {
    let groupCollapsed = false
    folderItems = folderItems.filter(item => {
      if (item.isSection) {
        groupCollapsed = !!item.collapsed
        return true
      }
      return !groupCollapsed
    })
  }

  // which group every shown row belongs to (undefined for bookmarks outside groups)
  const groupIds: (number | undefined)[] = []
  let currentGroupId: number | undefined = undefined
  folderItems.forEach(item => {
    if (item.isSection) {
      currentGroupId = item.id
    }
    groupIds.push(currentGroupId)
  })

  function onItemsMouseOver(e: React.MouseEvent) {
    const row = (e.target as HTMLElement).closest(".folder-item") as HTMLElement | null
    const id = row?.dataset.groupId ? parseInt(row.dataset.groupId, 10) : undefined
    if (id !== hoveredGroupId) {
      setHoveredGroupId(id)
    }
  }

  const folderIsEmptyDuringSearch = filtering && folderItems.length === 0
  const collapsed = !!props.folder.collapsed && !filtering
  const bookmarksCount = props.folder.items.filter(i => !i.isSection).length

  const folderClassName = `folder
  ${props.folder.twoColumn ? "two-column" : ""}
  ${folderIsEmptyDuringSearch ? "folder--empty" : ""}
  ${collapsed ? "folder--collapsed" : ""}
  `
  const folderBackgroundColor = folderIsEmptyDuringSearch ? EMPTY_FOLDER_COLOR : props.folder.color || DEFAULT_FOLDER_COLOR
  const otherSpaces = props.appState.spaces.filter(s => s.id !== props.folder.spaceId)
  // the sections of the folder's space (by row of the Grid) it can be moved to
  const spaceSections = props.appState.spaces.find(s => s.id === props.folder.spaceId)?.sections ?? []
  const currentRow = props.folder.grid?.row
  const inSection = currentRow !== undefined && !!spaceSections[currentRow]
  const otherSections = spaceSections
    .map((section, row) => ({ section, row }))
    .filter(({ section, row }) => section && row !== currentRow)
  const isCustomColor = !!props.folder.color && !FOLDER_COLORS.includes(props.folder.color)

  // in the inline Tabme (Alt+I), a "+" button in the header adds the web page under Tabme to the folder
  // (not shown when the page is already in the folder)
  function renderAddPageButton() {
    if (!isInlineApp || !hostPage?.url || !/^(https?|file):/.test(hostPage.url)) {
      return null
    }
    const pageUrl = normalizeUrlForComparison(hostPage.url)
    if (props.folder.items.some(i => !i.isSection && i.url && normalizeUrlForComparison(i.url) === pageUrl)) {
      return null // the page is already in this folder
    }
    const title = hostPage.title || hostPage.url
    return <span className="folder-title__button folder-title__add"
                 role="button"
                 title={`Add "${title}" to this folder`}
                 onMouseDown={e => e.stopPropagation()}
                 onClick={e => {
                   e.stopPropagation()
                   dispatch({ type: Action.AddItemsToFolder, folderId: props.folder.id, items: [convertTabToItem(hostPage)] })
                   showMessage(`Added to "${props.folder.title}"`, dispatch)
                 }}>
      <IconPlus size={18}/>
    </span>
  }

  return (
    <div className={folderClassName} data-folder-id={props.folder.id} onContextMenu={onFolderContextMenu}>
      <h2 style={{ background: folderIsEmptyDuringSearch ? folderBackgroundColor : getFolderGradient(folderBackgroundColor) }}
          className="draggable-folder"
          title={collapsed ? "Click to expand" : "Click to collapse"}
          onMouseDown={onHeaderMouseDown}
          onClick={onHeaderClick}>
        <span className="folder-title">
          {
            props.appState.itemInEdit === props.folder.id
              ? <InlineInput className="folder-title__input"
                             initValue={props.folder.title}
                             placeholder="Folder name"
                             onSave={onSaveTitle}
                             onCancel={onStopEditingTitle}/>
              : <span className="folder-title__text">{props.folder.title}</span>
          }
          {props.folder.watch
            ? <span className={"folder-title__watch" + (changedCount > 0 ? " folder-title__watch--changed" : "")}
                    title={"Watching all links of this folder for changes" + (changedCount > 0 ? ` · ${changedCount} changed` : "")}>
              <IconEye size={16}/>
            </span>
            : null}
          {renderAddPageButton()}
          {/* no "⋯" button: the folder menu opens with a right click on the folder */}
        </span>

        {showMenu ? (
          <DropdownMenu onClose={closeMenu}
                        className={"dropdown-menu--folder" + (menuAt ? " dropdown-menu--context" : "")}
                        style={menuAt ? { left: menuAt.x, top: menuAt.y } : undefined}>
            <div className="color-swatches">
              {FOLDER_COLORS.map(color => (
                <span key={color}
                      className={`color-swatch ${props.folder.color === color ? "color-swatch--selected" : ""}`}
                      style={{ backgroundColor: color }}
                      title={color}
                      onClick={() => onColorChange(color)}/>
              ))}
              <label className={`color-swatch color-swatch--custom ${isCustomColor ? "color-swatch--selected" : ""}`}
                     title="Pick any color">
                <input type="color"
                       value={props.folder.color || DEFAULT_FOLDER_COLOR}
                       onChange={e => onColorChange(e.target.value)}/>
              </label>
            </div>
            <button className="dropdown-menu__button" onClick={onAddSection}>+ Add group</button>
            <div className="dropdown-menu__separator"/>
            <button className="dropdown-menu__button" onClick={onOpenAll}>Open All</button>
            <button className="dropdown-menu__button" onClick={onOpenInNewWindow}>Open in New Window</button>
            <button className="dropdown-menu__button" onClick={onEditTitle}>Rename</button>
            <button className="dropdown-menu__button" onClick={onDuplicate}>Duplicate</button>
            <div className="dropdown-menu__separator"/>
            <button className="dropdown-menu__button dropdown-menu__button--secondary" onClick={onOpenAsTabGroup}>Open as Tab Group</button>
            <button className="dropdown-menu__button dropdown-menu__button--secondary" onClick={onToggleWatch}>{props.folder.watch ? "Stop watching links" : "Watch all links for changes"}</button>
            {watchedUrls.length > 0
              ? <button className="dropdown-menu__button dropdown-menu__button--secondary" onClick={() => {
                checkPagesNow(dispatch, watchedUrls)
                closeMenu()
              }}>Check for changes now</button>
              : null}
            <button className="dropdown-menu__button dropdown-menu__button--secondary" onClick={() => onToggleCollapsed()}>{props.folder.collapsed ? "Expand" : "Collapse"}</button>
            {
              otherSections.length > 0 || inSection
                ? <button className="dropdown-menu__button dropdown-menu__button--secondary" onClick={() => setShowSections(!showSections)}>Move to Section {showSections ? "▴" : "▾"}</button>
                : null
            }
            {
              showSections
                ? <>
                  {otherSections.map(({ section, row }) => (
                    <button key={section!.id}
                            className="dropdown-menu__button dropdown-menu__button--sub"
                            onClick={() => onMoveToSection(row, section!.title || "Section")}>
                      <span className="folder-color-dot" style={{ background: section!.color || "#ccc" }}/>{section!.title || "Section"}
                    </button>
                  ))}
                  {inSection
                    ? <button className="dropdown-menu__button dropdown-menu__button--sub"
                              onClick={() => onMoveToSection(undefined, "")}>Out of sections</button>
                    : null}
                </>
                : null
            }
            {
              otherSpaces.length > 0
                ? <button className="dropdown-menu__button dropdown-menu__button--secondary" onClick={() => setShowSpaces(!showSpaces)}>Move to Space {showSpaces ? "▴" : "▾"}</button>
                : null
            }
            {
              showSpaces
                ? otherSpaces.map(s => <button key={s.id}
                                               className="dropdown-menu__button dropdown-menu__button--sub"
                                               onClick={() => onMoveToSpace(s.id)}>→ {s.title}</button>)
                : null
            }
            <div className="dropdown-menu__separator"/>
            <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={onDelete}>Delete</button>
          </DropdownMenu>
        ) : null}
      </h2>
      {
        collapsed
          ? <div className="folder-empty-tip folder-collapsed-tip" onClick={() => onToggleCollapsed()}>
            {bookmarksCount} {bookmarksCount === 1 ? "bookmark" : "bookmarks"} hidden · click to expand
          </div>
          : null
      }
      {
        !collapsed && folderItems.length === 0 && !folderIsEmptyDuringSearch ?
          <div className="folder-empty-tip">
            To add bookmark, drop an item form side panel here
          </div>
          : null
      }

      <div className="folder-items-box"
           data-folder-id={props.folder.id}
           onMouseOver={onItemsMouseOver}
           onMouseLeave={() => setHoveredGroupId(undefined)}>
        {
          collapsed ? null : folderItems.map(
            (item, index) => {
              // the rows of a group (its title and bookmarks) are highlighted together on hover
              const groupId = groupIds[index]
              const inHoveredGroup = groupId !== undefined && groupId === hoveredGroupId
              return <FolderItem
                key={item.id}
                item={item}
                appState={props.appState}
                folder={props.folder}
                inEdit={item.id === props.appState.itemInEdit}
                groupId={groupId}
                groupHover={inHoveredGroup ? (groupIds[index + 1] === groupId ? "middle" : "last") : undefined}
                groupLast={groupId !== undefined && groupIds[index + 1] !== groupId}
              />
            }
          )}
      </div>
    </div>
  )
}

// default colors in the folder menu, any other color can be picked with the color picker
export const FOLDER_COLORS = [
  "#7fe3d4", // teal
  "#9be6a4", // green
  "#cfb2f7", // purple
  "#a9d4f8", // blue
  "#f5737f", // red
  "#fde57a", // yellow
  "#fbb453" // orange
]

