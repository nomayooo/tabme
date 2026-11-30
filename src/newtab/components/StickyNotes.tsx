import React, { useContext, useEffect, useRef, useState } from "react"
import { Action, ActionDispatcher, DispatchContext, IAppState } from "../state"
import { IStickyNote } from "../helpers/types"
import { genUniqId } from "../helpers/utils"
import { showMessage, showMessageWithUndo } from "../helpers/actions"

export const NOTE_COLORS = ["#fff59d", "#ffcc80", "#f8bbd0", "#e1bee7", "#bbdefb", "#c8e6c9"]
const DEFAULT_NOTE_WIDTH = 220
const DEFAULT_NOTE_HEIGHT = 160

export function createStickyNote(appState: IAppState, dispatch: ActionDispatcher, x?: number, y?: number) {
  const bookmarks = document.querySelector(".bookmarks") as HTMLElement | null
  const scrollTop = bookmarks?.scrollTop ?? 0
  const width = bookmarks?.clientWidth ?? 800
  const spaceNotesCount = appState.notes.filter(n => n.spaceId === appState.currentSpaceId).length
  const note: IStickyNote = {
    id: genUniqId(),
    spaceId: appState.currentSpaceId,
    // place new notes on the right side of visible area with a small cascade
    x: Math.max(0, Math.round(x ?? (width - DEFAULT_NOTE_WIDTH - 40 - (spaceNotesCount % 5) * 24))),
    y: Math.max(0, Math.round(y ?? (scrollTop + 24 + (spaceNotesCount % 5) * 24))),
    width: DEFAULT_NOTE_WIDTH,
    height: DEFAULT_NOTE_HEIGHT,
    text: "",
    color: NOTE_COLORS[0]
  }
  dispatch({ type: Action.CreateNote, note })
  dispatch({ type: Action.UpdateAppState, newState: { itemInEdit: note.id } })
  showMessage("Sticky note has been created", dispatch)
}

export function StickyNotes(props: { appState: IAppState }) {
  const notes = props.appState.notes.filter(n => n.spaceId === props.appState.currentSpaceId)
  return <>
    {notes.map(note => <StickyNote key={note.id}
                                   note={note}
                                   autoFocus={props.appState.itemInEdit === note.id}/>)}
  </>
}

function StickyNote(props: { note: IStickyNote, autoFocus: boolean }) {
  const { dispatch } = useContext(DispatchContext)
  const [text, setText] = useState(props.note.text)
  const [pos, setPos] = useState<{ x: number, y: number } | undefined>(undefined)
  const [showColors, setShowColors] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const saveTimeout = useRef<number | undefined>(undefined)

  useEffect(() => {
    // to support Undo and changes from other tabs
    setText(props.note.text)
  }, [props.note.text])

  useEffect(() => () => window.clearTimeout(saveTimeout.current), [])

  function saveText(value: string) {
    window.clearTimeout(saveTimeout.current)
    if (value !== props.note.text) {
      dispatch({ type: Action.UpdateNote, noteId: props.note.id, props: { text: value } })
    }
  }

  function onTextChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const value = e.target.value
    setText(value)
    window.clearTimeout(saveTimeout.current)
    saveTimeout.current = window.setTimeout(() => saveText(value), 600)
  }

  function onBlur() {
    saveText(text)
    dispatch({ type: Action.UpdateAppState, newState: { itemInEdit: undefined } })
  }

  function onHeaderMouseDown(e: React.MouseEvent) {
    e.stopPropagation() // don't start bookmarks drag and drop
    if (e.button !== 0 || (e.target as HTMLElement).closest(".sticky-note__action")) {
      return
    }
    e.preventDefault()
    const startX = e.clientX
    const startY = e.clientY
    const origin = { x: props.note.x, y: props.note.y }
    let last = origin
    document.body.classList.add("dragging")

    const onMove = (ev: MouseEvent) => {
      last = {
        x: Math.max(0, origin.x + ev.clientX - startX),
        y: Math.max(0, origin.y + ev.clientY - startY)
      }
      setPos(last)
    }
    const onUp = () => {
      document.body.classList.remove("dragging")
      document.removeEventListener("mousemove", onMove)
      document.removeEventListener("mouseup", onUp)
      setPos(undefined)
      if (last.x !== origin.x || last.y !== origin.y) {
        dispatch({ type: Action.UpdateNote, noteId: props.note.id, props: { x: Math.round(last.x), y: Math.round(last.y) } })
      }
    }
    document.addEventListener("mousemove", onMove)
    document.addEventListener("mouseup", onUp)
  }

  function onRootMouseDown(e: React.MouseEvent) {
    e.stopPropagation() // don't let bookmarks area blur the textarea or start dragging
  }

  function onRootMouseUp() {
    // save size after native resizing
    const el = rootRef.current
    if (el && (el.offsetWidth !== props.note.width || el.offsetHeight !== props.note.height)) {
      dispatch({ type: Action.UpdateNote, noteId: props.note.id, props: { width: el.offsetWidth, height: el.offsetHeight } })
    }
  }

  function onDelete() {
    dispatch({ type: Action.DeleteNote, noteId: props.note.id })
    showMessageWithUndo("Sticky note has been deleted", dispatch)
  }

  function onColor(color: string) {
    setShowColors(false)
    dispatch({ type: Action.UpdateNote, noteId: props.note.id, props: { color } })
  }

  const x = pos?.x ?? props.note.x
  const y = pos?.y ?? props.note.y

  return <div className="sticky-note"
              ref={rootRef}
              style={{ left: x, top: y, width: props.note.width, height: props.note.height, backgroundColor: props.note.color }}
              onMouseDown={onRootMouseDown}
              onMouseUp={onRootMouseUp}
              onDoubleClick={e => e.stopPropagation()}>
    <div className="sticky-note__header" onMouseDown={onHeaderMouseDown} title="Drag to move">
      <span className="sticky-note__action" title="Change color" onClick={() => setShowColors(!showColors)}>●</span>
      <span className="sticky-note__action" title="Delete note" onClick={onDelete}>✕</span>
    </div>
    {
      showColors
        ? <div className="sticky-note__colors">
          {NOTE_COLORS.map(c => <span key={c}
                                      className="sticky-note__color"
                                      style={{ backgroundColor: c }}
                                      onClick={() => onColor(c)}/>)}
        </div>
        : null
    }
    <textarea className="sticky-note__text"
              value={text}
              placeholder="Type a note…"
              autoFocus={props.autoFocus}
              onChange={onTextChange}
              onBlur={onBlur}/>
  </div>
}
