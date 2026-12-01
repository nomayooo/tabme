import React, { useEffect } from "react"

const SHORTCUTS: [string, string][] = [
  ["Start typing", "Search"],
  ["Ctrl/⌘ + K  or  /", "Focus search"],
  ["Esc", "Clear search and tag filter"],
  ["Alt + 1…9", "Switch space"],
  ["Alt + N", "Add sticky note"],
  ["Double-click empty area", "Add sticky note"]
]

const BROWSER_SHORTCUTS: [string, string][] = [
  ["Alt + T", "Open Tabme popup"],
  ["Alt + Y", "Open Tabme side panel"],
  ["Alt + U", "Open Tabme dashboard"]
]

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

  const rows = (list: [string, string][]) => list.map(([keys, action]) => (
    <div key={keys + action} className="shortcuts__row">
      <kbd>{keys}</kbd>
      <span>{action}</span>
    </div>
  ))

  return <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
    <div className="modal">
      <div className="modal__close" onClick={props.onClose}>⨉</div>
      <h2>Keyboard shortcuts</h2>
      <div className="shortcuts">{rows(SHORTCUTS)}</div>
      <p className="modal__tip">In the browser (change them at chrome://extensions/shortcuts):</p>
      <div className="shortcuts">{rows(BROWSER_SHORTCUTS)}</div>
    </div>
  </div>
}
