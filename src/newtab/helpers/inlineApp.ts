import React from "react"
import { findTabByURL } from "./utils"

// Tabme opened with Alt+I runs inside an iframe on top of a web page (see src/embed/embed.ts), like the store
// version's "inline app". The page that hosts the iframe is the current tab.

export const isInlineApp = (() => {
  try {
    return window.self !== window.top
  } catch (e) {
    return true // a cross-origin parent can't be read
  }
})()

/** asks the host page to hide the inline Tabme */
export function closeInlineApp(reason: string) {
  if (isInlineApp) {
    window.parent.postMessage({ type: "tabme-embed-close", reason }, "*")
  }
}

/**
 * Opens a bookmark the way a plain click does: switches to its open tab, or opens it in the current tab
 * (or in a new tab, per the setting). In the inline Tabme the current tab is the page under it, which is then closed.
 */
export function openBookmarkUrl(url: string, tabs: chrome.tabs.Tab[], inNewTab: boolean) {
  const tab = findTabByURL(url, tabs)
  chrome.tabs.getCurrent(current => {
    if (tab?.id) {
      if (isInlineApp && current?.id === tab.id) {
        closeInlineApp("same-tab")
        return
      }
      chrome.tabs.update(tab.id, { active: true })
      chrome.windows.update(tab.windowId, { focused: true })
      closeInlineApp("open")
    } else if (inNewTab) {
      chrome.tabs.create({ url })
      closeInlineApp("open")
    } else if (current?.id) {
      chrome.tabs.update(current.id, { url })
    }
  })
}

/** true when Escape should close the inline Tabme: nothing in it (menu, dialog, edit field, search) takes the key */
export function escapeClosesInlineApp(e: KeyboardEvent, search: string): boolean {
  if (!isInlineApp || e.key !== "Escape" || search) {
    return false
  }
  const active = document.activeElement as HTMLElement | null
  // the empty bookmark search has the focus when Tabme opens: Escape closes from there, but not from other fields
  const emptySearch = active?.matches("input.search") && !(active as HTMLInputElement).value
  if (active && !emptySearch && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)) {
    return false
  }
  return !document.querySelector(".modal-overlay, .dropdown-menu, .dragging")
}

// ---- the page under the inline Tabme: it can be added to a folder with a double-click on the folder's placeholder ----

let hostPage: chrome.tabs.Tab | undefined
const hostPageListeners = new Set<(tab: chrome.tabs.Tab | undefined) => void>()

function setHostPage(tab: chrome.tabs.Tab | undefined) {
  hostPage = tab
  hostPageListeners.forEach(listener => listener(tab))
}

if (isInlineApp && typeof chrome !== "undefined" && chrome.tabs?.getCurrent) {
  // in the iframe, the current tab is the web page that hosts it
  chrome.tabs.getCurrent(tab => setHostPage(chrome.runtime.lastError ? undefined : tab))
  chrome.tabs.onUpdated?.addListener((tabId, _change, tab) => {
    if (hostPage && tabId === hostPage.id) {
      setHostPage(tab) // its title and icon can change after the page was loaded
    }
  })
}

/** the web page under the inline Tabme (undefined outside of it) */
export function useHostPage(): chrome.tabs.Tab | undefined {
  const [tab, setTab] = React.useState(hostPage)
  React.useEffect(() => {
    hostPageListeners.add(setTab)
    setTab(hostPage)
    return () => {
      hostPageListeners.delete(setTab)
    }
  }, [])
  return tab
}
