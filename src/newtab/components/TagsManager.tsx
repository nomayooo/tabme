import React, { useContext, useEffect, useState } from "react"
import { Action, DispatchContext, getAllTags, IAppState, normalizeTag } from "../state"
import { showMessage, showMessageWithUndo } from "../helpers/actions"
import { InlineInput } from "./InlineInput"

/**
 * List of all tags with rename and delete. Used in the Tags window and in Settings.
 */
export function TagsList(props: {
  appState: IAppState
  onFilter?: () => void // called after a tag is chosen as filter
}) {
  const { dispatch } = useContext(DispatchContext)
  const [renamingTag, setRenamingTag] = useState<string | undefined>(undefined)
  const tags = getAllTags(props.appState.folders)

  function onFilter(tag: string) {
    dispatch({ type: Action.UpdateAppState, newState: { tagFilter: tag, showTagsManager: false, showSettings: false } })
    props.onFilter?.()
  }

  function onRename(tag: string, value: string) {
    setRenamingTag(undefined)
    const newTag = normalizeTag(value)
    if (newTag === "") {
      showMessage("Tag can not be empty", dispatch)
    } else if (newTag !== tag) {
      dispatch({ type: Action.RenameTag, oldTag: tag, newTag })
      showMessageWithUndo(`Tag has been renamed to "${newTag}"`, dispatch)
    }
  }

  function onDelete(tag: string, count: number) {
    dispatch({ type: Action.DeleteTag, tag })
    showMessageWithUndo(`Tag "${tag}" was removed from ${count} bookmark(s)`, dispatch)
  }

  if (tags.length === 0) {
    return <p className="modal__tip">No tags yet. Add tags to a bookmark in its menu: click "⋯" and type in the Tags field.</p>
  }

  return <>
    <p className="modal__tip">Tags are shared across all spaces. Click a tag to show only bookmarks with it.</p>
    <div className="tags-list">
      {tags.map(({ tag, count }) => (
        <div key={tag} className="tags-list__row">
          {
            renamingTag === tag
              ? <InlineInput className="tags-list__input"
                             initValue={tag}
                             onSave={(value) => onRename(tag, value)}
                             onCancel={() => setRenamingTag(undefined)}/>
              : <span className="folder-item__tag tags-list__tag" title="Show bookmarks with this tag" onClick={() => onFilter(tag)}>{tag}</span>
          }
          <span className="tags-list__count">{count} {count === 1 ? "bookmark" : "bookmarks"}</span>
          <button className="btn__setting btn__small" onClick={() => setRenamingTag(tag)}>Rename</button>
          <button className="btn__setting btn__small" onClick={() => onDelete(tag, count)}>Delete</button>
        </div>
      ))}
    </div>
  </>
}

export function TagsManager(props: {
  appState: IAppState
}) {
  const { dispatch } = useContext(DispatchContext)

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

  return <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className="modal">
      <div className="modal__close" onClick={onClose}>⨉</div>
      <h2>Tags</h2>
      <TagsList appState={props.appState}/>
    </div>
  </div>
}
