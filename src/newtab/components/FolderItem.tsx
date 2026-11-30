import React, { useContext, useEffect, useRef, useState } from "react"
import { IFolder, IFolderItem } from "../helpers/types"
import { hlSearch, isFolderItemNotUsed, findTabByURL, getGroupItems, openAllInNewTabs, openAsTabGroup } from "../helpers/utils"
import { Action, DispatchContext, IAppState, normalizeTag } from "../state"
import { DropdownMenu } from "./DropdownMenu"
import { showMessage, showMessageWithUndo } from "../helpers/actions"

export function FolderItem(props: {
  item: IFolderItem;
  folder: IFolder;
  inEdit: boolean
  appState: IAppState
}) {
  const { dispatch } = useContext(DispatchContext)
  const [showMenu, setShowMenu] = useState<boolean>(false)

  function onRenameItem() {
    setShowMenu(false)
    setEditing(true)
  }

  function onOpenNewTab() {
    chrome.tabs.create({ url: props.item.url })
    setShowMenu(false)
  }

  function setEditing(val: boolean) {
    dispatch({
      type: Action.UpdateAppState,
      newState: { itemInEdit: val ? props.item.id : undefined }
    })
  }

  function trySaveTitle(newTitle: string) {
    if (props.item.title !== newTitle) {
      dispatch({
        type: Action.UpdateFolderItem,
        folderId: props.folder.id,
        itemId: props.item.id,
        newTitle
      })
      showMessageWithUndo("Item has been renamed", dispatch)
    }
  }

  function onDeleteItem() {
    dispatch({
      type: Action.DeleteFolderItem,
      itemId: props.item.id
    })
    showMessageWithUndo("Link has been deleted", dispatch)
  }

  function onCopyUrl() {
    navigator.clipboard.writeText(props.item.url)
    setShowMenu(false)
    showMessage("URL has been copied", dispatch)
  }

  function onEditUrl() {
    const newUrl = prompt("Edit URL", props.item.url)

    if (newUrl) {
      dispatch({
        type: Action.UpdateFolderItem,
        folderId: props.folder.id,
        itemId: props.item.id,
        url: newUrl
      })
      showMessageWithUndo("URL has been updated", dispatch)
    }
  }

  function onArchive() {
    dispatch({
      type: Action.UpdateFolderItem,
      folderId: props.folder.id,
      itemId: props.item.id,
      archived: true
    })
    showMessageWithUndo("Item has been archived", dispatch)
  }

  function onRestore() {
    dispatch({
      type: Action.UpdateFolderItem,
      folderId: props.folder.id,
      itemId: props.item.id,
      archived: false
    })
    showMessage("Item has been restored", dispatch)
  }

  function onEditTags() {
    setShowMenu(false)
    const current = (props.item.tags ?? []).join(", ")
    const res = prompt("Tags separated by commas, e.g.: work, reading", current)
    if (res === null) {
      return
    }
    const tags = Array.from(new Set(res.split(",").map(normalizeTag).filter(t => t !== "")))
    dispatch({
      type: Action.UpdateFolderItem,
      folderId: props.folder.id,
      itemId: props.item.id,
      tags
    })
    showMessageWithUndo(tags.length > 0 ? "Tags have been updated" : "Tags have been removed", dispatch)
  }

  function onTagClick(e: React.MouseEvent, tag: string) {
    e.stopPropagation()
    dispatch({ type: Action.UpdateAppState, newState: { tagFilter: tag } })
  }

  // ---- groups (sections) ----

  function onToggleGroupCollapsed(e?: React.MouseEvent) {
    e?.stopPropagation()
    setShowMenu(false)
    dispatch({
      type: Action.UpdateFolderItem,
      folderId: props.folder.id,
      itemId: props.item.id,
      collapsed: !props.item.collapsed
    })
  }

  function onOpenGroup() {
    setShowMenu(false)
    openAllInNewTabs(getGroupItems(props.folder, props.item.id))
  }

  function onOpenGroupAsTabGroup() {
    setShowMenu(false)
    openAsTabGroup(getGroupItems(props.folder, props.item.id), props.item.title, props.folder.color)
  }

  function onUngroup() {
    setShowMenu(false)
    dispatch({
      type: Action.DeleteFolderItem,
      itemId: props.item.id
    })
    showMessageWithUndo("Group has been removed, bookmarks were kept", dispatch)
  }

  function onDeleteGroupWithItems() {
    setShowMenu(false)
    const items = getGroupItems(props.folder, props.item.id)
    if (items.length > 0 && !confirm(`Delete the group '${props.item.title}' with ${items.length} bookmark(s)?`)) {
      return
    }
    dispatch({
      type: Action.DeleteFolderItems,
      itemIds: [props.item.id, ...items.map(i => i.id)]
    })
    showMessageWithUndo("Group has been deleted", dispatch)
  }

  function onContextMenu(e: React.MouseEvent) {
    setShowMenu(true)
    e.preventDefault()
  }

  function onCloseTab() {
    const tab = findTabByURL(props.item.url, props.appState.tabs)
    if (tab?.id) {
      dispatch({
        type: Action.CloseTab,
        tabId: tab.id
      })
    }
  }

  const folderItemOpened = !!findTabByURL(props.item.url, props.appState.tabs)
  const titleClassName = "folder-item__inner__title "
    + (folderItemOpened ? "opened " : "")
    + (props.appState.showNotUsed && isFolderItemNotUsed(props.item, props.appState.historyItems) ? "not-used " : "")

  return (
    <div className={
      "folder-item "
      + (showMenu ? "selected " : "")
      + (props.item.archived ? "archived " : "")
      + (props.item.isSection ? "section " : "")
    }>
      {showMenu && !props.item.isSection ? (
        <DropdownMenu onClose={() => setShowMenu(false)} className={"dropdown-menu--folder-item"}>
          <button className="dropdown-menu__button" onClick={onOpenNewTab}>Open in New Tab</button>
          <button className="dropdown-menu__button" onClick={onRenameItem}>Rename</button>
          <button className="dropdown-menu__button" onClick={onCopyUrl}>Copy url</button>
          <button className="dropdown-menu__button" onClick={onEditUrl}>Edit url</button>
          <button className="dropdown-menu__button" onClick={onEditTags}>Edit tags</button>
          {
            props.item.archived
              ? <button className="dropdown-menu__button" onClick={onRestore}>Restore</button>
              : <button className="dropdown-menu__button" onClick={onArchive}>Archive</button>
          }
          <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={onDeleteItem}>Delete</button>
        </DropdownMenu>
      ) : null}

      {showMenu && props.item.isSection ? (
        <DropdownMenu onClose={() => setShowMenu(false)} className={"dropdown-menu--folder-section"}>
          <button className="dropdown-menu__button" onClick={() => onToggleGroupCollapsed()}>{props.item.collapsed ? "Expand" : "Collapse"}</button>
          <button className="dropdown-menu__button" onClick={onOpenGroup}>Open All Tabs</button>
          <button className="dropdown-menu__button" onClick={onOpenGroupAsTabGroup}>Open as Tab Group</button>
          <button className="dropdown-menu__button" onClick={onRenameItem}>Rename</button>
          <button className="dropdown-menu__button" onClick={onUngroup}>Ungroup (keep bookmarks)</button>
          <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={onDeleteGroupWithItems}>Delete group</button>
        </DropdownMenu>
      ) : null}

      <button className="folder-item__menu"
              onClick={() => setShowMenu(!showMenu)}>⋯
      </button>
      <div className="folder-item__inner draggable-item"
           data-id={props.item.id}
           title={props.item.url}
           onContextMenu={onContextMenu}>
        <img src={props.item.favIconUrl} alt=""/>
        {
          props.item.isSection
            ? <span className="folder-item__group-toggle stop-dad-propagation"
                    title={props.item.collapsed ? "Expand group" : "Collapse group"}
                    onClick={onToggleGroupCollapsed}>{props.item.collapsed ? "▸" : "▾"}</span>
            : null
        }
        <EditableTitle className={titleClassName}
                       inEdit={props.inEdit}
                       setEditing={setEditing}
                       initTitle={props.item.title}
                       search={props.appState.search}
                       saveTitle={trySaveTitle}
        />
        {
          !props.inEdit && props.item.tags && props.item.tags.length > 0
            ? <span className="folder-item__tags">
              {props.item.tags.map(tag => <span key={tag}
                                                className={`folder-item__tag stop-dad-propagation ${props.appState.tagFilter === tag ? "active" : ""}`}
                                                title={`Show only bookmarks tagged #${tag}`}
                                                onClick={(e) => onTagClick(e, tag)}>#{tag}</span>)}
            </span>
            : null
        }
        {
          folderItemOpened ? <button className="btn__close-tab stop-dad-propagation"
                                     title="Close the Tab"
                                     onClick={onCloseTab}
          ><span>✕</span></button> : null
        }
      </div>
    </div>
  )
}

function EditableTitle(p: {
  className: string,
  inEdit: boolean,
  setEditing: (value: boolean) => void,
  initTitle: string,
  search: string
  saveTitle: (val: string) => void,
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [title, setTitle] = useState(p.initTitle)

  useEffect(() => {
    // to support UNDO operation
    setTitle(p.initTitle)
  }, [p.initTitle])

  useEffect(() => {
    if (p.inEdit && textareaRef.current) {
      textareaRef.current.style.height = "0px" // Reset height to recalculate
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight + 2}px`
    }
  }, [p.inEdit, title])

  useEffect(() => {
    // select the whole title when editing starts, so typing replaces it
    if (p.inEdit && textareaRef.current) {
      textareaRef.current.select()
    }
  }, [p.inEdit])

  function handleTitleChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
    setTitle(event.target.value)
  }

  function trySaveChange() {
    p.setEditing(false)
    p.saveTitle(title)
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const isCmdEnter = event.metaKey && event.key === "Enter"
    const isCtrlEnter = event.ctrlKey && event.key === "Enter"
    const isEnter = event.key === "Enter" && !event.shiftKey
    const isEscape = event.key === "Escape"

    if (isEscape) {
      p.setEditing(false)
      setTitle(p.initTitle)
    } else if (isEnter || isCmdEnter || isCtrlEnter) {
      event.preventDefault() // Prevent the default action to avoid inserting a newline
      trySaveChange()
    }
  }

  return <>
    {
      p.inEdit ?
        <textarea
          className="editable-title__txt"
          ref={textareaRef}
          onKeyDown={handleKeyDown}
          onChange={handleTitleChange}
          onBlur={trySaveChange}
          value={title}
          autoFocus
        />
        :
        <div className={p.className} dangerouslySetInnerHTML={hlSearch(title, p.search)}/>
    }
  </>
}
