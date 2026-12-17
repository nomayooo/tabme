import React from "react"
import { IFolder } from "./types"
import { canWatch, findWatchDomain, getWatchedUrls, getWatchSelector, ISelectorMatch, IWatchedPage, matchSelectors, parseSelectorLine, splitSelectors, WATCH_DOMAINS_KEY, WATCH_STORAGE_KEY, watchKey, WatchState } from "./watch"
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

function shorten(text: string | undefined, max = 60): string {
  const value = (text ?? "").trim()
  return value.length > max ? value.slice(0, max - 1) + "…" : value
}

/** tooltip of the watch indicator of a link (selector: an element watch, its selectors one per line) */
export function describeWatchedPage(page: IWatchedPage | undefined, byFolder: boolean, selector?: string, domain?: string): string {
  const selectors = splitSelectors(selector)
  // with several selectors, each text is shown after its selector
  const label = (i: number) => selectors.length > 1 ? `${selectors[i]}: ` : ""
  const elements = selectors.length > 1 ? `${selectors.length} elements` : `the element "${selector}"`
  const watching = domain ? `Watched with ${domain}: ${elements}`
    : selectors.length > 1 ? `Watching ${elements}`
      : selector ? `Watching ${elements}` : byFolder ? "Watched with its folder" : "Watching for changes"
  if (!page?.checkedAt || (page.selector || undefined) !== selector) {
    return `${watching} · not checked yet`
  }
  if (page.changedAt) {
    const times = page.changes && page.changes > 1 ? ` · ${page.changes} changes since you last looked` : ""
    if (selector) {
      // only the elements that changed
      const changes = selectors
        .map((_s, i) => page.seenValues?.[i] !== page.values?.[i] ? `${label(i)}"${shorten(page.seenValues?.[i])}" → "${shorten(page.values?.[i])}"` : "")
        .filter(Boolean)
      return `Changed ${formatDate(page.changedAt)}: ${changes.join(" · ")}${times}${domain ? ` · watched with ${domain}` : ""}. Open it to mark it as seen.`
    }
    const share = page.percent !== undefined ? ` · about ${Math.max(1, page.percent)}% of the text` : ""
    return `Changed ${formatDate(page.changedAt)}${share}${times}. Open it to mark it as seen.`
  }
  if (page.error) {
    return `${watching} · last check failed: ${page.error}`
  }
  const now = selector && page.values ? ` · now ${selectors.map((_s, i) => `${label(i)}"${shorten(page.values?.[i])}"`).join(", ")}` : ""
  return `${watching}${now} · no changes since you last looked · checked ${formatDate(page.checkedAt)}`
}

/** checks the CSS selectors typed for an element watch (one per line): the selectors joined by new lines, or an error */
export function validateSelectors(text: string): { selector: string } | { error: string } {
  const selectors = splitSelectors(text)
  if (selectors.length === 0) {
    return { error: "Type a CSS selector, e.g. .post-count" }
  }
  for (const line of selectors) {
    const s = parseSelectorLine(line).selector
    try {
      if (s === "") {
        throw new Error("empty")
      }
      document.createDocumentFragment().querySelector(s)
    } catch (e) {
      return { error: selectors.length > 1 ? `"${s}" is not a valid CSS selector` : "This is not a valid CSS selector" }
    }
  }
  return { selector: selectors.join("\n") }
}

/** how many saved links are watched with a domain watch */
export function countDomainLinks(folders: IFolder[], domain: string): number {
  const keys = new Set<string>()
  folders.forEach(folder => !folder.archived && folder.items.forEach(item => {
    // (not the links left out or with their own selectors)
    if (!item.archived && canWatch(item) && !item.watchDomainOff && !getWatchSelector(item) && findWatchDomain(item.url, [{ domain, selector: "" }])) {
      keys.add(watchKey(item.url))
    }
  }))
  return keys.size
}

/** watching needs access to websites (to download the pages): asked for when the user starts watching */
export function ensureWebsiteAccess(): Promise<boolean> {
  return hasWebsiteAccess().then(granted => granted || new Promise<boolean>(resolve => {
    chrome.permissions.request(WEBSITE_ACCESS, ok => resolve(!chrome.runtime.lastError && !!ok))
  }))
}

/** asks the background to check pages now (all watched pages when no URLs are given); resolves when done */
export function checkPagesNow(dispatch: ActionDispatcher, urls?: string[]): Promise<void> {
  showMessage(urls && urls.length === 1 ? "Checking the page for changes…" : "Checking watched pages for changes…", dispatch)
  const keys = urls?.map(watchKey)
  return new Promise(resolve => chrome.runtime.sendMessage({ type: "watch-check-now", keys }, response => {
    if (chrome.runtime.lastError) {
      resolve()
      return
    }
    if (response?.result === "no-access") {
      showMessage("Allow access to websites in Settings to check pages for changes", dispatch)
      resolve()
      return
    }
    chrome.storage.local.get([WATCH_STORAGE_KEY, "folders", WATCH_DOMAINS_KEY], res => {
      const state: WatchState = res[WATCH_STORAGE_KEY] || {}
      // only pages that are watched now (the same count as the "Check now" button)
      const checked = keys ?? Array.from(getWatchedUrls(res.folders || [], res[WATCH_DOMAINS_KEY] || []).keys())
      const changed = checked.filter(key => state[key]?.changedAt).length
      showMessage(changed === 0 ? "Check finished: no changes"
        : `Check finished: ${changed} ${changed === 1 ? "page has" : "pages have"} changed`, dispatch)
      resolve()
    })
  }))
}

/** the time of the last check of the given pages */
export function getLastCheck(state: WatchState, keys: string[]): number | undefined {
  const times = keys.map(key => state[key]?.checkedAt).filter((t): t is number => !!t)
  return times.length > 0 ? Math.max(...times) : undefined
}

export { formatDate as formatWatchDate }

// pages downloaded for selector previews, by URL (for a minute: typing a selector doesn't download the page again)
const previewPages = new Map<string, { at: number, html: Promise<string> }>()
const PREVIEW_CACHE_MS = 60 * 1000

function downloadPage(url: string): Promise<string> {
  const cached = previewPages.get(url)
  if (cached && Date.now() - cached.at < PREVIEW_CACHE_MS) {
    return cached.html
  }
  // as the background checks it: with the browser's cookies, without running the page
  const html = fetch(url, { credentials: "include", cache: "no-store", redirect: "follow" }).then(response => {
    if (!response.ok) {
      throw new Error(`the site answered ${response.status}`)
    }
    return response.text()
  })
  previewPages.set(url, { at: Date.now(), html })
  html.catch(() => previewPages.delete(url))
  return html
}

/** what the selectors (one per line) match on the page, as a check would see it */
export async function previewSelectors(url: string, text: string): Promise<ISelectorMatch[] | { error: string }> {
  let html: string
  try {
    html = await downloadPage(url)
  } catch (e) {
    return { error: /answered/.test(String((e as Error)?.message)) ? `Can't preview: ${(e as Error).message}` : "Can't preview: the page could not be loaded" }
  }
  return matchSelectors(new DOMParser().parseFromString(html, "text/html"), splitSelectors(text))
}

/** a saved link watched with a domain watch, to preview its selectors on */
export function findDomainLink(folders: IFolder[], domain: string): string | undefined {
  for (const folder of folders) {
    for (const item of folder.archived ? [] : folder.items) {
      if (!item.archived && canWatch(item) && findWatchDomain(item.url, [{ domain, selector: "" }])) {
        return item.url
      }
    }
  }
  return undefined
}
