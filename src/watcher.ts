// Background part of watching links for changes (see src/newtab/helpers/watch.ts):
//  - every hour (and on "Check now") the watched pages are downloaded and fingerprinted
//  - a page whose main text differs from when it was last seen gets the "changed" dot
//  - opening a watched page in any tab clears the dot and takes a new fingerprint (rolling changes)
//  - links that start being watched get their first fingerprint right away
//  - element watches compare only the text of the elements matching their CSS selector, found by the
//    offscreen document (src/offscreen), as the service worker can't parse HTML

import { changedPercent, fingerprintHtml, fingerprintText, PageFingerprint } from "./newtab/helpers/fingerprint"
import { getWatchedPages, IWatchConfig, IWatchedPage, splitSelectors, WATCH_CHECK_MINUTES, WATCH_DOMAINS_KEY, WATCH_STORAGE_KEY, WATCH_VALUE_MAX_LENGTH, watchKey, WatchState } from "./newtab/helpers/watch"
import { hasWebsiteAccess } from "./newtab/helpers/edgeHandle"
import { IFolder } from "./newtab/helpers/types"

const ALARM_NAME = "tabme-watch"
const FETCH_TIMEOUT_MS = 20000
const PARALLEL_CHECKS = 3
const SEEN_AGAIN_AFTER_MS = 60 * 1000 // opening an unchanged page again within a minute doesn't download it again

const OFFSCREEN_PATH = "offscreen.html"
const OFFSCREEN_IDLE_MS = 60 * 1000 // closed a minute after the last use

// values: the text of the elements of each selector of an element watch
type CheckResult = (PageFingerprint & { values?: string[] }) | { error: string }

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

function getWatched(): Promise<Map<string, IWatchConfig>> {
  return new Promise(resolve => chrome.storage.local.get(["folders", WATCH_DOMAINS_KEY], res =>
    resolve(getWatchedPages((res.folders || []) as IFolder[], res[WATCH_DOMAINS_KEY] || []))))
}

// the offscreen document that parses pages for element watches
let offscreenReady: Promise<void> | undefined
let offscreenCloseTimer: ReturnType<typeof setTimeout> | undefined

function ensureOffscreen(): Promise<void> {
  const offscreen = (chrome as any).offscreen
  if (!offscreen) {
    return Promise.reject(new Error("no offscreen"))
  }
  if (!offscreenReady) {
    offscreenReady = (offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: ["DOM_PARSER"],
      justification: "Find the elements of watched pages"
    }) as Promise<void>).catch((e: Error) => {
      // already open (e.g. after the service worker restarted)
      if (!/single offscreen/i.test(String(e?.message))) {
        offscreenReady = undefined
        throw e
      }
    })
  }
  clearTimeout(offscreenCloseTimer as any)
  offscreenCloseTimer = setTimeout(() => {
    offscreenReady = undefined
    offscreen.closeDocument?.().catch(() => {})
  }, OFFSCREEN_IDLE_MS)
  return offscreenReady
}

async function extractElements(html: string, selectors: string[]): Promise<{ texts: string[] } | { error: string }> {
  try {
    await ensureOffscreen()
  } catch (e) {
    return { error: "this browser can't check elements of pages" }
  }
  return new Promise(resolve => chrome.runtime.sendMessage({ type: "watch-extract", target: "offscreen", html, selectors }, response => {
    resolve(chrome.runtime.lastError || !response ? { error: "the page could not be read" } : response)
  }))
}

async function fetchFingerprint(url: string, selector?: string): Promise<CheckResult> {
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
    const html = await response.text()
    if (!selector) {
      return fingerprintHtml(html)
    }
    const elements = await extractElements(html, splitSelectors(selector))
    if ("error" in elements) {
      return elements
    }
    return { ...fingerprintText(elements.texts.join("\n")), values: elements.texts.map(t => t.slice(0, WATCH_VALUE_MAX_LENGTH)) }
  } catch (e) {
    return { error: "the page could not be loaded" }
  } finally {
    clearTimeout(timer)
  }
}

/** the fingerprint of the page as seen now */
function seenNow(result: PageFingerprint & { values?: string[] }, selector: string | undefined, now: number): IWatchedPage {
  return selector
    ? { selector, seenHash: result.hash, seenValues: result.values, hash: result.hash, values: result.values, checkedAt: now }
    : { seenHash: result.hash, seenSig: result.sig, hash: result.hash, checkedAt: now }
}

/** whether the fingerprints of the page were taken the same way as the watch checks it now */
function sameKind(page: IWatchedPage | undefined, selector: string | undefined): boolean {
  return (page?.selector || undefined) === (selector || undefined)
}

function applyCheck(page: IWatchedPage | undefined, result: CheckResult, now: number, selector?: string): IWatchedPage {
  if ("error" in result) {
    // (an error of another kind of watch: no fingerprint of this kind yet)
    return sameKind(page, selector) ? { ...page, checkedAt: now, error: result.error } : { selector, checkedAt: now, error: result.error }
  }
  if (!page?.seenHash || !sameKind(page, selector)) {
    return seenNow(result, selector, now) // first fingerprint
  }
  if (result.hash === page.seenHash) {
    return { ...seenNow(result, selector, now), seenSig: page.seenSig } // as when last seen
  }
  const newVersion = result.hash !== page.hash
  if (selector) {
    return {
      selector,
      seenHash: page.seenHash,
      seenValues: page.seenValues,
      hash: result.hash,
      values: result.values,
      checkedAt: now,
      changedAt: newVersion || !page.changedAt ? now : page.changedAt,
      changes: newVersion || !page.changes ? (page.changes ?? 0) + 1 : page.changes
    }
  }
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
        const { url, selector } = watched.get(key)!
        const result = await fetchFingerprint(url, selector)
        const now = Date.now()
        await updateState(state => {
          state[key] = applyCheck(state[key], result, now, selector)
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
async function markSeen(key: string, { url, selector }: IWatchConfig) {
  const result = await fetchFingerprint(url, selector)
  const now = Date.now()
  await updateState(state => {
    const page = state[key]
    if ("error" in result) {
      // keep the last known version as seen
      state[key] = sameKind(page, selector)
        ? { ...page, seenHash: page?.hash ?? page?.seenHash, seenValues: page?.values ?? page?.seenValues, changedAt: undefined, changes: undefined, percent: undefined, checkedAt: now, error: result.error }
        : { selector, checkedAt: now, error: result.error }
    } else {
      state[key] = seenNow(result, selector, now)
    }
  })
}

let watchedCache: Map<string, IWatchConfig> | undefined

function refreshWatched() {
  getWatched().then(async watched => {
    watchedCache = watched
    // links that started being watched, or are watched in another way now: their first fingerprint
    const state = await getState()
    const missing = Array.from(watched.keys()).filter(key => !state[key]?.seenHash || !sameKind(state[key], watched.get(key)!.selector))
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
    if (area === "local" && (changes.folders || changes[WATCH_DOMAINS_KEY])) {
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
      const config = watched.get(key)
      if (!config) {
        return
      }
      const page = (await getState())[key]
      if (page?.changedAt || !page?.checkedAt || Date.now() - page.checkedAt > SEEN_AGAIN_AFTER_MS) {
        await markSeen(key, config)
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
