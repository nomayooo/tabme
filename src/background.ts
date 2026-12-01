import { isTabmeTab } from "./newtab/helpers/isTabmeTab"

const MAX_LAST_ACTIVE_TABS_COUNT = 3

////////////////////////////////////////////////////////
// opening Tabme dashboard
const chromeAny: any = chrome

function openTabmeDashboard() {
  chrome.tabs.query({}, (tabs) => {
    const existing = tabs.find(t => isTabmeTab(t))
    if (existing && existing.id) {
      chrome.tabs.update(existing.id, { active: true })
      chrome.windows.update(existing.windowId, { focused: true })
    } else {
      chrome.tabs.create({ url: chrome.runtime.getURL("newtab.html") })
    }
  })
}

////////////////////////////////////////////////////////
// the toolbar icon (and Alt+T) opens Tabme in the browser side panel
function enableSidePanelOnActionClick() {
  chromeAny.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true })
    .catch((e: any) => console.error("Could not configure side panel", e))
}

chrome.runtime.onInstalled.addListener(enableSidePanelOnActionClick)
chrome.runtime.onStartup.addListener(enableSidePanelOnActionClick)

////////////////////////////////////////////////////////
// keyboard shortcuts, see "commands" in manifest.json
chromeAny.commands?.onCommand.addListener((command: string, tab?: chrome.tabs.Tab) => {
  if (command === "open_tabme") {
    openTabmeDashboard()
  } else if (command === "toggle_panel") {
    if (tab && tab.id !== undefined && isTabmeTab(tab)) {
      // the Tabme dashboard has its own Open tabs panel
      chrome.runtime.sendMessage({ type: "toggle-tabs-panel", tabId: tab.id }, () => void chrome.runtime.lastError)
    } else if (chromeAny.sidePanel) {
      // must be called right away, while the keyboard shortcut counts as a user action
      const windowId = tab?.windowId
      if (windowId !== undefined) {
        chromeAny.sidePanel.open({ windowId }).catch((e: any) => console.error("Could not open Tabme side panel", e))
      }
    }
  }
})

////////////////////////////////////////////////////////
// watching last active tabs
const bc = new BroadcastChannel("sync-state-channel")

let lastActiveTabIds: number[] = []

function addLastActiveTabId(tabId: number) {
  const newLastActiveTabs = [tabId, ...lastActiveTabIds]
  if (newLastActiveTabs.length > 3) {
    newLastActiveTabs.length = MAX_LAST_ACTIVE_TABS_COUNT
  }
  lastActiveTabIds = newLastActiveTabs
}

chrome.tabs.onActivated.addListener((activeInfo => {
  chrome.tabs.get(activeInfo.tabId, (t) => {
    if (t.id !== undefined && !isTabmeTab(t)) {
      addLastActiveTabId(t.id)
      bc.postMessage({ type: "last-active-tabs-updated", tabs: lastActiveTabIds })
    }
  })
}))

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === "get-last-active-tabs") {
      sendResponse({ type: "send-last-active-tabs", tabs: lastActiveTabIds })
    }
  }
)