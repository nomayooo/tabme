import React, { useContext, useState } from "react"
import { Action, DispatchContext, IAppState } from "../state"
import { IWatchDomain, normalizeDomain } from "../helpers/watch"
import { countDomainLinks, ensureWebsiteAccess, findDomainLink, validateSelectors } from "../helpers/watchUi"
import { SelectorPreview } from "./SelectorPreview"
import { showMessage, showMessageWithUndo } from "../helpers/actions"

/**
 * Settings → Watched domains: every saved link on a watched domain is watched with its selectors (helpers/watch.ts).
 */
export function WatchDomains(props: { appState: IAppState }) {
  const { dispatch } = useContext(DispatchContext)
  const domains = props.appState.watchDomains ?? []
  // the domain being edited ("" for the "Add a domain" form)
  const [editing, setEditing] = useState<string | undefined>(undefined)

  function onRemove(domain: string) {
    dispatch({ type: Action.RemoveWatchDomain, domain })
    showMessageWithUndo(`Stopped watching ${domain}`, dispatch)
  }

  return <>
    <h1>Watched domains</h1>
    <p className="settings-window__lead">
      Every saved link on a watched domain (and its subdomains) is checked every hour for changes to these elements,
      including links you save later. A link can still have its own elements or be left out, from its menu.
    </p>
    <div className="settings-card">
      {domains.map(d => editing === d.domain
        ? <DomainForm key={d.domain} appState={props.appState} initial={d} onDone={() => setEditing(undefined)}/>
        : <div key={d.domain} className="settings-row watch-domains__row">
          <div className="settings-row__text">
            <div className="settings-row__title">
              {d.domain} <span className="watch-domains__count">· {countLabel(countDomainLinks(props.appState.folders, d.domain))}</span>
            </div>
            <div className="settings-row__description watch-domains__selectors">{d.selector}</div>
          </div>
          <div className="watch-domains__buttons">
            <button className="btn__setting" onClick={() => setEditing(d.domain)}>Edit</button>
            <button className="btn__setting" onClick={() => onRemove(d.domain)}>Remove</button>
          </div>
        </div>)}
      {editing === ""
        ? <DomainForm appState={props.appState} onDone={() => setEditing(undefined)}/>
        : <div className="settings-row">
          <div className="settings-row__text">
            <div className="settings-row__title">Add a domain</div>
            <div className="settings-row__description">
              {domains.length === 0 ? "No domains are watched yet. You can also start from a link: its menu → Watch elements → Watch all links on its domain." : "Watch the links of another domain."}
            </div>
          </div>
          <button className="btn__setting primary" onClick={() => setEditing("")}>Add</button>
        </div>}
    </div>
  </>
}

function countLabel(count: number): string {
  return `${count} ${count === 1 ? "link" : "links"}`
}

/** adds a domain watch, or edits one (initial) */
function DomainForm(props: { appState: IAppState, initial?: IWatchDomain, onDone: () => void }) {
  const { dispatch } = useContext(DispatchContext)
  const [domain, setDomain] = useState(props.initial?.domain ?? "")
  const [selector, setSelector] = useState(props.initial?.selector ?? "")
  const [error, setError] = useState("")
  // the selectors are previewed on a saved link of the domain
  const previewUrl = (d => d ? findDomainLink(props.appState.folders, d) : undefined)(normalizeDomain(domain))

  function onSave() {
    const name = normalizeDomain(domain)
    if (!name) {
      setError("Type a domain, e.g. example.com")
      return
    }
    if (name !== props.initial?.domain && (props.appState.watchDomains ?? []).some(d => d.domain === name)) {
      setError(`${name} is already watched: edit it instead`)
      return
    }
    const result = validateSelectors(selector)
    if ("error" in result) {
      setError(result.error)
      return
    }
    ensureWebsiteAccess().then(granted => {
      if (!granted) {
        setError("Watching pages needs access to websites")
        return
      }
      dispatch({ type: Action.SetWatchDomain, domain: name, selector: result.selector, oldDomain: props.initial?.domain })
      showMessage(`Watching ${countLabel(countDomainLinks(props.appState.folders, name))} on ${name}`, dispatch)
      props.onDone()
    })
  }

  return <div className="settings-row watch-domains__row">
    <div className="settings-row__text watch-domains__form">
      <div className="settings-row__title">{props.initial ? `Edit ${props.initial.domain}` : "Add a domain"}</div>
      <input className="bookmark-form__input" placeholder="example.com" value={domain} autoFocus={!props.initial}
             spellCheck={false}
             onChange={e => {
               setDomain(e.target.value)
               setError("")
             }}
             onKeyDown={e => e.key === "Enter" && onSave()}/>
      <textarea className="bookmark-form__input" placeholder={"CSS selectors, one per line, e.g.\n.price\ncount: .review"}
                rows={Math.min(6, Math.max(3, selector.split("\n").length + 1))}
                value={selector} autoFocus={!!props.initial} spellCheck={false}
                onChange={e => {
                  setSelector(e.target.value)
                  setError("")
                }}
                onKeyDown={e => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault()
                    onSave()
                  }
                }}/>
      <div className={"watch-selector__hint" + (error ? " watch-selector__hint--error" : "")}>
        {error || "One selector per line; start a line with count: to compare only how many elements match. Ctrl+Enter to save."}
      </div>
      {previewUrl ? <SelectorPreview url={previewUrl} selector={selector}/> : null}
    </div>
    <div className="watch-domains__buttons">
      <button className="btn__setting" onClick={props.onDone}>Cancel</button>
      <button className="btn__setting primary" onClick={onSave}>{props.initial ? "Save" : "Watch"}</button>
    </div>
  </div>
}
