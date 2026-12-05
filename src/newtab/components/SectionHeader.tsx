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
  sectionsCount: number
  inEdit: boolean
  onAddFolder: () => void
  draggable: boolean // false while searching: some sections are hidden then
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
    setShowMenu(false)
    setEditing(true)
  }

  function onMove(direction: -1 | 1) {
    setShowMenu(false)
    dispatch({ type: Action.MoveSection, spaceId: props.spaceId, row: props.row, toRow: props.row + direction })
  }

  function onDelete() {
    setShowMenu(false)
    dispatch({ type: Action.DeleteSection, spaceId: props.spaceId, row: props.row })
    showMessageWithUndo(props.sectionsCount > 1
      ? "Section has been deleted, its folders were moved to the next section"
      : "Section has been deleted", dispatch)
  }

  const isCustomColor = !!props.section.color && !SECTION_COLORS.includes(props.section.color)

  return <div className={"grid-section__header" + (props.draggable ? " grid-section__header--draggable" : "")}
              title={props.draggable ? "Drag to move the section" : undefined}
              onMouseDown={onMouseDown}
              onContextMenu={e => {
    e.preventDefault()
    setShowMenu(!showMenu)
  }}>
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
    <button className="grid-section__btn grid-section__menu-btn" title="Section menu" onClick={() => setShowMenu(!showMenu)}>
      <IconMore size={18}/>
    </button>
    {showMenu ? (
      <DropdownMenu onClose={() => setShowMenu(false)} className="dropdown-menu--folder dropdown-menu--section">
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
          setShowMenu(false)
          props.onAddFolder()
        }}>+ New folder</button>
        <button className="dropdown-menu__button" onClick={onRename}>Rename</button>
        {props.row > 0 ? <button className="dropdown-menu__button" onClick={() => onMove(-1)}>Move earlier</button> : null}
        {props.row < props.sectionsCount - 1 ? <button className="dropdown-menu__button" onClick={() => onMove(1)}>Move later</button> : null}
        <div className="dropdown-menu__separator"/>
        <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={onDelete}>Delete section</button>
      </DropdownMenu>
    ) : null}
  </div>
}

// background of a section: its color with transparency (works in light and dark themes)
export function getSectionBackground(color: string | undefined): string | undefined {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color + "40" : undefined
}
