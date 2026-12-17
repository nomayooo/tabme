import { GridDropTarget } from "../state"

const DAD_THRESHOLD = 4
const GUTTER_HIT_PADDING = 12
const FIRST_GUTTER_EXTRA = 40 // the first gutter reaches into the empty space before the folders of the column
const SCROLL_ZONE = 60
const SCROLL_SPEED = 12
// the zone at the bottom edge of a section where a dropped folder goes under the section
const BELOW_ZONE_INSIDE = 14
const BELOW_ZONE_OUTSIDE = 30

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
  // where the folder would land: a dashed outline of the size of the folder, in a gap opened for it
  let outline: HTMLElement | undefined
  let besideBox: HTMLElement | undefined // the place on the right of a small section
  let gapEl: HTMLElement | undefined
  let gapProp: "marginTop" = "marginTop"
  const folderHeader = folderEl.querySelector("h2") as HTMLElement
  const outlineHeight = Math.max(56, Math.min(folderEl.getBoundingClientRect().height - 16, 200))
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
    outline = document.createElement("div")
    outline.className = "grid-drop-outline"
    document.body.append(outline)
    besideBox = document.createElement("div")
    besideBox.className = "grid-beside-drop"
    document.body.append(besideBox)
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

  const setGap = (el: HTMLElement | undefined, prop: "marginTop") => {
    if (gapEl === el && gapProp === prop) {
      return
    }
    if (gapEl) {
      gapEl.style[gapProp] = ""
    }
    gapEl = el
    gapProp = prop
    if (el) {
      const base = parseFloat(getComputedStyle(el)[prop]) || 0
      el.style[prop] = `${base + outlineHeight + 16}px`
    }
  }

  // the outline as wide as a folder header of the column (or the dragged one), at the top of the gap
  const showOutline = (column: HTMLElement, top: number) => {
    const header = (column.querySelector(":scope > .folder:not(.grid-drag-source):not(.folder--new) h2") as HTMLElement | null) ?? folderHeader
    const columnRect = column.getBoundingClientRect()
    const headerRect = header.getBoundingClientRect()
    const width = Math.min(headerRect.width + 16, columnRect.width - 16)
    const left = header.closest(".grid-column") === column ? headerRect.left - 8 : columnRect.left + (columnRect.width - width) / 2
    Object.assign(outline!.style, { display: "block", left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${outlineHeight}px` })
  }

  // the empty space on the right of a small section (or of the folders already next to it): the folder goes next
  // to the section, outside of it
  const findBesideSection = (x: number, y: number): GridDropTarget | undefined => {
    const boardRight = board?.getBoundingClientRect().right ?? window.innerWidth
    const columnWidth = (folderEl.closest(".grid-column") as HTMLElement | null)?.getBoundingClientRect().width ?? 300
    const smallSections = Array.from(document.querySelectorAll(".grid--sections .grid-section:not(.grid-section--full)")) as HTMLElement[]
    for (const sectionEl of smallSections) {
      // with the folders under it
      const section = (sectionEl.closest(".grid-section-stack") as HTMLElement | null) ?? sectionEl
      const r = section.getBoundingClientRect()
      if (y < r.top || y > r.bottom) {
        continue
      }
      // folders already next to it: the space after them
      const beside = section.nextElementSibling?.classList.contains("grid-plain-row--beside") ? section.nextElementSibling as HTMLElement : undefined
      const besideRect = beside?.getBoundingClientRect()
      const left = besideRect && besideRect.top < r.bottom ? Math.max(r.right, besideRect.right) : r.right
      // up to what follows on the same line (another small section)
      const after = (beside ?? section).nextElementSibling as HTMLElement | null
      const afterRect = after?.getBoundingClientRect()
      const right = afterRect && afterRect.top < r.bottom - 4 && afterRect.left >= left ? afterRect.left : boardRight
      // only where a column of the folder's width fits (otherwise it would go to the next line)
      if (x < left || x > right || right - left < columnWidth + 16) {
        continue
      }
      const width = Math.min(folderHeader.getBoundingClientRect().width + 16, Math.max(80, right - left - 24))
      Object.assign(besideBox!.style, { display: "block", left: `${left + 12}px`, top: `${r.top}px`, width: `${width}px`, height: `${Math.min(r.height, outlineHeight + 24)}px` })
      return { kind: "beside-section", row: parseInt(sectionEl.dataset.row!, 10) }
    }
    return undefined
  }

  // just under a section (its bottom edge): a small section gets the folder right under it, in its column;
  // a full width one in a new row of folders under it, on a line of its own
  const findBelowSection = (x: number, y: number): GridDropTarget | undefined => {
    const sections = Array.from(document.querySelectorAll(".grid--sections .grid-section")) as HTMLElement[]
    for (const section of sections) {
      const r = section.getBoundingClientRect()
      // the folders already under a small section (pushed down while the placeholder is shown above them)
      const underRow = section.closest(".grid-section-stack")?.querySelector(":scope > .grid-plain-row--under") as HTMLElement | null
      const placeholderShown = !!underRow && gapEl === underRow
      const zoneBottom = r.bottom + (placeholderShown ? outlineHeight + 24 : BELOW_ZONE_OUTSIDE)
      if (x < r.left || x > r.right || y < r.bottom - BELOW_ZONE_INSIDE || y > zoneBottom) {
        continue
      }
      if (!section.classList.contains("grid-section--full")) {
        // a placeholder of the folder right under the section, on top of the folders already there
        setGap(underRow ?? undefined, "marginTop")
        const width = Math.min(folderHeader.getBoundingClientRect().width + 16, r.width)
        Object.assign(besideBox!.style, { display: "block", left: `${r.left}px`, top: `${r.bottom + 10}px`, width: `${width}px`, height: `${outlineHeight}px` })
        return { kind: "under-section", row: parseInt(section.dataset.row!, 10) }
      }
      setGap(undefined, "marginTop")
      // small sections side by side stay together: the new row goes after the last one of the line (or the folders
      // next to it)
      let last: HTMLElement = section
      let lineRight = r.right
      let lineBottom = r.bottom
      for (let el = section.nextElementSibling as HTMLElement | null; el?.dataset.row !== undefined; el = el.nextElementSibling as HTMLElement | null) {
        const er = el.getBoundingClientRect()
        if (er.top >= r.bottom - 4 || er.left < r.left) {
          break // on the next line
        }
        last = el
        lineRight = Math.max(lineRight, er.right)
        lineBottom = Math.max(lineBottom, er.bottom)
      }
      showLine(r.left + 8, lineBottom + 4, lineRight - r.left - 16, 4)
      return { kind: "below-section", row: parseInt(last.dataset.row!, 10) }
    }
    return undefined
  }

  const findTarget = (x: number, y: number): GridDropTarget | undefined => {
    indicator!.style.display = "none"
    outline!.style.display = "none"
    besideBox!.style.display = "none"
    setHighlight(undefined)

    const spaceTabs = Array.from(document.querySelectorAll(".btn__space[data-space-id]")) as HTMLElement[]
    for (const tab of spaceTabs) {
      const r = tab.getBoundingClientRect()
      if (x >= r.left && x <= r.right && y >= r.top - 6 && y <= r.bottom + 6) {
        setHighlight(tab)
        setGap(undefined, "marginTop")
        return { kind: "space", spaceId: parseInt(tab.dataset.spaceId!, 10) }
      }
    }

    const newRow = document.querySelector(".grid-new-row") as HTMLElement | null
    if (newRow) {
      const r = newRow.getBoundingClientRect()
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        setHighlight(newRow)
        setGap(undefined, "marginTop")
        return { kind: "new-row" }
      }
    }

    const below = findBelowSection(x, y)
    if (below) {
      return below
    }

    const gutters = Array.from(document.querySelectorAll(".grid-gutter")) as HTMLElement[]
    for (const gutter of gutters) {
      const r = gutter.getBoundingClientRect()
      // the first gutter of a row is left of the folders' own margin (even off the screen): its zone and line are in
      // the empty space before the first folder
      const first = gutter.dataset.col === "0"
      const firstHeader = first ? gutter.parentElement?.querySelector(".grid-column h2") as HTMLElement | null : null
      const headerLeft = firstHeader ? firstHeader.getBoundingClientRect().left : r.right + FIRST_GUTTER_EXTRA
      // (it also takes the left edge of the first folder: loose rows start right at the edge of the board)
      const right = first ? Math.max(r.right + FIRST_GUTTER_EXTRA, headerLeft + 30) : r.right + GUTTER_HIT_PADDING
      if (x >= r.left - GUTTER_HIT_PADDING && x <= right && y >= r.top && y <= r.bottom) {
        setGap(undefined, "marginTop")
        const boardLeft = board?.getBoundingClientRect().left ?? 0
        const lineX = first ? Math.max(r.left + r.width / 2, boardLeft + 4, headerLeft - 7) : r.left + r.width / 2
        showLine(lineX - 2, r.top + 10, 4, Math.max(40, r.height - 20))
        return { kind: "new-column", row: parseInt(gutter.dataset.row!, 10), col: parseInt(gutter.dataset.col!, 10) }
      }
    }

    const columns = Array.from(document.querySelectorAll(".grid-column")) as HTMLElement[]
    for (const column of columns) {
      const r = column.getBoundingClientRect()
      const rowEl = column.closest(".grid-row") as HTMLElement
      // (columns under each other, in a narrow window: only the column itself)
      const rowRect = rowEl.classList.contains("grid-row--stacked") ? r : rowEl.getBoundingClientRect()
      if (x < r.left || x > r.right || y < rowRect.top || y > rowRect.bottom) {
        continue
      }
      const folders = (Array.from(column.querySelectorAll(":scope > .folder")) as HTMLElement[])
        .filter(f => f !== folderEl && !f.classList.contains("folder--new"))
      // the gap pushes the folder down, so compare with where it is without the gap
      const gapShift = (f: HTMLElement) => f === gapEl ? outlineHeight + 16 : 0
      const before = folders.find(f => {
        const fr = f.getBoundingClientRect()
        return y < fr.top - gapShift(f) + Math.min(fr.height / 2, 60)
      })
      // dropping where the folder already is: the outline is over the folder itself, nothing moves
      const own = folderEl.parentElement === column
        ? (Array.from(column.querySelectorAll(":scope > .folder")) as HTMLElement[]).filter(f => !f.classList.contains("folder--new"))
        : []
      const ownIndex = own.indexOf(folderEl)
      const atOwnPlace = ownIndex !== -1 && (before ? own[ownIndex + 1] === before : ownIndex === own.length - 1)
      const target: GridDropTarget = before
        ? { kind: "before-folder", folderId: parseInt(before.dataset.folderId!, 10) }
        : { kind: "column-end", row: parseInt(column.dataset.row!, 10), col: parseInt(column.dataset.col!, 10) }
      if (atOwnPlace) {
        setGap(undefined, "marginTop")
        showOutline(column, folderHeader.getBoundingClientRect().top - 6)
        return target
      }
      if (before) {
        // between two folders: a gap is opened for the outline
        setGap(before, "marginTop")
        const fr = before.getBoundingClientRect()
        showOutline(column, fr.top - outlineHeight - 12)
        return target
      }
      // under the last folder of the column: the outline is in the free space there, nothing moves
      setGap(undefined, "marginTop")
      const last = folders[folders.length - 1]
      showOutline(column, last ? last.getBoundingClientRect().bottom + 4 : r.top + 12)
      return target
    }
    setGap(undefined, "marginTop")
    return findBesideSection(x, y)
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
    outline?.remove()
    besideBox?.remove()
    setGap(undefined, "marginTop")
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

/**
 * Dragging a section by its title bar to another place among the sections of the board.
 * Small sections (side by side) drop before/after by the horizontal position, full-width ones by the vertical one.
 */
export function runSectionDrag(
  mouseDownEvent: React.MouseEvent,
  sectionEl: HTMLElement,
  onDrop: (fromRow: number, toRow: number) => void
): () => void {
  const fromRow = parseInt(sectionEl.dataset.row!, 10)
  const header = sectionEl.querySelector(".grid-section__header") as HTMLElement
  const board = document.querySelector(".bookmarks") as HTMLElement | null
  let dummy: HTMLElement | undefined
  let indicator: HTMLElement | undefined
  let toRow: number | undefined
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
    dummy.className = "dad-dummy grid-dad-dummy section-dad-dummy"
    dummy.append(header.cloneNode(true))
    const rect = header.getBoundingClientRect()
    dummy.style.width = `${Math.min(rect.width, 420)}px`
    dummy.style.marginLeft = `${Math.max(rect.left - mouseDownEvent.clientX, -40)}px`
    dummy.style.marginTop = `${rect.top - mouseDownEvent.clientY}px`
    const color = sectionEl.style.backgroundColor
    if (color) {
      dummy.style.backgroundImage = `linear-gradient(${color}, ${color})`
    }
    document.body.append(dummy)
    indicator = document.createElement("div")
    indicator.className = "grid-drop-indicator"
    document.body.append(indicator)
    sectionEl.classList.add("grid-drag-source")
    document.body.classList.add("dragging", "grid-dragging")
    frame = requestAnimationFrame(scrollLoop)
  }

  const showLine = (x: number, y: number, width: number, height: number) => {
    Object.assign(indicator!.style, { display: "block", left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` })
  }

  const distance = (r: DOMRect, x: number, y: number) => {
    const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0
    const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0
    return Math.hypot(dx, dy)
  }

  const findTarget = (x: number, y: number): number | undefined => {
    indicator!.style.display = "none"
    const sections = Array.from(document.querySelectorAll(".grid--sections > [data-row]")) as HTMLElement[]
    let best: HTMLElement | undefined
    let bestDistance = Infinity
    for (const el of sections) {
      const d = distance(el.getBoundingClientRect(), x, y)
      if (d < bestDistance) {
        best = el
        bestDistance = d
      }
    }
    if (!best || best === sectionEl) {
      return undefined
    }
    const row = parseInt(best.dataset.row!, 10)
    const r = best.getBoundingClientRect()
    const full = !best.classList.contains("grid-section") || best.classList.contains("grid-section--full")
    const before = full ? y < r.top + r.height / 2 : x < r.left + r.width / 2
    const insertBefore = before ? row : row + 1
    const target = insertBefore > fromRow ? insertBefore - 1 : insertBefore
    if (target === fromRow) {
      return undefined
    }
    if (full) {
      showLine(r.left, before ? r.top - 10 : r.bottom + 6, r.width, 4)
    } else {
      showLine(before ? r.left - 10 : r.right + 6, r.top, 4, r.height)
    }
    return target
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
    toRow = findTarget(e.clientX, e.clientY)
  }

  const cleanup = () => {
    document.body.removeEventListener("mousemove", onMouseMove)
    window.removeEventListener("mouseup", onMouseUp)
    window.removeEventListener("blur", cleanup)
    cancelAnimationFrame(frame)
    dummy?.remove()
    indicator?.remove()
    sectionEl.classList.remove("grid-drag-source")
    document.body.classList.remove("dragging", "grid-dragging")
  }

  const onMouseUp = () => {
    const wasDragging = !!dummy
    cleanup()
    if (wasDragging && toRow !== undefined) {
      onDrop(fromRow, toRow)
    }
  }

  document.body.addEventListener("mousemove", onMouseMove)
  window.addEventListener("mouseup", onMouseUp)
  window.addEventListener("blur", cleanup) // e.g. the mouse was released outside the window
  return cleanup
}
