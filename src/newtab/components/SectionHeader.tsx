import React, { useContext, useEffect, useRef, useState } from "react"
import { ISection } from "../helpers/types"
import { Action, DispatchContext, MAX_SECTION_COLUMNS, SECTION_COLORS } from "../state"
import { showMessageWithUndo } from "../helpers/actions"
import { DropdownMenu } from "./DropdownMenu"
import { runSectionDrag } from "../helpers/gridDragAndDrop"
import { InlineInput } from "./InlineInput"
import { IconMore, IconPlus } from "./Icons"

/**
 * Title bar of a section (an area of the board with folders): title, "New folder" button and the section menu.
 */
export function SectionHeader(props: {
  section: ISection
  spaceId: number
  row: number
  rowsCount: number // sections and rows of folders outside of sections
  inEdit: boolean
  onAddFolder: () => void
  draggable: boolean // false while searching: some sections are hidden then
  contextMenuAt?: { x: number, y: number } // the section menu opened by a right click on the section, at the pointer
  onCloseContextMenu: () => void
}) {
  const { dispatch } = useContext(DispatchContext)
  const [showMenu, setShowMenu] = useState<boolean>(false)
  const stopDrag = useRef<() => void>()

  useEffect(() => () => stopDrag.current?.(), [])

  // drag the section by its title bar (not by its buttons or the title input)
  function onMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if (e.button !== 0 || !props.draggable || props.inEdit
      || (e.target as HTMLElement).closest("button, input, label, .dropdown-menu")) {
      return
    }
    e.preventDefault()
    const sectionEl = e.currentTarget.closest(".grid-section") as HTMLElement | null
    if (!sectionEl) {
      return
    }
    stopDrag.current?.()
    stopDrag.current = runSectionDrag(e, sectionEl, (row, toRow) => {
      dispatch({ type: Action.MoveSection, spaceId: props.spaceId, row, toRow })
    })
  }

  function update(changes: Partial<Omit<ISection, "id">>) {
    dispatch({ type: Action.UpdateSection, spaceId: props.spaceId, row: props.row, changes })
  }

  function setEditing(editing: boolean) {
    dispatch({ type: Action.UpdateAppState, newState: { itemInEdit: editing ? props.section.id : undefined } })
  }

  function onSaveTitle(title: string) {
    if (title.trim() !== "") {
      update({ title: title.trim() })
    }
    setEditing(false)
  }

  function onRename() {
    closeMenu()
    setEditing(true)
  }

  function onMove(direction: -1 | 1) {
    closeMenu()
    dispatch({ type: Action.MoveSection, spaceId: props.spaceId, row: props.row, toRow: props.row + direction })
  }

  function onDelete() {
    closeMenu()
    dispatch({ type: Action.DeleteSection, spaceId: props.spaceId, row: props.row })
    showMessageWithUndo("Section has been deleted, its folders stay on the board", dispatch)
  }

  function closeMenu() {
    setShowMenu(false)
    props.onCloseContextMenu()
  }

  function menuContent() {
    return <>
      <div className="color-swatches">
        <span className={`color-swatch color-swatch--none ${!props.section.color ? "color-swatch--selected" : ""}`}
              title="No background"
              onClick={() => update({ color: undefined })}/>
        {SECTION_COLORS.map(color => (
          <span key={color}
                className={`color-swatch ${props.section.color === color ? "color-swatch--selected" : ""}`}
                style={{ backgroundColor: color }}
                title={color}
                onClick={() => update({ color })}/>
        ))}
        <label className={`color-swatch color-swatch--custom ${isCustomColor ? "color-swatch--selected" : ""}`}
               title="Pick any color">
          <input type="color"
                 value={props.section.color || SECTION_COLORS[0]}
                 onChange={e => update({ color: e.target.value })}/>
        </label>
      </div>
      <div className="section-width" role="group" aria-label="Section width">
        <span className="section-width__label">Width</span>
        {Array.from({ length: MAX_SECTION_COLUMNS }, (_v, i) => i + 1).map(n => (
          <button key={n}
                  className={"section-width__btn" + (props.section.columns === n ? " section-width__btn--active" : "")}
                  title={`${n} folder ${n === 1 ? "column" : "columns"}`}
                  onClick={() => update({ columns: n })}>{n}</button>
        ))}
        <button className={"section-width__btn section-width__btn--full" + (props.section.columns === undefined ? " section-width__btn--active" : "")}
                title="The full width of the board"
                onClick={() => update({ columns: undefined })}>Full</button>
      </div>
      <div className="dropdown-menu__separator"/>
      <button className="dropdown-menu__button" onClick={() => {
        closeMenu()
        props.onAddFolder()
      }}>+ New folder</button>
      <button className="dropdown-menu__button" onClick={onRename}>Rename</button>
      {props.row > 0 ? <button className="dropdown-menu__button" onClick={() => onMove(-1)}>Move earlier</button> : null}
      {props.row < props.rowsCount - 1 ? <button className="dropdown-menu__button" onClick={() => onMove(1)}>Move later</button> : null}
      <div className="dropdown-menu__separator"/>
      <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={onDelete}>Delete section</button>
    </>
  }

  const isCustomColor = !!props.section.color && !SECTION_COLORS.includes(props.section.color)

  return <div className={"grid-section__header" + (props.draggable ? " grid-section__header--draggable" : "")}
              title={props.draggable ? "Drag to move the section" : undefined}
              onMouseDown={onMouseDown}>
    {
      props.inEdit
        ? <InlineInput className="grid-section__title-input"
                       initValue={props.section.title}
                       placeholder="Section name"
                       onSave={onSaveTitle}
                       onCancel={() => setEditing(false)}/>
        : <span className="grid-section__title" title="Double-click to rename" onDoubleClick={() => setEditing(true)}>{props.section.title}</span>
    }
    <button className="grid-section__btn grid-section__add" title="New folder in this section" onClick={props.onAddFolder}>
      <IconPlus size={16}/> New folder
    </button>
    <button className="grid-section__btn grid-section__menu-btn" title="Section menu" onClick={() => {
      props.onCloseContextMenu()
      setShowMenu(!showMenu)
    }}>
      <IconMore size={18}/>
    </button>
    {showMenu ? (
      <DropdownMenu onClose={closeMenu} className="dropdown-menu--folder dropdown-menu--section">
        {menuContent()}
      </DropdownMenu>
    ) : null}
    {props.contextMenuAt && !showMenu ? (
      <DropdownMenu onClose={closeMenu}
                    className="dropdown-menu--folder dropdown-menu--context"
                    style={{ left: props.contextMenuAt.x, top: props.contextMenuAt.y }}>
        {menuContent()}
      </DropdownMenu>
    ) : null}
  </div>
}

