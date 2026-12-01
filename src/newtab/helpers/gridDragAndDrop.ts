import { GridDropTarget } from "../state"

const DAD_THRESHOLD = 4
const GUTTER_HIT_PADDING = 12
const SCROLL_ZONE = 60
const SCROLL_SPEED = 12

/**
 * Dragging a folder (by its title) in the Grid layout: into another column, between columns
 * (creates a new column) or onto "Add in a new row".
 */
export function runGridFolderDrag(
  mouseDownEvent: React.MouseEvent,
  header: HTMLElement,
  onDrop: (folderId: number, target: GridDropTarget) => void,
  onCancel: () => void
): () => void {
  const folderEl = header.closest(".folder") as HTMLElement
  const folderId = parseInt(folderEl.dataset.folderId!, 10)
  const board = document.querySelector(".bookmarks") as HTMLElement | null
  let dummy: HTMLElement | undefined
  let indicator: HTMLElement | undefined
  let target: GridDropTarget | undefined
  let highlighted: HTMLElement | undefined
  let scrollDirection = 0
  let frame = 0

  const scrollLoop = () => {
    if (scrollDirection !== 0 && board) {
      board.scrollBy(0, scrollDirection * SCROLL_SPEED)
    }
    frame = requestAnimationFrame(scrollLoop)
  }

  const start = () => {
    dummy = document.createElement("div")
    dummy.className = "dad-dummy grid-dad-dummy"
    dummy.append(header.cloneNode(true))
    const rect = header.getBoundingClientRect()
    dummy.style.width = `${rect.width}px`
    dummy.style.marginLeft = `${rect.left - mouseDownEvent.clientX}px`
    dummy.style.marginTop = `${rect.top - mouseDownEvent.clientY}px`
    document.body.append(dummy)
    indicator = document.createElement("div")
    indicator.className = "grid-drop-indicator"
    document.body.append(indicator)
    folderEl.classList.add("grid-drag-source")
    document.body.classList.add("dragging", "grid-dragging")
    frame = requestAnimationFrame(scrollLoop)
  }

  const setHighlight = (el: HTMLElement | undefined) => {
    if (highlighted !== el) {
      highlighted?.classList.remove("grid-drop-active")
      el?.classList.add("grid-drop-active")
      highlighted = el
    }
  }

  const showLine = (x: number, y: number, width: number, height: number) => {
    Object.assign(indicator!.style, { display: "block", left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` })
  }

  const findTarget = (x: number, y: number): GridDropTarget | undefined => {
    indicator!.style.display = "none"
    setHighlight(undefined)

    const spaceTabs = Array.from(document.querySelectorAll(".btn__space[data-space-id]")) as HTMLElement[]
    for (const tab of spaceTabs) {
      const r = tab.getBoundingClientRect()
      if (x >= r.left && x <= r.right && y >= r.top - 6 && y <= r.bottom + 6) {
        setHighlight(tab)
        return { kind: "space", spaceId: parseInt(tab.dataset.spaceId!, 10) }
      }
    }

    const newRow = document.querySelector(".grid-new-row") as HTMLElement | null
    if (newRow) {
      const r = newRow.getBoundingClientRect()
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        setHighlight(newRow)
        return { kind: "new-row" }
      }
    }

    const gutters = Array.from(document.querySelectorAll(".grid-gutter")) as HTMLElement[]
    for (const gutter of gutters) {
      const r = gutter.getBoundingClientRect()
      if (x >= r.left - GUTTER_HIT_PADDING && x <= r.right + GUTTER_HIT_PADDING && y >= r.top && y <= r.bottom) {
        showLine(r.left + r.width / 2 - 2, r.top + 10, 4, Math.max(40, r.height - 20))
        return { kind: "new-column", row: parseInt(gutter.dataset.row!, 10), col: parseInt(gutter.dataset.col!, 10) }
      }
    }

    const columns = Array.from(document.querySelectorAll(".grid-column")) as HTMLElement[]
    for (const column of columns) {
      const r = column.getBoundingClientRect()
      const rowRect = (column.closest(".grid-row") as HTMLElement).getBoundingClientRect()
      if (x < r.left || x > r.right || y < rowRect.top || y > rowRect.bottom) {
        continue
      }
      const folders = (Array.from(column.querySelectorAll(":scope > .folder")) as HTMLElement[])
        .filter(f => f !== folderEl && !f.classList.contains("folder--new"))
      const before = folders.find(f => {
        const fr = f.getBoundingClientRect()
        return y < fr.top + Math.min(fr.height / 2, 60)
      })
      if (before) {
        const fr = before.getBoundingClientRect()
        showLine(fr.left + 16, fr.top + 8, fr.width - 32, 4)
        return { kind: "before-folder", folderId: parseInt(before.dataset.folderId!, 10) }
      }
      const last = folders[folders.length - 1]
      const lineY = last ? last.getBoundingClientRect().bottom - 8 : r.top + 16
      showLine(r.left + 32, lineY, r.width - 64, 4)
      return { kind: "column-end", row: parseInt(column.dataset.row!, 10), col: parseInt(column.dataset.col!, 10) }
    }
    return undefined
  }

  const onMouseMove = (e: MouseEvent) => {
    if (!dummy) {
      if (Math.abs(e.clientX - mouseDownEvent.clientX) > DAD_THRESHOLD || Math.abs(e.clientY - mouseDownEvent.clientY) > DAD_THRESHOLD) {
        start()
      } else {
        return
      }
    }
    dummy!.style.transform = `translateX(${e.clientX}px) translateY(${e.clientY}px)`
    scrollDirection = e.clientY < SCROLL_ZONE ? -1 : e.clientY > window.innerHeight - SCROLL_ZONE ? 1 : 0
    target = findTarget(e.clientX, e.clientY)
  }

  const cleanup = () => {
    document.body.removeEventListener("mousemove", onMouseMove)
    document.body.removeEventListener("mouseup", onMouseUp)
    cancelAnimationFrame(frame)
    dummy?.remove()
    indicator?.remove()
    setHighlight(undefined)
    folderEl.classList.remove("grid-drag-source")
    document.body.classList.remove("dragging", "grid-dragging")
  }

  const onMouseUp = () => {
    const wasDragging = !!dummy
    cleanup()
    if (wasDragging && target) {
      onDrop(folderId, target)
    } else {
      onCancel()
    }
  }

  document.body.addEventListener("mousemove", onMouseMove)
  document.body.addEventListener("mouseup", onMouseUp)
  return cleanup
}
