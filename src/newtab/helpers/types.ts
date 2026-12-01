export interface ISpace {
  id: number
  title: string
}

export interface IFolder {
  id: number
  title: string
  items: IFolderItem[]
  color?: string
  twoColumn?: boolean
  archived?: boolean
  spaceId?: number
  collapsed?: boolean
}

export interface IFolderItem {
  id: number
  favIconUrl: string
  title: string
  url: string
  archived?: boolean
  isSection?: boolean // a section is the header of a group of bookmarks
  inEdit?: boolean
  tags?: string[]
  collapsed?: boolean // only for sections (groups)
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
