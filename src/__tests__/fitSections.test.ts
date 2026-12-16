import { fitSections, IFitBlock } from "../newtab/helpers/fitSections"

const section = (columns: number, used = columns): IFitBlock => ({ rows: [{ padding: 0, widths: Array(columns).fill(100), used }] })
const columns = (blocks: IFitBlock[], width: number, fullWidth = 1000) => fitSections(blocks, width, fullWidth).map(f => f.columns)
const breaks = (blocks: IFitBlock[], width: number, fullWidth = 1000) => fitSections(blocks, width, fullWidth).map(f => !!f.lineBreak)

test("a full-size window changes nothing", () => {
  expect(fitSections([section(2), section(2), section(9)], 1000, 1000)).toEqual([{}, {}, {}])
})

test("sections get fewer columns before one goes to the next line", () => {
  const blocks = [section(2), section(2)]
  expect(columns(blocks, 416)).toEqual([undefined, undefined])
  expect(columns(blocks, 415)).toEqual([undefined, 1])
  expect(columns(blocks, 315)).toEqual([1, 1])
  expect(breaks(blocks, 216)).toEqual([false, false])
  // not even single columns fit: the next line, where there is room for both columns again
  expect(columns(blocks, 215)).toEqual([undefined, undefined])
  expect(breaks(blocks, 215)).toEqual([false, true])
})

test("the widest section goes first, empty columns before all", () => {
  expect(columns([section(3), section(2)], 500)).toEqual([2, undefined])
  expect(columns([section(3), section(2, 1)], 500)).toEqual([undefined, 1])
})

test("lines of a full-size window stay separate", () => {
  const blocks = [section(2), section(2), section(1)]
  expect(breaks(blocks, 300, 450)).toEqual([false, false, true])
})

test("a section wider than the window gets fewer columns, whole lines are left alone", () => {
  expect(columns([{ rows: [], wholeLine: true }, section(3)], 250)).toEqual([undefined, 2])
})

test("folders under a section count for its width", () => {
  const stack: IFitBlock = { rows: [{ padding: 0, widths: [100], used: 1 }, { padding: 0, widths: [100, 100], used: 2 }] }
  expect(fitSections([stack], 150, 1000)).toEqual([{ columns: 1, width: 100 }])
})
