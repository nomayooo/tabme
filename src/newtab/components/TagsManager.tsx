import React, { useContext, useEffect } from "react"
import { Action, DispatchContext, getAllTags, IAppState, normalizeTag } from "../state"
import { showMessage, showMessageWithUndo } from "../helpers/actions"

export function TagsManager(props: {
  appState: IAppState
}) {
  const { dispatch } = useContext(DispatchContext)
  const tags = getAllTags(props.appState.folders)

  function onClose() {
    dispatch({ type: Action.UpdateAppState, newState: { showTagsManager: false } })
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

  function onFilter(tag: string) {
    dispatch({ type: Action.UpdateAppState, newState: { tagFilter: tag, showTagsManager: false } })
  }

  function onRename(tag: string) {
    const newTag = prompt(`Rename tag #${tag}`, tag)
    if (newTag && normalizeTag(newTag) !== "" && normalizeTag(newTag) !== tag) {
      dispatch({ type: Action.RenameTag, oldTag: tag, newTag })
      showMessageWithUndo(`Tag has been renamed to #${normalizeTag(newTag)}`, dispatch)
    } else if (newTag !== null && normalizeTag(newTag ?? "") === "") {
      showMessage("Tag can not be empty", dispatch)
    }
  }

  function onDelete(tag: string, count: number) {
    if (confirm(`Remove tag #${tag} from ${count} bookmark(s)? Bookmarks will be kept.`)) {
      dispatch({ type: Action.DeleteTag, tag })
      showMessageWithUndo(`Tag #${tag} has been deleted`, dispatch)
    }
  }

  return <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className="modal">
      <div className="modal__close" onClick={onClose}>⨉</div>
      <h2>Tags</h2>
      {
        tags.length === 0
          ? <p className="modal__tip">No tags yet. Add tags to a bookmark in its menu: click "⋯" and type in the Tags field.</p>
          : <>
            <p className="modal__tip">Tags are shared across all spaces. Click a tag to show only bookmarks with it.</p>
            <div className="tags-list">
              {tags.map(({ tag, count }) => (
                <div key={tag} className="tags-list__row">
                  <span className="folder-item__tag tags-list__tag" onClick={() => onFilter(tag)}>{tag}</span>
                  <span className="tags-list__count">{count} {count === 1 ? "bookmark" : "bookmarks"}</span>
                  <button className="btn__setting btn__small" onClick={() => onRename(tag)}>Rename</button>
                  <button className="btn__setting btn__small" onClick={() => onDelete(tag, count)}>Delete</button>
                </div>
              ))}
            </div>
          </>
      }
    </div>
  </div>
}
