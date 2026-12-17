import { canWatch, findWatchDomain, getItemWatch, getUrlDomain, getWatchSelector, splitSelectors } from "../helpers/watch"
import { checkPagesNow, countDomainLinks, ensureWebsiteAccess, validateSelectors } from "../helpers/watchUi"
import { getShortcuts, withShortcut } from "../helpers/shortcuts"
import React, { useContext, useState } from "react"
import { IFolder, IFolderItem } from "../helpers/types"
import { Action, DispatchContext, getAllTags, getSpaceFolders, IAppState, normalizeTag } from "../state"
import { DropdownMenu } from "./DropdownMenu"
import { showMessage, showMessageWithUndo } from "../helpers/actions"
import { genUniqId } from "../helpers/utils"
import { IconGlobe, IconTag } from "./Icons"
import { SelectorPreview } from "./SelectorPreview"

/**
 * Menu of a bookmark: edit title, URL and tags right in the menu, plus actions.
 */
export function BookmarkMenu(props: {
  item: IFolderItem
  folder: IFolder
  appState: IAppState
  onClose: () => void
}) {
  const { dispatch } = useContext(DispatchContext)
  const [title, setTitle] = useState(props.item.title)
  const [url, setUrl] = useState(props.item.url)
  const [newTag, setNewTag] = useState("")
  const [showFolders, setShowFolders] = useState(false)
  // element watch: the CSS selector field
  const watchSelector = getWatchSelector(props.item)
  // the selector field, opened by the button for the domain watch (true) or for this link (false)
  const [selectorOpenedBy, setSelectorOpenedBy] = useState<boolean | undefined>(undefined)
  const [selector, setSelector] = useState(watchSelector ?? "")
  const [selectorError, setSelectorError] = useState("")
  // domain watches: how the link is watched, the domain watch of its site, the domain a new one would have
  const itemWatch = getItemWatch(props.item, props.folder, props.appState.watchDomains)
  const siteWatch = findWatchDomain(props.item.url, props.appState.watchDomains)
  const siteDomain = siteWatch?.domain ?? getUrlDomain(props.item.url) ?? ""
  const [forDomain, setForDomain] = useState(false)

  const itemTags = props.item.tags ?? []
  const allTags = getAllTags(props.appState.folders).map(t => t.tag)
  const tagsToShow = Array.from(new Set([...itemTags, ...allTags]))
  const otherFolders = getSpaceFolders(props.appState).filter(f => f.id !== props.folder.id && !f.archived)

  function update(newProps: { newTitle?: string, url?: string, tags?: string[], watch?: boolean, watchSelector?: string, watchDomainOff?: boolean }) {
    dispatch({
      type: Action.UpdateFolderItem,
      folderId: props.folder.id,
      itemId: props.item.id,
      ...newProps
    })
  }

  function saveTitle() {
    const value = title.trim()
    if (value !== "" && value !== props.item.title) {
      update({ newTitle: value })
      showMessageWithUndo("Title has been updated", dispatch)
    } else {
      setTitle(props.item.title)
    }
  }

  function saveUrl() {
    let value = url.trim()
    if (value === "" || value === props.item.url) {
      setUrl(props.item.url)
      return
    }
    if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) {
      value = "https://" + value
    }
    update({ url: value })
    setUrl(value)
    showMessageWithUndo("URL has been updated", dispatch)
  }

  function onFieldKeyDown(e: React.KeyboardEvent<HTMLInputElement>, save: () => void) {
    if (e.key === "Enter") {
      e.preventDefault()
      save()
      ;(e.target as HTMLInputElement).blur()
    }
  }

  function toggleTag(tag: string) {
    const tags = itemTags.includes(tag) ? itemTags.filter(t => t !== tag) : [...itemTags, tag]
    update({ tags })
  }

  function onAddTag() {
    const tag = normalizeTag(newTag)
    setNewTag("")
    if (tag !== "" && !itemTags.includes(tag)) {
      update({ tags: [...itemTags, tag] })
    }
  }

  function onOpenNewTab() {
    chrome.tabs.create({ url: props.item.url })
    props.onClose()
  }

  function onCopyUrl() {
    navigator.clipboard.writeText(props.item.url)
    showMessage("URL has been copied", dispatch)
    props.onClose()
  }

  const isFavorite = props.appState.favorites.some(f => f.url === props.item.url)

  // selector: an element watch (selectors one per line), "" for a basic watch (the whole page), undefined to stop watching
  function setWatch(newSelector: string | undefined) {
    const count = splitSelectors(newSelector).length
    const apply = () => {
      // stopping a link of a watched domain leaves it out of the domain watch too
      update({ watch: newSelector !== undefined, watchSelector: newSelector ?? "", ...(newSelector === undefined && siteWatch ? { watchDomainOff: true } : {}) })
      showMessage(newSelector === undefined ? "Stopped watching this page"
        : count > 1 ? `Watching ${count} elements on this page: a dot shows when the text of one changes`
          : newSelector ? `Watching "${newSelector}" on this page: a dot shows when its text changes`
            : "Watching this page: a dot shows when it changes", dispatch)
    }
    props.onClose()
    if (newSelector === undefined) {
      apply()
      return
    }
    // the pages are downloaded to be checked
    ensureWebsiteAccess().then(granted => granted
      ? apply()
      : showMessage("Watching pages needs access to websites", dispatch))
  }

  // the link follows the domain watch of its site again (no own selectors, not left out)
  function followDomain() {
    update({ watch: false, watchSelector: "", watchDomainOff: false })
  }

  function setDomainWatch(newSelector: string) {
    props.onClose()
    ensureWebsiteAccess().then(granted => {
      if (!granted) {
        showMessage("Watching pages needs access to websites", dispatch)
        return
      }
      dispatch({ type: Action.SetWatchDomain, domain: siteDomain, selector: newSelector })
      followDomain()
      const links = countDomainLinks(props.appState.folders, siteDomain)
      showMessage(`Watching ${links} ${links === 1 ? "link" : "links"} on ${siteDomain}: a dot shows when their elements change`, dispatch)
    })
  }

  function onSaveSelector() {
    const result = validateSelectors(selector)
    if ("error" in result) {
      setSelectorError(result.error)
      return
    }
    if (forDomain && siteDomain) {
      setDomainWatch(result.selector)
    } else {
      setWatch(result.selector)
    }
  }

  // opens the selector field: for the domain watch of the site, or for this link only
  function openSelector(domain: boolean) {
    if (selectorOpenedBy === domain) {
      setSelectorOpenedBy(undefined)
      return
    }
    setForDomain(domain)
    setSelector((domain ? siteWatch?.selector : watchSelector) ?? "")
    setSelectorError("")
    setSelectorOpenedBy(domain)
  }

  function renderWatchButtons() {
    if (!canWatch(props.item)) {
      return null
    }
    const fieldButton = (label: string, domain: boolean) => <>
      <button className="dropdown-menu__button dropdown-menu__button--with-arrow" onClick={() => openSelector(domain)}>
        {label} <span>{selectorOpenedBy === domain ? "↓" : "→"}</span>
      </button>
      {selectorOpenedBy === domain ? renderSelectorField() : null}
    </>
    // watched with the domain watch of its site
    if (itemWatch?.domain) {
      return <>
        <div className="watch-domain-status" title="Every saved link on this domain is watched with these selectors (Settings → Watched domains)">
          <div className="watch-domain-status__title"><IconGlobe size={14}/><span>Watched with <b>{itemWatch.domain}</b></span></div>
          <div className="watch-domain-status__selectors">{itemWatch.selector}</div>
        </div>
        {fieldButton(`Edit ${itemWatch.domain} elements`, true)}
        {fieldButton("Own elements for this link", false)}
        <button className="dropdown-menu__button" onClick={() => {
          update({ watch: false, watchSelector: "", watchDomainOff: true })
          showMessage(`This link is no longer watched with ${itemWatch.domain}`, dispatch)
          props.onClose()
        }}>{props.folder.watch ? `Leave out of ${itemWatch.domain} watch` : "Don't watch this link"}</button>
      </>
    }
    // its site has a domain watch, but the link has its own selectors or was left out
    const backToDomain = siteWatch
      ? <button className="dropdown-menu__button dropdown-menu__button--secondary" onClick={() => {
        followDomain()
        showMessage(`Watching this link with ${siteWatch.domain}`, dispatch)
        props.onClose()
      }}>Watch with {siteWatch.domain} {watchSelector ? "instead" : "again"}</button>
      : null
    return <>
      {watchSelector
        ? <>
          <button className="dropdown-menu__button" onClick={() => setWatch(undefined)}>Stop watching</button>
          {fieldButton("Edit watched elements", false)}
          {backToDomain}
          <button className="dropdown-menu__button dropdown-menu__button--secondary" onClick={() => setWatch("")}
                  title="Compare the main text of the whole page">Watch the whole page instead</button>
        </>
        : <>
          {props.item.watch
            ? <button className="dropdown-menu__button" onClick={() => setWatch(undefined)}>Stop watching</button>
            : props.folder.watch
              ? <button className="dropdown-menu__button dropdown-menu__button--secondary" disabled title="All the links of this folder are watched (folder menu)">Watched with its folder</button>
              : <button className="dropdown-menu__button" onClick={() => setWatch("")}>Watch for changes</button>}
          {fieldButton(props.item.watch || props.folder.watch ? "Watch elements instead" : "Watch elements", false)}
          {backToDomain}
        </>}
    </>
  }

  function renderSelectorField() {
    const links = forDomain ? countDomainLinks(props.appState.folders, siteDomain) : 0
    return <div className="watch-selector" onMouseDown={e => e.stopPropagation()}>
      <div className="watch-selector__row">
        <textarea className="bookmark-form__input watch-selector__input"
                  placeholder={"CSS selectors, one per line, e.g.\n.post-count\ncount: .post"}
                  value={selector}
                  rows={Math.min(6, Math.max(3, selector.split("\n").length + 1))}
                  autoFocus
                  spellCheck={false}
                  onChange={e => {
                    setSelector(e.target.value)
                    setSelectorError("")
                  }}
                  onKeyDown={e => {
                    // Enter: a new line; Ctrl+Enter: watch
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault()
                      onSaveSelector()
                    }
                  }}/>
        <button className="btn__setting primary watch-selector__save" onClick={onSaveSelector}>Watch</button>
      </div>
      {siteDomain
        ? <label className="watch-selector__domain">
          <input type="checkbox" checked={forDomain} onChange={e => {
            setForDomain(e.target.checked)
            // the selectors the domain already has
            if (e.target.checked && siteWatch && selector.trim() === "") {
              setSelector(siteWatch.selector)
            }
          }}/>
          <span>Watch all links on <b>{siteDomain}</b>{forDomain ? ` (${links} saved)` : ""}</span>
        </label>
        : null}
      <div className={"watch-selector__hint" + (selectorError ? " watch-selector__hint--error" : "")}>
        {selectorError || (forDomain
          ? `Every link on ${siteDomain} and its subdomains is watched with these selectors, including links you save later.`
          : "One selector per line: each is compared on its own, and the dot shows which changed. Start a line with count: to compare only how many elements match (e.g. count: .post). To find a selector, right-click the element on the page → Inspect. Ctrl+Enter to watch.")}
      </div>
      <SelectorPreview url={props.item.url} selector={selector}/>
    </div>
  }

  function onToggleFavorite() {
    const favorites = isFavorite
      ? props.appState.favorites.filter(f => f.url !== props.item.url)
      : [...props.appState.favorites, { id: genUniqId(), title: props.item.title, url: props.item.url, favIconUrl: props.item.favIconUrl }]
    dispatch({ type: Action.UpdateAppState, newState: { favorites } })
    getShortcuts().then(shortcuts => showMessage(isFavorite ? "Removed from favorites" : `Added to favorites. They are shown in the ${withShortcut("side panel", shortcuts.toggle_panel)}`, dispatch))
    props.onClose()
  }

  function onMoveTo(target: IFolder) {
    dispatch({ type: Action.DeleteFolderItem, itemId: props.item.id })
    dispatch({ type: Action.AddBookmarkToFolder, folderId: target.id, itemIdInsertAfter: undefined, item: props.item })
    showMessageWithUndo(`Moved to "${target.title}"`, dispatch)
    props.onClose()
  }

  function onDuplicate() {
    const index = props.folder.items.findIndex(i => i.id === props.item.id)
    const next = props.folder.items[index + 1]
    dispatch({
      type: Action.AddBookmarkToFolder,
      folderId: props.folder.id,
      itemIdInsertAfter: next?.id, // the item is inserted before this one
      item: { ...props.item, id: genUniqId() }
    })
    showMessageWithUndo("Bookmark has been duplicated", dispatch)
    props.onClose()
  }

  function onDelete() {
    dispatch({ type: Action.DeleteFolderItem, itemId: props.item.id })
    showMessageWithUndo("Bookmark has been deleted", dispatch)
    props.onClose()
  }

  return <DropdownMenu onClose={props.onClose} className="dropdown-menu--folder-item dropdown-menu--bookmark">
    <div className="bookmark-form" onMouseDown={e => e.stopPropagation()}>
      <label className="bookmark-form__row">
        <span className="bookmark-form__label">Title</span>
        <input className="bookmark-form__input"
               value={title}
               autoFocus
               onChange={e => setTitle(e.target.value)}
               onBlur={saveTitle}
               onKeyDown={e => onFieldKeyDown(e, saveTitle)}/>
      </label>
      <label className="bookmark-form__row">
        <span className="bookmark-form__label">URL</span>
        <input className="bookmark-form__input"
               value={url}
               onChange={e => setUrl(e.target.value)}
               onBlur={saveUrl}
               onKeyDown={e => onFieldKeyDown(e, saveUrl)}/>
      </label>
      <div className="bookmark-form__row bookmark-form__row--tags">
        <span className="bookmark-form__label">Tags</span>
        <div className="bookmark-form__tags">
          <div className="bookmark-form__tag-input-row">
            <input className="bookmark-form__input"
                   placeholder="Type new tag and press Enter"
                   value={newTag}
                   onChange={e => setNewTag(e.target.value)}
                   onKeyDown={e => onFieldKeyDown(e, onAddTag)}/>
            <button className="btn__icon btn__icon--small"
                    title="Edit all tags"
                    onClick={() => {
                      props.onClose()
                      dispatch({ type: Action.UpdateAppState, newState: { showTagsManager: true } })
                    }}><IconTag size={18}/></button>
          </div>
          {
            tagsToShow.length > 0
              ? <div className="bookmark-form__tag-list">
                {tagsToShow.map(tag => (
                  <span key={tag}
                        className={"tag-chip" + (itemTags.includes(tag) ? " tag-chip--selected" : "")}
                        title={itemTags.includes(tag) ? "Remove tag" : "Add tag"}
                        onClick={() => toggleTag(tag)}>{tag}</span>
                ))}
              </div>
              : null
          }
        </div>
      </div>
    </div>
    <button className="dropdown-menu__button" onClick={onOpenNewTab}>Open in New Tab</button>
    <button className="dropdown-menu__button" onClick={onCopyUrl}>Copy url</button>
    <button className="dropdown-menu__button" onClick={onToggleFavorite}>{isFavorite ? "Remove favorite" : "Save to favorite"}</button>
    {renderWatchButtons()}
    {
      itemWatch
        ? <button className="dropdown-menu__button" onClick={() => {
          checkPagesNow(dispatch, [props.item.url])
          props.onClose()
        }}>Check for changes now</button>
        : null
    }
    {
      otherFolders.length > 0
        ? <button className="dropdown-menu__button dropdown-menu__button--with-arrow" onClick={() => setShowFolders(!showFolders)}>
          Move to <span>{showFolders ? "↓" : "→"}</span>
        </button>
        : null
    }
    {
      showFolders
        ? otherFolders.map(f => <button key={f.id}
                                        className="dropdown-menu__button dropdown-menu__button--sub"
                                        onClick={() => onMoveTo(f)}>
          <span className="folder-color-dot" style={{ backgroundColor: f.color }}/>{f.title}
        </button>)
        : null
    }
    <button className="dropdown-menu__button" onClick={onDuplicate}>Duplicate</button>
    <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={onDelete}>Delete</button>
  </DropdownMenu>
}

