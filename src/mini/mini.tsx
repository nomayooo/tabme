import React, { useEffect, useState } from "react"
import ReactDOM from "react-dom"
import { getBC, getSpaceFolders, getStateFromLS, ISavingAppState, migrateSpaces } from "../newtab/state"
import { applyTheme, convertTabToItem, filterItemsBySearch, genUniqId, getFolderGradient, getRandomHEXColor, isCustomActionItem } from "../newtab/helpers/utils"
import { Favicon } from "../newtab/components/Favicon"
import { IFolder, IFolderItem } from "../newtab/helpers/types"
import { isTabmeTab } from "../newtab/helpers/isTabmeTab"
import Tab = chrome.tabs.Tab

/**
 * Compact version of Tabme used in the toolbar popup and in the browser side panel.
 * It works directly with chrome.storage and notifies opened Tabme tabs about changes.
 */

const MODE: "popup" | "sidepanel" = document.body.dataset.mode === "sidepanel" ? "sidepanel" : "popup"
const NEW_FOLDER = -1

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

function getActiveTab(callback: (tab: Tab | undefined) => void) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => callback(tabs[0]))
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
    if (MODE === "popup") {
      window.close()
    }
  })
}

function openItem(item: IFolderItem, inNewTab: boolean) {
  if (isCustomActionItem(item)) {
    openTabme()
    return
  }
  chrome.tabs.query({}, (tabs) => {
    const opened = tabs.find(t => t.url === item.url)
    if (opened && opened.id && !inNewTab) {
      chrome.tabs.update(opened.id, { active: true })
      chrome.windows.update(opened.windowId, { focused: true })
    } else if (inNewTab || MODE === "popup") {
      chrome.tabs.create({ url: item.url, active: !inNewTab })
    } else {
      getActiveTab(tab => tab?.id ? chrome.tabs.update(tab.id, { url: item.url }) : chrome.tabs.create({ url: item.url }))
    }
    if (MODE === "popup" && !inNewTab) {
      window.close()
    }
  })
}

