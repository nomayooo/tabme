// Inline Tabme (Alt+I), like the store version: the background injects this script into the current web page,
// which shows the Tabme dashboard (newtab.html) in an iframe over the page. It is hidden with Escape, the close
// button, a click next to it or a bookmark opened from it. Hiding keeps the iframe, so it opens again instantly.
// The same script shows the side handle at the edge of web pages (with access to websites), see edgeHandle.ts.
// Self-contained: it's injected as js/embed.js without vendor.js.

import { EDGE_HANDLE_STORAGE_KEY, isEdgeHandleEnabled } from "../newtab/helpers/edgeHandle"

declare global {
  interface Window {
    __tabmeEmbedToggle?: () => void
    __tabmeEmbedShow?: () => void
    __tabmeEmbedHide?: () => void
    __tabmeEmbedIsVisible?: () => boolean
    __tabmeEmbedPendingOpen?: boolean
  }
}

const HOST_ID = "tabme-embed-host"
const extensionOrigin = new URL(chrome.runtime.getURL("/")).origin
const darkMq = window.matchMedia("(prefers-color-scheme: dark)")

const STYLE = `
:host {
  all: initial;
}
.overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.55);
  backdrop-filter: blur(2px);
}
.overlay.hidden {
  display: none;
}
.frame-shell {
  position: relative;
  width: 100%;
  height: 100%;
  max-width: calc(100vw - 106px);
  max-height: calc(100vh - 102px);
  border-radius: 12px;
  box-shadow: 0 24px 80px rgba(15, 23, 42, 0.45);
}
.overlay.light-theme .frame-shell {
  background: #f7f7f6;
}
.overlay.dark-theme .frame-shell {
  background: #2c2c2c;
}
.frame-shell iframe {
  width: 100%;
  height: 100%;
  border-radius: 12px;
  overflow: hidden;
  border: 0;
  display: block;
}
.embed-close-button {
  position: absolute;
  top: -18px;
  right: -18px;
  z-index: 3;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  box-sizing: border-box;
  border: 1px solid rgba(15, 23, 42, 0.14);
  border-radius: 50%;
  color: #1f2937;
  background: rgba(255, 255, 255, 0.95);
  box-shadow: 0 4px 6px rgba(15, 23, 42, 0.2);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  cursor: pointer;
  transition: background 120ms ease, box-shadow 120ms ease, transform 120ms ease;
}
.embed-close-button:hover {
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.26);
}
.embed-close-button:active {
  background: #fff;
  transform: scale(0.94);
}
.embed-close-button:focus-visible {
  outline: 3px solid rgba(59, 130, 246, 0.72);
  outline-offset: 2px;
}
.embed-close-button svg {
  width: 18px;
  height: 18px;
  display: block;
  pointer-events: none;
}

/* the side handle: a grip at the edge of the page, wider with its buttons on hover */
.edge-handle-target {
  --edge-handle-text: rgb(5, 0, 56);
  --edge-handle-secondary-text: rgba(5, 0, 56, 0.6);
  --edge-handle-surface: rgba(255, 255, 255, 0.94);
  --edge-handle-button-surface: #fafbfc;
  --edge-handle-button-hover: #f3f4f6;
  --edge-handle-button-border: rgba(0, 0, 0, 0.16);
  --edge-handle-button-border-hover: rgba(0, 0, 0, 0.4);
  --edge-handle-active: #0066ff;
  position: fixed;
  top: 50%;
  z-index: 2147483647;
  display: flex;
  align-items: center;
  width: 48px;
  min-height: 96px;
  background: transparent;
  transform: translateY(-50%);
  pointer-events: auto;
  user-select: none;
}
.edge-handle-target.dark-theme {
  --edge-handle-text: #fff;
  --edge-handle-secondary-text: rgba(220, 220, 220, 0.6);
  --edge-handle-surface: rgba(30, 30, 30, 0.94);
  --edge-handle-button-surface: #333;
  --edge-handle-button-hover: #444;
  --edge-handle-button-border: #444;
  --edge-handle-button-border-hover: #555;
  --edge-handle-active: #fff;
}
.edge-handle-target.hidden {
  display: none;
}
.edge-handle-target.side-right {
  right: 0;
  justify-content: flex-end;
}
.edge-handle-target.side-left {
  left: 0;
  justify-content: flex-start;
}
.edge-handle {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 16px;
  min-height: 96px;
  padding: 10px 6px;
  box-sizing: border-box;
  color: var(--edge-handle-text);
  background: color-mix(in srgb, var(--edge-handle-surface) 76%, transparent);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08);
  opacity: 0.42;
  transition: width 140ms ease, opacity 140ms ease, background 140ms ease, box-shadow 140ms ease;
  transition-delay: 0ms;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.edge-handle-target.side-right .edge-handle {
  flex-direction: row;
  border-radius: 18px 0 0 18px;
  filter: drop-shadow(2px 0px 4px rgba(0, 0, 0, 0.4));
}
.edge-handle-target.side-left .edge-handle {
  flex-direction: row-reverse;
  border-radius: 0 18px 18px 0;
}
.edge-handle-target:hover .edge-handle,
.edge-handle-target:focus-within .edge-handle,
.edge-handle-target.expanded .edge-handle {
  width: 48px;
  background: var(--edge-handle-surface);
  opacity: 1;
  transition-delay: 50ms;
}
.edge-handle__grip {
  width: 4px;
  height: 48px;
  flex: 0 0 auto;
  border-radius: 999px;
  background: var(--edge-handle-secondary-text);
}
.edge-handle__actions {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 6px;
  opacity: 0;
  pointer-events: none;
  transform: scale(0.9);
  transition: opacity 120ms ease, transform 120ms ease;
  transition-delay: 0ms;
}
.edge-handle-target:hover .edge-handle__actions,
.edge-handle-target:focus-within .edge-handle__actions,
.edge-handle-target.expanded .edge-handle__actions {
  opacity: 1;
  pointer-events: auto;
  transform: scale(1);
  transition-delay: 50ms;
}
.edge-handle__button {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid var(--edge-handle-button-border);
  border-radius: 5px;
  color: var(--edge-handle-text);
  background: var(--edge-handle-button-surface);
  cursor: pointer;
  transition: color 120ms ease, background 120ms ease, border-color 120ms ease;
}
.edge-handle__button:hover,
.edge-handle__button:focus-visible {
  border-color: var(--edge-handle-button-border-hover);
  background: var(--edge-handle-button-hover);
  outline: none;
}
.edge-handle__button.active,
.edge-handle__button.active:hover,
.edge-handle__button.active:focus-visible {
  border-color: var(--edge-handle-active);
  color: var(--edge-handle-active);
}
.edge-handle__button svg {
  width: 17px;
  height: 17px;
  display: block;
}
`