/**
 * Menu for several bookmarks selected with Shift+click.
 */
export function SelectionMenu(props: {
  appState: IAppState
  onClose: () => void
}) {
  const { dispatch } = useContext(DispatchContext)
  const [showFolders, setShowFolders] = useState(false)
  const ids = props.appState.selectedItemIds
  const items: IFolderItem[] = []
  const folderIds = new Set<number>()
  props.appState.folders.forEach(f => f.items.forEach(i => {
    if (ids.includes(i.id) && !i.isSection) {
      items.push(i)
      folderIds.add(f.id)
    }
  }))
  const targetFolders = getSpaceFolders(props.appState).filter(f => !f.archived)

  function done() {
    dispatch({ type: Action.UpdateAppState, newState: { selectedItemIds: [] } })
    props.onClose()
  }

  function onGroup() {
    const sectionId = genUniqId()
    dispatch({ type: Action.GroupItems, itemIds: items.map(i => i.id), title: "New group", sectionId })
    // type the name of the new group right away
    dispatch({ type: Action.UpdateAppState, newState: { itemInEdit: sectionId } })
    props.onClose()
  }

  function onOpenAll() {
    items.forEach(i => i.url && chrome.tabs.create({ url: i.url, active: false }))
    done()
  }

  function onMoveTo(folder: IFolder) {
    dispatch({ type: Action.MoveItems, itemIds: items.map(i => i.id), folderId: folder.id })
    showMessageWithUndo(`${items.length} bookmarks moved to "${folder.title}"`, dispatch)
    done()
  }

  function onDelete() {
    dispatch({ type: Action.DeleteFolderItems, itemIds: items.map(i => i.id) })
    showMessageWithUndo(`${items.length} bookmarks deleted`, dispatch)
    done()
  }

  return <DropdownMenu onClose={props.onClose} className="dropdown-menu--folder-item">
    <div className="dropdown-menu__caption">{items.length} bookmarks selected</div>
    {folderIds.size === 1 ? <button className="dropdown-menu__button" onClick={onGroup}>Group bookmarks</button> : null}
    <button className="dropdown-menu__button" onClick={onOpenAll}>Open {items.length} bookmarks</button>
    <button className="dropdown-menu__button dropdown-menu__button--with-arrow" onClick={() => setShowFolders(!showFolders)}>
      Move to <span>{showFolders ? "↓" : "→"}</span>
    </button>
    {showFolders ? targetFolders.map(f => (
      <button key={f.id} className="dropdown-menu__button dropdown-menu__button--sub" onClick={() => onMoveTo(f)}>
        <span className="folder-color-dot" style={{ backgroundColor: f.color }}/>{f.title}
      </button>
    )) : null}
    <button className="dropdown-menu__button" onClick={done}>Clear selection</button>
    <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={onDelete}>Delete {items.length} bookmarks</button>
  </DropdownMenu>
}
