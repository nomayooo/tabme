import React, { useLayoutEffect, useRef, useState } from "react"

/**
 * Text input used to type names inline (folders, spaces) instead of browser prompt() dialogs.
 * Enter or clicking away saves, Escape cancels.
 */
export function InlineInput(props: {
  initValue: string
  className: string
  placeholder?: string
  onSave: (value: string) => void
  onCancel: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(props.initValue)
  const finished = useRef(false)

  useLayoutEffect(() => {
    // focus and select the whole text right after rendering, so typing replaces it.
    // Focusing is repeated after the current event is handled, in case the event
    // that opened the editor (e.g. click in a menu) moves the focus.
    const focus = () => {
      if (inputRef.current && document.activeElement !== inputRef.current) {
        inputRef.current.focus()
        inputRef.current.select()
      }
    }
    focus()
    const timeout = window.setTimeout(focus, 0)
    return () => window.clearTimeout(timeout)
  }, [])

  function save() {
    if (!finished.current) {
      finished.current = true
      props.onSave(value)
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    e.stopPropagation()
    if (e.key === "Enter") {
      e.preventDefault()
      save()
    } else if (e.key === "Escape") {
      e.preventDefault()
      finished.current = true
      props.onCancel()
    }
  }

  return <input ref={inputRef}
                className={props.className}
                value={value}
                placeholder={props.placeholder}
                onChange={e => setValue(e.target.value)}
                onKeyDown={onKeyDown}
                onBlur={save}
                // don't let parents start drag and drop or blur the input
                onMouseDown={e => e.stopPropagation()}
                onClick={e => e.stopPropagation()}
                onDoubleClick={e => e.stopPropagation()}/>
}
