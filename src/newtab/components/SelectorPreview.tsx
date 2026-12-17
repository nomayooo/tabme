import React, { useEffect, useState } from "react"
import { ISelectorMatch, splitSelectors } from "../helpers/watch"
import { ensureWebsiteAccess, previewSelectors } from "../helpers/watchUi"
import { hasWebsiteAccess } from "../helpers/edgeHandle"

const PREVIEW_DELAY_MS = 500 // after the last key press

type PreviewState =
  | { kind: "empty" }
  | { kind: "no-access" }
  | { kind: "loading" }
  | { kind: "error", error: string }
  | { kind: "done", matches: ISelectorMatch[] }

/**
 * While a selector is typed: what each line matches on the page, as the hourly check sees it
 * (the downloaded page, without running its scripts).
 */
export function SelectorPreview(props: { url: string, selector: string }) {
  const [state, setState] = useState<PreviewState>({ kind: "empty" })
  const [accessAsked, setAccessAsked] = useState(0)

  useEffect(() => {
    if (splitSelectors(props.selector).length === 0) {
      setState({ kind: "empty" })
      return
    }
    let cancelled = false
    const timer = setTimeout(async () => {
      if (!(await hasWebsiteAccess())) {
        !cancelled && setState({ kind: "no-access" })
        return
      }
      !cancelled && setState(s => s.kind === "done" ? s : { kind: "loading" })
      const result = await previewSelectors(props.url, props.selector)
      if (!cancelled) {
        setState("error" in result ? { kind: "error", error: result.error } : { kind: "done", matches: result })
      }
    }, PREVIEW_DELAY_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [props.url, props.selector, accessAsked])

  const host = hostOf(props.url)

  let body: React.ReactNode
  if (state.kind === "empty") {
    return null
  } else if (state.kind === "no-access") {
    body = <div className="selector-preview__status">
      Previewing needs access to websites.{" "}
      <button className="selector-preview__link" onClick={() => ensureWebsiteAccess().then(() => setAccessAsked(n => n + 1))}>Allow</button>
    </div>
  } else if (state.kind === "loading") {
    body = <div className="selector-preview__status">Loading {host}…</div>
  } else if (state.kind === "error") {
    body = <div className="selector-preview__status selector-preview__status--error">{state.error}</div>
  } else {
    body = state.matches.map((m, i) => <PreviewRow key={i} match={m}/>)
  }

  return <div className="selector-preview">
    <div className="selector-preview__title">Preview on {host}</div>
    {body}
  </div>
}

function PreviewRow(props: { match: ISelectorMatch }) {
  const m = props.match
  const nothing = !m.error && !m.count && m.matches === 0
  const bad = !!m.error || nothing
  const label = m.error ? "invalid"
    : m.count ? "count"
      : m.matches === 0 ? "no match"
        : m.matches === 1 ? "1 match" : `${m.matches} matches`
  const text = m.error ? m.error
    : nothing ? "Matches nothing on the page"
      : m.count ? `${m.matches} ${m.matches === 1 ? "element" : "elements"} counted`
        : m.text || "(no text)"
  return <div className={"selector-preview__row" + (bad ? " selector-preview__row--bad" : "")} title={m.text}>
    <div className="selector-preview__head">
      <span className="selector-preview__selector">{m.line}</span>
      <span className="selector-preview__badge">{label}</span>
    </div>
    <div className="selector-preview__text">{text}</div>
  </div>
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch (e) {
    return "the page"
  }
}
