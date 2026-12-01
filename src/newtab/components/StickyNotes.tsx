import React, { useContext, useEffect, useRef, useState } from "react"
import { Action, ActionDispatcher, DispatchContext, IAppState } from "../state"
import { IStickyNote } from "../helpers/types"
import { genUniqId } from "../helpers/utils"
import { showMessage, showMessageWithUndo } from "../helpers/actions"

export const NOTE_COLORS = ["#fff59d", "#ffcc80", "#f8bbd0", "#e1bee7", "#bbdefb", "#c8e6c9"]

// sizes of notes, chosen in the toolbar of a selected note
export const NOTE_SIZES: { [size: string]: { width: number, height: number } } = {
  S: { width: 160, height: 120 },
  M: { width: 220, height: 170 },
  L: { width: 300, height: 230 }
}

function getNoteSize(note: IStickyNote): string {
  return Object.keys(NOTE_SIZES).find(s => NOTE_SIZES[s].width === note.width && NOTE_SIZES[s].height === note.height) ?? ""
}

export function createStickyNote(appState: IAppState, dispatch: ActionDispatcher, x?: number, y?: number) {
  const bookmarks = document.querySelector(".bookmarks") as HTMLElement | null
  const scrollTop = bookmarks?.scrollTop ?? 0
  const width = bookmarks?.clientWidth ?? 800
  const spaceNotesCount = appState.notes.filter(n => n.spaceId === appState.currentSpaceId).length
  const size = NOTE_SIZES.M
  const note: IStickyNote = {
    id: genUniqId(),
    spaceId: appState.currentSpaceId,
    // place new notes on the right side of visible area with a small cascade
    x: Math.max(0, Math.round(x ?? (width - size.width - 40 - (spaceNotesCount % 5) * 24))),
    y: Math.max(0, Math.round(y ?? (scrollTop + 24 + (spaceNotesCount % 5) * 24))),
    width: size.width,
    height: size.height,
    text: "",
    color: NOTE_COLORS[0]
  }
  dispatch({ type: Action.CreateNote, note })
  dispatch({ type: Action.UpdateAppState, newState: { itemInEdit: note.id, selectedNoteId: note.id } })
  showMessage("Sticky note has been created", dispatch)
}

export function StickyNotes(props: { appState: IAppState }) {
  const { dispatch } = useContext(DispatchContext)
  const notes = props.appState.notes.filter(n => n.spaceId === props.appState.currentSpaceId)
  const selected = notes.find(n => n.id === props.appState.selectedNoteId)

  // Delete removes the selected note, Cmd/Ctrl+D duplicates it
  useEffect(() => {
    if (!selected) {
      return
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const editingText = (document.activeElement as HTMLElement | null)?.tagName === "TEXTAREA"
        || (document.activeElement as HTMLElement | null)?.tagName === "INPUT"
      if ((e.key === "Delete" || e.key === "Backspace") && !editingText) {
        e.preventDefault()
        dispatch({ type: Action.DeleteNote, noteId: selected.id })
        dispatch({ type: Action.UpdateAppState, newState: { selectedNoteId: undefined } })
        showMessageWithUndo("Sticky note has been deleted", dispatch)
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        e.preventDefault()
        const copy = { ...selected, id: genUniqId(), x: selected.x + 24, y: selected.y + 24 }
        dispatch({ type: Action.CreateNote, note: copy })
        dispatch({ type: Action.UpdateAppState, newState: { selectedNoteId: copy.id } })
        showMessage("Sticky note has been duplicated", dispatch)
      } else if (e.key === "Escape") {
        dispatch({ type: Action.UpdateAppState, newState: { selectedNoteId: undefined } })
      }
    }
    // a click outside of notes unselects the note
    const onMouseDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".sticky-note")) {
        dispatch({ type: Action.UpdateAppState, newState: { selectedNoteId: undefined } })
      }
    }
    document.addEventListener("keydown", onKeyDown)
    document.addEventListener("mousedown", onMouseDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.removeEventListener("mousedown", onMouseDown)
    }
  }, [selected])

  return <>
    {notes.map(note => <StickyNote key={note.id}
                                   note={note}
                                   selected={note.id === props.appState.selectedNoteId}
                                   autoFocus={props.appState.itemInEdit === note.id}/>)}
  </>
}

function StickyNote(props: { note: IStickyNote, selected: boolean, autoFocus: boolean }) {
  const { dispatch } = useContext(DispatchContext)
  const [text, setText] = useState(props.note.text)
  const [pos, setPos] = useState<{ x: number, y: number } | undefined>(undefined)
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

  function select() {
    if (!props.selected) {
      dispatch({ type: Action.UpdateAppState, newState: { selectedNoteId: props.note.id } })
    }
  }

  // the note is moved by dragging its frame (the area around the text)
  function onFrameMouseDown(e: React.MouseEvent) {
    e.stopPropagation() // don't start bookmarks drag and drop
    select()
    const target = e.target as HTMLElement
    if (e.button !== 0 || target.closest(".sticky-note__toolbar") || target.tagName === "TEXTAREA") {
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

  function onDelete() {
    dispatch({ type: Action.DeleteNote, noteId: props.note.id })
    showMessageWithUndo("Sticky note has been deleted", dispatch)
  }

  const x = pos?.x ?? props.note.x
  const y = pos?.y ?? props.note.y
  const size = getNoteSize(props.note)

  return <div className={"sticky-note" + (props.selected ? " sticky-note--selected" : "")}
              style={{ left: x, top: y, width: props.note.width, height: props.note.height, backgroundColor: props.note.color }}
              onMouseDown={onFrameMouseDown}
              onContextMenu={e => e.stopPropagation()}
              onDoubleClick={e => e.stopPropagation()}>
    {props.selected
      ? <div className="sticky-note__toolbar" onMouseDown={e => e.stopPropagation()}>
        {NOTE_COLORS.map(c => <span key={c}
                                    className={"sticky-note__color" + (c === props.note.color ? " sticky-note__color--active" : "")}
                                    style={{ backgroundColor: c }}
                                    title="Color"
                                    onClick={() => dispatch({ type: Action.UpdateNote, noteId: props.note.id, props: { color: c } })}/>)}
        <span className="sticky-note__divider"/>
        {Object.keys(NOTE_SIZES).map(s => <button key={s}
                                                  className={"sticky-note__size" + (s === size ? " sticky-note__size--active" : "")}
                                                  title={`Size ${s}`}
                                                  onClick={() => dispatch({ type: Action.UpdateNote, noteId: props.note.id, props: NOTE_SIZES[s] })}>{s}</button>)}
        <span className="sticky-note__divider"/>
        <button className="sticky-note__size" title="Delete note (Delete)" onClick={onDelete}>✕</button>
      </div>
      : null}
    <textarea className="sticky-note__text"
              value={text}
              placeholder="Type a note…"
              autoFocus={props.autoFocus}
              onFocus={select}
              onChange={onTextChange}
              onBlur={onBlur}/>
  </div>
}
