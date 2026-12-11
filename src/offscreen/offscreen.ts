// Offscreen document of the background: parses downloaded pages for element watches (see src/watcher.ts),
// because the background service worker has no DOM. The page is never rendered and runs none of its scripts.

import { joinElementTexts, parseSelectorLine } from "../newtab/helpers/watch"

// texts: the text of the elements of each selector
export type ExtractResponse = { texts: string[] } | { error: string }

function extract(html: string, selectors: string[]): ExtractResponse {
  const doc = new DOMParser().parseFromString(html, "text/html")
  doc.querySelectorAll("script, style, template, noscript").forEach(n => n.remove())
  const texts: string[] = []
  for (const line of selectors) {
    // "count: .post": only how many elements match (none is a count too)
    const { selector, count } = parseSelectorLine(line)
    let elements: Element[]
    try {
      elements = Array.from(doc.querySelectorAll(selector))
    } catch (e) {
      return { error: `"${selector}" is not a valid selector` }
    }
    if (count) {
      texts.push(String(elements.length))
      continue
    }
    if (elements.length === 0) {
      return { error: selectors.length > 1 ? `"${selector}" matches nothing on the page` : "the selector matches nothing on the page" }
    }
    texts.push(joinElementTexts(elements.map(el => el.textContent || "")))
  }
  return { texts }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "watch-extract" && message.target === "offscreen") {
    sendResponse(extract(String(message.html), (message.selectors as string[]).map(String)))
  }
  return false
})
