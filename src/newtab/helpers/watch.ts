// Watching links for changes: a link can be watched on its own, or with all the links of its folder.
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
}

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

/** the watched pages: page key -> URL */
export function getWatchedUrls(folders: IFolder[]): Map<string, string> {
  const result = new Map<string, string>()
  folders.forEach(folder => {
    if (folder.archived) {
      return
    }
    folder.items.forEach(item => {
      if (!item.archived && isItemWatched(item, folder)) {
        result.set(watchKey(item.url), item.url)
      }
    })
  })
  return result
}
