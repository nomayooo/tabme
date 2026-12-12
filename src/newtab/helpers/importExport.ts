import { IFolder, IFolderItem, ISpace, IStickyNote } from "./types"
import { IWatchDomain, normalizeDomain } from "./watch"
import { createNewFolderItem, createNewSection, getFavIconUrl } from "./utils"

export type BackupData = {
  app: "tabme"
  version: number
  spaces: ISpace[]
  folders: IFolder[]
  notes: IStickyNote[]
  watchDomains?: IWatchDomain[]
}

export type ImportedFolder = { title: string, items: IFolderItem[] }

/////////////////////////////////////////////////////////
// EXPORT

export function downloadFile(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function getExportFileName(ext: string): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `tabme_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.${ext}`
}

export function exportAsJSON(spaces: ISpace[], folders: IFolder[], notes: IStickyNote[], watchDomains: IWatchDomain[]): string {
  const data: BackupData = { app: "tabme", version: 2, spaces, folders, notes, watchDomains }
  return JSON.stringify(data, null, 2)
}

function escapeHTML(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function getExportableItems(folder: IFolder): IFolderItem[] {
  return folder.items.filter(i => i.isSection || (i.url && !i.url.startsWith("tabme://")))
}

// Netscape bookmark file format, supported by all browsers
export function exportAsHTML(spaces: ISpace[], folders: IFolder[]): string {
  const lines: string[] = [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    "<!-- This is an automatically generated file. -->",
    "<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">",
    "<TITLE>Bookmarks</TITLE>",
    "<H1>Bookmarks</H1>",
    "<DL><p>"
  ]
  const now = Math.round(Date.now() / 1000)

  spaces.forEach(space => {
    lines.push(`    <DT><H3 ADD_DATE="${now}">${escapeHTML(space.title)}</H3>`)
    lines.push("    <DL><p>")
    folders.filter(f => f.spaceId === space.id).forEach(folder => {
      lines.push(`        <DT><H3 ADD_DATE="${now}">${escapeHTML(folder.title)}</H3>`)
      lines.push("        <DL><p>")
      let inGroup = false
      getExportableItems(folder).forEach(item => {
        if (item.isSection) {
          if (inGroup) {
            lines.push("            </DL><p>")
          }
          lines.push(`            <DT><H3 ADD_DATE="${now}">${escapeHTML(item.title)}</H3>`)
          lines.push("            <DL><p>")
          inGroup = true
        } else {
          const indent = inGroup ? "                " : "            "
          const tags = item.tags && item.tags.length > 0 ? ` TAGS="${escapeHTML(item.tags.join(","))}"` : ""
          lines.push(`${indent}<DT><A HREF="${escapeHTML(item.url)}" ADD_DATE="${now}"${tags}>${escapeHTML(item.title || item.url)}</A>`)
        }
      })
      if (inGroup) {
        lines.push("            </DL><p>")
      }
      lines.push("        </DL><p>")
    })
    lines.push("    </DL><p>")
  })
  lines.push("</DL><p>")
  return lines.join("\n")
}

function csvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, "\"\"")}"`
  }
  return val
}

export function exportAsCSV(spaces: ISpace[], folders: IFolder[]): string {
  const rows: string[][] = [["space", "folder", "group", "title", "url", "tags"]]
  spaces.forEach(space => {
    folders.filter(f => f.spaceId === space.id).forEach(folder => {
      let group = ""
      getExportableItems(folder).forEach(item => {
        if (item.isSection) {
          group = item.title
        } else {
          rows.push([space.title, folder.title, group, item.title, item.url, (item.tags ?? []).join(" ")])
        }
      })
    })
  })
  return rows.map(r => r.map(csvCell).join(",")).join("\n")
}

// Folder titles on separate lines, followed by URLs of the folder. Can be imported back.
export function exportAsTXT(spaces: ISpace[], folders: IFolder[]): string {
  const lines: string[] = []
  spaces.forEach(space => {
    folders.filter(f => f.spaceId === space.id).forEach(folder => {
      const urls = getExportableItems(folder).filter(i => !i.isSection).map(i => i.url)
      if (urls.length > 0) {
        if (lines.length > 0) {
          lines.push("")
        }
        lines.push(spaces.length > 1 ? `${space.title} / ${folder.title}` : folder.title)
        lines.push(...urls)
      }
    })
  })
  return lines.join("\n")
}

/////////////////////////////////////////////////////////
// IMPORT

