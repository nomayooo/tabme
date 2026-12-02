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
// the toolbar icon (and Alt+T) opens or closes Tabme in the browser side panel
// (the click is handled here, like the store version, instead of Chrome's openPanelOnActionClick setting,
// which was not always applied)

// windows with an open side panel: the side panel page connects with a port named "sidepanel:<windowId>"
const windowsWithSidePanel = new Set<number>()

chrome.runtime.onConnect.addListener(port => {
  if (!port.name.startsWith("sidepanel:")) {
    return
  }
  const windowId = parseInt(port.name.slice("sidepanel:".length), 10)
  windowsWithSidePanel.add(windowId)
  port.onDisconnect.addListener(() => windowsWithSidePanel.delete(windowId))
})

// must be called right away, while the click or keyboard shortcut counts as a user action
function toggleSidePanel(windowId: number | undefined) {
  if (windowId === undefined || !chromeAny.sidePanel) {
    return
  }
  if (windowsWithSidePanel.has(windowId) && chromeAny.sidePanel.close) {
    chromeAny.sidePanel.close({ windowId }).catch((e: any) => console.error("Could not close Tabme side panel", e))
  } else {
    chromeAny.sidePanel.open({ windowId }).catch((e: any) => console.error("Could not open Tabme side panel", e))
  }
}

// the click goes to action.onClicked only when Chrome doesn't open the panel by itself
chromeAny.sidePanel?.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => undefined)
chromeAny.action?.onClicked.addListener((tab: chrome.tabs.Tab) => toggleSidePanel(tab.windowId))

////////////////////////////////////////////////////////
// keyboard shortcuts, see "commands" in manifest.json
chromeAny.commands?.onCommand.addListener((command: string, tab?: chrome.tabs.Tab) => {
  if (command === "open_tabme") {
    openTabmeDashboard()
  } else if (command === "toggle_panel") {
    if (tab && tab.id !== undefined && isTabmeTab(tab)) {
      // the Tabme dashboard has its own Open tabs panel
      chrome.runtime.sendMessage({ type: "toggle-tabs-panel", tabId: tab.id }, () => void chrome.runtime.lastError)
    } else {
      toggleSidePanel(tab?.windowId)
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