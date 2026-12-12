import { getItemWatch } from "../helpers/watch"
import { describeWatchedPage, getWatchedPage, useWatchState } from "../helpers/watchUi"
import React, { useContext, useEffect, useRef, useState } from "react"
import { IFolder, IFolderItem } from "../helpers/types"
import { hlSearch, isCustomActionItem, isFolderItemNotUsed, findTabByURL, getGroupItems, openAllInNewTabs, openAsTabGroup } from "../helpers/utils"
import { Action, DispatchContext, IAppState, normalizeTag } from "../state"
import { DropdownMenu } from "./DropdownMenu"
import { BookmarkMenu, SelectionMenu } from "./BookmarkMenu"
import { IconEye, IconGlobe, IconMore, IconNewTab } from "./Icons"
import { Favicon } from "./Favicon"
import { showMessage, showMessageWithUndo } from "../helpers/actions"

export function FolderItem(props: {
  item: IFolderItem;
  folder: IFolder;
  inEdit: boolean
  appState: IAppState
  groupId?: number // id of the group (section) the row belongs to
  groupHover?: "middle" | "last" // the group of this row is hovered
  groupLast?: boolean // last row of a group (gets the bottom padding of the group block)
}) {
  const { dispatch } = useContext(DispatchContext)
  const [showMenu, setShowMenu] = useState<boolean>(false)

  function onRenameItem() {
    setShowMenu(false)
    setEditing(true)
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

  function onOpenGroupAsTabGroup(inNewWindow = false) {
    setShowMenu(false)
    openAsTabGroup(getGroupItems(props.folder, props.item.id), props.item.title, props.folder.color, inNewWindow)
  }

  function onUngroup() {
    setShowMenu(false)
    dispatch({
      type: Action.UngroupSection,
      sectionId: props.item.id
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

  // middle click opens the bookmark in a background tab, like a link in the browser
  function onMiddleMouseDown(e: React.MouseEvent) {
    if (e.button === 1) {
      e.preventDefault() // no autoscroll
    }
  }

  function onMiddleClick(e: React.MouseEvent) {
    if (e.button !== 1 || props.item.isSection || !props.item.url || isCustomActionItem(props.item)) {
      return
    }
    e.preventDefault()
    e.stopPropagation()
    chrome.tabs.create({ url: props.item.url, active: false })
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

  // watched for changes: an eye (a globe for a domain watch), with a dot when the page changed since it was last seen
  const watchState = useWatchState()
  const itemWatch = getItemWatch(props.item, props.folder, props.appState.watchDomains)
  const watched = !!itemWatch
  const watchedPage = watched ? getWatchedPage(watchState, props.item.url) : undefined
  const multiSelected = props.appState.selectedItemIds.length > 1 && props.appState.selectedItemIds.includes(props.item.id)
  const folderItemOpened = !!findTabByURL(props.item.url, props.appState.tabs)
  const titleClassName = "folder-item__inner__title "
    + (folderItemOpened ? "opened " : "")
    + (props.appState.showNotUsed && isFolderItemNotUsed(props.item, props.appState.historyItems) ? "not-used " : "")

  return (
    <div className={
      "folder-item "
      + (showMenu ? "selected " : "")
      + (props.item.isSection ? "section " : "")
      + (props.appState.selectedItemIds.includes(props.item.id) ? "multi-selected " : "")
      + (props.appState.duplicateIds.includes(props.item.id) ? "duplicate " : "")
      + (props.groupHover ? "group-hovered group-hovered--" + props.groupHover + " " : "")
      + (props.groupLast ? "group-last " : "")
    } data-group-id={props.groupId}>
      {showMenu && !props.item.isSection && multiSelected ? (
        <SelectionMenu appState={props.appState} onClose={() => setShowMenu(false)}/>
      ) : null}
      {showMenu && !props.item.isSection && !multiSelected ? (
        <BookmarkMenu item={props.item}
                      folder={props.folder}
                      appState={props.appState}
                      onClose={() => setShowMenu(false)}/>
      ) : null}

      {showMenu && props.item.isSection ? (
        <DropdownMenu onClose={() => setShowMenu(false)} className={"dropdown-menu--folder-section"}>
          <button className="dropdown-menu__button" onClick={() => onToggleGroupCollapsed()}>{props.item.collapsed ? "Expand" : "Collapse"}</button>
          <div className="dropdown-menu__caption">Open</div>
          <button className="dropdown-menu__button dropdown-menu__button--sub" onClick={() => onOpenGroupAsTabGroup()}>in group</button>
          <button className="dropdown-menu__button dropdown-menu__button--sub" onClick={() => onOpenGroupAsTabGroup(true)}>in group in new window</button>
          <button className="dropdown-menu__button dropdown-menu__button--sub" onClick={onOpenGroup}>ungrouped</button>
          <button className="dropdown-menu__button" onClick={onRenameItem}>Rename</button>
          <button className="dropdown-menu__button" onClick={onUngroup}>Ungroup (keep bookmarks)</button>
          <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={onDeleteGroupWithItems}>Delete group</button>
        </DropdownMenu>
      ) : null}

      {/* bookmarks have no "⋯" button (their menu opens with a right click), a spacer keeps them aligned */}
      {props.item.isSection
        ? <button className="folder-item__menu"
                  title="Group menu"
                  onClick={() => setShowMenu(!showMenu)}><IconMore size={20}/>
        </button>
        : <span className="folder-item__menu-spacer"/>}
      <div className="folder-item__inner draggable-item"
           data-id={props.item.id}
           title={props.appState.showUrlTooltips && !props.item.isSection ? `${props.item.title}\n${props.item.url}` : undefined}
           onMouseDown={onMiddleMouseDown}
           onAuxClick={onMiddleClick}
           onContextMenu={onContextMenu}>
        {props.item.isSection ? null : <Favicon src={props.item.favIconUrl}/>}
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
          props.item.isSection && !props.inEdit
            ? <button className="folder-item__open-group stop-dad-propagation"
                      title="Open as group"
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpenGroupAsTabGroup()
                      }}><IconNewTab size={18}/></button>
            : null
        }
        {
          !props.inEdit && props.item.tags && props.item.tags.length > 0
            ? <span className="folder-item__tags">
              {props.item.tags.map(tag => <span key={tag}
                                                className={`folder-item__tag stop-dad-propagation ${props.appState.tagFilter === tag ? "active" : ""}`}
                                                title={`Show only bookmarks tagged "${tag}"`}
                                                onClick={(e) => onTagClick(e, tag)}>{tag}</span>)}
            </span>
            : null
        }
        {
          watched
            ? <span className={"folder-item__watch" + (watchedPage?.changedAt ? " folder-item__watch--changed" : "")
              + (watchedPage?.error && !watchedPage.changedAt ? " folder-item__watch--error" : "")}
                    title={describeWatchedPage(watchedPage, !props.item.watch, itemWatch?.selector, itemWatch?.domain)}>
              {itemWatch?.domain ? <IconGlobe size={15}/> : <IconEye size={15}/>}
            </span>
            : null
        }
        {
          folderItemOpened ? <button className="btn__close-tab stop-dad-propagation"
                                     title="Close tab"
                                     onClick={onCloseTab}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M1 1l8 8M9 1L1 9"/>
            </svg>
          </button> : null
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