/** the domain watches of a backup (undefined when it has none: the current ones are kept) */
export function getBackupWatchDomains(data: BackupData): IWatchDomain[] | undefined {
  if (!Array.isArray(data.watchDomains)) {
    return undefined
  }
  const result: IWatchDomain[] = []
  data.watchDomains.forEach((d: any) => {
    const domain = typeof d?.domain === "string" ? normalizeDomain(d.domain) : undefined
    if (domain && typeof d.selector === "string" && d.selector.trim() && !result.some(r => r.domain === domain)) {
      result.push({ domain, selector: d.selector })
    }
  })
  return result
}

export function isBackupData(data: any): data is BackupData {
  return data && typeof data === "object" && !Array.isArray(data) && Array.isArray(data.folders)
}

function createItem(url: string, title?: string, tags?: string[]): IFolderItem {
  let favIconUrl = ""
  try {
    favIconUrl = getFavIconUrl(url)
  } catch (e) {
    // invalid url
  }
  const item = createNewFolderItem(url, title || url, favIconUrl)
  if (tags && tags.length > 0) {
    item.tags = tags
  }
  return item
}

function isUrl(str: string): boolean {
  return /^(https?|ftp|file|chrome|edge|about):/i.test(str) || /^www\./i.test(str)
}

function fixUrl(str: string): string {
  return /^www\./i.test(str) ? `https://${str}` : str
}

