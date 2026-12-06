// Background part of watching links for changes (see src/newtab/helpers/watch.ts):
//  - every hour (and on "Check now") the watched pages are downloaded and fingerprinted
//  - a page whose main text differs from when it was last seen gets the "changed" dot
//  - opening a watched page in any tab clears the dot and takes a new fingerprint (rolling changes)
//  - links that start being watched get their first fingerprint right away

import { changedPercent, fingerprintHtml, PageFingerprint } from "./newtab/helpers/fingerprint"
import { getWatchedUrls, IWatchedPage, WATCH_CHECK_MINUTES, WATCH_STORAGE_KEY, watchKey, WatchState } from "./newtab/helpers/watch"
import { hasWebsiteAccess } from "./newtab/helpers/edgeHandle"
import { IFolder } from "./newtab/helpers/types"

const ALARM_NAME = "tabme-watch"
const FETCH_TIMEOUT_MS = 20000
const PARALLEL_CHECKS = 3
const SEEN_AGAIN_AFTER_MS = 60 * 1000 // opening an unchanged page again within a minute doesn't download it again

type CheckResult = PageFingerprint | { error: string }

// state changes one after the other (checks run in parallel)
let stateQueue: Promise<void> = Promise.resolve()

function updateState(modify: (state: WatchState) => void): Promise<void> {
  stateQueue = stateQueue.then(() => new Promise<void>(resolve => {
    chrome.storage.local.get(WATCH_STORAGE_KEY, res => {
      const state: WatchState = res[WATCH_STORAGE_KEY] || {}
      modify(state)
      chrome.storage.local.set({ [WATCH_STORAGE_KEY]: state }, () => resolve())
    })
  }))
  return stateQueue
}

function getState(): Promise<WatchState> {
  return new Promise(resolve => chrome.storage.local.get(WATCH_STORAGE_KEY, res => resolve(res[WATCH_STORAGE_KEY] || {})))
}

function getWatched(): Promise<Map<string, string>> {
  return new Promise(resolve => chrome.storage.local.get("folders", res => resolve(getWatchedUrls((res.folders || []) as IFolder[]))))
}

async function fetchFingerprint(url: string): Promise<CheckResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    // with the browser's cookies, so pages of sites the user is logged in to can be checked too
    const response = await fetch(url, { credentials: "include", cache: "no-store", redirect: "follow", signal: controller.signal })
    if (!response.ok) {
      return { error: `the site answered ${response.status}` }
    }
    const type = response.headers.get("content-type") || ""
    if (type && !/html|xml|text\/plain/i.test(type)) {
      return { error: "only web pages can be watched" }
    }
    return fingerprintHtml(await response.text())
  } catch (e) {
    return { error: "the page could not be loaded" }
  } finally {
    clearTimeout(timer)
  }
}

function applyCheck(page: IWatchedPage | undefined, result: CheckResult, now: number): IWatchedPage {
  if ("error" in result) {
    return { ...page, checkedAt: now, error: result.error }
  }
  if (!page?.seenHash) {
    return { seenHash: result.hash, seenSig: result.sig, hash: result.hash, checkedAt: now } // first fingerprint
  }
  if (result.hash === page.seenHash) {
    return { seenHash: page.seenHash, seenSig: page.seenSig, hash: result.hash, checkedAt: now } // as when last seen
  }
  const newVersion = result.hash !== page.hash
  return {
    seenHash: page.seenHash,
    seenSig: page.seenSig,
    hash: result.hash,
    checkedAt: now,
    changedAt: newVersion || !page.changedAt ? now : page.changedAt,
    changes: newVersion || !page.changes ? (page.changes ?? 0) + 1 : page.changes,
    percent: changedPercent(page.seenSig, result.sig)
  }
}

let checkRunning: Promise<string> | undefined

/** checks the watched pages (all of them, or the given page keys) */
export function checkWatchedPages(keys?: string[]): Promise<string> {
  const run = async (): Promise<string> => {
    if (!(await hasWebsiteAccess())) {
      return "no-access"
    }
    const watched = await getWatched()
    const list = (keys ?? Array.from(watched.keys())).filter(key => watched.has(key))
    let next = 0
    const worker = async () => {
      while (next < list.length) {
        const key = list[next++]
        const result = await fetchFingerprint(watched.get(key)!)
        const now = Date.now()
        await updateState(state => {
          state[key] = applyCheck(state[key], result, now)
        })
      }
    }
    await Promise.all(Array.from({ length: PARALLEL_CHECKS }, worker))
    if (!keys) {
      // pages that are not watched anymore
      await updateState(state => Object.keys(state).forEach(key => !watched.has(key) && delete state[key]))
    }
    return "done"
  }
  // one check at a time
  const previous = checkRunning ?? Promise.resolve("")
  const current = previous.catch(() => "").then(run)
  checkRunning = current
  return current
}

/** the page was opened: no dot anymore, and its current version is the one that was seen */
async function markSeen(key: string, url: string) {
  const result = await fetchFingerprint(url)
  const now = Date.now()
  await updateState(state => {
    const page = state[key]
    if ("error" in result) {
      // keep the last known version as seen
      state[key] = { ...page, seenHash: page?.hash ?? page?.seenHash, changedAt: undefined, changes: undefined, percent: undefined, checkedAt: now, error: result.error }
    } else {
      state[key] = { seenHash: result.hash, seenSig: result.sig, hash: result.hash, checkedAt: now }
    }
  })
}

let watchedCache: Map<string, string> | undefined

function refreshWatched() {
  getWatched().then(async watched => {
    watchedCache = watched
    // links that started being watched: their first fingerprint
    const state = await getState()
    const missing = Array.from(watched.keys()).filter(key => !state[key]?.seenHash)
    if (missing.length > 0) {
      checkWatchedPages(missing)
    }
  })
}

export function initWatcher() {
  chrome.alarms?.get(ALARM_NAME, alarm => {
    // (created again when the interval changed in an update)
    if (!alarm || alarm.periodInMinutes !== WATCH_CHECK_MINUTES) {
      chrome.alarms.create(ALARM_NAME, { delayInMinutes: 1, periodInMinutes: WATCH_CHECK_MINUTES })
    }
  })
  chrome.alarms?.onAlarm.addListener(alarm => {
    if (alarm.name === ALARM_NAME) {
      checkWatchedPages()
    }
  })

  refreshWatched()
  let refreshTimer: ReturnType<typeof setTimeout> | undefined
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.folders) {
      clearTimeout(refreshTimer as any)
      refreshTimer = setTimeout(refreshWatched, 1500)
    }
  })
  chrome.permissions?.onAdded?.addListener(() => refreshWatched())

  // a watched page was opened (from Tabme or anywhere else)
  chrome.tabs.onUpdated.addListener((_tabId, change, tab) => {
    if (change.status !== "complete" || !tab.url || !/^https?:/i.test(tab.url)) {
      return
    }
    const key = watchKey(tab.url)
    const check = async () => {
      const watched = watchedCache ?? await getWatched()
      const url = watched.get(key)
      if (!url) {
        return
      }
      const page = (await getState())[key]
      if (page?.changedAt || !page?.checkedAt || Date.now() - page.checkedAt > SEEN_AGAIN_AFTER_MS) {
        await markSeen(key, url)
      }
    }
    check()
  })

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "watch-check-now") {
      checkWatchedPages(message.keys).then(result => sendResponse({ result }))
      return true
    }
    return false
  })
}
