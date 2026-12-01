import Tab = chrome.tabs.Tab
import HistoryItem = chrome.history.HistoryItem
import { ColorTheme, IFolder, IFolderItem } from "./types"
import { Action, ActionDispatcher, IAppState } from "../state"
import React from "react"
import { isTabmeTab } from "./isTabmeTab"

export const DEFAULT_FOLDER_COLOR = "#f0f0f0"
export const EMPTY_FOLDER_COLOR = "transparent"

export const MAX_LAST_ACTIVE_TABS_COUNT = 3

const uselessWords = [
  "| Greenhouse",
  " - Google Sheets",
  " - Google Docs",
  ", Online Whiteboard for Visual Collaboration",
  " - Stash",
  " - Confluence",
  " - YouTube",
  ", Visual Workspace for Innovation"
]

export function removeUselessProductName(str: string | undefined): string {
  if (str === undefined) {
    return ""
  } else {
    uselessWords.forEach((uw) => {
      str = str!.replace(uw, "")
    })
    return str
  }
}

export function extractHostname(url: string | undefined): string {
  if (url === undefined) {
    return ""
  } else {
    try {
      return (new URL(url)).host
    } catch (e) {
      return ""
    }
  }
}

const important_urls = [
  "miro.com",
  "miro.atlassian.net",
  "code.devrtb.com",
  "docs.google.com",
  "app2.greenhouse.io",
  "miro.latticehq.com",
  "notion.so"
]

export function filterNonImportant(tab: Tab): boolean {
  return important_urls.some(
    (importantUrl) => tab.url && tab.url.includes(importantUrl)
  )
}

export function convertTabToItem(item: Tab): IFolderItem {
  return {
    id: genUniqId(),
    favIconUrl: item.favIconUrl || "",
    title: item.title || "",
    url: item.url || ""
  }
}

export function createNewFolderItem(url?: string, title?: string, favIconUrl?: string): IFolderItem {
  return {
    id: genUniqId(),
    favIconUrl: favIconUrl ?? "",
    title: title ?? "",
    url: url ?? ""
  }
}

export const SECTION_ICON_BASE64 = `data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIj4KICA8cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0iI2ZmZiIgLz4KPC9zdmc+Cg==`

export function createNewSection(title = "Section title"): IFolderItem {
  return {
    id: genUniqId(),
    favIconUrl: SECTION_ICON_BASE64,
    title,
    url: "",
    isSection: true
  }
}

export function filterTabsBySearch(
  list: Tab[],
  searchValue: string
): Tab[] {
  const searchValueLC = searchValue.toLowerCase()
  return list.filter(item => {
    if (searchValue === "") {
      return canDisplayTabInSidebar(item)
    } else {
      return canDisplayTabInSidebar(item) && isContainsSearch(item, searchValueLC)
    }
  })
}

export function hasItemsToHighlight(folders: IFolder[], historyItems: HistoryItem[]): boolean {
  return folders.some(f => f.items.some(i => isFolderItemNotUsed(i, historyItems)))
}

export function filterItemsBySearch<T extends { title?: string, url?: string, tags?: string[] }>(
  list: T[],
  searchValue: string
): T[] {
  if (searchValue === "") {
    return list
  } else {
    const searchValueLC = searchValue.toLowerCase()
    return list.filter(item => isContainsSearch(item, searchValueLC))
  }
}

export function isContainsSearch<T extends { title?: string, url?: string, tags?: string[] }>(
  item: T,
  searchValue: string
): boolean {
  return (item.title ?? "").toLowerCase().includes(searchValue)
    || (item.url ?? "").toLowerCase().includes(searchValue)
    || (item.tags ?? []).some(t => ("#" + t).includes(searchValue))
}

// const irrelecantHosts = [
//   "translate.google.ru",
//   "zoom.us",
//   "miro.zoom.us",
//   "9gag.com",
//   "calendar.google.com",
//   "www.facebook.com",
//   "www.google.com",
//   "accounts.google.com",
//   "vk.com",
//   "coub.com",
//   "mail.google.com",
//   "twitter.com",
//   "code.devrtb.com",
//   "www.youtube.com",
//   "yandex.ru",
//   "www.instagram.com",
//   "2gis.ru"
// ]
//
// const hostWithIgnoredSearchAndHash = [
//   "miro.com",
//   "docs.google.com",
//   "www.figma.com"
// ]
// function isRelevantURL(url: URL): boolean {
//   return !irrelecantHosts.some(h => h === url.host)
// }
//
// function isDistinctURL(url: URL): boolean {
//   return hostWithIgnoredSearchAndHash.some(h => h === url.host)
// }

