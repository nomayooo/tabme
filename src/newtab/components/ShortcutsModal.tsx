import React, { useEffect } from "react"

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

const BROWSER_SHORTCUTS: [string, string][] = [
  ["Alt + T", "Open or close the Tabme side panel"],
  ["Alt + U", "Open Tabme dashboard"]
]

const shortcutRows = (list: [string, string][]) => list.map(([keys, action]) => (
  <div key={keys + action} className="shortcuts__row">
    <kbd>{keys}</kbd>
    <span>{action}</span>
  </div>
))

export function ShortcutsList() {
  return <>
    <div className="shortcuts">{shortcutRows(SHORTCUTS)}</div>
    <p className="modal__tip">In the browser (change them at chrome://extensions/shortcuts):</p>
    <div className="shortcuts">{shortcutRows(BROWSER_SHORTCUTS)}</div>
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
