export interface ISpace {
  id: number
  title: string
  columnSpans?: { [rowAndColumn: string]: number } // widths of Grid columns, key is "row:column"
  // areas of the board with folders: section N is row N of the Grid.
  // Without sections the rows of the Grid are shown without a title and background.
  // one entry per row of the Grid: a section, or null for a row of folders that are not in a section
  sections?: (ISection | null)[]
  // rows of folders outside of sections that are shown next to the section before them (when it is not full width),
  // instead of on a line of their own
  besideRows?: number[]
  // rows of folders outside of sections that are shown right under the small section before them, in its column
  // (each column of the board stacks on its own, they don't line up)
  underRows?: number[]
}

// an area of the board with its own title and background color, it contains a row of the Grid
export interface ISection {
  id: number
  title: string
  color?: string
  // width in folder columns; small sections are shown next to each other. undefined: the full width of the board
  columns?: number
  minHeight?: number // in px, set by dragging the corner of the section; undefined: as tall as its folders
}

// position of a folder in the Grid: folders are in columns, columns are in rows
export interface IGridPosition {
  row: number
  col: number
}

export interface IFolder {
  id: number
  title: string
  items: IFolderItem[]
  color?: string
  twoColumn?: boolean
  archived?: boolean // only in data of older versions (Archive was removed)
  spaceId?: number
  collapsed?: boolean
  grid?: IGridPosition
  watch?: boolean // all the links of the folder are watched for changes (see helpers/watch.ts)
}

export interface IFolderItem {
  id: number
  favIconUrl: string
  title: string
  url: string
  archived?: boolean // only in data of older versions (Archive was removed)
  isSection?: boolean // a section is the header of a group of bookmarks
  inEdit?: boolean
  tags?: string[]
  collapsed?: boolean // only for sections (groups)
  watch?: boolean // the page is watched for changes (see helpers/watch.ts)
  watchSelector?: string // with watch: CSS selectors, one per line; only the text of the matching elements is compared
  watchDomainOff?: boolean // left out of the domain watch of its site (see helpers/watch.ts)
}

// site saved to Favorites (shown in the side panel)
export interface IFavorite {
  id: number
  title: string
  url: string
  favIconUrl: string
}

export interface IStickyNote {
  id: number
  spaceId: number
  x: number
  y: number
  width: number
  height: number
  text: string
  color: string
}

// undefined === 'system'
export type ColorTheme = 'system' | 'light' | 'dark' | undefined