export function filterIrrelevantHistory(
  list: HistoryItem[]
): HistoryItem[] {
  const res: HistoryItem[] = []
  list.forEach(item => {
    if (!item.url) {
      return
    }

    const url = new URL(item.url)
    if (url.host === "translate.google.ru" || url.host === "translate.google.com" || url.host === "www.deepl.com") {
      return
    }

    res.push(item)
  })
  return res
}

const colors = [
  "#ffcdd2",
  "#f8bbd0",
  "#e1bee7",
  "#d1c4e9",
  "#c5cae9",
  "#bbdefb",
  "#b3e5fc",
  "#b2ebf2",
  "#b2dfdb",
  "#c8e6c9",
  "#dcedc8",
  "#f0f4c3",
  "#fff9c4",
  "#ffecb3",
  "#ffe0b2",
  "#ffccbc",
  "#d7ccc8",
  "#cfd8dc"
]

export function getRandomHEXColor(): string {
  return colors[Math.round(Math.random() * (colors.length - 1))]
}

//does not work
export function genUniqId(): number {
  return (new Date()).valueOf() + Math.round(Math.random() * 10000000)
}

export function filterOpenedTabsFromHistory(
  tabs: Tab[],
  historyItems: HistoryItem[]
): HistoryItem[] {
  return historyItems.filter((hi) => !tabs.some((tab) => hi.url === tab.url))
}

export function canDisplayTabInSidebar(t: Tab): boolean {
  return !isTabmeTab(t)
}

export function findTabByURL(url: string | undefined, tabs: Tab[]): Tab | undefined {
  if (!url || url === "") {
    return undefined
  }
  return tabs.find(t => t.url === url || t.pendingUrl === url)
}

export function isFolderItemNotUsed(item: IFolderItem, historyItems: HistoryItem[]): boolean {
  if (item.isSection) {
    return false
  }
  const historyItem = historyItems.find(hi => hi.url === item.url)
  return !historyItem
}

//todo impl regexp with camel cases insensitevness
// Highlights the search in a text. The text is escaped, so titles of pages can't add HTML.
export function hlSearch(str: string, search: string): { __html: string } {
  const escaped = escapeHTML(str ?? "")
  if (search) {
    const searchRE = new RegExp(escapeRegex(escapeHTML(search)), "i")
    // keep the original letter case of the found text
    return { __html: escaped.replace(searchRE, (found) => `<span class="searched">${found}</span>`) }
  } else {
    return { __html: escaped }
  }
}

