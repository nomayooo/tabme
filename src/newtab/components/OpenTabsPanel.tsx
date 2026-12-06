import React, { useEffect, useRef, useState } from "react"
import { IFavorite, IFolder, IFolderItem, ISection } from "../helpers/types"
import { bindDADItemEffect } from "../helpers/dragAndDropItem"
import { convertTabToItem, createNewSection, genUniqId, getCurrentData, getFolderGradient, normalizeUrlForComparison } from "../helpers/utils"
import { isTabmeTab } from "../helpers/isTabmeTab"
import { getDuplicatedTabs, getGroupId, TAB_GROUP_COLORS, TAB_GROUP_TINTS, TabGroupInfo } from "../helpers/tabs"
import { DropdownMenu } from "./DropdownMenu"
import { Favicon } from "./Favicon"
import { InlineInput } from "./InlineInput"
import { getSectionBackground } from "./SectionHeader"
import { setExternalDragData } from "../helpers/externalDrag"
import { IconBroom, IconCheck, IconClose, IconPlus, IconSearch, IconShelve, IconSpeaker } from "./Icons"
import Tab = chrome.tabs.Tab

/**
 * List of open tabs with favorites, used in the dashboard (panel at the edge of the board)
 * and in the browser side panel. Tabs, groups and whole windows can be dragged into folders
 * (in the dashboard) or onto the favorites strip.
 */

export const NEW_FOLDER_ID = -1
export const FAVORITES_DROP_ZONE_ID = -2
// drag and drop uses numeric ids, so groups and windows get ids in their own ranges
const GROUP_ID_OFFSET = 1e10
const WINDOW_ID_OFFSET = 1e11

export type SaveTabsRequest = {
  items: IFolderItem[]
  folderId: number // NEW_FOLDER_ID creates a new folder
  insertBeforeItemId?: number
  newFolderTitle?: string
  scrollIntoView?: boolean
}

type MenuState =
  | { kind: "tab", tabId: number, x: number, y: number }
  | { kind: "group", groupId: number, x: number, y: number }
  | { kind: "favorite", favoriteId: number, x: number, y: number }
  | { kind: "stash", windowId: number, x: number, y: number }