function MiniApp() {
  const [state, setState] = useState<ISavingAppState | undefined>(undefined)
  const [spaceId, setSpaceId] = useState<number | undefined>(undefined)
  const [activeTab, setActiveTab] = useState<Tab | undefined>(undefined)
  const [targetFolderId, setTargetFolderId] = useState<number | undefined>(undefined)
  const [search, setSearch] = useState("")
  const [expanded, setExpanded] = useState<{ [folderId: number]: boolean }>({})
  const [message, setMessage] = useState("")

  function reload() {
    loadState((res) => {
      applyTheme(res.colorTheme)
      setState(res)
    })
  }

  function refreshActiveTab() {
    getActiveTab(tab => setActiveTab(tab))
  }

  useEffect(() => {
    reload()
    refreshActiveTab()
    getBC().onmessage = (ev: MessageEvent) => {
      if (ev.data?.type === "folders-updated") {
        reload()
      }
    }
    if (MODE === "sidepanel") {
      const onActivated = () => refreshActiveTab()
      const onUpdated = (_id: number, info: chrome.tabs.TabChangeInfo) => {
        if (info.url || info.title || info.status === "complete") {
          refreshActiveTab()
        }
      }
      chrome.tabs.onActivated.addListener(onActivated)
      chrome.tabs.onUpdated.addListener(onUpdated)
      chrome.windows.onFocusChanged.addListener(onActivated)
    }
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

  const currentSpaceId = spaceId !== undefined && state.spaces.some(s => s.id === spaceId) ? spaceId : state.currentSpaceId
  const folders = getSpaceFolders({ folders: state.folders, currentSpaceId }).filter(f => !f.archived)
  const selectedFolderId = targetFolderId !== undefined && (targetFolderId === NEW_FOLDER || folders.some(f => f.id === targetFolderId))
    ? targetFolderId
    : (folders[0]?.id ?? NEW_FOLDER)
  const canSave = !!activeTab?.url && !isTabmeTab(activeTab)
    && !activeTab.url.startsWith("chrome://newtab") && !activeTab.url.startsWith(chrome.runtime.getURL(""))
  const alreadySaved = !!activeTab?.url && state.folders.some(f => f.items.some(i => i.url === activeTab.url))

  function onSaveTab() {
    if (!activeTab || !canSave) {
      return
    }
    const item = convertTabToItem(activeTab)
    let folderTitle = ""
    updateStoredState((s) => {
      let folderId = selectedFolderId
      let newFolders: IFolder[] = s.folders
      if (folderId === NEW_FOLDER || !s.folders.some(f => f.id === folderId)) {
        folderId = genUniqId()
        folderTitle = "New folder"
        newFolders = [...s.folders, { id: folderId, title: folderTitle, items: [], color: getRandomHEXColor(), spaceId: currentSpaceId }]
      }
      newFolders = newFolders.map(f => {
        if (f.id === folderId) {
          folderTitle = f.title
          return { ...f, items: [...f.items, item] }
        }
        return f
      })
      return { folders: newFolders }
    }, () => {
      setMessage(`Saved to "${folderTitle}"`)
      reload()
    })
  }

  function onSpaceChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const id = parseInt(e.target.value, 10)
    setSpaceId(id)
    setTargetFolderId(undefined)
  }

  function toggleFolder(folder: IFolder) {
    setExpanded({ ...expanded, [folder.id]: !isExpanded(folder) })
  }

  function isExpanded(folder: IFolder): boolean {
    return expanded[folder.id] ?? !folder.collapsed
  }

  const searchLC = search.trim().toLowerCase()

  if (MODE === "popup") {
    // the popup is made for saving the current tab: choose a folder and press Enter
    const options = [...folders.map(f => f.id), NEW_FOLDER]
    const onFolderKeyDown = (e: React.KeyboardEvent) => {
      const index = options.indexOf(selectedFolderId)
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault()
        const next = options[(index + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length]
        setTargetFolderId(next)
        ;(document.querySelector(`[data-folder-option="${next}"]`) as HTMLElement | null)?.focus()
      } else if (e.key === "Enter") {
        e.preventDefault()
        onSaveTab()
      }
    }

    return <div className="mini mini--popup">
      <div className="mini__header mini__header--popup">
        <select className="mini__select mini__select--space" value={currentSpaceId} onChange={onSpaceChange} title="Space">
          {state.spaces.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
        <button className="btn__setting mini__btn" onClick={openTabme} title="Open Tabme dashboard (Alt+U)">Open Tabme</button>
      </div>

      <div className="mini__current-tab" title={activeTab?.url}>
        <Favicon src={activeTab?.favIconUrl}/>
        <div className="mini__current-tab-text">
          <div className="mini__current-tab-title">{canSave ? (activeTab?.title || activeTab?.url) : "This page can not be saved"}</div>
          {canSave ? <div className="mini__current-tab-url">{activeTab?.url}</div> : null}
        </div>
      </div>

      <div className="mini__folder-buttons" onKeyDown={onFolderKeyDown}>
        {folders.map(f => (
          <button key={f.id}
                  data-folder-option={f.id}
                  className={"mini__folder-button" + (f.id === selectedFolderId ? " mini__folder-button--selected" : "")}
                  style={{ background: getFolderGradient(f.color || "#f0f0f0") }}
                  autoFocus={f.id === selectedFolderId}
                  onClick={() => setTargetFolderId(f.id)}
                  onDoubleClick={onSaveTab}>
            {f.title}
          </button>
        ))}
        <button data-folder-option={NEW_FOLDER}
                className={"mini__folder-button mini__folder-button--new" + (selectedFolderId === NEW_FOLDER ? " mini__folder-button--selected" : "")}
                autoFocus={folders.length === 0}
                onClick={() => setTargetFolderId(NEW_FOLDER)}
                onDoubleClick={onSaveTab}>
          + New folder
        </button>
      </div>

      <div className="mini__popup-footer">
        {message ? <span className="mini__message">{message}</span> : <span className="mini__hint">{alreadySaved ? "Already saved in Tabme" : ""}</span>}
        <button className="btn__setting primary mini__btn" disabled={!canSave} onClick={onSaveTab}>
          Save to folder <span className="mini__enter">↵</span>
        </button>
      </div>
    </div>
  }

  return <div className={`mini mini--${MODE}`}>
    <div className="mini__header">
      <img src="icon_32.png" alt="" className="mini__logo"/>
      <select className="mini__select" value={currentSpaceId} onChange={onSpaceChange} title="Space">
        {state.spaces.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
      </select>
      <button className="btn__setting mini__btn" onClick={openTabme} title="Open Tabme dashboard (Alt+U)">Open Tabme</button>
    </div>

    <div className="mini__save">
      <div className="mini__save-tab" title={activeTab?.url}>
        {activeTab?.favIconUrl ? <img src={activeTab.favIconUrl} alt=""/> : null}
        <span>{canSave ? activeTab?.title : "This page can not be saved"}</span>
      </div>
      <div className="mini__save-row">
        <select className="mini__select"
                value={selectedFolderId}
                onChange={e => setTargetFolderId(parseInt(e.target.value, 10))}>
          {folders.map(f => <option key={f.id} value={f.id}>{f.title}</option>)}
          <option value={NEW_FOLDER}>+ New folder</option>
        </select>
        <button className="btn__setting primary mini__btn" disabled={!canSave} onClick={onSaveTab}>
          {alreadySaved ? "Save again" : "Save tab"}
        </button>
      </div>
      {message ? <div className="mini__message">{message}</div> : null}
    </div>

    <input className="mini__search"
           type="text"
           placeholder="Search bookmarks"
           autoFocus={true}
           value={search}
           onChange={e => setSearch(e.target.value)}/>

    <div className="mini__folders">
      {folders.length === 0 ? <p className="mini__tip">No folders in this space yet</p> : null}
      {folders.map(folder => {
        const items = filterItemsBySearch(folder.items, searchLC).filter(i => !i.archived && (searchLC === "" || !i.isSection))
        if (searchLC !== "" && items.length === 0) {
          return null
        }
        const open = searchLC !== "" || isExpanded(folder)
        return <div key={folder.id} className="mini__folder">
          <div className="mini__folder-title" style={{ backgroundColor: folder.color }} onClick={() => toggleFolder(folder)}>
            <span className="mini__arrow">{open ? "▾" : "▸"}</span>
            {folder.title}
            <span className="mini__count">{folder.items.filter(i => !i.isSection && !i.archived).length}</span>
          </div>
          {open ? items.map(item => item.isSection
            ? <div key={item.id} className="mini__group">{item.title}</div>
            : <div key={item.id}
                   className="mini__item"
                   title={item.url}
                   onClick={(e) => openItem(item, e.metaKey || e.ctrlKey)}
                   onAuxClick={(e) => e.button === 1 && openItem(item, true)}>
              <img src={item.favIconUrl} alt=""/>
              <span className="mini__item-title">{item.title || item.url}</span>
              {item.tags && item.tags.length > 0 ? <span className="mini__tags">{item.tags.map(t => "#" + t).join(" ")}</span> : null}
            </div>
          ) : null}
        </div>
      })}
    </div>
  </div>
}

ReactDOM.render(<MiniApp/>, document.getElementById("root"))
