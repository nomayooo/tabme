import React, { useContext } from "react"
import { Action, DispatchContext, getSpaceFolders, IAppState, isLocalPanelHidden } from "../state"
import { createFolder, getFolderForSpaceDrop, getSpaceIdOfDropZone, showMessage } from "../helpers/actions"
import { normalizeUrlForComparison } from "../helpers/utils"
import { NEW_FOLDER_ID, OpenTabsPanel, SaveTabsRequest } from "./OpenTabsPanel"
import { IconClose } from "./Icons"
import { isInlineApp } from "../helpers/inlineApp"

/**
 * Open tabs panel at the edge of the board. When it's closed, a handle at the edge opens it again (Alt+T).
 */
export function Sidebar(props: {
  appState: IAppState;
}) {
  const { dispatch } = useContext(DispatchContext)
  const { appState } = props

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

  if (isLocalPanelHidden(appState)) {
    const title = appState.nativePanelOpen ? "Close Tabme side panel (Alt+T)" : "Open Tabme side panel (Alt+T)"
    return <div className={"panel-handle panel-handle--" + appState.panelPosition + (appState.nativePanelOpen ? " panel-handle--native-open" : "")}>
      <button className="panel-handle__btn" title={title} aria-label={title} aria-pressed={appState.nativePanelOpen} onClick={onTogglePanel}>
        <svg className="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="4.5" width="17" height="15" rx="2"/>
          <path d={appState.panelPosition === "left" ? "M9.5 4.5v15" : "M14.5 4.5v15"}/>
        </svg>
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

  return (
    <div className={"app-sidebar app-sidebar--" + appState.panelPosition}>
      <OpenTabsPanel
        tabs={appState.tabs}
        tabGroups={appState.tabGroups}
        currentWindowId={appState.currentWindowId}
        folders={getSpaceFolders(appState).filter(f => !f.archived)}
        savedUrls={savedUrls}
        favorites={appState.favorites}
        hideFavoritesHint={appState.hideFavoritesHint}
        hidePinnedTabs={appState.hidePinnedTabs}
        showUrlTooltips={appState.showUrlTooltips}
        search={appState.tabSearch}
        onSearchChange={(value) => dispatch({ type: Action.UpdateAppState, newState: { tabSearch: value } })}
        headerButtons={
          <button id="toggle-sidebar-btn" className="btn__icon btn__collapse-sidebar" title="Close Tabme side panel (Alt+T)" onClick={onTogglePanel}>
            <IconClose size={22}/>
          </button>
        }
        onSaveTabs={onSaveTabs}
        onFavoritesChange={(favorites) => dispatch({ type: Action.UpdateAppState, newState: { favorites } })}
        onHideFavoritesHint={() => dispatch({ type: Action.UpdateAppState, newState: { hideFavoritesHint: true } })}
        onMessage={(text) => showMessage(text, dispatch)}
      />
    </div>
  )
}