function escapeHTML(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

function escapeRegex(s: string): string {
  return s.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&")
}

export function findItemById(appState: IAppState, itemId: number): IFolderItem | undefined {
  let res: IFolderItem | undefined = undefined
  appState.folders.some(f => {
    const item = f.items.find(i => i.id === itemId)
    res = item
    return !!item
  })
  return res
}

export function findFolderByItemId(appState: IAppState, itemId: number): IFolder | undefined {
  return appState.folders.find(f => {
    return f.items.find(i => i.id === itemId)
  })
}

export function blurSearch(e: React.MouseEvent) {
  e.preventDefault()
  if (document.activeElement) {
    (document.activeElement as HTMLElement).blur()
  }
}

export function debounce(f: any, ms: number): (...attrs: any[]) => void {

  let isCooldown = false

  return function() {
    if (isCooldown) {
      return
    }

    //[!]does not save context
    // should be 'this' instead of 'null'
    f.apply(null, arguments)

    isCooldown = true

    setTimeout(() => isCooldown = false, ms)
  }

}

//[!]does not save context
// should be 'this' instead of 'null'
export function throttle(func: any, ms: number): (...attrs: any[]) => void {

  let isThrottled = false,
    savedArgs: any,
    savedThis: any

  function wrapper() {
    savedArgs = arguments
    savedThis = null
    if (isThrottled) { // (2)
      return
    }

    //func.apply(null, arguments); // (1)

    isThrottled = true

    setTimeout(function() {
      isThrottled = false // (3)
      if (savedArgs) {
        func.apply(savedThis, savedArgs)
        savedArgs = savedThis = null
      }
    }, ms)
  }

  return wrapper
}

export function getTopVisitedFromHistory(history: HistoryItem[], limit = 20) {
  const sortedHistory = Array.from(history)
  sortedHistory.sort((a, b) => (b.visitCount || 0) - (a.visitCount || 0))
  return sortedHistory.slice(0, limit)
}

export function getFavIconUrl(val?: string): string {
  if (val) {
    return (new URL(val)).origin + "/favicon.ico"
  } else {
    return ""
  }
}

export function tryToCreateWelcomeFolder(appState: IAppState, history: HistoryItem[], dispatch: ActionDispatcher) {
  if (appState.stat?.sessionNumber === 1 && appState.folders.length === 0) {
    const items: IFolderItem[] = []
    const favIconUrl = chrome.runtime.getURL("icon_32.png")
    items.push(createNewFolderItem("tabme://import-bookmarks", "Import existing bookmarks", favIconUrl))
    items.push(createNewFolderItem("https://gettabme.com/guide.html", "Tabme guide", favIconUrl))
    items.push(createNewSection("Top 5 visited sites"))

    items.push(...getTopVisitedFromHistory(history, 5).map(i => createNewFolderItem(i.url, i.title, getFavIconUrl(i.url))))

    const newFolderId = genUniqId()
    dispatch({ type: Action.CreateFolder, newFolderId, title: "Welcome to Tabme", items, color: "#c4ffbd" })
  }
}

export function isCustomActionItem(item: IFolderItem | undefined): boolean {
  return item?.url.includes("tabme://") ?? false
}

const darkThemeMq = window.matchMedia("(prefers-color-scheme: dark)")
let canUseSystemTheme = false

darkThemeMq.addEventListener("change", () => {
  if (canUseSystemTheme) {
    setThemeStyle(darkThemeMq.matches)
  }
})

export function applyTheme(theme: ColorTheme) {
  canUseSystemTheme = false
  switch (theme) {
    case "light":
      setThemeStyle(false)
      break
    case "dark":
      setThemeStyle(true)
      break
    default:
      canUseSystemTheme = true
      setThemeStyle(darkThemeMq.matches)
      break
  }
}

function setThemeStyle(useDarkMode: boolean) {
  if (useDarkMode) {
    document.body.classList.add("dark-theme")
  } else {
    document.body.classList.remove("dark-theme")
  }
}

export function getCurrentData() {
  const today = new Date()
  const dd = String(today.getDate()).padStart(2, "0")
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  const mm = months[today.getMonth()]
  const min = String(today.getMinutes()).padStart(2, "0")
  const hours = String(today.getHours()).padStart(2, "0")
  return `${dd} ${mm} at ${hours}:${min}`
}
// Items of the group (section) — all bookmarks placed after the section until the next section
export function getGroupItems(folder: IFolder, sectionId: number): IFolderItem[] {
  const index = folder.items.findIndex(i => i.id === sectionId)
  if (index === -1) {
    return []
  }
  const res: IFolderItem[] = []
  for (let i = index + 1; i < folder.items.length; i++) {
    if (folder.items[i].isSection) {
      break
    }
    res.push(folder.items[i])
  }
  return res
}

const TAB_GROUP_COLORS: { name: string, rgb: [number, number, number] }[] = [
  { name: "grey", rgb: [218, 220, 224] },
  { name: "blue", rgb: [138, 180, 248] },
  { name: "red", rgb: [242, 139, 130] },
  { name: "yellow", rgb: [253, 214, 99] },
  { name: "green", rgb: [129, 201, 149] },
  { name: "pink", rgb: [255, 139, 203] },
  { name: "purple", rgb: [197, 138, 249] },
  { name: "cyan", rgb: [120, 217, 236] },
  { name: "orange", rgb: [252, 173, 112] }
]

// find closest Chrome tab group color for folder color
export function getTabGroupColor(hex: string | undefined): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? "")
  if (!m) {
    return "grey"
  }
  const rgb = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)]
  const max = Math.max(...rgb), min = Math.min(...rgb)
  if (max - min < 20) {
    return "grey"
  }
  // compare normalized colors, so pastel colors are matched by hue
  const norm = (c: number[]) => {
    const mx = Math.max(...c), mn = Math.min(...c)
    return c.map(v => (v - mn) / ((mx - mn) || 1))
  }
  const target = norm(rgb)
  let best = "grey"
  let bestDist = Infinity
  TAB_GROUP_COLORS.forEach(c => {
    if (c.name === "grey") {
      return
    }
    const n = norm(c.rgb)
    const dist = n.reduce((acc, v, i) => acc + (v - target[i]) ** 2, 0)
    if (dist < bestDist) {
      bestDist = dist
      best = c.name
    }
  })
  return best
}

