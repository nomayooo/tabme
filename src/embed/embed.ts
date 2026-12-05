// Inline Tabme (Alt+I), like the store version: the background injects this script into the current web page,
// which shows the Tabme dashboard (newtab.html) in an iframe over the page. It is hidden with Escape, the close
// button, a click next to it or a bookmark opened from it. Hiding keeps the iframe, so it opens again instantly.
// Self-contained: it's injected as js/embed.js without vendor.js.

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

  function applyTheme() {
    const dark = colorTheme === "dark" || (colorTheme !== "light" && darkMq.matches)
    overlay()?.classList.toggle("dark-theme", dark)
    overlay()?.classList.toggle("light-theme", !dark)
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
    // keyboard goes to Tabme (search, arrows, Escape)
    setTimeout(() => iframe()?.focus(), 0)
  }

  function hide() {
    if (!isVisible()) {
      return
    }
    overlay()!.classList.add("hidden")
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
  })
  darkMq.addEventListener("change", applyTheme)

  if (window.__tabmeEmbedPendingOpen) {
    delete window.__tabmeEmbedPendingOpen
    show()
  }
}

init()

export {}
