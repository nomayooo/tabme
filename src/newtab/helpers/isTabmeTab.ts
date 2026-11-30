export function isTabmeTab(tab: { url?: string; pendingUrl?: string; }): boolean {
  const ownUrl = typeof chrome !== "undefined" && chrome.runtime?.getURL ? chrome.runtime.getURL("newtab.html") : "newtab.html"
  return !!(tab.url?.includes("://newtab/") || tab.pendingUrl?.includes("://newtab/")
    || tab.url?.startsWith(ownUrl) || tab.pendingUrl?.startsWith(ownUrl))
}
