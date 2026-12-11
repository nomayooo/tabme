// Watching links for changes: a link can be watched on its own, or with all the links of its folder.
// Two kinds of watches:
//  - basic: the main text of the page (helpers/fingerprint.ts)
//  - element: only the text of the elements that match the CSS selectors of the link, one per line (e.g. the
//    post count of a forum), parsed in the offscreen document (src/offscreen); each selector is compared on its
//    own and its text is short, so it is kept to show what changed
// The background checks watched pages every hour (see src/watcher.ts) and keeps their fingerprints in
// storage (WATCH_STORAGE_KEY), by page (normalized URL): never the text of the pages.
// No React here: also used by the background.

import { IFolder, IFolderItem } from "./types"
import { normalizeUrlForComparison } from "./url"

export const WATCH_STORAGE_KEY = "watchState"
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

export const WATCH_VALUE_MAX_LENGTH = 300

export type WatchState = { [pageKey: string]: IWatchedPage }

export function watchKey(url: string): string {
  return normalizeUrlForComparison(url)
}

export function canWatch(item: IFolderItem): boolean {
  return !item.isSection && !!item.url && /^https?:\/\//i.test(item.url)
}

export function isItemWatched(item: IFolderItem, folder: IFolder): boolean {
  return canWatch(item) && (!!item.watch || !!folder.watch)
}

/** the CSS selectors written one per line, without empty lines */
export function splitSelectors(text: string | undefined): string[] {
  return (text ?? "").split("\n").map(s => s.trim()).filter(Boolean)
}

/** the CSS selectors of an element watch of the link (one per line), undefined for a basic watch */
export function getWatchSelector(item: IFolderItem): string | undefined {
  const selectors = item.watch ? splitSelectors(item.watchSelector) : []
  return selectors.length > 0 ? selectors.join("\n") : undefined
}

/** the watched pages: page key -> URL and selector (when a page is in several links, an element watch wins) */
export function getWatchedPages(folders: IFolder[]): Map<string, IWatchConfig> {
  const result = new Map<string, IWatchConfig>()
  folders.forEach(folder => {
    if (folder.archived) {
      return
    }
    folder.items.forEach(item => {
      if (!item.archived && isItemWatched(item, folder)) {
        const key = watchKey(item.url)
        const selector = getWatchSelector(item)
        if (!result.get(key)?.selector) {
          result.set(key, { url: item.url, selector })
        }
      }
    })
  })
  return result
}

/** the watched pages: page key -> URL */
export function getWatchedUrls(folders: IFolder[]): Map<string, string> {
  const result = new Map<string, string>()
  getWatchedPages(folders).forEach((config, key) => result.set(key, config.url))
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