function parseTags(str: string | null | undefined): string[] {
  if (!str) {
    return []
  }
  return str.split(/[,\s]+/).map(t => t.trim().replace(/^#/, "").toLowerCase()).filter(t => t !== "")
}

// Netscape bookmark file (exported by Chrome, Firefox, Safari, Edge, Tabme, etc.)
// Every browser folder that contains links becomes a Tabme folder.
// Nested folders without own nested folders become groups.
export function parseHTMLBookmarks(html: string): ImportedFolder[] {
  const doc = new DOMParser().parseFromString(html, "text/html")
  const res: ImportedFolder[] = []
  const rootLinks: IFolderItem[] = []

  function getDirectLinks(dl: Element): IFolderItem[] {
    const items: IFolderItem[] = []
    Array.from(dl.children).forEach(dt => {
      const a = dt.tagName === "DT" ? dt.querySelector(":scope > a") : null
      if (a) {
        const url = a.getAttribute("href") ?? ""
        if (url && !url.startsWith("javascript:") && !url.startsWith("place:")) {
          items.push(createItem(url, a.textContent?.trim(), parseTags(a.getAttribute("tags"))))
        }
      }
    })
    return items
  }

  function getSubFolders(dl: Element): { title: string, dl: Element }[] {
    const list: { title: string, dl: Element }[] = []
    Array.from(dl.children).forEach(dt => {
      if (dt.tagName !== "DT") {
        return
      }
      const h3 = dt.querySelector(":scope > h3")
      // DL can be a child of DT or the next sibling of DT (depends on the parser)
      let subDl = dt.querySelector(":scope > dl")
      if (!subDl && dt.nextElementSibling?.tagName === "DL") {
        subDl = dt.nextElementSibling
      }
      if (h3 && subDl) {
        list.push({ title: h3.textContent?.trim() || "Folder", dl: subDl })
      }
    })
    return list
  }

  type BrowserFolder = { title: string, dl: Element }

  function processFolder(folder: BrowserFolder, breadcrumbs: string[]) {
    const path = [...breadcrumbs, folder.title]
    const children = getSubFolders(folder.dl)
    // sub folders without nested folders become groups inside the folder
    const leafChildren = children.filter(c => getSubFolders(c.dl).length === 0)
    const items: IFolderItem[] = getDirectLinks(folder.dl)
    leafChildren.forEach(c => {
      const groupLinks = getDirectLinks(c.dl)
      if (groupLinks.length > 0) {
        items.push(createNewSection(c.title), ...groupLinks)
      }
    })
    if (items.length > 0) {
      res.push({ title: path.join(" / "), items })
    }
    children
      .filter(c => !leafChildren.includes(c))
      .forEach(c => processFolder(c, path))
  }

  const rootDl = doc.querySelector("dl")
  if (rootDl) {
    rootLinks.push(...getDirectLinks(rootDl))
    getSubFolders(rootDl).forEach(f => processFolder(f, []))
  } else {
    // not a bookmarks file, try to get all links
    doc.querySelectorAll("a[href]").forEach(a => {
      const url = a.getAttribute("href")!
      if (isUrl(url)) {
        rootLinks.push(createItem(url, a.textContent?.trim()))
      }
    })
  }

  if (rootLinks.length > 0) {
    res.unshift({ title: "Imported bookmarks", items: rootLinks })
  }
  return res
}

// RFC 4180-ish CSV parser
export function parseCSVRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === "\"") {
        if (text[i + 1] === "\"") {
          cell += "\""
          i++
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
    } else if (ch === "\"") {
      inQuotes = true
    } else if (ch === "," || ch === ";" && !text.includes(",")) {
      row.push(cell)
      cell = ""
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i++
      }
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else {
      cell += ch
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter(r => r.some(c => c.trim() !== ""))
}

// Supports CSV with header (columns like url/link/href, title/name, folder/category/collection, group, tags)
// or CSV without header where any cell with URL is used.
export function parseCSVBookmarks(text: string, defaultFolderTitle = "Imported CSV bookmarks"): ImportedFolder[] {
  const rows = parseCSVRows(text)
  if (rows.length === 0) {
    return []
  }
  const header = rows[0].map(h => h.trim().toLowerCase())
  const find = (names: string[]) => header.findIndex(h => names.includes(h))
  let urlCol = find(["url", "link", "href", "address", "uri"])
  const hasHeader = urlCol !== -1 || header.some(h => ["title", "name", "folder"].includes(h))
  const titleCol = find(["title", "name", "page title"])
  const spaceCol = find(["space"])
  const folderCol = find(["folder", "category", "collection", "list", "parent"])
  const groupCol = find(["group", "section"])
  const tagsCol = find(["tags", "tag", "labels"])
  const dataRows = hasHeader ? rows.slice(1) : rows

  const folders = new Map<string, ImportedFolder>()
  const lastGroup = new Map<string, string>()

  dataRows.forEach(r => {
    let url = urlCol !== -1 ? (r[urlCol] ?? "").trim() : ""
    if (!url) {
      const cell = r.find(c => isUrl(c.trim()))
      url = cell ? cell.trim() : ""
    }
    if (!url || !isUrl(url)) {
      return
    }
    url = fixUrl(url)
    const title = titleCol !== -1 ? (r[titleCol] ?? "").trim() : ""
    const folderParts = [
      spaceCol !== -1 ? (r[spaceCol] ?? "").trim() : "",
      folderCol !== -1 ? (r[folderCol] ?? "").trim() : ""
    ].filter(p => p !== "")
    const folderTitle = folderParts.length > 0 ? folderParts.join(" / ") : defaultFolderTitle
    let folder = folders.get(folderTitle)
    if (!folder) {
      folder = { title: folderTitle, items: [] }
      folders.set(folderTitle, folder)
    }
    const group = groupCol !== -1 ? (r[groupCol] ?? "").trim() : ""
    if (group && lastGroup.get(folderTitle) !== group) {
      folder.items.push(createNewSection(group))
      lastGroup.set(folderTitle, group)
    }
    folder.items.push(createItem(url, title, tagsCol !== -1 ? parseTags(r[tagsCol]) : []))
  })
  return Array.from(folders.values())
}

// Each line is URL or folder name. URLs after folder name are added into that folder.
// Lines like "Title | https://..." or "https://... | Title" are supported too.
export function parseTXTBookmarks(text: string, defaultFolderTitle = "Imported from TXT"): ImportedFolder[] {
  const res: ImportedFolder[] = []
  let current: ImportedFolder | undefined = undefined
  text.split(/\r?\n/).forEach(rawLine => {
    const line = rawLine.trim()
    if (line === "") {
      return
    }
    const urlMatch = line.match(/(https?:\/\/\S+|www\.\S+)/i)
    if (urlMatch) {
      const url = fixUrl(urlMatch[1])
      const title = line.replace(urlMatch[1], "").replace(/^[\s|\-–—:]+|[\s|\-–—:]+$/g, "")
      if (!current) {
        current = { title: defaultFolderTitle, items: [] }
        res.push(current)
      }
      current.items.push(createItem(url, title))
    } else {
      current = { title: line.replace(/^#+\s*/, ""), items: [] }
      res.push(current)
    }
  })
  return res.filter(f => f.items.length > 0)
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result ?? ""))
    fr.onerror = () => reject(fr.error)
    fr.readAsText(file)
  })
}
