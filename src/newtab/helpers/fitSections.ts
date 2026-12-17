// Fits small sections (with a width in folder columns) into a window that is narrower than the screen: sections that
// are next to each other in a full-size window stay next to each other, by putting their folder columns under each
// other (down to a single column). Only when even single columns don't fit, a section goes to the next line.
// Nothing is saved: in a wider window the sections get their own width back.

export const SECTIONS_GAP = 16 // as .grid--sections in style.css

/** a row of folder columns in a block */
export interface IFitRow {
  padding: number // width of the block without the columns
  widths: number[] // of its columns, with their gutters
  used: number // columns with folders; the others are empty and can just be left out
}

/** something on the board: a small section (with the folders under it), folders next to a section, or a whole line */
export interface IFitBlock {
  rows: IFitRow[]
  wholeLine?: boolean
}

export interface IFit {
  columns?: number // folder columns next to each other, when there are fewer than usual
  width?: number // of the block, with columns
  lineBreak?: boolean // the block starts a new line
}

function getFullColumns(block: IFitBlock): number {
  return Math.max(1, ...block.rows.map(r => r.widths.length))
}

/** whether a block with this many columns has folders under each other that are usually side by side */
function isStacked(block: IFitBlock, columns: number): boolean {
  return block.rows.some(r => r.used > columns)
}

export function getBlockWidth(block: IFitBlock, columns: number): number {
  return Math.max(...block.rows.map(row => {
    const shown = row.widths.slice(0, Math.max(row.used, columns))
    let widest = 0
    for (let i = 0; i < shown.length; i += columns) {
      widest = Math.max(widest, shown.slice(i, i + columns).reduce((sum, w) => sum + w, 0))
    }
    return row.padding + widest
  }))
}

/** the blocks (by index) that are on a line together */
function splitLines(blocks: IFitBlock[], indexes: number[], width: number, getWidth: (block: IFitBlock) => number): number[][] {
  const lines: number[][] = []
  let used = 0
  indexes.forEach(i => {
    const line = lines[lines.length - 1]
    const blockWidth = getWidth(blocks[i])
    if (line && !blocks[i].wholeLine && !blocks[line[0]].wholeLine && used + SECTIONS_GAP + blockWidth <= width) {
      line.push(i)
      used += SECTIONS_GAP + blockWidth
    } else {
      lines.push([i])
      used = blockWidth
    }
  })
  return lines
}

/**
 * width: of the board now; fullWidth: of the board in a full-size window, which decides what belongs on a line
 */
export function fitSections(blocks: IFitBlock[], width: number, fullWidth: number): IFit[] {
  const fits: IFit[] = blocks.map(() => ({}))
  const fullLines = splitLines(blocks, blocks.map((_b, i) => i), Math.max(width, fullWidth), b => b.wholeLine ? 0 : getBlockWidth(b, getFullColumns(b)))
  let changed = false
  const lines: number[][] = []
  fullLines.forEach(fullLine => {
    if (blocks[fullLine[0]].wholeLine) {
      lines.push(fullLine)
      return
    }
    const columns = new Map<number, number>(fullLine.map(i => [i, getFullColumns(blocks[i])] as [number, number]))
    const getLineWidth = (line: number[]) => line.reduce((sum, i) => sum + getBlockWidth(blocks[i], columns.get(i)!), (line.length - 1) * SECTIONS_GAP)
    if (getLineWidth(fullLine) <= width) {
      lines.push(fullLine)
      return
    }
    changed = true
    splitLines(blocks, fullLine, width, b => getBlockWidth(b, 1)).forEach(line => {
      lines.push(line)
      while (getLineWidth(line) > width) {
        // one column less: first empty columns, then of the section with the most columns (the last one of them)
        const candidates = line.filter(i => columns.get(i)! > 1)
        if (candidates.length === 0) {
          break
        }
        const withEmpty = candidates.filter(i => !isStacked(blocks[i], columns.get(i)! - 1))
        const next = (withEmpty.length > 0 ? withEmpty : candidates)
          .reduce((best, i) => columns.get(i)! >= columns.get(best)! ? i : best)
        columns.set(next, columns.get(next)! - 1)
      }
      line.forEach(i => {
        if (columns.get(i)! < getFullColumns(blocks[i])) {
          fits[i].columns = columns.get(i)!
          fits[i].width = getBlockWidth(blocks[i], columns.get(i)!)
        }
      })
    })
  })
  if (changed) {
    // a narrower section must not move up to the line before
    lines.slice(1).forEach(line => {
      if (!blocks[line[0]].wholeLine) {
        fits[line[0]].lineBreak = true
      }
    })
  }
  return fits
}
