// The Tabme handle at the edge of web pages (like the store version 1.61): it opens the inline Tabme (Alt+I) and the
// browser's Tabme side panel. It needs access to websites, an optional permission that is asked for when the
// "Show side handle" setting is turned on.

export const EDGE_HANDLE_STORAGE_KEY = "edgeHandleVisible"

export const WEBSITE_ACCESS: chrome.permissions.Permissions = {
  permissions: ["scripting"],
  origins: ["http://*/*", "https://*/*"]
}

/** the setting is on unless it was turned off */
export function isEdgeHandleEnabled(value: unknown): boolean {
  return value !== false
}

export function hasWebsiteAccess(): Promise<boolean> {
  return new Promise(resolve => {
    if (!chrome.permissions?.contains) {
      resolve(false)
      return
    }
    chrome.permissions.contains(WEBSITE_ACCESS, granted => resolve(!chrome.runtime.lastError && !!granted))
  })
}
