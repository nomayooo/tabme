import { Action, ActionDispatcher, IAppState } from "../state"
import { genUniqId } from "./utils"

export function showMessage(message: string, dispatch: ActionDispatcher): void {
  dispatch({
    type: Action.ShowNotification,
    message: message,
    dispatch: dispatch
  })
}

export function showMessageWithUndo(message: string, dispatch: ActionDispatcher): void {
  dispatch({
    type: Action.ShowNotification,
    message: message,
    dispatch: dispatch,
    button: {
      text: "Undo",
      onClick: () => {
        dispatch({ type: Action.Undo })
        dispatch({ type: Action.HideNotification })
      }
    }
  })
}

export function getCanDragChecker(search: string, dispatch: ActionDispatcher): () => boolean {
  return () => {
    if (search) {
      dispatch({
        type: Action.ShowNotification,
        message: "Dragging is unavailable during search",
        dispatch: dispatch
      })
      return false
    } else {
      return true
    }
  }
}

export function createFolder(dispatch: ActionDispatcher, title?: string, successMessage?: string, row?: number): number {
  const newFolderId = genUniqId()
  dispatch({ type: Action.CreateFolder, newFolderId, title, row })
  showMessage(successMessage || "Folder has been created", dispatch)
  return newFolderId
}
// Drop zones on space tabs use folder ids below this number: folderId = SPACE_DROP_ZONE_BASE - spaceId
export const SPACE_DROP_ZONE_BASE = -1000000

export function getSpaceIdOfDropZone(folderId: number): number | undefined {
  return folderId <= SPACE_DROP_ZONE_BASE ? SPACE_DROP_ZONE_BASE - folderId : undefined
}

// Bookmarks dropped onto the tab of a space go into its first folder (a new folder if the space is empty)
export function getFolderForSpaceDrop(appState: IAppState, spaceId: number, dispatch: ActionDispatcher): number {
  const candidates = appState.folders
    .filter(f => f.spaceId === spaceId && !f.archived)
    .sort((a, b) => (a.grid?.row ?? 0) - (b.grid?.row ?? 0) || (a.grid?.col ?? 0) - (b.grid?.col ?? 0))
  if (candidates.length > 0) {
    return candidates[0].id
  }
  const newFolderId = genUniqId()
  dispatch({ type: Action.CreateFolder, newFolderId, title: "Moved bookmarks", spaceId })
  return newFolderId
}
