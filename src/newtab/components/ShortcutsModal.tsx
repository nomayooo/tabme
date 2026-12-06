import React, { useEffect } from "react"
import { useShortcuts } from "../helpers/shortcuts"

const SHORTCUTS: [string, string][] = [
  ["Start typing", "Search saved tabs"],
  ["Ctrl/⌘ + F  or  /", "Focus the search"],
  ["Esc", "Clear search, tag filter and selection"],
  ["Ctrl + 1…9", "Switch space"],
  ["Shift + click", "Select several bookmarks or tabs"],
  ["Alt + N", "Add sticky note"],
  ["Delete / Ctrl/⌘ + D", "Delete / duplicate the selected sticky note"],
  ["Arrow keys", "Move between bookmarks"],
  ["Enter", "Open the selected bookmark"],
  ["Double-click empty area", "Add sticky note"]
]


const shortcutRows = (list: [string, string][]) => list.map(([keys, action]) => (
  <div key={keys + action} className="shortcuts__row">
    <kbd>{keys}</kbd>
    <span>{action}</span>
  </div>
))

export function ShortcutsList() {
  // the browser shortcuts as they are set in the browser (they can be changed there)
  const shortcuts = useShortcuts()
  const browserShortcuts: [string, string][] = ([
    [shortcuts.open_inline_app, "Open Tabme on the current page"],
    [shortcuts.toggle_panel, "Open or close the Tabme side panel"],
    [shortcuts.open_tabme, "Open Tabme dashboard"]
  ] as [string | undefined, string][]).map(([keys, action]) => [keys || "Not set", action])
  return <>
    <div className="shortcuts">{shortcutRows(SHORTCUTS)}</div>
    <p className="modal__tip">In the browser (change them at {/Edg\//.test(navigator.userAgent) ? "edge" : "chrome"}://extensions/shortcuts):</p>
    <div className="shortcuts">{shortcutRows(browserShortcuts)}</div>
  </>
}

export function ShortcutsModal(props: { onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        props.onClose()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])

  return <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
    <div className="modal">
      <div className="modal__close" onClick={props.onClose}>⨉</div>
      <h2>Keyboard shortcuts</h2>
      <ShortcutsList/>
    </div>
  </div>
}