export function OpenTabsPanel(props: {
  tabs: Tab[]
  tabGroups: TabGroupInfo[]
  currentWindowId: number | undefined
  folders: IFolder[] // folders of the current space, for "Save to"
  sections?: (ISection | null)[] // sections of the dashboard of the current space (by Grid row), for "Save to"
  savedUrls: Set<string> // normalized URLs of all saved bookmarks
  favorites: IFavorite[]
  hideFavoritesHint: boolean
  hidePinnedTabs: boolean
  showUrlTooltips: boolean
  search: string
  onSearchChange: (value: string) => void
  headerButtons?: React.ReactNode
  onSaveTabs: (request: SaveTabsRequest) => void
  onFavoritesChange: (favorites: IFavorite[]) => void
  onHideFavoritesHint: () => void
  onMessage: (text: string) => void
  // the browser's side panel: tabs are dragged with the browser's drag and drop, so they can be dropped on a dashboard
  nativeDrag?: boolean
}) {
  const [mouseDownEvent, setMouseDownEvent] = useState<React.MouseEvent | undefined>(undefined)
  const [selectedTabIds, setSelectedTabIds] = useState<number[]>([])
  const [menu, setMenu] = useState<MenuState | undefined>(undefined)
  const [showSaveTo, setShowSaveTo] = useState(false)
  const [renamingGroupId, setRenamingGroupId] = useState<number | undefined>(undefined)
  const [closeStashedTabs, setCloseStashedTabs] = useState(true)
  const [duplicatesCount, setDuplicatesCount] = useState(0)
  const [draggedFavoriteId, setDraggedFavoriteId] = useState<number | undefined>(undefined)
  const nativeDraggedId = useRef<number | undefined>(undefined) // tab, group or window dragged in the side panel

  useEffect(() => {
    getDuplicatedTabs(list => setDuplicatesCount(list.length))
  }, [props.tabs])

  // ---- data ----

  const searchLC = props.search.trim().toLowerCase()
  const visibleTabs = props.tabs
    .filter(t => searchLC === "" || (t.title ?? "").toLowerCase().includes(searchLC) || (t.url ?? "").toLowerCase().includes(searchLC))
  const windowIds = Array.from(new Set(props.tabs.map(t => t.windowId))).sort((a, b) => a - b)
  const groupsById = new Map(props.tabGroups.map(g => [g.id, g]))
  const isSaved = (tab: Tab) => !!tab.url && props.savedUrls.has(normalizeUrlForComparison(tab.url))
  const tabsOfWindow = (windowId: number) => props.tabs.filter(t => t.windowId === windowId).sort((a, b) => a.index - b.index)
  // tabs saved by dragging a window or stashing it: pinned tabs and Tabme tabs are left out
  const stashableTabs = (windowId: number) => tabsOfWindow(windowId)
    .filter(t => !t.pinned && !isTabmeTab(t) && t.url && !t.url.startsWith("chrome://newtab"))

  function tabsToItems(tabs: Tab[], keepGroups: boolean): IFolderItem[] {
    if (!keepGroups) {
      return tabs.map(convertTabToItem)
    }
    // tabs from Chrome tab groups become groups of bookmarks
    const items: IFolderItem[] = tabs.filter(t => getGroupId(t) === -1).map(convertTabToItem)
    Array.from(new Set(tabs.map(getGroupId).filter(id => id !== -1))).forEach(groupId => {
      items.push(createNewSection(groupsById.get(groupId)?.title || "Tab group"))
      items.push(...tabs.filter(t => getGroupId(t) === groupId).map(convertTabToItem))
    })
    return items
  }

  // what is dragged: a tab (or all selected tabs), a whole tab group or a whole window
  function resolveDragged(targetId: number): { tabs: Tab[], items: IFolderItem[], title?: string } {
    if (targetId >= WINDOW_ID_OFFSET) {
      const tabs = stashableTabs(targetId - WINDOW_ID_OFFSET)
      return { tabs, items: tabsToItems(tabs, true) }
    }
    if (targetId >= GROUP_ID_OFFSET) {
      const group = groupsById.get(targetId - GROUP_ID_OFFSET)
      const tabs = props.tabs.filter(t => getGroupId(t) === targetId - GROUP_ID_OFFSET).sort((a, b) => a.index - b.index)
      const title = group?.title || "Tab group"
      return { tabs, items: [createNewSection(title), ...tabs.map(convertTabToItem)], title }
    }
    const tab = props.tabs.find(t => t.id === targetId)
    if (!tab) {
      return { tabs: [], items: [] }
    }
    const tabs = selectedTabIds.includes(targetId) && selectedTabIds.length > 1
      ? props.tabs.filter(t => selectedTabIds.includes(t.id!)).sort((a, b) => a.windowId - b.windowId || a.index - b.index)
      : [tab]
    return { tabs, items: tabs.map(convertTabToItem) }
  }

  // ---- drag and drop ----

  useEffect(() => {
    if (!mouseDownEvent) {
      return
    }
    const onDrop = (folderId: number, insertBeforeItemId: number | undefined, targetId: number) => {
      const dragged = resolveDragged(targetId)
      if (folderId === FAVORITES_DROP_ZONE_ID) {
        addFavorites(dragged.tabs)
      } else if (dragged.items.length > 0) {
        props.onSaveTabs({ items: dragged.items, folderId, insertBeforeItemId, newFolderTitle: dragged.title })
        props.onMessage(dragged.tabs.length > 1 ? `${dragged.tabs.length} tabs have been saved` : "Tab has been saved")
      }
      setSelectedTabIds([])
      setMouseDownEvent(undefined)
    }
    const onClick = (targetId: number) => {
      setMouseDownEvent(undefined)
      onItemClick(targetId, mouseDownEvent.shiftKey)
    }
    return bindDADItemEffect(mouseDownEvent, {
      isFolderItem: false,
      onDrop,
      onCancel: () => setMouseDownEvent(undefined),
      onClick,
      onDragStarted: () => true
    })
  }, [mouseDownEvent])

  // a click on a tab activates it, on a group collapses or expands it, on a window focuses it
  function onItemClick(targetId: number, shiftKey: boolean) {
    if (targetId >= WINDOW_ID_OFFSET) {
      chrome.windows.update(targetId - WINDOW_ID_OFFSET, { focused: true })
    } else if (targetId >= GROUP_ID_OFFSET) {
      const group = groupsById.get(targetId - GROUP_ID_OFFSET)
      if (group) {
        (chrome as any).tabGroups?.update(group.id, { collapsed: !group.collapsed })
      }
    } else if (shiftKey) {
      setSelectedTabIds(ids => ids.includes(targetId) ? ids.filter(id => id !== targetId) : [...ids, targetId])
    } else {
      setSelectedTabIds([])
      const tab = props.tabs.find(t => t.id === targetId)
      if (tab) {
        activateTab(tab)
      }
    }
  }

  const isListControl = (target: HTMLElement) => !!target.closest("button, input, .otp-favorites, .dropdown-menu, .otp-popover")

  function onListMouseDown(e: React.MouseEvent) {
    if (e.button !== 0 || isListControl(e.target as HTMLElement) || props.nativeDrag) {
      return
    }
    setMouseDownEvent(e)
  }

  // ---- the browser's drag and drop (side panel) ----

  function onListClick(e: React.MouseEvent) {
    const target = e.target as HTMLElement
    const el = target.closest(".draggable-item[data-id]") as HTMLElement | null
    if (!props.nativeDrag || isListControl(target) || !el) {
      return
    }
    onItemClick(parseInt(el.dataset.id!, 10), e.shiftKey)
  }

  function onListDragStart(e: React.DragEvent) {
    const target = e.target as HTMLElement
    const el = target.closest?.(".draggable-item[data-id]") as HTMLElement | null
    if (!props.nativeDrag || !el || target.closest(".otp-favorites")) {
      return
    }
    const targetId = parseInt(el.dataset.id!, 10)
    const dragged = resolveDragged(targetId)
    if (dragged.items.length === 0) {
      e.preventDefault()
      return
    }
    nativeDraggedId.current = targetId
    setExternalDragData(e.dataTransfer, { items: dragged.items, title: dragged.title, tabsCount: dragged.tabs.length })
  }

  function onListDragEnd() {
    nativeDraggedId.current = undefined
  }

  // ---- actions ----

  function activateTab(tab: Tab) {
    if (tab.id) {
      chrome.tabs.update(tab.id, { active: true })
      chrome.windows.update(tab.windowId, { focused: true })
    }
  }

  function closeMenu() {
    setMenu(undefined)
    setShowSaveTo(false)
  }

  function openMenu(e: React.MouseEvent, state: MenuState) {
    e.preventDefault()
    e.stopPropagation()
    setShowSaveTo(false)
    setMenu({ ...state, x: Math.min(e.clientX, window.innerWidth - 250), y: Math.min(e.clientY, window.innerHeight - 320) })
  }

  function addFavorites(tabs: { url?: string, title?: string, favIconUrl?: string }[]) {
    const list = [...props.favorites]
    tabs.forEach(t => {
      if (t.url && !list.some(f => f.url === t.url)) {
        list.push({ id: genUniqId(), url: t.url, title: t.title || t.url, favIconUrl: t.favIconUrl || "" })
      }
    })
    if (list.length !== props.favorites.length) {
      props.onFavoritesChange(list)
      props.onMessage("Added to favorites")
    }
  }

  function removeFavorite(url: string) {
    props.onFavoritesChange(props.favorites.filter(f => f.url !== url))
  }

  function saveTo(items: IFolderItem[], folderId: number, title?: string) {
    props.onSaveTabs({ items, folderId, newFolderTitle: title, scrollIntoView: true })
    const folder = props.folders.find(f => f.id === folderId)
    props.onMessage(folder ? `Saved to "${folder.title}"` : "Saved to a new folder")
    closeMenu()
  }

  function onStash(windowId: number) {
    const tabs = stashableTabs(windowId)
    if (tabs.length === 0) {
      props.onMessage("There are no tabs to stash")
      closeMenu()
      return
    }
    props.onSaveTabs({ items: tabsToItems(tabs, true), folderId: NEW_FOLDER_ID, newFolderTitle: `Saved ${getCurrentData()}`, scrollIntoView: true })
    if (closeStashedTabs) {
      const tabIds = tabs.map(t => t.id!)
      const remaining = tabsOfWindow(windowId).filter(t => !tabIds.includes(t.id!))
      if (remaining.length === 0) {
        chrome.tabs.create({ windowId }) // keep the window open
      }
      chrome.tabs.remove(tabIds)
    }
    props.onMessage(`${tabs.length} tab(s) stashed`)
    closeMenu()
  }

  function onDedup() {
    getDuplicatedTabs(list => {
      list.forEach(t => t.id && chrome.tabs.remove(t.id))
      props.onMessage(list.length > 0 ? `${list.length} duplicate tab(s) closed` : "There are no duplicate tabs")
    })
  }

  // ---- favorites strip ----

  const acceptsFavoriteDrop = () => draggedFavoriteId !== undefined || nativeDraggedId.current !== undefined

  function onFavoriteDrop(e: React.DragEvent, beforeId: number) {
    e.preventDefault()
    if (nativeDraggedId.current !== undefined) { // a tab dragged in the side panel
      addFavorites(resolveDragged(nativeDraggedId.current).tabs)
      nativeDraggedId.current = undefined
      return
    }
    if (draggedFavoriteId === undefined || draggedFavoriteId === beforeId) {
      return
    }
    const moved = props.favorites.find(f => f.id === draggedFavoriteId)!
    const list = props.favorites.filter(f => f.id !== draggedFavoriteId)
    const index = beforeId === -1 ? list.length : list.findIndex(f => f.id === beforeId)
    list.splice(index, 0, moved)
    props.onFavoritesChange(list)
    setDraggedFavoriteId(undefined)
  }

  function onFavoriteClick(e: React.MouseEvent, favorite: IFavorite) {
    const opened = props.tabs.find(t => t.url === favorite.url)
    if (e.metaKey || e.ctrlKey) {
      chrome.tabs.create({ url: favorite.url, active: false })
    } else if (opened) {
      activateTab(opened)
    } else {
      chrome.tabs.create({ url: favorite.url })
    }
  }

  const favoritesStrip = props.favorites.length > 0
    ? <div className="otp-favorites" data-drop-zone="favorites" data-folder-id={FAVORITES_DROP_ZONE_ID}
           onDragOver={e => acceptsFavoriteDrop() && e.preventDefault()}
           onDrop={e => onFavoriteDrop(e, -1)}>
      {props.favorites.map(f => (
        <div key={f.id}
             className={"otp-fav" + (draggedFavoriteId === f.id ? " otp-fav--dragged" : "")}
             title={props.showUrlTooltips ? `${f.title}\n${f.url}` : f.title}
             draggable
             onDragStart={(e) => {
               // a favorite can also be dropped on a dashboard's folder
               setExternalDragData(e.dataTransfer, { items: [{ id: genUniqId(), title: f.title, url: f.url, favIconUrl: f.favIconUrl }], tabsCount: 1 })
               setDraggedFavoriteId(f.id)
             }}
             onDragEnd={() => setDraggedFavoriteId(undefined)}
             onDragOver={e => e.preventDefault()}
             onDrop={e => {
               e.stopPropagation()
               onFavoriteDrop(e, f.id)
             }}
             onClick={e => onFavoriteClick(e, f)}
             onMouseDown={e => e.button === 1 && e.preventDefault()}
             onAuxClick={e => {
               // middle click opens the favorite in a background tab
               if (e.button === 1) {
                 e.preventDefault()
                 chrome.tabs.create({ url: f.url, active: false })
               }
             }}
             onContextMenu={e => openMenu(e, { kind: "favorite", favoriteId: f.id, x: 0, y: 0 })}>
          <Favicon src={f.favIconUrl}/>
          <span className="otp-fav__title">{f.title}</span>
        </div>
      ))}
    </div>
    : !props.hideFavoritesHint
      ? <div className="otp-favorites otp-favorites--empty" data-drop-zone="favorites" data-folder-id={FAVORITES_DROP_ZONE_ID}
             onDragOver={e => acceptsFavoriteDrop() && e.preventDefault()}
             onDrop={e => onFavoriteDrop(e, -1)}>
        <div className="otp-favorites__hint">
          <b>Drag to add Favorites</b>
          <span>Favorites keep your most used sites and apps close</span>
        </div>
        <button className="otp-icon-btn" title="Hide suggestion" onClick={props.onHideFavoritesHint}><IconClose size={16}/></button>
      </div>
      : null

  // ---- rendering of tabs ----

  function renderTab(tab: Tab) {
    const active = tab.active && tab.windowId === props.currentWindowId
    const saved = isSaved(tab)
    return <div key={tab.id}
                draggable={props.nativeDrag}
                className={"sp-tab draggable-item"
                + (active ? " sp-tab--active" : "")
                + (selectedTabIds.includes(tab.id!) ? " sp-tab--selected" : "")
}
                data-id={tab.id}
                title={props.showUrlTooltips ? `${tab.title}\n${tab.url}` : undefined}
                onContextMenu={e => openMenu(e, { kind: "tab", tabId: tab.id!, x: 0, y: 0 })}>
      <Favicon src={tab.favIconUrl}/>
      <span className="sp-tab__title">{tab.title || tab.url}</span>
      {tab.audible ? <span className="sp-tab__status" title="Audio playing"><IconSpeaker size={16}/></span> : null}
      <button className={"sp-tab__close" + (saved ? " sp-tab__close--saved" : "")}
              title={saved ? "Close tab (already saved in Tabme)" : "Close tab"}
              onClick={e => {
                e.stopPropagation()
                chrome.tabs.remove(tab.id!)
              }}>
        {saved ? <span className="sp-tab__saved"><IconCheck size={17}/></span> : null}
        <span className="sp-tab__x"><IconClose size={17}/></span>
      </button>
    </div>
  }

  // a Chrome tab group is a card tinted with the group's color, like the store version (1.61)
  function renderGroupHeader(group: TabGroupInfo, groupTabs: Tab[]) {
    return <div key={"g" + group.id}
                className="otp-group draggable-item"
                draggable={props.nativeDrag && renamingGroupId !== group.id}
                data-id={GROUP_ID_OFFSET + group.id}
                onContextMenu={e => openMenu(e, { kind: "group", groupId: group.id, x: 0, y: 0 })}>
      <svg className={"otp-group__arrow" + (group.collapsed ? "" : " otp-group__arrow--open")} viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">
        <path d="M504-480 320-664l56-56 240 240-240 240-56-56z"/>
      </svg>
      {renamingGroupId === group.id
        ? <InlineInput className="otp-group__input"
                       initValue={group.title}
                       placeholder="Group name"
                       onSave={(title) => {
                         setRenamingGroupId(undefined);
                         (chrome as any).tabGroups?.update(group.id, { title: title.trim() })
                       }}
                       onCancel={() => setRenamingGroupId(undefined)}/>
        : <span className="otp-group__title" onDoubleClick={() => setRenamingGroupId(group.id)}>{group.title || "Unnamed group"}</span>}
      <button className="otp-group__btn otp-group__btn--menu" title="Group actions"
              onClick={e => openMenu(e, { kind: "group", groupId: group.id, x: 0, y: 0 })}>⋯</button>
      <button className="otp-group__btn otp-group__btn--close" title="Close group"
              onClick={e => {
                e.stopPropagation()
                chrome.tabs.remove(groupTabs.map(t => t.id!))
              }}><IconClose size={17}/></button>
    </div>
  }

  function renderWindow(windowId: number, index: number) {
    const all = tabsOfWindow(windowId)
    const pinned = props.hidePinnedTabs ? [] : all.filter(t => t.pinned)
    const rows: React.ReactNode[] = []
    if (searchLC !== "") {
      visibleTabs.filter(t => t.windowId === windowId).sort((a, b) => a.index - b.index).forEach(t => rows.push(renderTab(t)))
    } else {
      // tabs of a group are rendered inside the group's card
      let groupBox: { group: TabGroupInfo, rows: React.ReactNode[] } | undefined
      const closeGroupBox = () => {
        if (groupBox) {
          const { group } = groupBox
          rows.push(<div key={"gb" + group.id}
                         className={"otp-group-box" + (group.collapsed ? " otp-group-box--collapsed" : "")}
                         style={{ backgroundColor: TAB_GROUP_TINTS[group.color] ?? TAB_GROUP_TINTS.grey }}>
            {groupBox.rows}
          </div>)
          groupBox = undefined
        }
      }
      all.filter(t => !t.pinned).forEach(tab => {
        const groupId = getGroupId(tab)
        const group = groupId !== -1 ? groupsById.get(groupId) : undefined
        if (groupBox && groupBox.group.id !== groupId) {
          closeGroupBox()
        }
        if (group && !groupBox) {
          groupBox = { group, rows: [renderGroupHeader(group, all.filter(t => getGroupId(t) === groupId))] }
        }
        if (!group) {
          rows.push(renderTab(tab))
        } else if (!group.collapsed) {
          groupBox!.rows.push(renderTab(tab))
        }
      })
      closeGroupBox()
    }
    if (searchLC !== "" && rows.length === 0) {
      return null
    }
    const multipleWindows = windowIds.length > 1
    return <div key={windowId} className="otp-window">
      {multipleWindows
        ? <div className="otp-window__header draggable-item" data-id={WINDOW_ID_OFFSET + windowId} draggable={props.nativeDrag}>
          <span className="otp-window__title">Window {index + 1}</span>
          {windowId === props.currentWindowId ? <span className="sp-badge">active</span> : null}
          <span className="otp-window__spacer"/>
          <button className="otp-icon-btn" title="Stash open tabs in a new folder"
                  onClick={e => openMenu(e, { kind: "stash", windowId, x: 0, y: 0 })}><IconShelve size={18}/></button>
          <button className="otp-icon-btn" title="Close window with all tabs"
                  onClick={() => chrome.windows.remove(windowId)}><IconClose size={16}/></button>
        </div>
        : null}
      {pinned.length > 0 && searchLC === ""
        ? <div className="otp-pinned">
          {pinned.map(t => (
            <div key={t.id}
                 className={"otp-pinned__tab" + (t.active && t.windowId === props.currentWindowId ? " otp-pinned__tab--active" : "")}
                 title={props.showUrlTooltips ? `${t.title}\n${t.url}` : t.title}
                 onClick={() => activateTab(t)}
                 onContextMenu={e => openMenu(e, { kind: "tab", tabId: t.id!, x: 0, y: 0 })}>
              <Favicon src={t.favIconUrl}/>
            </div>
          ))}
        </div>
        : null}
      {rows}
    </div>
  }

  // ---- menus ----

  function renderSaveToList(items: () => IFolderItem[], newFolderTitle?: string) {
    return <>
      <button className="dropdown-menu__button dropdown-menu__button--with-arrow" onClick={() => setShowSaveTo(!showSaveTo)}>
        Save to <span>{showSaveTo ? "↓" : "→"}</span>
      </button>
      {showSaveTo ? groupFoldersBySection(props.folders, props.sections).map(group => {
        const folders = group.folders.map(f => (
          <button key={f.id} className="dropdown-menu__button dropdown-menu__button--sub save-to__folder"
                  style={{ "--save-to-color": f.color || "#f0f0f0" } as React.CSSProperties}
                  title={`Save to "${f.title}"`} onClick={() => saveTo(items(), f.id)}>
            <span className="folder-color-dot" style={{ background: getFolderGradient(f.color || "#f0f0f0") }}/>{f.title}
          </button>
        ))
        // folders of a dashboard section are shown under its title, on its color (like the dashboard)
        return group.section
          ? <div key={group.key} className="save-to__group" style={{ background: getSectionBackground(group.section.color) }}>
            <div className="save-to__group-title">{group.section.title || "Section"}</div>
            {folders}
          </div>
          : <React.Fragment key={group.key}>{folders}</React.Fragment>
      }) : null}
      {showSaveTo
        ? <button className="dropdown-menu__button dropdown-menu__button--sub" onClick={() => saveTo(items(), NEW_FOLDER_ID, newFolderTitle)}>+ New folder</button>
        : null}
    </>
  }

  function renderMenu() {
    if (!menu) {
      return null
    }
    const style = { left: menu.x, top: menu.y, maxHeight: window.innerHeight - menu.y - 8 } // long "Save to" lists scroll
    if (menu.kind === "tab") {
      const tab = props.tabs.find(t => t.id === menu.tabId)
      if (!tab) {
        return null
      }
      const selection = selectedTabIds.includes(tab.id!) && selectedTabIds.length > 1
        ? props.tabs.filter(t => selectedTabIds.includes(t.id!))
        : [tab]
      const favorite = props.favorites.some(f => f.url === tab.url)
      return <DropdownMenu onClose={closeMenu} className="dropdown-menu--context" style={style}>
        {selection.length === 1 ? <button className="dropdown-menu__button" onClick={() => {
          navigator.clipboard.writeText(tab.url || "")
          props.onMessage("URL has been copied")
          closeMenu()
        }}>Copy url</button> : null}
        <button className="dropdown-menu__button" onClick={() => {
          selection.forEach(t => chrome.tabs.update(t.id!, { pinned: !tab.pinned }))
          closeMenu()
        }}>{tab.pinned ? "Unpin tab" : "Pin tab"}</button>
        <button className="dropdown-menu__button" onClick={() => {
          if (favorite) {
            removeFavorite(tab.url!)
          } else {
            addFavorites(selection)
          }
          closeMenu()
        }}>{favorite ? "Remove favorite" : "Add to favorites"}</button>
        {renderSaveToList(() => selection.map(convertTabToItem))}
        {selection.length > 1 ? <button className="dropdown-menu__button" onClick={() => {
          (chrome.tabs as any).group?.({ tabIds: selection.map(t => t.id!) })
          setSelectedTabIds([])
          closeMenu()
        }}>Group {selection.length} tabs</button> : null}
        <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={() => {
          chrome.tabs.remove(selection.map(t => t.id!))
          setSelectedTabIds([])
          closeMenu()
        }}>{selection.length > 1 ? `Close ${selection.length} tabs` : "Close tab"}</button>
      </DropdownMenu>
    }
    if (menu.kind === "group") {
      const group = groupsById.get(menu.groupId)
      if (!group) {
        return null
      }
      const groupTabs = props.tabs.filter(t => getGroupId(t) === group.id).sort((a, b) => a.index - b.index)
      const chromeAny: any = chrome
      return <DropdownMenu onClose={closeMenu} className="dropdown-menu--context" style={style}>
        <div className="otp-group-colors">
          {Object.keys(TAB_GROUP_COLORS).map(color => (
            <span key={color}
                  className={"color-swatch color-swatch--small" + (group.color === color ? " color-swatch--selected" : "")}
                  style={{ backgroundColor: TAB_GROUP_COLORS[color] }}
                  title={color}
                  onClick={() => chromeAny.tabGroups?.update(group.id, { color })}/>
          ))}
        </div>
        <button className="dropdown-menu__button" onClick={() => {
          setRenamingGroupId(group.id)
          closeMenu()
        }}>Rename</button>
        {renderSaveToList(() => [createNewSection(group.title || "Tab group"), ...groupTabs.map(convertTabToItem)], group.title || "Tab group")}
        <button className="dropdown-menu__button" onClick={() => {
          chrome.windows.create({}, (w) => {
            const blankTabId = w?.tabs?.[0]?.id
            chromeAny.tabGroups?.move(group.id, { windowId: w!.id, index: -1 }, () => blankTabId && chrome.tabs.remove(blankTabId))
          })
          closeMenu()
        }}>Open in new window</button>
        <button className="dropdown-menu__button" onClick={() => {
          chromeAny.tabs.ungroup?.(groupTabs.map(t => t.id!))
          closeMenu()
        }}>Ungroup</button>
        <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={() => {
          chrome.tabs.remove(groupTabs.map(t => t.id!))
          closeMenu()
        }}>Close group</button>
      </DropdownMenu>
    }
    if (menu.kind === "favorite") {
      const favorite = props.favorites.find(f => f.id === menu.favoriteId)
      if (!favorite) {
        return null
      }
      return <DropdownMenu onClose={closeMenu} className="dropdown-menu--context" style={style}>
        <button className="dropdown-menu__button" onClick={() => {
          chrome.tabs.create({ url: favorite.url, active: false })
          closeMenu()
        }}>Open in background tab</button>
        <button className="dropdown-menu__button" onClick={() => {
          navigator.clipboard.writeText(favorite.url)
          props.onMessage("URL has been copied")
          closeMenu()
        }}>Copy url</button>
        <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={() => {
          removeFavorite(favorite.url)
          closeMenu()
        }}>Remove favorite</button>
      </DropdownMenu>
    }
    // stash confirmation
    return <div className="otp-popover dropdown-menu dropdown-menu--context" style={style}>
      <div className="otp-popover__title">Save open tabs to a new folder</div>
      <label className="otp-popover__check">
        <input type="checkbox" checked={closeStashedTabs} onChange={e => setCloseStashedTabs(e.target.checked)}/>
        and close them
      </label>
      <div className="otp-popover__buttons">
        <button className="btn__setting primary" onClick={() => onStash(menu.windowId)}>Stash tabs</button>
        <button className="btn__setting" onClick={closeMenu}>Cancel</button>
      </div>
    </div>
  }

  // the stash popover closes on click outside
  useEffect(() => {
    if (menu?.kind !== "stash") {
      return
    }
    const onDocMouseDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".otp-popover")) {
        closeMenu()
      }
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeMenu()
    document.addEventListener("mousedown", onDocMouseDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [menu])

  return <div className="otp">
    <div className="otp-top">
      <div className="search-box">
        <IconSearch size={16} className="search-box__icon"/>
        <input className="tab-search"
               type="text"
               placeholder="Search tabs"
               value={props.search}
               onChange={e => props.onSearchChange(e.target.value)}
               onKeyDown={e => {
                 if (e.key === "Escape") {
                   e.stopPropagation()
                   props.onSearchChange("")
                 }
               }}/>
        {props.search !== "" ? <button className="btn__clear-search" title="Clear search (Esc)" onClick={() => props.onSearchChange("")}>✕</button> : null}
      </div>
      {props.headerButtons}
    </div>

    {favoritesStrip}

    <div className="otp-list" onMouseDown={onListMouseDown} onClick={onListClick} onDragStart={onListDragStart} onDragEnd={onListDragEnd}>
      <div className="sp-section-header">
        <h2>Open tabs</h2>
        <button className="btn__icon"
                title={duplicatesCount > 0 ? `Close duplicate tabs (${duplicatesCount})` : "Close duplicate tabs"}
                disabled={duplicatesCount === 0}
                onClick={onDedup}>
          <IconBroom size={20}/>
          {duplicatesCount > 0 ? <span className="btn__badge">{duplicatesCount}</span> : null}
        </button>
        {windowIds.length <= 1 && props.currentWindowId !== undefined
          ? <button className="btn__icon" title="Stash open tabs in a new folder"
                    onClick={e => openMenu(e, { kind: "stash", windowId: windowIds[0] ?? props.currentWindowId!, x: 0, y: 0 })}>
            <IconShelve size={20}/>
          </button>
          : null}
      </div>

      {windowIds.map((windowId, index) => renderWindow(windowId, index))}
      {searchLC !== "" && visibleTabs.length === 0 ? <p className="sp-tip">No open tabs found</p> : null}
      {searchLC === ""
        ? <div className="sp-new-tab" onClick={() => chrome.tabs.create({ windowId: props.currentWindowId })}><IconPlus size={16}/> New Tab</div>
        : null}
      {selectedTabIds.length > 1
        ? <div className="otp-selection">{selectedTabIds.length} tabs selected · drag them to a folder or right-click
          <button className="otp-icon-btn" title="Clear selection" onClick={() => setSelectedTabIds([])}><IconClose size={14}/></button>
        </div>
        : null}
    </div>

    {renderMenu()}
  </div>
}

type SaveToGroup = { key: string, section?: ISection, folders: IFolder[] }

/** folders in the order of the dashboard, grouped by the dashboard section (Grid row) they are in */
export function groupFoldersBySection(folders: IFolder[], sections: (ISection | null)[] | undefined): SaveToGroup[] {
  const ordered = folders
    .map((folder, index) => ({ folder, index }))
    .sort((a, b) => (a.folder.grid?.row ?? Infinity) - (b.folder.grid?.row ?? Infinity)
      || (a.folder.grid?.col ?? 0) - (b.folder.grid?.col ?? 0)
      || a.index - b.index)
    .map(x => x.folder)
  const groups: SaveToGroup[] = []
  ordered.forEach(folder => {
    const row = folder.grid?.row
    const section = row !== undefined ? sections?.[row] ?? undefined : undefined
    const last = groups[groups.length - 1]
    if (last && last.section === section) {
      last.folders.push(folder)
    } else {
      groups.push({ key: section ? `section-${section.id}` : `row-${row ?? "none"}-${groups.length}`, section, folders: [folder] })
    }
  })
  return groups
}
