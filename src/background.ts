import { isTabmeTab } from "./newtab/helpers/isTabmeTab"

const MAX_LAST_ACTIVE_TABS_COUNT = 3

////////////////////////////////////////////////////////
// opening Tabme dashboard
// (clicking on extension icon opens popup, see "action.default_popup" in manifest.json)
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
// keyboard shortcuts, see "commands" in manifest.json
chromeAny.commands?.onCommand.addListener((command: string, tab?: chrome.tabs.Tab) => {
  if (command === "open_tabme") {
    openTabmeDashboard()
  } else if (command === "toggle_sidebar") {
    if (!chromeAny.sidePanel) {
      return
    }
    // sidePanel.open() must be called synchronously in the user gesture handler
    if (tab?.windowId !== undefined) {
      chromeAny.sidePanel.open({ windowId: tab.windowId })
    } else {
      chrome.windows.getCurrent((w) => w.id !== undefined && chromeAny.sidePanel.open({ windowId: w.id }))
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