import { IFolderItem } from "./types"

/**
 * Dragging from the browser's Tabme side panel to a Tabme dashboard, like the store version (1.61).
 * The side panel is another page, so the dashboard's own (mouse based) drag and drop can't reach it: the side panel
 * uses the browser's drag and drop instead and puts the bookmarks to save into the drag data.
 */

export const TABME_ITEMS_MIME = "application/x-tabme-items"

export interface ExternalDragData {
  items: IFolderItem[] // bookmarks to save (a tab group starts with its group header)
  title?: string // title for a new folder (a tab group's name)
  tabsCount: number
}

export function setExternalDragData(dataTransfer: DataTransfer, data: ExternalDragData) {
  const urls = data.items.filter(i => !i.isSection && i.url).map(i => i.url)
  dataTransfer.effectAllowed = "copyMove"
  dataTransfer.setData(TABME_ITEMS_MIME, JSON.stringify(data))
  // other apps (and the address bar) get the links
  dataTransfer.setData("text/uri-list", urls.join("\r\n"))
  dataTransfer.setData("text/plain", urls.join("\n"))
}

export function hasExternalDragData(dataTransfer: DataTransfer | null): boolean {
  return !!dataTransfer && Array.from(dataTransfer.types).includes(TABME_ITEMS_MIME)
}

export function getExternalDragData(dataTransfer: DataTransfer): ExternalDragData | undefined {
  try {
    const data = JSON.parse(dataTransfer.getData(TABME_ITEMS_MIME))
    return data && Array.isArray(data.items) ? data : undefined
  } catch (e) {
    return undefined
  }
}
