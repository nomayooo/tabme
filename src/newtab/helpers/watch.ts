// Watching links for changes: a link can be watched on its own, or with all the links of its folder.
// Two kinds of watches:
//  - basic: the main text of the page (helpers/fingerprint.ts)
//  - element: only the text of the elements that match the CSS selectors of the link, one per line (e.g. the
//    post count of a forum), parsed in the offscreen document (src/offscreen); each selector is compared on its
//    own and its text is short, so it is kept to show what changed
// Domain watches (IWatchDomain): every saved link on a domain or its subdomains is an element watch with the
// selectors of the domain, unless the link has its own selectors or is left out (watchDomainOff).
// The background checks watched pages every hour (see src/watcher.ts) and keeps their fingerprints in
// storage (WATCH_STORAGE_KEY), by page (normalized URL): never the text of the pages.
// No React here: also used by the background.

import { IFolder, IFolderItem } from "./types"
import { normalizeUrlForComparison } from "./url"

export const WATCH_STORAGE_KEY = "watchState"
export const WATCH_DOMAINS_KEY = "watchDomains" // saved with the app state (IWatchDomain[])
export const WATCH_CHECK_MINUTES = 60 // every hour

export interface IWatchedPage {
  seenHash?: string // fingerprint of the page when it was last seen (opened) or first checked
  seenSig?: number[]
  hash?: string // fingerprint at the last check
  checkedAt?: number
  changedAt?: number // set when the page changed since it was last seen (the dot)
  changes?: number // how many checks found a new version since it was last seen
  percent?: number // estimated share of the text changed since it was last seen
  error?: string // the last check failed
  // element watches
  selector?: string // the selectors the fingerprints were taken with, one per line (others start again)
  seenValues?: string[] // text of the elements of each selector when the page was last seen
  values?: string[] // text of the elements of each selector at the last check
}

export interface IWatchConfig {
  url: string
  selector?: string // an element watch: its selectors, one per line
}

export interface IWatchDomain {
  domain: string // e.g. example.com (also covers its subdomains)
  selector: string // CSS selectors, one per line
}

/** how a link is watched: undefined when it is not, selector for an element watch, domain when by a domain watch */
export interface IItemWatch {
  selector?: string
  domain?: string
}

export const WATCH_VALUE_MAX_LENGTH = 300

export type WatchState = { [pageKey: string]: IWatchedPage }

export function watchKey(url: string): string {
  return normalizeUrlForComparison(url)
}

export function canWatch(item: IFolderItem): boolean {
  return !item.isSection && !!item.url && /^https?:\/\//i.test(item.url)
}

/** a domain as typed: lowercase, without scheme, path, port or "www." (undefined when not a domain) */
export function normalizeDomain(text: string): string | undefined {
  let value = text.trim().toLowerCase()
  value = value.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/^www\./, "").replace(/\.$/, "")
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value) || value === "localhost" ? value : undefined
}

/** the host of a link URL, without "www." */
export function getUrlDomain(url: string): string | undefined {
  try {
    return normalizeDomain(new URL(url).hostname)
  } catch (e) {
    return undefined
  }
}

/** the domain watch that covers the URL (the most specific one), if any */
export function findWatchDomain(url: string, domains: IWatchDomain[] | undefined): IWatchDomain | undefined {
  if (!domains?.length) {
    return undefined
  }
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch (e) {
    return undefined
  }
  return domains
    .filter(d => host === d.domain || host.endsWith("." + d.domain))
    .sort((a, b) => b.domain.length - a.domain.length)[0]
}

/** the own CSS selectors of the link (one per line), undefined for none */
export function getWatchSelector(item: IFolderItem): string | undefined {
  const selectors = item.watch ? splitSelectors(item.watchSelector) : []
  return selectors.length > 0 ? selectors.join("\n") : undefined
}

/** how the link is watched: its own selectors, then its domain watch, then its own or its folder's whole-page watch */
export function getItemWatch(item: IFolderItem, folder: IFolder, domains: IWatchDomain[] | undefined): IItemWatch | undefined {
  if (!canWatch(item)) {
    return undefined
  }
  const own = getWatchSelector(item)
  if (own) {
    return { selector: own }
  }
  const domain = item.watchDomainOff ? undefined : findWatchDomain(item.url, domains)
  if (domain) {
    const selector = splitSelectors(domain.selector).join("\n")
    if (selector) {
      return { selector, domain: domain.domain }
    }
  }
  return item.watch || folder.watch ? {} : undefined
}

export function isItemWatched(item: IFolderItem, folder: IFolder, domains: IWatchDomain[] | undefined): boolean {
  return !!getItemWatch(item, folder, domains)
}

/** the CSS selectors written one per line, without empty lines */
export function splitSelectors(text: string | undefined): string[] {
  return (text ?? "").split("\n").map(s => s.trim()).filter(Boolean)
}

/** the watched pages: page key -> URL and selector (when a page is in several links, an element watch wins) */
export function getWatchedPages(folders: IFolder[], domains: IWatchDomain[] | undefined): Map<string, IWatchConfig> {
  const result = new Map<string, IWatchConfig>()
  folders.forEach(folder => {
    if (folder.archived) {
      return
    }
    folder.items.forEach(item => {
      const watch = item.archived ? undefined : getItemWatch(item, folder, domains)
      if (watch) {
        const key = watchKey(item.url)
        if (!result.get(key)?.selector) {
          result.set(key, { url: item.url, selector: watch.selector })
        }
      }
    })
  })
  return result
}

/** the watched pages: page key -> URL */
export function getWatchedUrls(folders: IFolder[], domains: IWatchDomain[] | undefined): Map<string, string> {
  const result = new Map<string, string>()
  getWatchedPages(folders, domains).forEach((config, key) => result.set(key, config.url))
  return result
}

/** a line of the selectors of an element watch: "count: .post" compares only how many elements match */
export function parseSelectorLine(line: string): { selector: string, count: boolean } {
  const match = /^count:\s*(.*)$/i.exec(line.trim())
  return match ? { selector: match[1].trim(), count: true } : { selector: line.trim(), count: false }
}

/** the text of elements, as compared and shown: single spaces, matches separated by " · " */
export function joinElementTexts(texts: string[]): string {
  return texts.map(t => t.replace(/\s+/g, " ").trim()).filter(Boolean).join(" · ")
}

/** what one selector line matches in a parsed page */
export interface ISelectorMatch {
  line: string
  selector: string
  count: boolean // a count: line (compares only how many elements match)
  matches: number
  text: string // the text compared: the joined texts of the elements, or the number of matches for a count: line
  error?: string // not a valid selector
}

/** the elements each selector line matches in a parsed page (as checks compare them; the document's scripts and styles are removed) */
export function matchSelectors(doc: Document, lines: string[]): ISelectorMatch[] {
  doc.querySelectorAll("script, style, template, noscript").forEach(n => n.remove())
  return lines.map(line => {
    const { selector, count } = parseSelectorLine(line)
    let elements: Element[]
    try {
      elements = Array.from(doc.querySelectorAll(selector))
    } catch (e) {
      return { line, selector, count, matches: 0, text: "", error: `"${selector}" is not a valid selector` }
    }
    return { line, selector, count, matches: elements.length, text: count ? String(elements.length) : joinElementTexts(elements.map(el => el.textContent || "")) }
  })
}
