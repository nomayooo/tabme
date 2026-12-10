// Offscreen document of the background: parses downloaded pages for element watches (see src/watcher.ts),
// because the background service worker has no DOM. The page is never rendered and runs none of its scripts.

import { joinElementTexts } from "../newtab/helpers/watch"

export type ExtractResponse = { text: string, count: number } | { error: string }

function extract(html: string, selector: string): ExtractResponse {
  const doc = new DOMParser().parseFromString(html, "text/html")
  let elements: Element[]
  try {
    elements = Array.from(doc.querySelectorAll(selector))
  } catch (e) {
    return { error: "the selector is not valid" }
  }
  if (elements.length === 0) {
    return { error: "the selector matches nothing on the page" }
  }
  // the text of the elements, without the content of scripts and styles inside them
  const texts = elements.map(el => {
    el.querySelectorAll("script, style, template, noscript").forEach(n => n.remove())
    return el.textContent || ""
  })
  return { text: joinElementTexts(texts), count: elements.length }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "watch-extract" && message.target === "offscreen") {
    sendResponse(extract(String(message.html), String(message.selector)))
  }
  return false
})
