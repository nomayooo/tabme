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
// the toolbar icon (and Alt+T) opens Tabme in the browser side panel, like the store version (1.61).
// (the click is handled here instead of Chrome's openPanelOnActionClick setting, which was not always applied)
// A Tabme dashboard hides its own Open tabs panel while the side panel is open in its window: the background
// tells it when the side panel opens and closes.

// windows with an open side panel: the side panel page connects with a port named "sidepanel:<windowId>"
const windowsWithSidePanel = new Set<number>()

function publishSidePanelVisibility(windowId: number) {
  const message = { type: "sidepanel-visibility", windowId, visible: windowsWithSidePanel.has(windowId) }
  chrome.runtime.sendMessage(message, () => void chrome.runtime.lastError)
}

function setSidePanelOpen(windowId: number, open: boolean) {
  if (windowsWithSidePanel.has(windowId) === open) {
    return
  }
  if (open) {
    windowsWithSidePanel.add(windowId)
  } else {
    windowsWithSidePanel.delete(windowId)
  }
  publishSidePanelVisibility(windowId)
}

chrome.runtime.onConnect.addListener(port => {
  if (!port.name.startsWith("sidepanel:")) {
    return
  }
  const windowId = parseInt(port.name.slice("sidepanel:".length), 10)
  setSidePanelOpen(windowId, true)
  port.onDisconnect.addListener(() => setSidePanelOpen(windowId, false))
})

// newer Chrome versions also tell when the side panel opens and closes
chromeAny.sidePanel?.onOpened?.addListener((info: { windowId: number }) => setSidePanelOpen(info.windowId, true))
chromeAny.sidePanel?.onClosed?.addListener((info: { windowId: number }) => setSidePanelOpen(info.windowId, false))
chrome.windows.onRemoved.addListener(windowId => windowsWithSidePanel.delete(windowId))

async function isSidePanelOpen(windowId: number): Promise<boolean> {
  if (windowsWithSidePanel.has(windowId)) {
    return true
  }
  // the worker may have been restarted: ask Chrome for open side panels
  try {
    const contexts = await chromeAny.runtime.getContexts?.({ contextTypes: ["SIDE_PANEL"], windowIds: [windowId] })
    return (contexts?.length ?? 0) > 0
  } catch (e) {
    return false
  }
}

// must be called right away, while the click or keyboard shortcut counts as a user action
function openSidePanel(windowId: number | undefined) {
  if (windowId === undefined || !chromeAny.sidePanel) {
    return
  }
  chromeAny.sidePanel.open({ windowId })
    .then(() => setSidePanelOpen(windowId, true))
    .catch((e: any) => console.error("Could not open Tabme side panel", e))
}

function closeSidePanel(windowId: number | undefined) {
  if (windowId === undefined || !chromeAny.sidePanel?.close) {
    return
  }
  chromeAny.sidePanel.close({ windowId })
    .then(() => setSidePanelOpen(windowId, false))
    .catch((e: any) => console.error("Could not close Tabme side panel", e))
}

// the click goes to action.onClicked only when Chrome doesn't open the panel by itself
chromeAny.sidePanel?.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => undefined)
chromeAny.action?.onClicked.addListener((tab: chrome.tabs.Tab) => openSidePanel(tab.windowId))

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "get-sidepanel-visibility") {
    isSidePanelOpen(message.windowId).then(visible => sendResponse({ visible }))
    return true // the response is sent later
  }
  if (message?.type === "close-sidepanel") {
    closeSidePanel(message.windowId ?? sender.tab?.windowId)
  }
  return false
})

////////////////////////////////////////////////////////
// inline Tabme (Alt+I): the dashboard in a pop-up over the current web page, like the store version.
// The shortcut grants activeTab, so the script can be injected without access to all websites.
// Pages where extensions can't run (chrome://, the Web Store, other Tabme pages...) get the Tabme tab instead.

function canInjectInto(url: string | undefined): boolean {
  if (!url || !/^(https?|file):/.test(url)) {
    return false
  }
  return !/^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)/.test(url)
}

function toggleInlineApp(tab: chrome.tabs.Tab | undefined) {
  if (!tab?.id || isTabmeTab(tab)) {
    return // a Tabme tab is already the dashboard
  }
  if (!canInjectInto(tab.url) || !chromeAny.scripting) {
    openTabmeDashboard()
    return
  }
  const tabId = tab.id
  chromeAny.scripting.executeScript({
    target: { tabId },
    func: () => {
      const w = window as any
      if (typeof w.__tabmeEmbedToggle === "function") {
        w.__tabmeEmbedToggle()
        return true
      }
      w.__tabmeEmbedPendingOpen = true // embed.js opens Tabme as soon as it's loaded
      return false
    }
  }).then((results: { result?: boolean }[]) => {
    if (!results?.[0]?.result) {
      return chromeAny.scripting.executeScript({ target: { tabId }, files: ["js/embed.js"] })
    }
  }).catch((e: unknown) => {
    console.log("inline Tabme is not available on this page", e)
    openTabmeDashboard()
  })
}

////////////////////////////////////////////////////////
// keyboard shortcuts, see "commands" in manifest.json
chromeAny.commands?.onCommand.addListener((command: string, tab?: chrome.tabs.Tab) => {
  if (command === "open_tabme") {
    openTabmeDashboard()
  } else if (command === "open_inline_app") {
    if (tab) {
      toggleInlineApp(tab)
    } else {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => toggleInlineApp(tabs[0]))
    }
  } else if (command === "toggle_panel") {
    // Alt+T is the same as a click on the toolbar icon
    openSidePanel(tab?.windowId)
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