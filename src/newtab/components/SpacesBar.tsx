import React, { useContext, useState } from "react"
import { Action, DispatchContext, IAppState } from "../state"
import { DropdownMenu } from "./DropdownMenu"
import { genUniqId } from "../helpers/utils"
import { showMessage, showMessageWithUndo, SPACE_DROP_ZONE_BASE } from "../helpers/actions"
import { ISpace } from "../helpers/types"
import { InlineInput } from "./InlineInput"
import { IconPlus } from "./Icons"

export function SpacesBar(props: {
  appState: IAppState
}) {
  const { dispatch } = useContext(DispatchContext)
  const [menu, setMenu] = useState<{ spaceId: number, left: number, top: number } | undefined>(undefined)
  const [creating, setCreating] = useState(false)
  const [renamingSpaceId, setRenamingSpaceId] = useState<number | undefined>(undefined)

  function onSelect(space: ISpace) {
    dispatch({ type: Action.SelectSpace, spaceId: space.id })
  }

  function onCreate(title: string) {
    setCreating(false)
    if (title.trim() !== "") {
      dispatch({ type: Action.CreateSpace, spaceId: genUniqId(), title: title.trim() })
      showMessage("Space has been created", dispatch)
    }
  }

  function onRename(space: ISpace) {
    setMenu(undefined)
    setRenamingSpaceId(space.id)
  }

  function onSaveRename(space: ISpace, title: string) {
    setRenamingSpaceId(undefined)
    if (title.trim() !== "" && title.trim() !== space.title) {
      dispatch({ type: Action.RenameSpace, spaceId: space.id, title: title.trim() })
    }
  }

  function onDuplicate(space: ISpace) {
    setMenu(undefined)
    dispatch({ type: Action.DuplicateSpace, spaceId: space.id, newSpaceId: genUniqId() })
    showMessageWithUndo("Space has been duplicated", dispatch)
  }

  function onMove(space: ISpace, direction: -1 | 1) {
    setMenu(undefined)
    dispatch({ type: Action.MoveSpace, spaceId: space.id, direction })
  }

  function onDelete(space: ISpace) {
    setMenu(undefined)
    if (props.appState.spaces.length <= 1) {
      showMessage("The last space can not be deleted", dispatch)
      return
    }
    const foldersCount = props.appState.folders.filter(f => f.spaceId === space.id).length
    if (foldersCount > 0 && !confirm(`Delete the space '${space.title}' with ${foldersCount} folder(s)? You can undo it right after deleting.`)) {
      return
    }
    dispatch({ type: Action.DeleteSpace, spaceId: space.id })
    showMessageWithUndo("Space has been deleted", dispatch)
  }

  function openMenu(e: React.MouseEvent, space: ISpace) {
    e.preventDefault()
    e.stopPropagation()
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    if (menu?.spaceId === space.id) {
      setMenu(undefined)
    } else {
      setMenu({ spaceId: space.id, left: rect.left, top: rect.bottom - 20 })
    }
  }

  const menuSpace = menu ? props.appState.spaces.find(s => s.id === menu.spaceId) : undefined
  const menuSpaceIndex = menuSpace ? props.appState.spaces.indexOf(menuSpace) : -1

  return <div className="spaces-bar">
    {props.appState.spaces.map((space, index) => space.id === renamingSpaceId
      ? <InlineInput key={space.id}
                     className="space-title__input"
                     initValue={space.title}
                     placeholder="Space name"
                     onSave={(title) => onSaveRename(space, title)}
                     onCancel={() => setRenamingSpaceId(undefined)}/>
      : (
      <button key={space.id}
              className={`btn__setting btn__space ${space.id === props.appState.currentSpaceId ? "btn__setting--active" : ""}`}
              title={`${space.title}${index < 9 ? ` (Ctrl+${index + 1})` : ""}. Drop folders or bookmarks here to move them. Right-click for options`}
              data-space-id={space.id}
              {...(space.id !== props.appState.currentSpaceId
                // other spaces accept dropped bookmarks, groups and tabs
                ? { "data-drop-zone": "space", "data-folder-id": SPACE_DROP_ZONE_BASE - space.id }
                : {})}
              onClick={() => onSelect(space)}
              onDoubleClick={() => onRename(space)}
              onContextMenu={(e) => openMenu(e, space)}>
        {space.title}
        <span className="btn__space-menu" onClick={(e) => openMenu(e, space)}>▾</span>
      </button>
    ))}
    {
      creating
        ? <InlineInput className="space-title__input"
                       initValue=""
                       placeholder="New space name"
                       onSave={onCreate}
                       onCancel={() => setCreating(false)}/>
        : <button className="btn__setting btn__space-add" title="Add new space" onClick={() => setCreating(true)}><IconPlus size={20}/></button>
    }

    {menuSpace ? (
      <DropdownMenu onClose={() => setMenu(undefined)}
                    className="dropdown-menu--space"
                    style={{ left: menu!.left, top: menu!.top }}>
        <button className="dropdown-menu__button" onClick={() => onRename(menuSpace)}>Rename</button>
        <button className="dropdown-menu__button" onClick={() => onDuplicate(menuSpace)}>Duplicate</button>
        {menuSpaceIndex > 0 ? <button className="dropdown-menu__button" onClick={() => onMove(menuSpace, -1)}>Move left</button> : null}
        {menuSpaceIndex < props.appState.spaces.length - 1 ? <button className="dropdown-menu__button" onClick={() => onMove(menuSpace, 1)}>Move right</button> : null}
        <button className="dropdown-menu__button dropdown-menu__button--dander" onClick={() => onDelete(menuSpace)}>Delete</button>
      </DropdownMenu>
    ) : null}
  </div>
}
