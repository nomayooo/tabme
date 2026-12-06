import { useShortcuts, withShortcut } from "../helpers/shortcuts"
import React, { useContext, useEffect, useState } from "react"
import { Action, DispatchContext, getSpaceFolders, IAppState, isLocalPanelHidden } from "../state"
import { createFolder, getFolderForSpaceDrop, getSpaceIdOfDropZone, showMessage } from "../helpers/actions"
import { normalizeUrlForComparison } from "../helpers/utils"
import { NEW_FOLDER_ID, OpenTabsPanel, SaveTabsRequest } from "./OpenTabsPanel"
import { IconClose } from "./Icons"
import { isInlineApp } from "../helpers/inlineApp"
import { EDGE_HANDLE_STORAGE_KEY, isEdgeHandleEnabled } from "../helpers/edgeHandle"

/**
 * Open tabs panel at the edge of the board. When it's closed, a handle at the edge opens it again (Alt+T).
 */
export function Sidebar(props: {
  appState: IAppState;
}) {
  const { dispatch } = useContext(DispatchContext)
  const { appState } = props
  const shortcuts = useShortcuts()
  const edgeHandleOn = useEdgeHandleSetting()

  // like the store version: while the browser's side panel is open, the button closes it; otherwise it opens or
  // closes the dashboard's own panel
  function onTogglePanel() {
    if (appState.nativePanelOpen) {
      chrome.runtime.sendMessage({ type: "close-sidepanel", windowId: appState.currentWindowId }, () => void chrome.runtime.lastError)
      return
    }
    if (isLocalPanelHidden(appState)) {
      dispatch({ type: Action.UpdateAppState, newState: { sidebarCollapsed: false, panelHiddenByNative: false } })
    } else {
      dispatch({ type: Action.UpdateAppState, newState: { sidebarCollapsed: true } })
    }
  }

  if (isInlineApp) {
    return null
  }

  const panelHidden = isLocalPanelHidden(appState)
  const panelOpen = appState.nativePanelOpen || !panelHidden
  const panelTitle = withShortcut((panelOpen ? "Close" : "Open") + " Tabme side panel", shortcuts.toggle_panel)
  const inlineTitle = withShortcut("Tabme dashboard is already open", shortcuts.open_inline_app) + "."
  const panelIcon = <svg className="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.5" y="4.5" width="17" height="15" rx="2"/>
    <path d={appState.panelPosition === "left" ? "M9.5 4.5v15" : "M14.5 4.5v15"}/>
  </svg>

  // the side handle, like the store version: at the inner edge of the panel (or of the page when the panel is closed),
  // with the dashboard button (disabled here) and the side panel button
  const handle = edgeHandleOn
    ? <div className={"newtab-edge-handle newtab-edge-handle--" + appState.panelPosition + (panelHidden ? "" : " newtab-edge-handle--panel-open")}>
      <div className="newtab-edge-handle__bar">
        <div className="newtab-edge-handle__grip"/>
        <div className="newtab-edge-handle__actions">
          <span className="newtab-edge-handle__tooltip-target" title={inlineTitle}>
            <button type="button" className="newtab-edge-handle__button newtab-edge-handle__button--inline" disabled
                    aria-label={inlineTitle}>
              <svg viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">
                <path d="M240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h480q33 0 56.5 23.5T800-800v640q0 33-23.5 56.5T720-80H240Zm0-80h480v-640h-80v280l-100-60-100 60v-280H240v640Zm0 0v-640 640Zm200-360 100-60 100 60-100-60-100 60Z"/>
              </svg>
            </button>
          </span>
          <button type="button" className="newtab-edge-handle__button newtab-edge-handle__button--sidepanel"
                  title={panelTitle} aria-label={panelTitle} aria-pressed={panelOpen} onClick={onTogglePanel}>
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-13Z" stroke="currentColor" strokeWidth="1.8"/>
              <path d="M14 3v18" stroke="currentColor" strokeWidth="1.8"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
    : null

  if (panelHidden) {
    if (handle) {
      return handle
    }
    // the side handle is turned off: a small button still opens the panel
    return <div className={"panel-handle panel-handle--" + appState.panelPosition + (appState.nativePanelOpen ? " panel-handle--native-open" : "")}>
      <button className="panel-handle__btn" title={panelTitle} aria-label={panelTitle} aria-pressed={appState.nativePanelOpen} onClick={onTogglePanel}>
        {panelIcon}
      </button>
    </div>
  }

  function onSaveTabs(request: SaveTabsRequest) {
    let folderId = request.folderId
    const targetSpaceId = getSpaceIdOfDropZone(folderId)
    if (targetSpaceId !== undefined) { // dropped onto the tab of another space
      folderId = getFolderForSpaceDrop(appState, targetSpaceId, dispatch)
    }
    if (folderId === NEW_FOLDER_ID) {
      folderId = createFolder(dispatch, request.newFolderTitle || "New folder")
    }
    dispatch({
      type: Action.AddItemsToFolder,
      folderId,
      items: request.items,
      insertBeforeItemId: request.insertBeforeItemId
    })
    if (request.scrollIntoView) {
      setTimeout(() => document.querySelector(`.folder[data-folder-id="${folderId}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50)
    }
  }

  const savedUrls = new Set<string>()
  appState.folders.forEach(f => f.items.forEach(i => i.url && !i.isSection && savedUrls.add(normalizeUrlForComparison(i.url))))

  return (<>
    {handle}
    <div className={"app-sidebar app-sidebar--" + appState.panelPosition}>
      <OpenTabsPanel
        tabs={appState.tabs}
        tabGroups={appState.tabGroups}
        currentWindowId={appState.currentWindowId}
        folders={getSpaceFolders(appState).filter(f => !f.archived)}
        sections={appState.spaces.find(s => s.id === appState.currentSpaceId)?.sections}
        savedUrls={savedUrls}
        favorites={appState.favorites}
        hideFavoritesHint={appState.hideFavoritesHint}
        hidePinnedTabs={appState.hidePinnedTabs}
        showUrlTooltips={appState.showUrlTooltips}
        search={appState.tabSearch}
        onSearchChange={(value) => dispatch({ type: Action.UpdateAppState, newState: { tabSearch: value } })}
        headerButtons={
          <button id="toggle-sidebar-btn" className="btn__icon btn__collapse-sidebar" title={withShortcut("Close Tabme side panel", shortcuts.toggle_panel)} onClick={onTogglePanel}>
            <IconClose size={22}/>
          </button>
        }
        onSaveTabs={onSaveTabs}
        onFavoritesChange={(favorites) => dispatch({ type: Action.UpdateAppState, newState: { favorites } })}
        onHideFavoritesHint={() => dispatch({ type: Action.UpdateAppState, newState: { hideFavoritesHint: true } })}
        onMessage={(text) => showMessage(text, dispatch)}
      />
    </div>
  </>)
}

/** the "Show side handle" setting (on unless turned off), kept up to date */
function useEdgeHandleSetting(): boolean {
  const [on, setOn] = useState(true)
  useEffect(() => {
    chrome.storage.local.get(EDGE_HANDLE_STORAGE_KEY, res => setOn(isEdgeHandleEnabled(res[EDGE_HANDLE_STORAGE_KEY])))
    const onChanged = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (area === "local" && changes[EDGE_HANDLE_STORAGE_KEY]) {
        setOn(isEdgeHandleEnabled(changes[EDGE_HANDLE_STORAGE_KEY].newValue))
      }
    }
    chrome.storage.onChanged.addListener(onChanged)
    return () => chrome.storage.onChanged.removeListener(onChanged)
  }, [])
  return on
}
