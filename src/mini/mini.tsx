import { useShortcuts, withShortcut } from "../newtab/helpers/shortcuts"
import React, { useEffect, useState } from "react"
import ReactDOM from "react-dom"
import { getBC, getSpaceFolders, getStateFromLS, ISavingAppState, migrateSpaces } from "../newtab/state"
import { applyTheme, filterItemsBySearch, genUniqId, getFolderGradient, getRandomHEXColor, isCustomActionItem, normalizeUrlForComparison } from "../newtab/helpers/utils"
import { Favicon } from "../newtab/components/Favicon"
import { IFavorite, IFolder, IFolderItem } from "../newtab/helpers/types"
import { isTabmeTab } from "../newtab/helpers/isTabmeTab"
import { onTabsChanged, queryTabGroups, TabGroupInfo } from "../newtab/helpers/tabs"
import { NEW_FOLDER_ID, OpenTabsPanel, SaveTabsRequest } from "../newtab/components/OpenTabsPanel"
import { IconBookmarks } from "../newtab/components/Icons"
import Tab = chrome.tabs.Tab

/**
 * Tabme in the browser side panel (toolbar icon, Alt+T): the same Open tabs panel as in the dashboard,
 * plus "Saved tabs" to browse bookmarks. It works directly with chrome.storage and notifies opened Tabme tabs.
 */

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

// switch to the tab with this URL if it's open, otherwise open the URL
function openUrl(url: string, inNewTab: boolean, openTabs: Tab[]) {
  const opened = openTabs.find(t => t.url === url)
  if (opened?.id && !inNewTab) {
    chrome.tabs.update(opened.id, { active: true })
    chrome.windows.update(opened.windowId, { focused: true })
  } else {
    chrome.tabs.create({ url, active: !inNewTab })
  }
}

// tells the background script that the side panel is open in this window (so the toolbar icon can close it)
function connectToBackground() {
  if (document.body.dataset.mode !== "sidepanel") {
    return
  }
  chrome.windows.getCurrent(win => {
    if (win?.id === undefined) {
      return
    }
    const port = chrome.runtime.connect({ name: "sidepanel:" + win.id })
    // the background script was restarted: connect again
    port.onDisconnect.addListener(() => setTimeout(connectToBackground, 500))
  })
}

connectToBackground()

