import { useContext, useEffect } from "react"
import { Action, DispatchContext } from "../state"
import { createFolder, showMessage } from "../helpers/actions"
import { genUniqId } from "../helpers/utils"
import { getExternalDragData, hasExternalDragData } from "../helpers/externalDrag"

interface DropTarget {
  folderId: number // -1: the "New folder" card
  row?: number // grid row of the "New folder" card
  insertBeforeItemId?: number
}

/**
 * Tabs, tab groups and favorites dragged from the browser's Tabme side panel are dropped into a folder of the board,
 * like in the store version (1.61). A line shows where they go; on the "New folder" card they make a new folder.
 */
export function ExternalDrop() {
  const { dispatch } = useContext(DispatchContext)

  useEffect(() => {
    const line = document.createElement("div")
    line.className = "external-drop-line"
    let highlighted: HTMLElement | undefined

    const clear = () => {
      line.remove()
      highlighted?.classList.remove("folder--external-drop")
      highlighted = undefined
    }

    const findTarget = (e: DragEvent): DropTarget | undefined => {
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
      const folderEl = el?.closest(".folder") as HTMLElement | null
      const box = folderEl?.querySelector(".folder-items-box[data-folder-id]") as HTMLElement | null
      if (!folderEl || !box) {
        clear()
        return undefined
      }
      if (highlighted !== folderEl) {
        highlighted?.classList.remove("folder--external-drop")
        highlighted = folderEl
        folderEl.classList.add("folder--external-drop")
      }
      const folderId = parseInt(box.dataset.folderId!, 10)
      const boxRect = box.getBoundingClientRect()
      const target: DropTarget = { folderId }
      let lineY = boxRect.top + 2
      if (folderId === -1) {
        const row = (folderEl.closest("[data-row]") as HTMLElement | null)?.dataset.row
        target.row = row !== undefined ? parseInt(row, 10) : undefined
        line.remove()
        return target
      }
      const items = Array.from(box.querySelectorAll(".folder-item__inner[data-id]")) as HTMLElement[]
      for (const item of items) {
        const r = item.getBoundingClientRect()
        if (r.height === 0) {
          continue // inside a collapsed group
        }
        if (e.clientY < r.top + r.height / 2) {
          target.insertBeforeItemId = parseInt(item.dataset.id!, 10)
          lineY = r.top
          break
        }
        lineY = r.bottom
      }
      line.style.top = `${lineY - 1}px`
      line.style.left = `${boxRect.left}px`
      line.style.width = `${boxRect.width}px`
      if (!line.isConnected) {
        document.body.appendChild(line)
      }
      return target
    }

    const onDragOver = (e: DragEvent) => {
      if (!hasExternalDragData(e.dataTransfer)) {
        return
      }
      e.preventDefault()
      const target = findTarget(e)
      e.dataTransfer!.dropEffect = target ? "copy" : "none"
    }

    const onDragLeave = (e: DragEvent) => {
      if (!e.relatedTarget) { // the pointer left the page
        clear()
      }
    }

    const onDrop = (e: DragEvent) => {
      if (!hasExternalDragData(e.dataTransfer)) {
        return
      }
      e.preventDefault()
      const target = findTarget(e)
      const data = getExternalDragData(e.dataTransfer!)
      clear()
      if (!target || !data || data.items.length === 0) {
        return
      }
      // new ids: the same tab can be saved more than once
      const items = data.items.map(item => ({ ...item, id: genUniqId() }))
      let folderId = target.folderId
      if (folderId === -1) {
        folderId = createFolder(dispatch, data.title || "New folder", undefined, target.row)
      }
      dispatch({ type: Action.AddItemsToFolder, folderId, items, insertBeforeItemId: target.insertBeforeItemId })
      showMessage(data.tabsCount > 1 ? `${data.tabsCount} tabs have been saved` : "Tab has been saved", dispatch)
    }

    document.addEventListener("dragover", onDragOver)
    document.addEventListener("dragleave", onDragLeave)
    document.addEventListener("drop", onDrop)
    return () => {
      clear()
      document.removeEventListener("dragover", onDragOver)
      document.removeEventListener("dragleave", onDragLeave)
      document.removeEventListener("drop", onDrop)
    }
  }, [])

  return null
}