// background of a section: its color with transparency (works in light and dark themes)
export function getSectionBackground(color: string | undefined): string | undefined {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color + "40" : undefined
}

/** the solid color of a section as a CSS variable (the line under its title) */
export function getSectionColorVar(color: string | undefined): React.CSSProperties {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? { ["--section-color" as any]: color } : {}
}

const GUTTER_WIDTH = 8
const NEW_COLUMN_WIDTH = 372 // width of a column with the default span

/**
 * Handle at the bottom right corner of a section: dragging it changes the width of the section (in whole folder
 * columns, or the full width of the board) and its height. Double click: back to the height of its folders.
 */
export function SectionResizeHandle(props: { section: ISection, spaceId: number, row: number }) {
  const { dispatch } = useContext(DispatchContext)
  const stopResize = useRef<() => void>()

  useEffect(() => () => stopResize.current?.(), [])

  function update(changes: Partial<Omit<ISection, "id">>) {
    dispatch({ type: Action.UpdateSection, spaceId: props.spaceId, row: props.row, changes })
  }

  function onMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if (e.button !== 0) {
      return
    }
    e.preventDefault()
    e.stopPropagation()
    const sectionEl = e.currentTarget.closest(".grid-section") as HTMLElement | null
    const gridEl = sectionEl?.parentElement
    const firstGutter = sectionEl?.querySelector(".grid-row > .grid-gutter") as HTMLElement | null
    if (!sectionEl || !gridEl || !firstGutter) {
      return
    }
    const rect = sectionEl.getBoundingClientRect()
    const boardWidth = gridEl.getBoundingClientRect().width
    const columns = Array.from(sectionEl.querySelectorAll(".grid-row > .grid-column")) as HTMLElement[]
    const usedColumns = columns.filter(c => c.querySelector(".folder:not(.folder--new)")).length
    // the width of the section with n columns: from its left edge to its first gutter (negative: the row starts left of
    // the section, see style.css), its gutters and columns (new columns have the default width), its right padding
    const startOffset = firstGutter.getBoundingClientRect().left - rect.left
    const style = getComputedStyle(sectionEl)
    const endPad = parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth)
    const widthFor = (n: number) => {
      let width = startOffset + GUTTER_WIDTH + endPad
      for (let i = 0; i < n; i++) {
        width += (columns[i]?.getBoundingClientRect().width ?? NEW_COLUMN_WIDTH) + GUTTER_WIDTH
      }
      return width
    }
    // the height of its folders
    const savedMinHeight = sectionEl.style.minHeight
    sectionEl.style.minHeight = ""
    const naturalHeight = sectionEl.getBoundingClientRect().height
    sectionEl.style.minHeight = savedMinHeight

    const preview = document.createElement("div")
    preview.className = "section-resize-preview"
    const label = document.createElement("span")
    label.className = "section-resize-preview__label"
    preview.append(label)
    document.body.append(preview)
    document.body.classList.add("section-resizing")
    sectionEl.classList.add("grid-section--resizing")

    let result: { columns: number | undefined, minHeight: number | undefined } = {
      columns: props.section.columns,
      minHeight: props.section.minHeight
    }
    const minColumns = Math.max(1, usedColumns)
    const onMove = (ev: MouseEvent) => {
      const wantedWidth = rect.width + ev.clientX - e.clientX
      const wantedHeight = rect.height + ev.clientY - e.clientY
      let columnsCount: number | undefined = minColumns
      for (let n = minColumns; n <= MAX_SECTION_COLUMNS; n++) {
        if (Math.abs(widthFor(n) - wantedWidth) < Math.abs(widthFor(columnsCount) - wantedWidth)) {
          columnsCount = n
        }
      }
      // wider than the board (or than the widest section): the full width
      if (wantedWidth > boardWidth - 24 || widthFor(columnsCount) > boardWidth || (columnsCount === MAX_SECTION_COLUMNS && wantedWidth > widthFor(MAX_SECTION_COLUMNS) + 120)) {
        columnsCount = undefined
      }
      const minHeight = wantedHeight > naturalHeight + 8 ? Math.round(wantedHeight) : undefined
      result = { columns: columnsCount, minHeight }
      const width = columnsCount === undefined ? boardWidth : Math.min(boardWidth, widthFor(columnsCount))
      Object.assign(preview.style, {
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${width}px`,
        height: `${Math.max(naturalHeight, wantedHeight)}px`
      })
      label.textContent = (columnsCount === undefined ? "Full width" : `${columnsCount} ${columnsCount === 1 ? "column" : "columns"}`)
        + (minHeight !== undefined ? ` × ${minHeight}px` : "")
    }
    const cleanup = () => {
      window.removeEventListener("mousemove", onMove)
      window.removeEventListener("mouseup", onUp)
      window.removeEventListener("blur", cleanup)
      preview.remove()
      document.body.classList.remove("section-resizing")
      sectionEl.classList.remove("grid-section--resizing")
    }
    const onUp = () => {
      cleanup()
      if (result.columns !== props.section.columns || result.minHeight !== props.section.minHeight) {
        update(result)
      }
    }
    onMove(e.nativeEvent)
    stopResize.current?.()
    stopResize.current = cleanup
    window.addEventListener("mousemove", onMove)
    window.addEventListener("mouseup", onUp)
    window.addEventListener("blur", cleanup)
  }

  return <div className="grid-section__resize"
              title="Drag to resize the section. Double-click: fit the height to its folders"
              onMouseDown={onMouseDown}
              onDoubleClick={() => props.section.minHeight !== undefined && update({ minHeight: undefined })}/>
}
