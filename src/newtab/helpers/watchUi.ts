import React from "react"
import { IWatchedPage, WATCH_STORAGE_KEY, watchKey, WatchState } from "./watch"
import { hasWebsiteAccess, WEBSITE_ACCESS } from "./edgeHandle"
import { ActionDispatcher } from "../state"
import { showMessage } from "./actions"

// the fingerprints of watched pages, as the background keeps them (one storage listener for the whole page)
let watchState: WatchState = {}
const listeners = new Set<(state: WatchState) => void>()

if (typeof chrome !== "undefined" && chrome.storage?.local) {
  chrome.storage.local.get(WATCH_STORAGE_KEY, res => {
    watchState = res[WATCH_STORAGE_KEY] || {}
    listeners.forEach(l => l(watchState))
  })
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[WATCH_STORAGE_KEY]) {
      watchState = changes[WATCH_STORAGE_KEY].newValue || {}
      listeners.forEach(l => l(watchState))
    }
  })
}

export function useWatchState(): WatchState {
  const [state, setState] = React.useState(watchState)
  React.useEffect(() => {
    listeners.add(setState)
    setState(watchState)
    return () => {
      listeners.delete(setState)
    }
  }, [])
  return state
}

export function getWatchedPage(state: WatchState, url: string): IWatchedPage | undefined {
  return state[watchKey(url)]
}

function formatDate(time: number): string {
  const date = new Date(time)
  const today = new Date().toDateString() === date.toDateString()
  return today
    ? "today " + date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { day: "numeric", month: "short" }) + ", " + date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

/** tooltip of the watch indicator of a link */
export function describeWatchedPage(page: IWatchedPage | undefined, byFolder: boolean): string {
  const watching = byFolder ? "Watched with its folder" : "Watching for changes"
  if (!page?.checkedAt) {
    return `${watching} · not checked yet`
  }
  if (page.changedAt) {
    const times = page.changes && page.changes > 1 ? ` · ${page.changes} changes since you last looked` : ""
    const share = page.percent !== undefined ? ` · about ${Math.max(1, page.percent)}% of the text` : ""
    return `Changed ${formatDate(page.changedAt)}${share}${times}. Open it to mark it as seen.`
  }
  if (page.error) {
    return `${watching} · last check failed: ${page.error}`
  }
  return `${watching} · no changes since you last looked · checked ${formatDate(page.checkedAt)}`
}

/** watching needs access to websites (to download the pages): asked for when the user starts watching */
export function ensureWebsiteAccess(): Promise<boolean> {
  return hasWebsiteAccess().then(granted => granted || new Promise<boolean>(resolve => {
    chrome.permissions.request(WEBSITE_ACCESS, ok => resolve(!chrome.runtime.lastError && !!ok))
  }))
}

/** asks the background to check pages now (all watched pages when no URLs are given) */
export function checkPagesNow(dispatch: ActionDispatcher, urls?: string[]) {
  showMessage(urls && urls.length === 1 ? "Checking the page for changes…" : "Checking watched pages for changes…", dispatch)
  chrome.runtime.sendMessage({ type: "watch-check-now", keys: urls?.map(watchKey) }, response => {
    if (chrome.runtime.lastError) {
      return
    }
    showMessage(response?.result === "no-access"
      ? "Allow access to websites in Settings to check pages for changes"
      : "Check finished", dispatch)
  })
}