// Open links as a Chrome Tab Group
export function openAsTabGroup(items: IFolderItem[], title: string, color?: string, inNewWindow = false) {
  const urls = items.filter(i => !i.isSection && !i.archived && i.url && !isCustomActionItem(i)).map(i => i.url)
  if (urls.length === 0) {
    return
  }
  if (inNewWindow) {
    // the tabs are created in a new window and grouped there
    chrome.windows.create({ url: urls, focused: true }, (w) => {
      const tabIds = (w?.tabs ?? []).map(t => t.id!).filter(tabId => tabId !== undefined)
      groupTabs(tabIds, title, color)
    })
    return
  }
  const tabIds: number[] = []
  let created = 0
  urls.forEach((url, index) => {
    chrome.tabs.create({ url, active: false }, (tab) => {
      tabIds[index] = tab.id!
      created++
      if (created === urls.length) {
        groupTabs(tabIds, title, color)
      }
    })
  })
}

function groupTabs(tabIds: number[], title: string, color?: string) {
  const chromeAny: any = chrome
  if (!chromeAny.tabs.group || tabIds.length === 0) {
    return // tab groups are not supported in this browser
  }
  chromeAny.tabs.group({ tabIds }, (groupId: number) => {
    if (chromeAny.tabGroups) {
      chromeAny.tabGroups.update(groupId, { title, color: getTabGroupColor(color), collapsed: false })
    }
  })
}

export function openAllInNewTabs(items: IFolderItem[]) {
  items.forEach(item => {
    if (!item.archived && !item.isSection && item.url && !isCustomActionItem(item)) {
      chrome.tabs.create({ url: item.url, active: false })
    }
  })
}

export function normalizeUrlForComparison(url: string): string {
  try {
    const u = new URL(url)
    u.hash = ""
    let res = u.toString()
    if (res.endsWith("/")) {
      res = res.slice(0, -1)
    }
    return res.replace(/^https?:\/\/(www\.)?/, "").toLowerCase()
  } catch (e) {
    return url.trim().toLowerCase()
  }
}

// returns ids of bookmarks which URL is already present earlier in the given folders
export function findDuplicateItemIds(folders: IFolder[]): number[] {
  const seen = new Set<string>()
  const res: number[] = []
  folders.forEach(f => f.items.forEach(item => {
    if (item.isSection || !item.url || isCustomActionItem(item)) {
      return
    }
    const key = normalizeUrlForComparison(item.url)
    if (seen.has(key)) {
      res.push(item.id)
    } else {
      seen.add(key)
    }
  }))
  return res
}

function hexToHsl(hex: string): [number, number, number] | undefined {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) {
    return undefined
  }
  const r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) {
    return [0, 0, l * 100]
  }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s * 100, l * 100]
}

// Soft two-tone gradient made from the folder color, used for folder headers
export function getFolderGradient(color: string): string {
  const hsl = hexToHsl(color)
  if (!hsl || hsl[1] < 8) {
    return color // gray and invalid colors stay solid
  }
  const [h, s, l] = hsl
  const to = `hsl(${Math.round((h + 22) % 360)}, ${Math.min(100, Math.round(s + 6))}%, ${Math.max(45, Math.round(l - 5))}%)`
  return `linear-gradient(100deg, ${color} 0%, ${to} 100%)`
}