function SidePanelApp() {
  const [state, setState] = useState<ISavingAppState | undefined>(undefined)
  const shortcuts = useShortcuts() // browser shortcuts, for the button titles
  const [tabs, setTabs] = useState<Tab[]>([])
  const [tabGroups, setTabGroups] = useState<TabGroupInfo[]>([])
  const [currentWindowId, setCurrentWindowId] = useState<number | undefined>(undefined)
  const [view, setView] = useState<"tabs" | "saved">("tabs")
  const [search, setSearch] = useState("")
  const [savedSearch, setSavedSearch] = useState("")
  const [spaceId, setSpaceId] = useState<number | undefined>(undefined)
  const [expanded, setExpanded] = useState<{ [folderId: number]: boolean }>({})
  const [message, setMessage] = useState("")

  function reload() {
    loadState((res) => {
      applyTheme(res.colorTheme)
      setState(res)
    })
  }

  function refreshTabs() {
    chrome.windows.getCurrent(w => setCurrentWindowId(w.id))
    chrome.tabs.query({}, (all) => setTabs(all))
    queryTabGroups(setTabGroups)
  }

  useEffect(() => {
    reload()
    refreshTabs()
    getBC().onmessage = (ev: MessageEvent) => {
      if (ev.data?.type === "folders-updated") {
        reload()
      }
    }
    return onTabsChanged(refreshTabs)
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

  const s: any = state
  const favorites: IFavorite[] = s.favorites ?? []
  const currentSpaceId = spaceId !== undefined && state.spaces.some(sp => sp.id === spaceId) ? spaceId : state.currentSpaceId
  const folders = getSpaceFolders({ folders: state.folders, currentSpaceId }).filter(f => !f.archived)
  const savedUrls = new Set<string>()
  state.folders.forEach(f => f.items.forEach(i => i.url && !i.isSection && savedUrls.add(normalizeUrlForComparison(i.url))))

  function onSaveTabs(request: SaveTabsRequest) {
    updateStoredState((st) => {
      let folderId = request.folderId
      let newFolders: IFolder[] = st.folders
      if (folderId === NEW_FOLDER_ID || !st.folders.some(f => f.id === folderId)) {
        folderId = genUniqId()
        newFolders = [...st.folders, {
          id: folderId,
          title: request.newFolderTitle || "New folder",
          items: [],
          color: getRandomHEXColor(),
          spaceId: currentSpaceId
        }]
      }
      newFolders = newFolders.map(f => {
        if (f.id !== folderId) {
          return f
        }
        const index = request.insertBeforeItemId !== undefined ? f.items.findIndex(i => i.id === request.insertBeforeItemId) : -1
        const at = index === -1 ? f.items.length : index
        return { ...f, items: [...f.items.slice(0, at), ...request.items, ...f.items.slice(at)] }
      })
      return { folders: newFolders }
    }, reload)
  }

  function onFavoritesChange(list: IFavorite[]) {
    setState({ ...state!, favorites: list } as any)
    updateStoredState(() => ({ favorites: list } as any), reload)
  }

  const savedButton = <button className={"btn__icon sp-btn--saved" + (view === "saved" ? " btn__icon--active" : "")}
                              title={view === "saved" ? "Close Saved tabs" : "Open Saved tabs"}
                              onClick={() => setView(view === "saved" ? "tabs" : "saved")}>
    <IconBookmarks size={22}/>
  </button>

  // ---- saved tabs (bookmarks) ----
  const searchLC = savedSearch.trim().toLowerCase()
  const isExpanded = (folder: IFolder) => expanded[folder.id] ?? !folder.collapsed

  const savedView = <div className="sp-saved">
    <div className="otp-top">
      <div className="search-box">
        <input className="tab-search" type="text" autoFocus placeholder="Search saved tabs"
               value={savedSearch} onChange={e => setSavedSearch(e.target.value)}/>
      </div>
      {savedButton}
    </div>
    <div className="sp-section-header">
      <select className="sp-select" value={currentSpaceId} onChange={e => setSpaceId(parseInt(e.target.value, 10))} title="Space">
        {state.spaces.map(sp => <option key={sp.id} value={sp.id}>{sp.title}</option>)}
      </select>
      <button className="btn__setting sp-btn" onClick={openTabme} title={withShortcut("Open Tabme dashboard", shortcuts.open_tabme)}>Open Tabme</button>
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
            </div>
          ) : null}
        </div>
      })}
    </div>
  </div>

  return <div className="sp">
    {view === "tabs"
      ? <OpenTabsPanel
        tabs={tabs}
        tabGroups={tabGroups}
        currentWindowId={currentWindowId}
        folders={folders}
        sections={state.spaces.find(sp => sp.id === currentSpaceId)?.sections}
        savedUrls={savedUrls}
        favorites={favorites}
        hideFavoritesHint={!!s.hideFavoritesHint}
        hidePinnedTabs={!!s.hidePinnedTabs}
        showUrlTooltips={s.showUrlTooltips !== false}
        search={search}
        onSearchChange={setSearch}
        headerButtons={savedButton}
        onSaveTabs={onSaveTabs}
        onFavoritesChange={onFavoritesChange}
        onHideFavoritesHint={() => updateStoredState(() => ({ hideFavoritesHint: true } as any), reload)}
        onMessage={setMessage}
        nativeDrag={true}
      />
      : savedView}
    {message ? <div className="sp-toast">{message}</div> : null}
  </div>
}

ReactDOM.render(<SidePanelApp/>, document.getElementById("root"))
