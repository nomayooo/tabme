// Offscreen document of the background: parses downloaded pages for element watches (see src/watcher.ts),
// because the background service worker has no DOM. The page is never rendered and runs none of its scripts.

import { matchSelectors } from "../newtab/helpers/watch"

// texts: the text of the elements of each selector
export type ExtractResponse = { texts: string[] } | { error: string }

function extract(html: string, selectors: string[]): ExtractResponse {
  const doc = new DOMParser().parseFromString(html, "text/html")
  const texts: string[] = []
  for (const match of matchSelectors(doc, selectors)) {
    if (match.error) {
      return { error: match.error }
    }
    // "count: .post": only how many elements match (none is a count too)
    if (!match.count && match.matches === 0) {
      return { error: selectors.length > 1 ? `"${match.selector}" matches nothing on the page` : "the selector matches nothing on the page" }
    }
    texts.push(match.text)
  }
  return { texts }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "watch-extract" && message.target === "offscreen") {
    sendResponse(extract(String(message.html), (message.selectors as string[]).map(String)))
  }
  return false
})
