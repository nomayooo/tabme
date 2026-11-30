import React, { useContext, useLayoutEffect, useRef, useState } from "react"
import { IFolder } from "../helpers/types"
import { createNewSection, DEFAULT_FOLDER_COLOR, EMPTY_FOLDER_COLOR, filterItemsBySearch, openAllInNewTabs, openAsTabGroup } from "../helpers/utils"
import { Action, canShowArchived, DispatchContext, IAppState, isFilteringActive } from "../state"
import { DropdownMenu } from "./DropdownMenu"
import { showMessageWithUndo } from "../helpers/actions"
import { FolderItem } from "./FolderItem"

export function Folder(props: {
  appState: IAppState;
  folder: IFolder;
}) {
  const { dispatch } = useContext(DispatchContext)
  const [showMenu, setShowMenu] = useState<boolean>(false)
  const [showSpaces, setShowSpaces] = useState<boolean>(false)

  function closeMenu() {
    setShowMenu(false)
    setShowSpaces(false)
  }

  function onDelete() {
    const archivedItemsCount = props.folder.items.filter(item => item.archived).length
    if (archivedItemsCount > 0) {
      const itemsText = archivedItemsCount > 1 ? "items" : "item"
      const res = confirm(`Folder contains ${archivedItemsCount} hidden ${itemsText}. Do you still want to delete it?`)
      if (!res) {
        return
      }
    }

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

  function onArchiveOrRestore() {
    const newArchiveState = !props.folder.archived
    dispatch({
      type: Action.UpdateFolderArchived,
      folderId: props.folder.id,
      archived: newArchiveState
    })

    const message = `Folder has been ${newArchiveState ? "archived" : "restored"}`
    showMessageWithUndo(message, dispatch)
    closeMenu()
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

  function onColorChange(e: any) {
    dispatch({
      type: Action.UpdateFolderColor,
      folderId: props.folder.id,
      color: e.target.value
    })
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

  const filtering = isFilteringActive(props.appState)
  let folderItems = filterItemsBySearch(props.folder.items, props.appState.search)
    .filter(i => canShowArchived(props.appState) || !i.archived)
  if (props.appState.tagFilter) {
    folderItems = folderItems.filter(i => i.tags?.includes(props.appState.tagFilter!))
  }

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

  const folderIsEmptyDuringSearch = filtering && folderItems.length === 0
  const collapsed = !!props.folder.collapsed && !filtering
  const bookmarksCount = props.folder.items.filter(i => !i.isSection && (canShowArchived(props.appState) || !i.archived)).length

  const folderClassName = `folder
  ${props.folder.twoColumn ? "two-column" : ""}
  ${folderIsEmptyDuringSearch ? "folder--empty" : ""}
  ${props.folder.archived ? "archived" : ""}
  ${collapsed ? "folder--collapsed" : ""}
  `
  const folderBackgroundColor = folderIsEmptyDuringSearch ? EMPTY_FOLDER_COLOR : props.folder.color || DEFAULT_FOLDER_COLOR
  const otherSpaces = props.appState.spaces.filter(s => s.id !== props.folder.spaceId)

  return (
    <div className={folderClassName} data-folder-id={props.folder.id}>
      <h2 style={{ backgroundColor: folderBackgroundColor }} className="draggable-folder" onContextMenu={e => {setShowMenu(!showMenu), e.preventDefault()}}>
        <span className="folder-title">
          <span className="folder-title__collapse"
                title={collapsed ? "Expand folder" : "Collapse folder"}
                onClick={onToggleCollapsed}>{collapsed ? "▸" : "▾"}</span>
          {
            props.appState.itemInEdit === props.folder.id
              ? <FolderTitleInput title={props.folder.title} onSave={onSaveTitle} onCancel={onStopEditingTitle}/>
              : <span className="folder-title__text" onClick={onEditTitle}>{props.folder.title}{props.folder.archived ? " [archived]" : ""}</span>
          }
          <span className="folder-title__button" onClick={() => setShowMenu(!showMenu)}>☰</span>
        </span>

        {showMenu ? (
          <DropdownMenu onClose={closeMenu} className={"dropdown-menu--folder"}>
            <input className="dropdown-menu__button"
                   type="color"
                   onChange={onColorChange}
                   value={props.folder.color || DEFAULT_FOLDER_COLOR}
            />
            <button className="dropdown-menu__button" onClick={onOpenAll}>Open All Tabs</button>
            <button className="dropdown-menu__button" onClick={onOpenAsTabGroup}>Open as Tab Group</button>
            <button className="dropdown-menu__button" onClick={() => onToggleCollapsed()}>{props.folder.collapsed ? "Expand" : "Collapse"}</button>
            <button className="dropdown-menu__button" onClick={onEditTitle}>Rename</button>
            <button className="dropdown-menu__button" onClick={onAddSection}>Add Group</button>
            <button className="dropdown-menu__button" onClick={onDuplicate}>Duplicate</button>
            {
              otherSpaces.length > 0
                ? <button className="dropdown-menu__button" onClick={() => setShowSpaces(!showSpaces)}>Move to Space {showSpaces ? "▴" : "▾"}</button>
                : null
            }
            {
              showSpaces
                ? otherSpaces.map(s => <button key={s.id}
                                               className="dropdown-menu__button dropdown-menu__button--sub"
                                               onClick={() => onMoveToSpace(s.id)}>→ {s.title}</button>)
                : null
            }
            <button className="dropdown-menu__button" onClick={onArchiveOrRestore}>{props.folder.archived ? "Restore" : "Archive"}</button>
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

      <div className="folder-items-box" data-folder-id={props.folder.id}>
        {
          collapsed ? null : folderItems.map(
            (item) => (
              <FolderItem
                key={item.id}
                item={item}
                appState={props.appState}
                folder={props.folder}
                inEdit={item.id === props.appState.itemInEdit}
              />
            )
          )}
      </div>
    </div>
  )
}

function FolderTitleInput(props: {
  title: string
  onSave: (title: string) => void
  onCancel: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(props.title)
  const finished = useRef(false)

  useLayoutEffect(() => {
    // focus and select the whole title right after rendering, so typing replaces it.
    // Focusing is repeated after the current event is handled, in case the event
    // that opened the editor (e.g. click in the folder menu) moves the focus.
    const focus = () => {
      if (inputRef.current && document.activeElement !== inputRef.current) {
        inputRef.current.focus()
        inputRef.current.select()
      }
    }
    focus()
    const timeout = window.setTimeout(focus, 0)
    return () => window.clearTimeout(timeout)
  }, [])

  function save() {
    if (!finished.current) {
      finished.current = true
      props.onSave(value)
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    e.stopPropagation()
    if (e.key === "Enter") {
      e.preventDefault()
      save()
    } else if (e.key === "Escape") {
      e.preventDefault()
      finished.current = true
      props.onCancel()
    }
  }

  return <input ref={inputRef}
                className="folder-title__input"
                value={value}
                placeholder="Folder name"
                onChange={e => setValue(e.target.value)}
                onKeyDown={onKeyDown}
                onBlur={save}
                onMouseDown={e => e.stopPropagation()}
                onClick={e => e.stopPropagation()}/>
}
