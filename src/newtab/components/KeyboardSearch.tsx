import React, { useContext, useEffect } from "react"
import { Action, DispatchContext, IAppState } from "../state"
import { createStickyNote } from "./StickyNotes"

function focusSearch() {
  const input = document.querySelector("input.search") as HTMLInputElement | null
  input?.focus()
  input?.select()
}

function isEditing(): boolean {
  const el = document.activeElement as HTMLElement | null
  if (!el || el === document.body) {
    return false
  }
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable
}

export function KeyboardSearch(props: {
  search: string;
  appState: IAppState;
}) {
  const { dispatch } = useContext(DispatchContext)
  useEffect(() => {
    // keys whose keydown reached the page: a browser shortcut (like Alt+I for the inline Tabme) swallows the
    // keydown, and its key-up mustn't start a search
    const pressedKeys = new Set<string>()
    const onKeyUp = (e: KeyboardEvent) => {
      const wasPressed = pressedKeys.delete(e.key.toLowerCase())
      if (document.activeElement !== document.body || !wasPressed) {
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return
      }
      const isLetterOrNumber = !!(e.key.length === 1 && e.key.match(/[a-z]|[а-я]|[0-9]/i))
      if (isLetterOrNumber) {
        dispatch({
          type: Action.UpdateSearch,
          value: props.search + e.key
        })
        ;(document.querySelector('input.search') as HTMLElement).focus()
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      pressedKeys.add(e.key.toLowerCase())
      // Ctrl/Cmd + K or "/" — focus search
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        focusSearch()
        return
      }
      if (e.key === "/" && !isEditing()) {
        e.preventDefault()
        focusSearch()
        return
      }

      // Esc — clear search and tag filter
      if (e.key === "Escape" && !props.appState.showTagsManager) {
        const activeEl = document.activeElement as HTMLElement | null
        const inSearch = activeEl?.classList.contains("search") || activeEl?.classList.contains("tab-search")
        if (!isEditing() || inSearch) {
          if (props.search !== "" || props.appState.tagFilter || props.appState.tabSearch) {
            dispatch({ type: Action.UpdateSearch, value: "" })
            dispatch({ type: Action.UpdateAppState, newState: { tagFilter: undefined, tabSearch: "" } })
          }
          if (props.appState.selectedItemIds.length > 0) {
            dispatch({ type: Action.UpdateAppState, newState: { selectedItemIds: [] } })
          }
          activeEl?.blur()
        }
        return
      }

      // Ctrl + 1..9 (or Alt + 1..9) — switch space. e.code is used because Alt changes e.key on Mac
      const spaceDigit = /^Digit([1-9])$/.exec(e.code)
      if (spaceDigit && ((e.ctrlKey && !e.metaKey && !e.altKey) || (e.altKey && !e.ctrlKey && !e.metaKey))) {
        const space = props.appState.spaces[parseInt(spaceDigit[1], 10) - 1]
        if (space) {
          e.preventDefault()
          dispatch({ type: Action.SelectSpace, spaceId: space.id })
        }
        return
      }

      // Cmd/Ctrl + F — focus the search of saved tabs
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault()
        focusSearch()
        return
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const digit = /^Digit([1-9])$/.exec(e.code)
        if (digit) {
          const space = props.appState.spaces[parseInt(digit[1], 10) - 1]
          if (space) {
            e.preventDefault()
            dispatch({ type: Action.SelectSpace, spaceId: space.id })
          }
          return
        }
        // Alt + N — new sticky note
        if (e.code === "KeyN" && !isEditing()) {
          e.preventDefault()
          createStickyNote(props.appState, dispatch)
        }
      }
    }

    document.addEventListener("keyup", onKeyUp)
    document.addEventListener("keydown", onKeyDown)

    return () => {
      document.removeEventListener("keyup", onKeyUp)
      document.removeEventListener("keydown", onKeyDown)
    }
  })
  return null
}
