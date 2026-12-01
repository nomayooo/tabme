import React, { useEffect, useState } from "react"
import ReactDOM from "react-dom"
import { getBC, getSpaceFolders, getStateFromLS, ISavingAppState, migrateSpaces } from "../newtab/state"
import {
  applyTheme, convertTabToItem, filterItemsBySearch, filterTabsBySearch, genUniqId, getCurrentData, getFolderGradient, getRandomHEXColor,
  isCustomActionItem, normalizeUrlForComparison
} from "../newtab/helpers/utils"
import { Favicon } from "../newtab/components/Favicon"
import { IFavorite, IFolder, IFolderItem } from "../newtab/helpers/types"
import { isTabmeTab } from "../newtab/helpers/isTabmeTab"
import { getDuplicatedTabs } from "../newtab/helpers/tabs"
import { IconBookmarks, IconBroom, IconCheck, IconClose, IconPin, IconPlus, IconSearch, IconShelve, IconSpeaker, IconStar } from "../newtab/components/Icons"
import Tab = chrome.tabs.Tab

/**
 * Tabme in the browser side panel (opened by the toolbar icon, Alt+T):
 * open tabs grouped by window, favorites, saving the current tab and browsing saved tabs.
 * It works directly with chrome.storage and notifies opened Tabme tabs about changes.
 */

const NEW_FOLDER = -1
const FAVORITES_TIP_KEY = "tabme-hide-favorites-tip"

function loadState(callback: (state: ISavingAppState) => void) {
  getStateFromLS((res) => {
    migrateSpaces(res)
    callback(res)
  })
}

// read the latest data, modify it and save it back
function updateStoredState(modify: (state: ISavingAppState) => Partial<ISavingAppState>, callback?: () => void) {
  loadState((state) => {
    const changes = modify(state)
    chrome.storage.local.set(changes, () => {
      getBC().postMessage({ type: "folders-updated" })
      callback?.()
    })
  })
}

function openTabme() {
  const url = chrome.runtime.getURL("newtab.html")
  chrome.tabs.query({}, (tabs) => {
    const existing = tabs.find(t => isTabmeTab(t))
    if (existing && existing.id) {
      chrome.tabs.update(existing.id, { active: true })
      chrome.windows.update(existing.windowId, { focused: true })
    } else {
      chrome.tabs.create({ url })
    }
  })
}

function activateTab(tab: Tab) {
  if (tab.id) {
    chrome.tabs.update(tab.id, { active: true })
    chrome.windows.update(tab.windowId, { focused: true })
  }
}

// switch to the tab with this URL if it's open, otherwise open the URL
function openUrl(url: string, inNewTab: boolean, openTabs: Tab[]) {
  const opened = openTabs.find(t => t.url === url)
  if (opened && !inNewTab) {
    activateTab(opened)
  } else if (inNewTab) {
    chrome.tabs.create({ url, active: false })
  } else {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const active = tabs[0]
      // don't replace a page with content, open a new tab instead
      if (active?.id && (isTabmeTab(active) || active.url === "chrome://newtab/" || active.url === "about:blank")) {
        chrome.tabs.update(active.id, { url })
      } else {
        chrome.tabs.create({ url })
      }
    })
  }
}

function readHideFavoritesTip(): boolean {
  try {
    return localStorage.getItem(FAVORITES_TIP_KEY) === "1"
  } catch (e) {
    return false
  }
}

