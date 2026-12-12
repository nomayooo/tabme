import { useShortcuts, withShortcut } from "../helpers/shortcuts"
import React, { useContext, useEffect, useState } from "react"
import { Action, DispatchContext, IAppState } from "../state"
import { ColorTheme } from "../helpers/types"
import { applyTheme } from "../helpers/utils"
import { showMessageWithUndo } from "../helpers/actions"
import { TagsList } from "./TagsManager"
import { WatchDomains } from "./WatchDomains"
import { ShortcutsList } from "./ShortcutsModal"
import { EDGE_HANDLE_STORAGE_KEY, hasWebsiteAccess, isEdgeHandleEnabled, WEBSITE_ACCESS } from "../helpers/edgeHandle"

type Section = "general" | "tags" | "domains" | "shortcuts" | "import" | "export"

const SECTIONS: [Section, string][] = [
  ["general", "General"],
  ["tags", "Tags management"],
  ["domains", "Watched domains"],
  ["shortcuts", "Keyboard shortcuts"],
  ["import", "Import"],
  ["export", "Export"]
]

/**
 * Window with all Tabme settings, opened from the settings menu.
 */
export function SettingsWindow(props: {
  appState: IAppState
  onImportBrowserBookmarks: () => void
  onImportFile: () => void
  onExport: (format: "json" | "html" | "csv" | "txt") => void
}) {
  const { dispatch } = useContext(DispatchContext)
  const [section, setSection] = useState<Section>("general")
  const [confirmDelete, setConfirmDelete] = useState(false)
  // the side handle (dashboard and web pages); on web pages it also needs access to websites
  const [edgeHandleOn, setEdgeHandleOn] = useState(true)
  const shortcuts = useShortcuts()
  const [websiteAccess, setWebsiteAccess] = useState<boolean | undefined>(undefined)

  useEffect(() => {
    chrome.storage.local.get(EDGE_HANDLE_STORAGE_KEY, res => setEdgeHandleOn(isEdgeHandleEnabled(res[EDGE_HANDLE_STORAGE_KEY])))
    hasWebsiteAccess().then(setWebsiteAccess)
  }, [])

  // Chrome asks the user to allow access to websites (the handle is added to their pages)
  function requestWebsiteAccess() {
    chrome.permissions.request(WEBSITE_ACCESS, granted => setWebsiteAccess(!chrome.runtime.lastError && !!granted))
  }

  function onToggleEdgeHandle() {
    chrome.storage.local.set({ [EDGE_HANDLE_STORAGE_KEY]: !edgeHandleOn })
    setEdgeHandleOn(!edgeHandleOn)
    if (!edgeHandleOn && !websiteAccess) {
      requestWebsiteAccess()
    }
  }

  function onClose() {
    dispatch({ type: Action.UpdateAppState, newState: { showSettings: false } })
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])

  function set(newState: Partial<IAppState>) {
    dispatch({ type: Action.UpdateAppState, newState })
  }

  function onTheme(theme: ColorTheme) {
    applyTheme(theme)
    set({ colorTheme: theme })
  }

  function onDeleteAll() {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    dispatch({ type: Action.DeleteAllData })
    showMessageWithUndo("All spaces, folders, bookmarks and notes were deleted", dispatch)
    onClose()
  }

  const theme = props.appState.colorTheme ?? "system"

  return <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className="settings-window" role="dialog" aria-label="Tabme settings">
      <nav className="settings-window__nav" aria-label="Settings sections">
        <h2>Tabme settings</h2>
        {SECTIONS.map(([id, title]) => (
          <button key={id}
                  className={"settings-window__nav-item" + (section === id ? " settings-window__nav-item--active" : "")}
                  onClick={() => setSection(id)}>{title}</button>
        ))}
      </nav>
      <div className="settings-window__content">
        <button className="settings-window__close btn__icon" title="Close (Esc)" onClick={onClose}>⨉</button>

        {section === "general" ? <>
          <h1>General</h1>
          <p className="settings-window__lead">Choose how Tabme looks and how bookmarks and browser tabs behave.</p>

          <h3>Appearance</h3>
          <div className="settings-card">
            <SettingRow title="Color theme" description="Follow your system colors or always use a light or dark interface.">
              <div className="segmented">
                {([["system", "Auto"], ["light", "Light"], ["dark", "Dark"]] as [ColorTheme, string][]).map(([value, label]) => (
                  <button key={label}
                          className={"segmented__item" + (theme === value ? " segmented__item--active" : "")}
                          onClick={() => onTheme(value)}>{label}</button>
                ))}
              </div>
            </SettingRow>
          </div>

          <h3>Web pages</h3>
          <div className="settings-card">
            <SettingRow title="Show side handle"
                        description={`Display the Tabme handle at the edge of the dashboard and of web pages, to open the ${withShortcut("Tabme dashboard", shortcuts.open_inline_app)} or the ${withShortcut("side panel", shortcuts.toggle_panel)}.`}
                        switchOn={edgeHandleOn}
                        onToggle={onToggleEdgeHandle}/>
            {edgeHandleOn && websiteAccess === false
              ? <SettingRow title="Allow access to websites"
                            description="Needed to show the handle on web pages. Chrome asks you to confirm.">
                <button className="btn__setting" onClick={requestWebsiteAccess}>Allow</button>
              </SettingRow>
              : null}
          </div>

          <h3>Tabs and bookmarks</h3>
          <div className="settings-card">
            <SettingRow title="Show URL tooltips"
                        description="Display the full title and URL when you hover saved or open tabs."
                        switchOn={props.appState.showUrlTooltips}
                        onToggle={() => set({ showUrlTooltips: !props.appState.showUrlTooltips })}/>
            <SettingRow title="Open bookmarks in the same tab"
                        description="Reuse the active browser tab by default. Ctrl/Cmd-click still opens a new tab."
                        switchOn={!props.appState.openBookmarksInNewTab}
                        onToggle={() => set({ openBookmarksInNewTab: !props.appState.openBookmarksInNewTab })}/>
            <SettingRow title="Open tabs panel position" description="Show the Open tabs panel on the left or on the right of the board.">
              <div className="segmented">
                {([["left", "Left"], ["right", "Right"]] as ["left" | "right", string][]).map(([value, label]) => (
                  <button key={value}
                          className={"segmented__item" + (props.appState.panelPosition === value ? " segmented__item--active" : "")}
                          onClick={() => set({ panelPosition: value })}>{label}</button>
                ))}
              </div>
            </SettingRow>
            <SettingRow title="Restore Side Panel favorites" description="Show the empty Favorites drop zone in the Side Panel again.">
              <button className="btn__setting"
                      disabled={!props.appState.hideFavoritesHint}
                      onClick={() => set({ hideFavoritesHint: false })}>Restore</button>
            </SettingRow>
            <SettingRow title="Hide pinned tabs"
                        description="Don't list pinned browser tabs in the Open tabs panel."
                        switchOn={props.appState.hidePinnedTabs}
                        onToggle={() => set({ hidePinnedTabs: !props.appState.hidePinnedTabs })}/>
            <SettingRow title="Advanced mode"
                        description="Show quick Export and Import buttons in the top bar."
                        switchOn={props.appState.devMode}
                        onToggle={() => set({ devMode: !props.appState.devMode })}/>
          </div>

          <div className="settings-card settings-card--danger">
            <div className="settings-row">
              <div className="settings-row__text">
                <div className="settings-row__title">Delete all bookmarks</div>
                <div className="settings-row__description">
                  Delete every Tabme space, folder, bookmark and sticky note. You can undo it right after deleting,
                  but consider downloading a backup first (Export section).
                </div>
              </div>
              <button className="btn__setting btn__danger" onClick={onDeleteAll}>
                {confirmDelete ? "Click again to delete" : "Delete all data"}
              </button>
            </div>
          </div>
        </> : null}

        {section === "tags" ? <>
          <h1>Tags management</h1>
          <TagsList appState={props.appState}/>
        </> : null}

        {section === "domains" ? <WatchDomains appState={props.appState}/> : null}

        {section === "shortcuts" ? <>
          <h1>Keyboard shortcuts</h1>
          <p className="settings-window__lead">Learn the shortcuts that make organizing and opening tabs faster.</p>
          <ShortcutsList/>
        </> : null}

        {section === "import" ? <>
          <h1>Import</h1>
          <p className="settings-window__lead">Bring bookmarks into Tabme from a browser, another bookmark manager, or a Tabme backup.</p>
          <div className="settings-card">
            <SettingRow title="Import all Chrome bookmarks" description="Choose folders and links from the bookmarks of this browser.">
              <button className="btn__setting primary" onClick={() => {
                onClose()
                props.onImportBrowserBookmarks()
              }}>Import</button>
            </SettingRow>
            <SettingRow title="Import a file" description="TXT file, HTML file, CSV file, or a Tabme backup (JSON).">
              <button className="btn__setting" onClick={props.onImportFile}>Choose file</button>
            </SettingRow>
          </div>
        </> : null}

        {section === "export" ? <>
          <h1>Export &amp; Backup</h1>
          <p className="settings-window__lead">Create a portable browser-bookmark file or a complete Tabme backup.</p>
          <div className="settings-card">
            <SettingRow title="Tabme Backup (JSON)"
                        description="A complete copy, including spaces, folder colors, groups, tags, sticky notes and watched domains. Use this for a full backup.">
              <button className="btn__setting primary" onClick={() => props.onExport("json")}>Download backup</button>
            </SettingRow>
          </div>
          <div className="settings-card">
            <SettingRow title="HTML Export" description="A standard bookmarks file for Chrome, Firefox, Safari, and other bookmark managers.">
              <button className="btn__setting" onClick={() => props.onExport("html")}>Download</button>
            </SettingRow>
          </div>
          <h3>More formats</h3>
          <div className="settings-card">
            <SettingRow title="Spreadsheet (CSV)" description="Space, folder, group, title, URL and tags of every bookmark.">
              <button className="btn__setting" onClick={() => props.onExport("csv")}>Download</button>
            </SettingRow>
            <SettingRow title="List of URLs (TXT)" description="Folder names followed by their links.">
              <button className="btn__setting" onClick={() => props.onExport("txt")}>Download</button>
            </SettingRow>
          </div>
        </> : null}
      </div>
    </div>
  </div>
}

function SettingRow(props: {
  title: string
  description: string
  switchOn?: boolean
  onToggle?: () => void
  children?: React.ReactNode
}) {
  return <div className="settings-row">
    <div className="settings-row__text">
      <div className="settings-row__title">{props.title}</div>
      <div className="settings-row__description">{props.description}</div>
    </div>
    {props.onToggle
      ? <button className={"switch switch--large" + (props.switchOn ? " switch--on" : "")}
                role="switch"
                aria-checked={!!props.switchOn}
                aria-label={props.title}
                onClick={props.onToggle}><span className="switch__knob"/></button>
      : props.children}
  </div>
}
