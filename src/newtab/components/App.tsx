import React, { useEffect, useReducer } from "react"
import { Bookmarks } from "./Bookmarks"
import { Sidebar } from "./Sidebar"
import { Notification } from "./Notification"
import { KeyboardSearch } from "./KeyboardSearch"
import { filterIrrelevantHistory, tryToCreateWelcomeFolder } from "../helpers/utils"
import { showMessage } from "../helpers/actions"
import { Welcome } from "./Welcome"
import { ExternalDrop } from "./ExternalDrop"
import { Action, DispatchContext, getBC, getInitAppState, IAppState, loadExternalChanges, onSaveResult, stateReducer, isLocalPanelHidden } from "../state"
import { onTabsChanged, queryTabGroups } from "../helpers/tabs"
import { closeInlineApp, escapeClosesInlineApp, isInlineApp } from "../helpers/inlineApp"

let globalAppState: IAppState

export function App() {
  const [appState, dispatch] = useReducer(stateReducer, getInitAppState())

  function updateTabsAndHistory(init = false) {
    console.log("updateTabsAndHistory")

    chrome.tabs.query({}, (tabs) => {
      const offset = 1000 * 60 * 60 * 24 * 60 //1000ms * 60sec *  60min * 24h * 60d
      const startTime = Date.now() - offset
      const openedTabs = tabs.reverse()
      dispatch({
        type: Action.SetTabsAndHistory,
        tabs: openedTabs,
        history: []
      })

      chrome.history.search({ text: "", maxResults: 10000, startTime }, function(data) {
        console.log(data.slice(0, 3))
        const historyItems = filterIrrelevantHistory(data)
        dispatch({
          type: Action.SetTabsAndHistory,
          tabs: openedTabs,
          history: historyItems //filterOpenedTabsFromHistory(tabs, data)
        })

        if (init) {
          tryToCreateWelcomeFolder(appState, historyItems, dispatch)
        }
      })
    })
  }

  useEffect(() => {
    // hack for getting last instance of appState in "getBC().onmessage" callback
    globalAppState = appState
  })

  useEffect(() => {
    updateTabsAndHistory(true)

    // tabs, windows and Chrome tab groups shown in the Open tabs panel
    const refreshTabs = () => {
      chrome.tabs.query({}, (tabs) => dispatch({ type: Action.UpdateAppState, newState: { tabs } }))
      queryTabGroups(tabGroups => dispatch({ type: Action.UpdateAppState, newState: { tabGroups } }))
    }
    chrome.windows.getCurrent(w => dispatch({ type: Action.UpdateAppState, newState: { currentWindowId: w.id } }))
    queryTabGroups(tabGroups => dispatch({ type: Action.UpdateAppState, newState: { tabGroups } }))
    onTabsChanged(refreshTabs)

    // the browser's Tabme side panel (toolbar icon, Alt+T): while it's open in this window, the dashboard's own panel
    // is hidden, so there are never two panels (like the store version)
    const onSidePanelVisibility = (visible: boolean) => {
      if (visible) {
        dispatch({ type: Action.UpdateAppState, newState: { nativePanelOpen: true, panelHiddenByNative: true } })
      } else if (globalAppState.nativePanelOpen) {
        dispatch({ type: Action.UpdateAppState, newState: { nativePanelOpen: false } })
      }
    }
    chrome.windows.getCurrent(win => {
      if (win.id === undefined || isInlineApp) {
        return
      }
      const requestVisibility = () => {
        chrome.runtime.sendMessage({ type: "get-sidepanel-visibility", windowId: win.id }, (response) => {
          if (!chrome.runtime.lastError && typeof response?.visible === "boolean") {
            onSidePanelVisibility(response.visible)
          }
        })
      }
      chrome.runtime.onMessage.addListener((message) => {
        if (message?.type === "sidepanel-visibility" && message.windowId === win.id) {
          onSidePanelVisibility(message.visible)
        }
      })
      requestVisibility()
      window.addEventListener("focus", requestVisibility)
      document.addEventListener("visibilitychange", () => !document.hidden && requestVisibility())
    })

    chrome.runtime.sendMessage({ type: "get-last-active-tabs" }, function(response) {
      if (chrome.runtime.lastError) {
        return // the background worker is not ready yet, active tabs will come with the next update
      }
      console.log('init', response)
      dispatch({ type: Action.UpdateAppState, newState: { lastActiveTabIds: response?.tabs ?? [] } })
    })

    getBC().onmessage = function(ev: MessageEvent) {
      console.log(ev)
      if (ev.data?.type === "folders-updated") {
        // take data saved by other Tabme tabs or the side panel, except data changed in this tab and not saved yet
        loadExternalChanges(globalAppState, (changed) => {
          if (changed.spaces) {
            if (changed.spaces.length === 0) {
              delete changed.spaces
            } else if (!changed.spaces.some(s => s.id === globalAppState.currentSpaceId)) {
              changed.currentSpaceId = changed.spaces[0].id
            }
          }
          if (Object.keys(changed).length > 0) {
            // other Tabme tab already saved this data, so we don't need to save it again
            dispatch({ type: Action.InitFolders, newState: changed, ignoreSaving: true })
          }
        })
      }

      if (ev.data?.type === "last-active-tabs-updated") {
        dispatch({ type: Action.UpdateAppState, newState: { lastActiveTabIds: ev.data.tabs } })
      }
    }

    // show a warning when data can't be saved (e.g. the browser storage is full)
    onSaveResult((success) => {
      if (globalAppState.saveFailed === success) {
        dispatch({ type: Action.UpdateAppState, newState: { saveFailed: !success } })
      }
    })

    if (isInlineApp) {
      // the inline Tabme (Alt+I) over a web page: Escape closes it unless a menu, dialog or field takes the key.
      // Checked in the capture phase, before those handlers close what's open.
      document.body.classList.add("inlineapp")
      window.addEventListener("keydown", (e) => {
        if (escapeClosesInlineApp(e, globalAppState.search)) {
          e.preventDefault()
          closeInlineApp("escape")
        }
      }, true)
    }

    // Enable Dev mode via browser console
    window.devMode = () => {
      dispatch({ type: Action.UpdateAppState, newState: { devMode: true } })
      showMessage("DevMode enabled", dispatch)
    }
  }, [])

  return (
    <DispatchContext.Provider value={{ dispatch }}>
      <div className={"app app--panel-" + appState.panelPosition + (isLocalPanelHidden(appState) ? " collapsible-sidebar" : "")}>
        <Notification appState={appState}/>
        {
          appState.page === "import"
            ? <Welcome appState={appState}/>
            : <>
              <Sidebar appState={appState}/>
              <Bookmarks appState={appState}/>
              <KeyboardSearch search={appState.search} appState={appState}/>
              <ExternalDrop/>
            </>
        }
      </div>
    </DispatchContext.Provider>
  )
}

declare global {
  interface Window {
    devMode: () => void
  }
}