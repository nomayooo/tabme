import { isTabmeTab } from "./isTabmeTab"
import Tab = chrome.tabs.Tab

// Tabs of the current window that have the same URL as another tab (the first one is kept)
export function getDuplicatedTabs(cb: (value: Tab[]) => void): void {
  const tabsByUrl = new Map<string, Tab[]>()
  chrome.windows.getCurrent(chromeWindow => {
    chrome.tabs.query({ windowId: chromeWindow.id }, (tabs) => {
      tabs.reverse().forEach(t => {
        if (!t.url) {
          return
        }
        if (!tabsByUrl.has(t.url)) {
          tabsByUrl.set(t.url, [])
        }
        const groupedTabsByUrl = tabsByUrl.get(t.url)!

        //special condition to now close current tab with Tabme but close all others
        if (isTabmeTab(t) && t.active) {
          groupedTabsByUrl.unshift(t)
        } else {
          groupedTabsByUrl.push(t)
        }
      })
      const duplicatedTabs: Tab[] = []
      tabsByUrl.forEach(groupedTabs => {
        for (let i = 1; i < groupedTabs.length; i++) {
          const duplicatedTab = groupedTabs[i]
          if (duplicatedTab.id) {
            duplicatedTabs.push(duplicatedTab)
          }
        }
      })
      cb(duplicatedTabs)
    })
  })
}

export type TabGroupInfo = {
  id: number
  title: string
  color: string // Chrome tab group color name
  collapsed: boolean
  windowId: number
}

// colors of Chrome tab groups
// Chrome's tab group colors, as the store version (1.61) shows them
export const TAB_GROUP_COLORS: { [name: string]: string } = {
  grey: "rgb(145, 145, 145)",
  blue: "rgb(66, 133, 244)",
  red: "rgb(234, 67, 53)",
  yellow: "rgb(251, 188, 4)",
  green: "rgb(52, 168, 83)",
  pink: "rgb(249, 171, 211)",
  purple: "rgb(161, 136, 229)",
  cyan: "rgb(36, 176, 244)",
  orange: "rgb(255, 138, 34)"
}

// background of a tab group's card in the Open tabs panel
export const TAB_GROUP_TINTS: { [name: string]: string } = {}
Object.keys(TAB_GROUP_COLORS).forEach(color => {
  TAB_GROUP_TINTS[color] = TAB_GROUP_COLORS[color].replace("rgb(", "rgba(").replace(")", ", 0.15)")
})

export function getGroupId(tab: Tab): number {
  const groupId = (tab as any).groupId
  return typeof groupId === "number" ? groupId : -1
}

export function queryTabGroups(callback: (groups: TabGroupInfo[]) => void) {
  const chromeAny: any = chrome
  if (!chromeAny.tabGroups) {
    callback([])
    return
  }
  chromeAny.tabGroups.query({}, (groups: any[]) => {
    callback((groups || []).map(g => ({ id: g.id, title: g.title || "", color: g.color || "grey", collapsed: !!g.collapsed, windowId: g.windowId })))
  })
}

// subscribes to changes of tabs, windows and tab groups; returns unsubscribe function
export function onTabsChanged(listener: () => void): () => void {
  const chromeAny: any = chrome
  const onUpdated = (_id: number, info: chrome.tabs.TabChangeInfo) => {
    const i: any = info
    if (i.url || i.title || i.favIconUrl || i.status === "complete" || i.audible !== undefined
      || i.pinned !== undefined || i.groupId !== undefined || i.mutedInfo !== undefined) {
      listener()
    }
  }
  const events: { event: any, fn: any }[] = [
    { event: chrome.tabs.onCreated, fn: listener },
    { event: chrome.tabs.onRemoved, fn: listener },
    { event: chrome.tabs.onActivated, fn: listener },
    { event: chrome.tabs.onMoved, fn: listener },
    { event: chrome.tabs.onAttached, fn: listener },
    { event: chrome.tabs.onDetached, fn: listener },
    { event: chrome.tabs.onUpdated, fn: onUpdated },
    { event: chrome.windows.onFocusChanged, fn: listener },
    { event: chrome.windows.onRemoved, fn: listener }
  ]
  if (chromeAny.tabGroups) {
    events.push({ event: chromeAny.tabGroups.onCreated, fn: listener })
    events.push({ event: chromeAny.tabGroups.onUpdated, fn: listener })
    events.push({ event: chromeAny.tabGroups.onRemoved, fn: listener })
  }
  events.forEach(e => e.event?.addListener(e.fn))
  return () => events.forEach(e => e.event?.removeListener(e.fn))
}
