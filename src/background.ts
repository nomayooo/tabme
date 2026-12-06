import { isTabmeTab } from "./newtab/helpers/isTabmeTab"
import { initWatcher } from "./watcher"
import { EDGE_HANDLE_STORAGE_KEY, hasWebsiteAccess, isEdgeHandleEnabled } from "./newtab/helpers/edgeHandle"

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
// the toolbar icon (and the side panel shortcut) opens Tabme in the browser side panel, like the store version (1.61).
// (the click is handled here instead of Chrome's openPanelOnActionClick setting, which was not always applied)
// A Tabme dashboard hides its own Open tabs panel while the side panel is open in its window: the background
// tells it when the side panel opens and closes.

// windows with an open side panel: the side panel page connects with a port named "sidepanel:<windowId>"
const windowsWithSidePanel = new Set<number>()

// left or right, as set in Chrome
async function getSidePanelSide(): Promise<"left" | "right"> {
  try {
    const layout = await chromeAny.sidePanel?.getLayout?.()
    return layout?.side === "left" ? "left" : "right"
  } catch (e) {
    return "right"
  }
}

async function publishSidePanelVisibility(windowId: number) {
  const message = { type: "sidepanel-visibility", windowId, visible: windowsWithSidePanel.has(windowId), side: await getSidePanelSide() }
  chrome.runtime.sendMessage(message, () => void chrome.runtime.lastError)
  // the side handles on web pages of this window
  chrome.tabs.query({ windowId }, tabs => tabs.forEach(t => {
    if (t.id !== undefined && t.url && /^https?:/.test(t.url)) {
      chrome.tabs.sendMessage(t.id, message, () => void chrome.runtime.lastError)
    }
  }))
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

// the window of a shortcut pressed without a tab (e.g. while the side panel has the focus)
let lastFocusedWindowId: number | undefined
chrome.windows.getLastFocused(w => lastFocusedWindowId = chrome.runtime.lastError ? undefined : w?.id)
chrome.windows.onFocusChanged.addListener(windowId => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) {
    lastFocusedWindowId = windowId
  }
})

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
  // the side handle on a web page
  if (message?.type === "edge-handle-toggle-sidepanel") {
    const windowId = sender.tab?.windowId
    message.open ? openSidePanel(windowId) : closeSidePanel(windowId)
  }
  if (message?.type === "edge-handle-get-state") {
    const windowId = sender.tab?.windowId
    Promise.all([hasWebsiteAccess(), windowId !== undefined ? isSidePanelOpen(windowId) : false, getSidePanelSide(), getShortcutKeys()])
      .then(([access, visible, side, shortcuts]) => sendResponse({ access, visible, side, shortcuts }))
    return true
  }
  return false
})

////////////////////////////////////////////////////////
// inline Tabme (Alt+I): the dashboard in a pop-up over the current web page, like the store version.
// The shortcut grants activeTab, so the script can be injected without access to all websites.
// Pages where extensions can't run (chrome://, the Web Store, other Tabme pages...) get the Tabme tab instead.

// the browser shortcuts, for the titles of the side handle's buttons (they can be changed in the browser)
function getShortcutKeys(): Promise<{ [name: string]: string }> {
  return new Promise(resolve => chrome.commands.getAll(commands => {
    const keys: { [name: string]: string } = {}
    ;(commands || []).forEach(c => c.name && (keys[c.name] = c.shortcut || ""))
    resolve(keys)
  }))
}

function canInjectInto(url: string | undefined): boolean {
  if (!url || !/^(https?|file):/.test(url)) {
    return false
  }
  // the extension stores of Chrome and Edge don't allow extensions on their pages
  return !/^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com|microsoftedge\.microsoft\.com\/addons)/.test(url)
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
// the side handle on web pages: added to the active tab when it's shown or loaded, if websites can be accessed and
// the "Show side handle" setting is on (like the store version)

let edgeHandleEnabled = true
chrome.storage.local.get(EDGE_HANDLE_STORAGE_KEY, res => {
  edgeHandleEnabled = isEdgeHandleEnabled(res[EDGE_HANDLE_STORAGE_KEY])
})

async function addEdgeHandle(tab: chrome.tabs.Tab | undefined) {
  if (!edgeHandleEnabled || tab?.id === undefined || !canInjectInto(tab.url) || !(await hasWebsiteAccess())) {
    return
  }
  chromeAny.scripting.executeScript({ target: { tabId: tab.id }, files: ["js/embed.js"] }).catch(() => undefined)
}

function addEdgeHandleToActiveTabs() {
  chrome.tabs.query({ active: true }, tabs => tabs.forEach(addEdgeHandle))
}

chrome.tabs.onActivated.addListener(info => {
  chrome.tabs.get(info.tabId, tab => !chrome.runtime.lastError && addEdgeHandle(tab))
})
chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (tab.active && change.status === "complete") {
    addEdgeHandle(tab)
  }
})
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[EDGE_HANDLE_STORAGE_KEY]) {
    edgeHandleEnabled = isEdgeHandleEnabled(changes[EDGE_HANDLE_STORAGE_KEY].newValue)
    if (edgeHandleEnabled) {
      addEdgeHandleToActiveTabs()
    }
  }
})
chromeAny.permissions?.onAdded?.addListener(addEdgeHandleToActiveTabs)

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
    // the side panel shortcut opens the side panel, or closes it when it's open in that window
    // (decided right away: opening must happen while the key press counts as a user action)
    const windowId = tab?.windowId ?? lastFocusedWindowId
    if (windowId !== undefined && windowsWithSidePanel.has(windowId)) {
      closeSidePanel(windowId)
    } else {
      openSidePanel(windowId)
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

////////////////////////////////////////////////////////
// watching links for changes (see watcher.ts)
initWatcher()
