import React from "react"

// Browser shortcuts of Tabme ("commands" in manifest.json). The user can change them in the browser
// (chrome://extensions/shortcuts), so labels read the current keys instead of the defaults.

export type ShortcutName = "open_inline_app" | "toggle_panel" | "open_tabme"
export type Shortcuts = Partial<Record<ShortcutName, string>>

let cache: Shortcuts | undefined
let pending: Promise<Shortcuts> | undefined

/** the current shortcuts; a key without a shortcut is "" (the user removed it) */
export function getShortcuts(): Promise<Shortcuts> {
  if (cache) {
    return Promise.resolve(cache)
  }
  if (!pending) {
    pending = new Promise<Shortcuts>(resolve => {
      if (typeof chrome === "undefined" || !chrome.commands?.getAll) {
        resolve({})
        return
      }
      chrome.commands.getAll(commands => {
        const result: Shortcuts = {}
        ;(commands || []).forEach(c => {
          if (c.name) {
            result[c.name as ShortcutName] = c.shortcut || ""
          }
        })
        cache = result
        resolve(result)
      })
    })
  }
  return pending
}

/** "Open Tabme side panel" + " (Ctrl+Shift+Q)", or no keys when the shortcut was removed */
export function withShortcut(text: string, keys: string | undefined): string {
  return keys ? `${text} (${keys})` : text
}

export function useShortcuts(): Shortcuts {
  const [shortcuts, setShortcuts] = React.useState<Shortcuts>(cache ?? {})
  React.useEffect(() => {
    let active = true
    getShortcuts().then(s => active && setShortcuts(s))
    return () => {
      active = false
    }
  }, [])
  return shortcuts
}