function SidePanelApp() {
  const [state, setState] = useState<ISavingAppState | undefined>(undefined)
  const [tabs, setTabs] = useState<Tab[]>([])
  const [currentWindowId, setCurrentWindowId] = useState<number | undefined>(undefined)
  const [view, setView] = useState<"tabs" | "saved">("tabs")
  const [search, setSearch] = useState("")
  const [spaceId, setSpaceId] = useState<number | undefined>(undefined)
  const [choosingFolder, setChoosingFolder] = useState(false)
  const [expanded, setExpanded] = useState<{ [folderId: number]: boolean }>({})
  const [message, setMessage] = useState("")
  const [duplicatesCount, setDuplicatesCount] = useState(0)
  const [hideFavoritesTip, setHideFavoritesTip] = useState(readHideFavoritesTip())

  function reload() {
    loadState((res) => {
      applyTheme(res.colorTheme)
      setState(res)
    })
  }

  function refreshTabs() {
    chrome.windows.getCurrent(w => setCurrentWindowId(w.id))
    chrome.tabs.query({}, (all) => setTabs(all))
    getDuplicatedTabs(list => setDuplicatesCount(list.length))
  }

  useEffect(() => {
    reload()
    refreshTabs()
    getBC().onmessage = (ev: MessageEvent) => {
      if (ev.data?.type === "folders-updated") {
        reload()
      }
    }
    const onChange = () => refreshTabs()
    const onUpdated = (_id: number, info: chrome.tabs.TabChangeInfo) => {
      if (info.url || info.title || info.favIconUrl || info.status === "complete" || info.audible !== undefined || info.pinned !== undefined) {
        refreshTabs()
      }
    }
    chrome.tabs.onCreated.addListener(onChange)
    chrome.tabs.onRemoved.addListener(onChange)
    chrome.tabs.onActivated.addListener(onChange)
    chrome.tabs.onMoved.addListener(onChange)
    chrome.tabs.onAttached.addListener(onChange)
    chrome.tabs.onUpdated.addListener(onUpdated)
    chrome.windows.onFocusChanged.addListener(onChange)
  }, [])

  useEffect(() => {
    if (message) {
      const t = window.setTimeout(() => setMessage(""), 2500)
      return () => window.clearTimeout(t)
    }
  }, [message])

  if (!state) {
    return null
  }

  const favorites: IFavorite[] = (state as any).favorites ?? []
  const currentSpaceId = spaceId !== undefined && state.spaces.some(s => s.id === spaceId) ? spaceId : state.currentSpaceId
  const folders = getSpaceFolders({ folders: state.folders, currentSpaceId }).filter(f => !f.archived)
  const activeTab = tabs.find(t => t.active && t.windowId === currentWindowId)
  const canSave = !!activeTab?.url && !isTabmeTab(activeTab)
    && !activeTab.url.startsWith("chrome://newtab") && !activeTab.url.startsWith(chrome.runtime.getURL(""))
  const savedUrls = new Set<string>()
  state.folders.forEach(f => f.items.forEach(i => i.url && savedUrls.add(normalizeUrlForComparison(i.url))))
  const isSaved = (url?: string) => !!url && savedUrls.has(normalizeUrlForComparison(url))
  const hidePinnedTabs = !!(state as any).hidePinnedTabs

  // ---- saving ----

  function saveTabsToFolder(tabsToSave: Tab[], folderId: number, newFolderTitle: string, done: (folderTitle: string) => void) {
    const items = tabsToSave.map(convertTabToItem)
    let folderTitle = newFolderTitle
    updateStoredState((s) => {
      let targetId = folderId
      let newFolders: IFolder[] = s.folders
      if (targetId === NEW_FOLDER || !s.folders.some(f => f.id === targetId)) {
        targetId = genUniqId()
        newFolders = [...s.folders, { id: targetId, title: newFolderTitle, items: [], color: getRandomHEXColor(), spaceId: currentSpaceId }]
      }
      newFolders = newFolders.map(f => {
        if (f.id === targetId) {
          folderTitle = f.title
          return { ...f, items: [...f.items, ...items] }
        }
        return f
      })
      return { folders: newFolders }
    }, () => {
      done(folderTitle)
      reload()
    })
  }

  function onSaveToFolder(folderId: number) {
    if (!activeTab || !canSave) {
      return
    }
    saveTabsToFolder([activeTab], folderId, "New folder", (title) => {
      setChoosingFolder(false)
      setMessage(`Saved to "${title}"`)
    })
  }

  function onStash() {
    const windowTabs = tabs.filter(t => t.windowId === currentWindowId && !isTabmeTab(t) && !t.pinned && t.url && !t.url.startsWith("chrome://newtab"))
    if (windowTabs.length === 0) {
      setMessage("There are no tabs to stash")
      return
    }
    saveTabsToFolder(windowTabs, NEW_FOLDER, `Stashed on ${getCurrentData()}`, (title) => {
      // the active tab stays open, so the window (and this panel) is not closed
      windowTabs.forEach(t => !t.active && t.id && chrome.tabs.remove(t.id))
      setMessage(`${windowTabs.length} tab(s) stashed in "${title}"`)
    })
  }

  function onDedup() {
    getDuplicatedTabs(list => {
      list.forEach(t => t.id && chrome.tabs.remove(t.id))
      setMessage(list.length > 0 ? `${list.length} duplicate tab(s) closed` : "There are no duplicate tabs")
    })
  }

  // ---- favorites ----

  function toggleFavorite(tab: { url?: string, title?: string, favIconUrl?: string }) {
    if (!tab.url) {
      return
    }
    updateStoredState((s) => {
      const list: IFavorite[] = (s as any).favorites ?? []
      const exists = list.some(f => f.url === tab.url)
      const favoritesList = exists
        ? list.filter(f => f.url !== tab.url)
        : [...list, { id: genUniqId(), url: tab.url!, title: tab.title || tab.url!, favIconUrl: tab.favIconUrl || "" }]
      return { favorites: favoritesList } as any
    }, reload)
  }

  function onHideFavoritesTip() {
    setHideFavoritesTip(true)
    try {
      localStorage.setItem(FAVORITES_TIP_KEY, "1")
    } catch (e) {
      // not important
    }
  }

  // ---- open tabs ----

  function onTogglePin(e: React.MouseEvent, tab: Tab) {
    e.stopPropagation()
    if (tab.id) {
      chrome.tabs.update(tab.id, { pinned: !tab.pinned })
    }
  }

  function onCloseTab(e: React.MouseEvent, tab: Tab) {
    e.stopPropagation()
    if (tab.id) {
      chrome.tabs.remove(tab.id)
    }
  }

  function onToggleFavoriteTab(e: React.MouseEvent, tab: Tab) {
    e.stopPropagation()
    toggleFavorite(tab)
  }

  const visibleTabs = filterTabsBySearch(hidePinnedTabs ? tabs.filter(t => !t.pinned) : tabs, search.trim())
  const windowIds = Array.from(new Set(tabs.map(t => t.windowId)))
  // the current window goes first
  windowIds.sort((a, b) => (a === currentWindowId ? -1 : b === currentWindowId ? 1 : a - b))

  const tabsView = <>
    <div className="sp-section-header">
      <h2>Open tabs <span className="sp-count">{tabs.filter(t => !isTabmeTab(t)).length}</span></h2>
      <button className="btn__icon" title="Stash open tabs in a new folder" onClick={onStash}><IconShelve size={20}/></button>
      <button className="btn__icon"
              title={duplicatesCount > 0 ? `Close ${duplicatesCount} duplicate tab(s)` : "No duplicate tabs"}
              disabled={duplicatesCount === 0}
              onClick={onDedup}>
        <IconBroom size={20}/>
        {duplicatesCount > 0 ? <span className="btn__badge">{duplicatesCount}</span> : null}
      </button>
    </div>
    {windowIds.map((windowId, index) => {
      const windowTabs = visibleTabs.filter(t => t.windowId === windowId)
      if (windowTabs.length === 0) {
        return null
      }
      return <div key={windowId} className="sp-window">
        {windowIds.length > 1 || search === ""
          ? <div className="sp-window__title">
            Window {index + 1}
            {windowId === currentWindowId ? <span className="sp-badge">active</span> : null}
          </div>
          : null}
        {windowTabs.map(tab => {
          const favorite = favorites.some(f => f.url === tab.url)
          return <div key={tab.id}
                      className={"sp-tab" + (tab.active && windowId === currentWindowId ? " sp-tab--active" : "") + (tab.pinned ? " sp-tab--pinned" : "")}
                      title={(state as any).showUrlTooltips === false ? undefined : `${tab.title}\n${tab.url}`}
                      onClick={() => activateTab(tab)}>
            <Favicon src={tab.favIconUrl}/>
            <span className="sp-tab__title">{tab.title || tab.url}</span>
            {tab.audible ? <span className="sp-tab__status" title="Audio playing"><IconSpeaker size={16}/></span> : null}
            {isSaved(tab.url) ? <span className="sp-tab__status sp-tab__status--saved" title="Already in Tabme"><IconCheck size={16}/></span> : null}
            <span className="sp-tab__actions">
              <button className={"sp-tab__action" + (favorite ? " sp-tab__action--on" : "")}
                      title={favorite ? "Remove favorite" : "Add to favorites"}
                      onClick={e => onToggleFavoriteTab(e, tab)}><IconStar size={16} filled={favorite}/></button>
              <button className={"sp-tab__action" + (tab.pinned ? " sp-tab__action--on" : "")}
                      title={tab.pinned ? "Unpin tab" : "Pin tab"}
                      onClick={e => onTogglePin(e, tab)}><IconPin size={16}/></button>
              <button className="sp-tab__action" title="Close tab" onClick={e => onCloseTab(e, tab)}><IconClose size={16}/></button>
            </span>
          </div>
        })}
      </div>
    })}
    {search === ""
      ? <div className="sp-new-tab" onClick={() => chrome.tabs.create({})}><IconPlus size={16}/> New tab</div>
      : null}
    {search !== "" && visibleTabs.length === 0 ? <p className="sp-tip">No open tabs found</p> : null}
  </>

  // ---- saved tabs (bookmarks) ----

  function isExpanded(folder: IFolder): boolean {
    return expanded[folder.id] ?? !folder.collapsed
  }

  const searchLC = search.trim().toLowerCase()
  const savedView = <>
    <div className="sp-section-header">
      <select className="sp-select" value={currentSpaceId} onChange={e => setSpaceId(parseInt(e.target.value, 10))} title="Space">
        {state.spaces.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
      </select>
      <button className="btn__setting sp-btn" onClick={openTabme} title="Open Tabme dashboard (Alt+U)">Open Tabme</button>
    </div>
    <div className="sp-folders">
      {folders.length === 0 ? <p className="sp-tip">No folders in this space yet</p> : null}
      {folders.map(folder => {
        const items = filterItemsBySearch(folder.items, searchLC).filter(i => !i.archived && (searchLC === "" || !i.isSection))
        if (searchLC !== "" && items.length === 0) {
          return null
        }
        const open = searchLC !== "" || isExpanded(folder)
        return <div key={folder.id} className="sp-folder">
          <div className="sp-folder__title"
               style={{ background: getFolderGradient(folder.color || "#f0f0f0") }}
               onClick={() => setExpanded({ ...expanded, [folder.id]: !isExpanded(folder) })}>
            <span className="sp-folder__arrow">{open ? "▾" : "▸"}</span>
            {folder.title}
            <span className="sp-count">{folder.items.filter(i => !i.isSection && !i.archived).length}</span>
          </div>
          {open ? items.map((item: IFolderItem) => item.isSection
            ? <div key={item.id} className="sp-group">{item.title}</div>
            : <div key={item.id}
                   className="sp-tab"
                   title={item.url}
                   onClick={(e) => isCustomActionItem(item) ? openTabme() : openUrl(item.url, e.metaKey || e.ctrlKey, tabs)}
                   onAuxClick={(e) => e.button === 1 && openUrl(item.url, true, tabs)}>
              <Favicon src={item.favIconUrl}/>
              <span className="sp-tab__title">{item.title || item.url}</span>
              {item.tags && item.tags.length > 0 ? <span className="sp-tags">{item.tags.join(" ")}</span> : null}
            </div>
          ) : null}
        </div>
      })}
    </div>
  </>

  return <div className="sp">
    <div className="sp-top">
      <div className="search-box">
        <IconSearch size={16} className="search-box__icon"/>
        <input className="tab-search"
               type="text"
               autoFocus
               placeholder={view === "tabs" ? "Search tabs" : "Search saved tabs"}
               value={search}
               onChange={e => setSearch(e.target.value)}/>
        {search !== "" ? <button className="btn__clear-search" onClick={() => setSearch("")}>✕</button> : null}
      </div>
      <button className={"btn__setting sp-btn sp-btn--saved" + (view === "saved" ? " btn__setting--active" : "")}
              title={view === "saved" ? "Show open tabs" : "Show saved tabs"}
              onClick={() => setView(view === "saved" ? "tabs" : "saved")}>
        <IconBookmarks size={16}/> {view === "saved" ? "Open tabs" : "Saved tabs"}
      </button>
    </div>

    {/* favorites */}
    {favorites.length > 0
      ? <div className="sp-favorites">
        {favorites.map(f => (
          <div key={f.id} className="sp-favorite" title={`${f.title}\n${f.url}`} onClick={(e) => openUrl(f.url, e.metaKey || e.ctrlKey, tabs)}>
            <Favicon src={f.favIconUrl}/>
            <span className="sp-favorite__title">{f.title}</span>
            <button className="sp-favorite__remove" title="Remove favorite" onClick={e => {
              e.stopPropagation()
              toggleFavorite(f)
            }}><IconClose size={12}/></button>
          </div>
        ))}
      </div>
      : !hideFavoritesTip
        ? <div className="sp-favorites-tip">
          <IconStar size={18}/>
          <span>Favorites keep your most used sites and apps close. Click ☆ on a tab to add it.</span>
          <button className="sp-tab__action" title="Hide suggestion" onClick={onHideFavoritesTip}><IconClose size={14}/></button>
        </div>
        : null}

    {/* save the current tab */}
    <div className="sp-save">
      <div className="sp-save__tab" title={activeTab?.url}>
        <Favicon src={activeTab?.favIconUrl}/>
        <span className="sp-save__title">{canSave ? (activeTab?.title || activeTab?.url) : "This page can not be saved"}</span>
        {canSave
          ? <button className="btn__setting primary sp-btn"
                    onClick={() => setChoosingFolder(!choosingFolder)}>{isSaved(activeTab?.url) ? "Save again" : "Save"}</button>
          : null}
      </div>
      {choosingFolder && canSave
        ? <div className="sp-save__folders">
          {folders.map(f => (
            <button key={f.id}
                    className="mini__folder-button"
                    style={{ background: getFolderGradient(f.color || "#f0f0f0") }}
                    onClick={() => onSaveToFolder(f.id)}>{f.title}</button>
          ))}
          <button className="mini__folder-button mini__folder-button--new" onClick={() => onSaveToFolder(NEW_FOLDER)}>+ New folder</button>
        </div>
        : null}
      {message ? <div className="sp-message">{message}</div> : null}
    </div>

    <div className="sp-content">
      {view === "tabs" ? tabsView : savedView}
    </div>
  </div>
}

ReactDOM.render(<SidePanelApp/>, document.getElementById("root"))