function init() {
  if (typeof window.__tabmeEmbedToggle === "function") {
    return // already injected into this page
  }

  let root: ShadowRoot | null = null
  let colorTheme: string | undefined
  let focusBeforeOpen: Element | null = null

  const overlay = () => root?.querySelector(".overlay") as HTMLElement | null
  const iframe = () => root?.querySelector("iframe") as HTMLIFrameElement | null
  const isVisible = () => !!overlay() && !overlay()!.classList.contains("hidden")
  const handleTarget = () => root?.querySelector(".edge-handle-target") as HTMLElement | null

  // ---- side handle ----
  let handleSettingOn = false
  let websiteAccess = false
  let sidePanelOpen = false
  let sidePanelSide: "left" | "right" = "right"
  // the browser shortcuts as they are set in the browser (from the background: content scripts can't read them)
  let shortcuts: { open_inline_app?: string, toggle_panel?: string } = {}
  const withKeys = (text: string, keys: string | undefined) => keys ? `${text} (${keys})` : text

  function handleButton(className: string, iconSvg: string, onClick: () => void) {
    const button = document.createElement("button")
    button.type = "button"
    button.className = "edge-handle__button " + className
    button.innerHTML = iconSvg
    button.addEventListener("click", (e) => {
      e.stopPropagation()
      onClick()
    })
    return button
  }

  function renderHandle() {
    if (!handleSettingOn || !websiteAccess) {
      handleTarget()?.classList.add("hidden")
      return
    }
    build()
    let target = handleTarget()
    if (!target) {
      target = document.createElement("div")
      target.className = "edge-handle-target"
      const handle = document.createElement("div")
      handle.className = "edge-handle"
      const grip = document.createElement("div")
      grip.className = "edge-handle__grip"
      const actions = document.createElement("div")
      actions.className = "edge-handle__actions"
      actions.appendChild(handleButton("edge-handle__button--inline",
        "<svg viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h480q33 0 56.5 23.5T800-800v640q0 33-23.5 56.5T720-80H240Zm0-80h480v-640h-80v280l-100-60-100 60v-280H240v640Zm0 0v-640 640Zm200-360 100-60 100 60-100-60-100 60Z\"/></svg>",
        () => window.__tabmeEmbedToggle!()))
      actions.appendChild(handleButton("edge-handle__button--sidepanel",
        "<svg viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\"><path d=\"M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-13Z\" stroke=\"currentColor\" stroke-width=\"1.8\"/><path d=\"M14 3v18\" stroke=\"currentColor\" stroke-width=\"1.8\"/></svg>",
        () => chrome.runtime.sendMessage({ type: "edge-handle-toggle-sidepanel", open: !sidePanelOpen }, () => void chrome.runtime.lastError)))
      handle.appendChild(grip)
      handle.appendChild(actions)
      target.appendChild(handle)
      root!.appendChild(target)
      applyTheme()
    }
    const inlineOpen = isVisible()
    target.classList.remove("hidden")
    target.classList.toggle("expanded", inlineOpen)
    target.classList.toggle("side-left", sidePanelSide === "left")
    target.classList.toggle("side-right", sidePanelSide !== "left")
    const inlineButton = target.querySelector(".edge-handle__button--inline") as HTMLElement
    inlineButton.classList.toggle("active", inlineOpen)
    inlineButton.title = withKeys((inlineOpen ? "Close" : "Open") + " Tabme dashboard", shortcuts.open_inline_app)
    inlineButton.setAttribute("aria-pressed", String(inlineOpen))
    const panelButton = target.querySelector(".edge-handle__button--sidepanel") as HTMLElement
    panelButton.classList.toggle("active", sidePanelOpen)
    panelButton.title = withKeys((sidePanelOpen ? "Close" : "Open") + " Tabme side panel", shortcuts.toggle_panel)
    panelButton.setAttribute("aria-pressed", String(sidePanelOpen))
  }

  function requestHandleState() {
    chrome.runtime.sendMessage({ type: "edge-handle-get-state" }, (state) => {
      if (chrome.runtime.lastError || !state) {
        return
      }
      websiteAccess = !!state.access
      sidePanelOpen = !!state.visible
      sidePanelSide = state.side === "left" ? "left" : "right"
      shortcuts = state.shortcuts || {}
      renderHandle()
    })
  }

  function applyTheme() {
    const dark = colorTheme === "dark" || (colorTheme !== "light" && darkMq.matches)
    for (const el of [overlay(), handleTarget()]) {
      el?.classList.toggle("dark-theme", dark)
      el?.classList.toggle("light-theme", !dark)
    }
  }

  function loadTheme() {
    chrome.storage.local.get(["colorTheme"], (res) => {
      colorTheme = res.colorTheme
      applyTheme()
    })
  }

  function build() {
    let host = document.getElementById(HOST_ID)
    if (host?.shadowRoot) {
      root = host.shadowRoot
      return
    }
    host = document.createElement("div")
    host.id = HOST_ID
    document.documentElement.appendChild(host)
    root = host.attachShadow({ mode: "open" })

    const style = document.createElement("style")
    style.textContent = STYLE
    root.appendChild(style)

    const ov = document.createElement("div")
    ov.className = "overlay hidden"
    // the page under the overlay doesn't scroll, and a click next to Tabme closes it
    ov.addEventListener("wheel", (e) => e.target === ov && e.preventDefault(), { passive: false })
    ov.addEventListener("click", (e) => e.target === ov && hide())

    const shell = document.createElement("div")
    shell.className = "frame-shell"

    const close = document.createElement("button")
    close.type = "button"
    close.className = "embed-close-button"
    close.title = "Close Tabme (Esc)"
    close.setAttribute("aria-label", "Close Tabme")
    close.innerHTML = "<svg viewBox=\"0 0 20 20\" fill=\"none\" aria-hidden=\"true\"><path d=\"M5 5l10 10M15 5 5 15\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>"
    close.addEventListener("click", (e) => {
      e.stopPropagation()
      hide()
    })

    shell.appendChild(close)
    ov.appendChild(shell)
    root.appendChild(ov)
  }

  function show() {
    build()
    const ov = overlay()!
    const shell = ov.querySelector(".frame-shell")!
    if (!iframe()) {
      const frame = document.createElement("iframe")
      frame.src = chrome.runtime.getURL("newtab.html")
      frame.title = "Tabme"
      shell.insertBefore(frame, shell.firstChild)
    }
    loadTheme()
    if (!isVisible()) {
      focusBeforeOpen = document.activeElement
    }
    ov.classList.remove("hidden")
    renderHandle()
    // keyboard goes to Tabme (search, arrows, Escape)
    setTimeout(() => iframe()?.focus(), 0)
  }

  function hide() {
    if (!isVisible()) {
      return
    }
    overlay()!.classList.add("hidden")
    renderHandle()
    iframe()?.blur()
    if (focusBeforeOpen instanceof HTMLElement) {
      focusBeforeOpen.focus({ preventScroll: true })
    }
    focusBeforeOpen = null
  }

  window.__tabmeEmbedShow = show
  window.__tabmeEmbedHide = hide
  window.__tabmeEmbedIsVisible = isVisible
  window.__tabmeEmbedToggle = () => isVisible() ? hide() : show()

  // Tabme in the iframe asks to close (Escape, a bookmark opened)
  window.addEventListener("message", (e) => {
    if (e.data?.type !== "tabme-embed-close" || e.origin !== extensionOrigin) {
      return
    }
    if (e.source === iframe()?.contentWindow) {
      hide()
    }
  })

  // Escape while the page itself has focus
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isVisible()) {
      hide()
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  }, true)

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.colorTheme) {
      colorTheme = changes.colorTheme.newValue
      applyTheme()
    }
    if (area === "local" && changes[EDGE_HANDLE_STORAGE_KEY]) {
      handleSettingOn = isEdgeHandleEnabled(changes[EDGE_HANDLE_STORAGE_KEY].newValue)
      requestHandleState()
    }
  })

  // the side panel opened or closed in this window
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "sidepanel-visibility") {
      sidePanelOpen = !!message.visible
      sidePanelSide = message.side === "left" ? "left" : "right"
      renderHandle()
    }
  })
  // the page is shown again (the permission or the side panel may have changed meanwhile)
  document.addEventListener("visibilitychange", () => !document.hidden && requestHandleState())

  chrome.storage.local.get([EDGE_HANDLE_STORAGE_KEY, "colorTheme"], (res) => {
    handleSettingOn = isEdgeHandleEnabled(res[EDGE_HANDLE_STORAGE_KEY])
    colorTheme = res.colorTheme
    if (handleSettingOn) {
      requestHandleState()
    }
  })
  darkMq.addEventListener("change", applyTheme)

  if (window.__tabmeEmbedPendingOpen) {
    delete window.__tabmeEmbedPendingOpen
    show()
  }
}

init()

export {}
