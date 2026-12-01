import React, { useEffect, useState } from "react"
import { IAppState } from "../state"
import { findItemById, findTabByURL, isCustomActionItem } from "../helpers/utils"

const TIP_KEY = "tabme-hide-arrow-keys-tip"
const FOCUSED_CLASS = "keyboard-focused"

function getItemElements(): HTMLElement[] {
  // bookmarks only (not groups), in the order they appear in each folder
  return Array.from(document.querySelectorAll(".bookmarks .folder-item:not(.section) .folder-item__inner")) as HTMLElement[]
}

function getFocused(): HTMLElement | null {
  return document.querySelector("." + FOCUSED_CLASS)
}

function setFocused(el: HTMLElement | null) {
  getFocused()?.classList.remove(FOCUSED_CLASS)
  if (el) {
    el.classList.add(FOCUSED_CLASS)
    el.scrollIntoView({ block: "nearest" })
  }
}

function center(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

// the closest bookmark in the next folder to the left or right
function findHorizontal(from: HTMLElement, direction: -1 | 1): HTMLElement | null {
  const c = center(from)
  let best: HTMLElement | null = null
  let bestScore = Infinity
  getItemElements().forEach(el => {
    const p = center(el)
    const dx = (p.x - c.x) * direction
    if (dx < 40) {
      return // not in the next column
    }
    const score = dx + Math.abs(p.y - c.y) * 2
    if (score < bestScore) {
      bestScore = score
      best = el
    }
  })
  return best
}

function readTipHidden(): boolean {
  try {
    return localStorage.getItem(TIP_KEY) === "1"
  } catch (e) {
    return false
  }
}

/**
 * Arrow keys move between bookmarks, Enter opens the selected one.
 * Arrow Down in the search field jumps to the first found bookmark.
 */
export function KeyboardNavigation(props: { appState: IAppState }) {
  const [tipHidden, setTipHidden] = useState(readTipHidden())

  function hideTip() {
    setTipHidden(true)
    try {
      localStorage.setItem(TIP_KEY, "1")
    } catch (e) {
      // not important
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) {
        return
      }
      const target = e.target as HTMLElement
      const inSearch = target.classList?.contains("search")
      const editing = target !== document.body && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      if (editing && !(inSearch && (e.key === "ArrowDown" || e.key === "Enter"))) {
        return
      }
      if (document.querySelector(".dropdown-menu, .modal-overlay")) {
        return // menus and windows have their own keyboard handling
      }

      const items = getItemElements()
      if (items.length === 0) {
        return
      }
      const focused = getFocused()
      const index = focused ? items.indexOf(focused) : -1

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault()
        if (inSearch) {
          target.blur()
          setFocused(items[0])
        } else if (index === -1) {
          setFocused(items[0])
        } else {
          const next = items[index + (e.key === "ArrowDown" ? 1 : -1)]
          setFocused(next ?? focused)
        }
        hideTip()
      } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !inSearch) {
        e.preventDefault()
        if (index === -1) {
          setFocused(items[0])
        } else {
          setFocused(findHorizontal(focused!, e.key === "ArrowLeft" ? -1 : 1) ?? focused)
        }
        hideTip()
      } else if (e.key === "Enter") {
        const el = inSearch ? items[0] : focused
        if (!el) {
          return
        }
        e.preventDefault()
        const item = findItemById(props.appState, parseInt(el.dataset.id!, 10))
        if (item && item.url && !isCustomActionItem(item)) {
          const tab = findTabByURL(item.url, props.appState.tabs)
          if (tab?.id) {
            chrome.tabs.update(tab.id, { active: true })
            chrome.windows.update(tab.windowId, { focused: true })
          } else if (props.appState.openBookmarksInNewTab || e.shiftKey) {
            chrome.tabs.create({ url: item.url })
          } else {
            chrome.tabs.getCurrent(t => t?.id && chrome.tabs.update(t.id, { url: item.url }))
          }
        }
      } else if (e.key === "Escape") {
        setFocused(null)
      }
    }
    const onMouseDown = () => setFocused(null)
    document.addEventListener("keydown", onKeyDown)
    document.addEventListener("mousedown", onMouseDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.removeEventListener("mousedown", onMouseDown)
    }
  }, [props.appState])

  const hasBookmarks = props.appState.folders.some(f => f.items.some(i => !i.isSection))
  if (tipHidden || !hasBookmarks) {
    return null
  }
  return <div className="pro-tip">
    <span><b>Pro Tip!</b> Use arrow keys to navigate bookmarks.</span>
    <button className="btn__icon btn__icon--small" title="Hide tip" onClick={hideTip}>⨉</button>
  </div>
}
