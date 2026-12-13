import { isInlineApp } from "./helpers/inlineApp"
import { ColorTheme, IFavorite, IFolder, IFolderItem, IGridPosition, ISection, ISpace, IStickyNote } from "./helpers/types"
import { TabGroupInfo } from "./helpers/tabs"
import { IWatchDomain } from "./helpers/watch"
import { applyTheme, filterItemsBySearch, findFolderByItemId, genUniqId, getRandomHEXColor, throttle } from "./helpers/utils"
import HistoryItem = chrome.history.HistoryItem
import Tab = chrome.tabs.Tab
import { createContext } from "react"

export const DispatchContext = createContext<{ dispatch: ActionDispatcher }>(null!)

export type IAppStat = {
  sessionNumber: number
  firstSessionDate: number
  lastVersion: string // need to update
}

export type IAppAchievements = {
  // folders
  folderCreated: number
  folderRenamed: number
  folderColorChanged: number
  folderDeleted: number
  folderDragged: number

  // bookmark items
  itemDraggedFromSidebar: number
  itemRenamed: number
  itemCopiedUrl: number
  itemEditedUrl: number
  itemArchived: number
  itemUnarchived: number

  // sections
  sectionAddedFromSidebar: number
  sectionAddedFromFolder: number

  // cleanup
  cleanupUsed: number

  // showArchived
  archivedItemsShowed: number

  // todo add more
}

export type IAppState = {
  folders: IFolder[]; // folders of all spaces, see getSpaceFolders()
  spaces: ISpace[]; // stored
  currentSpaceId: number; // stored
  notes: IStickyNote[]; // stored
  tagFilter: string | undefined;
  showTagsManager: boolean;
  openBookmarksInNewTab: boolean; // stored
  hidePinnedTabs: boolean; // stored
  useGridLayout: boolean; // stored, folders are arranged in columns
  showUrlTooltips: boolean; // stored
  favorites: IFavorite[]; // stored
  tabSearch: string; // search of open tabs in the sidebar (search of bookmarks is "search")
  tabGroups: TabGroupInfo[]; // Chrome tab groups
  currentWindowId: number | undefined; // window of this Tabme tab
  hideFavoritesHint: boolean; // stored
  panelPosition: "left" | "right"; // stored, side of the Open tabs panel
  showSettings: boolean;
  saveFailed: boolean; // the last attempt to save data failed
  tabs: Tab[];
  historyItems: HistoryItem[];
  notification: {
    visible: boolean;
    message: string;
    button?: { onClick?: () => void; text: string };
  };
  lastActiveTabIds: number[]
  search: string;
  itemInEdit: undefined | number,
  selectedItemIds: number[], // bookmarks selected with Shift+click
  selectedNoteId: number | undefined, // sticky note selected by click (Delete removes it, Cmd/Ctrl+D duplicates)
  searchShowAll: boolean, // while searching, show all bookmarks (matches are highlighted) instead of only results
  duplicateIds: number[], // duplicated bookmarks highlighted before removing them
  showNotUsed: boolean;
  sidebarCollapsed: boolean; // stored
  // the Tabme side panel of the browser is open in the window of this dashboard: the dashboard hides its own panel
  nativePanelOpen: boolean
  // the dashboard's panel was hidden because the side panel opened; it stays hidden after the side panel closes
  // until it's opened again with its button (like the store version)
  panelHiddenByNative: boolean
  colorTheme?: ColorTheme; // stored
  watchDomains: IWatchDomain[]; // stored: domain watches (helpers/watch.ts)
  sidebarHovered: boolean; // for hover effects
  sidebarItemDragging: boolean // this flag is not used. But decided to not delete it in case need it in the future
  devMode: boolean
  page: "default" | "import",
  stat: IAppStat | undefined
  achievements: IAppAchievements
};

export function setInitAppState(savedState: ISavingAppState): void {
  initState = { ...initState, ...savedState }
}

let initState: IAppState = {
  folders: [],
  spaces: [],
  currentSpaceId: 0,
  watchDomains: [],
  notes: [],
  tagFilter: undefined,
  showTagsManager: false,
  openBookmarksInNewTab: false,
  hidePinnedTabs: false,
  useGridLayout: true,
  showUrlTooltips: true,
  favorites: [],
  tabSearch: "",
  tabGroups: [],
  currentWindowId: undefined,
  hideFavoritesHint: false,
  panelPosition: "right",
  showSettings: false,
  saveFailed: false,
  historyItems: [],
  tabs: [],
  notification: { visible: false, message: "" },
  lastActiveTabIds: [],
  search: "",
  itemInEdit: undefined,
  selectedItemIds: [],
  selectedNoteId: undefined,
  searchShowAll: false,
  duplicateIds: [],
  showNotUsed: false,
  sidebarCollapsed: false, //should be named "sidebarCollapsable"
  nativePanelOpen: false,
  panelHiddenByNative: false,
  sidebarHovered: false,
  sidebarItemDragging: false,
  devMode: false, //process.env.NODE_ENV === "development",
  page: "default",
  stat: {
    sessionNumber: 0,
    firstSessionDate: 0,
    lastVersion: ""
  },
  achievements: {
    folderCreated: 0,
    folderRenamed: 0,
    folderColorChanged: 0,
    folderDeleted: 0,
    folderDragged: 0,

    // bookmark items
    itemDraggedFromSidebar: 0,
    itemRenamed: 0,
    itemCopiedUrl: 0,
    itemEditedUrl: 0,
    itemArchived: 0,
    itemUnarchived: 0,

    // sections
    sectionAddedFromSidebar: 0,
    sectionAddedFromFolder: 0,

    // cleanup
    cleanupUsed: 0,

    // showArchived
    archivedItemsShowed: 0
  }
}

export function getInitAppState(): IAppState {
  return initState
}

export enum Action {
  InitFolders = "init-folders",
  Undo = "undo",
  ShowNotification = "show-notification",
  HideNotification = "hide-notification",
  UpdateSearch = "update-search",
  UpdateTab = "tab-update",
  CloseTab = "close-tab",
  SetTabsAndHistory = "set-tab-and-history",
  Reset = "reset",
  ToggleDarkMode = "toggle-dark-mode",
  UpdateShowNotUsedItems = "update-show-not-used-items",
  CreateFolder = "create-folder",
  DeleteFolder = "delete-folder",
  MoveFolder = "move-folder",
  UpdateFolderTitle = "update-folder-title",
  UpdateFolderColumnMode = "update-folder-column-mode",
  UpdateFolderColor = "update-folder-color",
  UpdateFolderWatch = "update-folder-watch",
  SetWatchDomain = "set-watch-domain",
  RemoveWatchDomain = "remove-watch-domain",
  UpdateFolderItem = "update-folder-item",
  DeleteFolderItem = "delete-folder-item",
  AddBookmarkToFolder = "add-bookmark-to-folder",
  UpdateAppState = "update-app-state", // generic way to set simple value into AppState

  // spaces
  CreateSpace = "create-space",
  RenameSpace = "rename-space",
  DeleteSpace = "delete-space",
  DuplicateSpace = "duplicate-space",
  MoveSpace = "move-space",
  SelectSpace = "select-space",
  MoveFolderToSpace = "move-folder-to-space",

  // folders & groups
  ToggleFolderCollapsed = "toggle-folder-collapsed",
  SetAllFoldersCollapsed = "set-all-folders-collapsed",
  DuplicateFolder = "duplicate-folder",
  DeleteFolderItems = "delete-folder-items",

  // tags
  RenameTag = "rename-tag",
  DeleteTag = "delete-tag",

  // sticky notes
  CreateNote = "create-note",
  UpdateNote = "update-note",
  DeleteNote = "delete-note",

  // import
  ImportBackup = "import-backup",
  DeleteAllData = "delete-all-data",

  // moving and grouping bookmarks
  MoveItems = "move-items",
  AddItemsToFolder = "add-items-to-folder",
  GroupItems = "group-items",
  UngroupSection = "ungroup-section",

  // Grid layout
  EnsureGrid = "ensure-grid",
  MoveFolderInGrid = "move-folder-in-grid",
  MoveFolderToSection = "move-folder-to-section",
  SetColumnSpan = "set-column-span",
  AddSection = "add-section",
  UpdateSection = "update-section",
  DeleteSection = "delete-section",
  MoveSection = "move-section",
}

export type FoldersAction =
  | { type: Action.Undo }
  | {
  type: Action.ShowNotification;
  message: string;
  button?: { onClick?: () => void; text: string };
  dispatch: ActionDispatcher;
}
  | { type: Action.HideNotification }
  | { type: Action.UpdateSearch; value: string }
  | { type: Action.InitFolders; folders?: IFolder[], sidebarCollapsed?: boolean, ignoreSaving?: boolean, init?: boolean, newState?: Partial<IAppState> }
  | {
  type: Action.UpdateTab;
  tabId: number;
  opt: { url?: string; favIconUrl?: string; title?: string };
}
  | { type: Action.CloseTab; tabId: number }
  | { type: Action.SetTabsAndHistory; tabs: Tab[]; history: HistoryItem[] }
  | { type: Action.Reset }
  | { type: Action.ToggleDarkMode }
  | { type: Action.UpdateShowNotUsedItems; value: boolean }
  | { type: Action.CreateFolder; newFolderId?: number, title?: string, items?: IFolderItem[], color?: string, spaceId?: number, row?: number }
  | { type: Action.DeleteFolder; folderId: number }
  | { type: Action.MoveFolder; folderId: number; insertBeforeFolderId: number }
  | { type: Action.UpdateFolderTitle; folderId: number; title: string }
  | { type: Action.UpdateFolderColor; folderId: number; color: string }
  | { type: Action.UpdateFolderWatch; folderId: number; watch: boolean }
  // adds or changes a domain watch (oldDomain: the domain it had, when it was renamed)
  | { type: Action.SetWatchDomain; domain: string; selector: string; oldDomain?: string }
  | { type: Action.RemoveWatchDomain; domain: string }
  | {
  type: Action.UpdateFolderColumnMode;
  folderId: number;
  twoColumn: boolean;
} | {
  type: Action.UpdateFolderItem;
  folderId: number;
  itemId: number;
  newTitle?: string;
  archived?: boolean;
  url?: string
  tags?: string[]
  collapsed?: boolean
  watch?: boolean
  watchSelector?: string // "" for none
  watchDomainOff?: boolean
}
  | { type: Action.DeleteFolderItem; itemId: number }
  | {
  type: Action.AddBookmarkToFolder;
  folderId: number;
  itemIdInsertAfter: number | undefined;
  item: IFolderItem;
} | {
  type: Action.UpdateAppState
  newState: Partial<IAppState>
}
  | { type: Action.CreateSpace; spaceId: number; title: string }
  | { type: Action.RenameSpace; spaceId: number; title: string }
  | { type: Action.DeleteSpace; spaceId: number }
  | { type: Action.DuplicateSpace; spaceId: number; newSpaceId: number }
  | { type: Action.MoveSpace; spaceId: number; direction: -1 | 1 }
  | { type: Action.SelectSpace; spaceId: number }
  | { type: Action.MoveFolderToSpace; folderId: number; spaceId: number }
  | { type: Action.ToggleFolderCollapsed; folderId: number }
  | { type: Action.SetAllFoldersCollapsed; collapsed: boolean }
  | { type: Action.DuplicateFolder; folderId: number }
  | { type: Action.DeleteFolderItems; itemIds: number[] }
  | { type: Action.RenameTag; oldTag: string; newTag: string }
  | { type: Action.DeleteTag; tag: string }
  | { type: Action.CreateNote; note: IStickyNote }
  | { type: Action.UpdateNote; noteId: number; props: Partial<IStickyNote> }
  | { type: Action.DeleteNote; noteId: number }
  | { type: Action.ImportBackup; folders: IFolder[]; spaces?: ISpace[]; notes?: IStickyNote[]; watchDomains?: IWatchDomain[] }
  | { type: Action.DeleteAllData }
  | { type: Action.MoveItems; itemIds: number[]; folderId: number; insertBeforeItemId?: number }
  | { type: Action.AddItemsToFolder; items: IFolderItem[]; folderId: number; insertBeforeItemId?: number }
  | { type: Action.GroupItems; itemIds: number[]; title: string; sectionId: number }
  | { type: Action.UngroupSection; sectionId: number }
  | { type: Action.EnsureGrid; spaceId: number; capacity: number }
  | { type: Action.MoveFolderInGrid; folderId: number; target: GridDropTarget }
  | { type: Action.MoveFolderToSection; folderId: number; row: number | undefined } // undefined: out of sections
  | { type: Action.SetColumnSpan; spaceId: number; row: number; col: number; span: number }
  | { type: Action.AddSection; spaceId: number; sectionId: number }
  | { type: Action.UpdateSection; spaceId: number; row: number; changes: Partial<Omit<ISection, "id">> }
  | { type: Action.DeleteSection; spaceId: number; row: number }
  | { type: Action.MoveSection; spaceId: number; row: number; toRow: number }; // toRow: its index after the move

export type GridDropTarget =
  | { kind: "before-folder"; folderId: number }
  | { kind: "column-end"; row: number; col: number }
  | { kind: "new-column"; row: number; col: number } // a new column at this index of the row
  | { kind: "new-row" }
  | { kind: "beside-section"; row: number } // next to the section of this row, outside of it
  | { kind: "below-section"; row: number } // a new row of folders on a line of its own after the line of this row
  | { kind: "under-section"; row: number } // directly under the (small) section of this row, in its column
  | { kind: "space"; spaceId: number } // dropped onto the tab of another space

export const DEFAULT_COLUMN_SPAN = 2
export const MIN_COLUMN_SPAN = 1
export const MAX_COLUMN_SPAN = 5

export function getColumnSpan(space: ISpace | undefined, row: number, col: number): number {
  return space?.columnSpans?.[`${row}:${col}`] ?? DEFAULT_COLUMN_SPAN
}

export type ActionDispatcher = (action: FoldersAction) => void;

let prevState: IAppState | undefined

let latestAppState: IAppState | undefined

export function stateReducer(state: IAppState, action: FoldersAction): IAppState {
  const newState = stateReducer0(state, action)
  latestAppState = newState
  console.log("action and newState:", action, newState)
  if (state.folders !== newState.folders
    || state.spaces !== newState.spaces
    || state.notes !== newState.notes
    || state.currentSpaceId !== newState.currentSpaceId
    || state.openBookmarksInNewTab !== newState.openBookmarksInNewTab
    || state.hidePinnedTabs !== newState.hidePinnedTabs
    || state.useGridLayout !== newState.useGridLayout
    || state.showUrlTooltips !== newState.showUrlTooltips
    || state.favorites !== newState.favorites
    || state.hideFavoritesHint !== newState.hideFavoritesHint
    || state.panelPosition !== newState.panelPosition
    || state.sidebarCollapsed !== newState.sidebarCollapsed
    || state.colorTheme !== newState.colorTheme
    || state.stat != newState.stat) {
    prevState = state
    if (action.type !== Action.InitFolders || !action.ignoreSaving) {
      saveStateThrottled(newState)
    }
  }
  return newState
}

const bc = new BroadcastChannel("sync-state-channel")

export function getBC() {
  return bc
}

// Values of stored keys as they were last loaded from or saved to chrome.storage (as JSON).
// Only keys changed in this tab are saved, so changes made in other Tabme tabs or
// in the side panel are not overwritten by older data of this tab.
const lastSyncedJson: { [key: string]: string | undefined } = {}

function rememberSynced(values: { [key: string]: any }) {
  Object.keys(values).forEach(key => {
    lastSyncedJson[key] = JSON.stringify(values[key])
  })
}

function saveState(stateToSave: IAppState): void {
  // a delayed (throttled) save uses the latest state, not the one from the moment it was requested
  const appState = latestAppState ?? stateToSave
  const savingState: any = {}
  savingStateKeys.forEach(key => {
    const value = appState[key as SavingStateKeys]
    if (JSON.stringify(value) !== lastSyncedJson[key]) {
      savingState[key] = value
    }
  })
  if (Object.keys(savingState).length === 0) {
    saveResultListener?.(true)
    return
  }

  lastSavingState = appState
  chrome.storage.local.set(savingState, () => {
    const error = chrome.runtime.lastError
    if (error) {
      console.error("Could not save Tabme data", error)
      saveResultListener?.(false)
      return
    }
    rememberSynced(savingState)
    saveResultListener?.(true)
    bc.postMessage({ type: "folders-updated" })
  })
}

let lastSavingState: IAppState | undefined
let saveResultListener: ((success: boolean) => void) | undefined

// lets the app show a warning when data could not be saved (e.g. storage is full)
export function onSaveResult(listener: (success: boolean) => void) {
  saveResultListener = listener
}

export function retrySaving() {
  if (lastSavingState) {
    saveState(lastSavingState)
  }
}

let notificationTimeout: number | undefined
export const saveStateThrottled = throttle(saveState, 1000)

const savingStateDefaultValues = {
  "folders": [],
  "spaces": [],
  "currentSpaceId": 0,
  "notes": [],
  "openBookmarksInNewTab": false,
  "hidePinnedTabs": false,
  "useGridLayout": true,
  "showUrlTooltips": true,
  "favorites": [] as IFavorite[],
  "hideFavoritesHint": false,
  "panelPosition": "right" as "left" | "right",
  "sidebarCollapsed": false,
  "colorTheme": 'system',
  "watchDomains": [] as IWatchDomain[],
  "stat": undefined
}
type SavingStateKeys = keyof typeof savingStateDefaultValues
const savingStateKeys = Object.keys(savingStateDefaultValues)

export type ISavingAppState = {
  [key in SavingStateKeys]: IAppState[key]
}

// Keys that are not taken from other Tabme tabs: each tab keeps its own current space
const NOT_SYNCED_KEYS = ["currentSpaceId", "stat"]

/**
 * Reads data saved by other Tabme tabs (or the side panel) and returns the values that differ from this tab.
 * Values changed in this tab and not saved yet are kept: they will be saved soon and win.
 */
export function loadExternalChanges(current: IAppState, callback: (changes: Partial<IAppState>) => void): void {
  chrome.storage.local.get(savingStateKeys, (res) => {
    const changes: any = {}
    savingStateKeys.forEach(key => {
      if (!(key in res) || NOT_SYNCED_KEYS.includes(key)) {
        return
      }
      const storedJson = JSON.stringify(res[key])
      const localJson = JSON.stringify(current[key as SavingStateKeys])
      const changedLocally = localJson !== lastSyncedJson[key]
      if (changedLocally) {
        return
      }
      lastSyncedJson[key] = storedJson
      if (storedJson !== localJson) {
        changes[key] = res[key]
      }
    })
    if (changes.folders && (changes.spaces || current.spaces).length > 0) {
      changes.folders = assignFoldersToSpaces(changes.folders, changes.spaces || current.spaces)
    }
    callback(changes)
  })
}

export function getStateFromLS(callback: (state: ISavingAppState) => void): void {
  chrome.storage.local.get(savingStateKeys, (res) => {
    rememberSynced(res)
    for (const resKey in res) {
      if (typeof res[resKey] === "undefined" && savingStateKeys.includes(resKey)) {
        res[resKey] = savingStateDefaultValues[resKey as SavingStateKeys]
      }
    }
    callback(res as ISavingAppState)
  })
}

function stateReducer0(state: IAppState, action: FoldersAction): IAppState {
  switch (action.type) {

    case Action.UpdateAppState: {
      return {
        ...state,
        ...action.newState
      }
    }

    case Action.Undo: {
      if (prevState) {
        // undo restores data, but keeps the current state of windows, tabs and search
        return {
          ...prevState,
          tabs: state.tabs,
          historyItems: state.historyItems,
          notification: state.notification,
          showSettings: state.showSettings,
          showTagsManager: state.showTagsManager,
          saveFailed: state.saveFailed,
          search: state.search,
          tabSearch: state.tabSearch
        }
      } else {
        alert("Undo not available yet")
        return state
      }
    }

    case Action.ShowNotification: {
      if (notificationTimeout) {
        clearTimeout(notificationTimeout)
        notificationTimeout = undefined
      }
      notificationTimeout = window.setTimeout(() => {
        action.dispatch({ type: Action.HideNotification })
      }, 4000)
      return {
        ...state,
        notification: {
          visible: true,
          message: action.message,
          button: action.button
        }
      }
    }

    case Action.HideNotification: {
      if (notificationTimeout) {
        clearTimeout(notificationTimeout)
        notificationTimeout = undefined
      }
      return {
        ...state,
        notification: { ...state.notification, visible: false }
      }
    }

    case Action.UpdateSearch: {
      return { ...state, search: action.value }
    }

    case Action.InitFolders: {
      console.log("Action.InitFolders  ... ", state)

      // let stat = state.stat
      // if (action.init) {
      //   stat = {
      //     sessionNumber: state.stat.sessionNumber,
      //     firstSessionDate: state.stat.firstSessionDate // todo set value first time
      //   }
      // }

      if (action.newState) { // data synced from another Tabme tab
        return { ...state, ...action.newState }
      }

      return {
        ...state,
        folders: action.folders ? assignFoldersToSpaces(action.folders, state.spaces) : state.folders,
        sidebarCollapsed: typeof action.sidebarCollapsed !== "undefined" ? action.sidebarCollapsed : state.sidebarCollapsed
        // stat
      }
    }

    case Action.Reset: {
      return { ...state, folders: [] }
    }

    case Action.ToggleDarkMode: {
      const curMode = state.colorTheme
      const options: ColorTheme[] = ["light", "dark", "system"]
      const curModeIndex = options.indexOf(curMode)
      const nextMode = options[curModeIndex + 1 === 3 ? 0 : curModeIndex + 1]
      console.log("nextMode", nextMode)
      applyTheme(nextMode)
      return { ...state, colorTheme: nextMode }
    }


    case Action.UpdateShowNotUsedItems: {
      return { ...state, showNotUsed: action.value }
    }

    case Action.UpdateTab: {
      return {
        ...state,
        tabs: state.tabs.map((t) => {
          if (t.id === action.tabId) {
            return {
              ...t,
              ...action.opt
            }
          } else {
            return t
          }
        })
      }
    }

    case Action.CloseTab: {
      chrome.tabs.remove(action.tabId)
      return {
        ...state,
        tabs: state.tabs.filter(t => t.id !== action.tabId)
      }
    }

    case Action.SetTabsAndHistory: {
      return { ...state, tabs: action.tabs, historyItems: action.history }
    }

    case Action.CreateFolder: {
      const spaceId = action.spaceId ?? state.currentSpaceId
      const newFolder: IFolder = {
        id: action.newFolderId ?? genUniqId(),
        title: action.title ?? "New folder",
        items: action.items ?? [],
        color: action.color ?? getRandomHEXColor(),
        spaceId
      }
      if (action.row !== undefined) {
        // a folder created in a section goes to its first empty column (a section with a width has empty columns
        // until it's filled), otherwise to the shortest column
        const sectionColumns = state.spaces.find(s => s.id === spaceId)?.sections?.[action.row]?.columns
        const usedCols = state.folders.filter(f => f.spaceId === spaceId && f.grid?.row === action.row).map(f => f.grid!.col)
        const colsCount = usedCols.length > 0 ? Math.max(...usedCols) + 1 : 0
        const col = sectionColumns !== undefined && colsCount < sectionColumns
          ? colsCount
          : getShortestColumn(state.folders, spaceId, action.row)
        newFolder.grid = { row: action.row, col }
      }
      return {
        ...state,
        folders: [...state.folders, newFolder]
      }
    }

    case Action.DeleteFolder: {
      const deleted = state.folders.find(f => f.id === action.folderId)
      const folders = state.folders.filter((f) => f.id !== action.folderId)
      if (deleted?.spaceId === undefined) {
        return { ...state, folders }
      }
      // an emptied column or row of the Grid disappears
      return { ...state, ...normalizeGrid(folders, state.spaces, deleted.spaceId) }
    }

    case Action.MoveFolder: {
      const newFolders = [...state.folders]
      const targetFolderIndex = newFolders.findIndex(f => f.id === action.folderId)
      const insertBeforeFolderIndex = newFolders.findIndex(f => f.id === action.insertBeforeFolderId)
      const newIndex = insertBeforeFolderIndex < targetFolderIndex ? insertBeforeFolderIndex : insertBeforeFolderIndex - 1

      if (targetFolderIndex < 0 || targetFolderIndex >= newFolders.length || newIndex < 0 || newIndex >= newFolders.length) {
        throw new Error(`Invalid indexes when swap folders ${targetFolderIndex} ${newIndex}`)
      }

      // Swap elements using a temporary variable
      const temp = newFolders[targetFolderIndex]
      newFolders.splice(targetFolderIndex, 1) // remove from old position
      newFolders.splice(newIndex, 0, temp) // insert into new position

      return { ...state, folders: newFolders }
    }

    case Action.UpdateFolderTitle: {
      const newTitle = action.title.trim()
      const folder = state.folders.find(f => f.id === action.folderId)
      if (!folder || newTitle === "" || newTitle === folder.title) {
        return state
      }
      return {
        ...state,
        folders: updateFolder(state.folders, action.folderId, { title: newTitle })
      }
    }

    case Action.UpdateFolderColor: {
      return {
        ...state,
        folders: updateFolder(state.folders, action.folderId, {
          color: action.color
        })
      }
    }

    case Action.SetWatchDomain: {
      const others = (state.watchDomains ?? []).filter(d => d.domain !== action.domain && d.domain !== action.oldDomain)
      return { ...state, watchDomains: [...others, { domain: action.domain, selector: action.selector }].sort((a, b) => a.domain.localeCompare(b.domain)) }
    }

    case Action.RemoveWatchDomain: {
      return { ...state, watchDomains: (state.watchDomains ?? []).filter(d => d.domain !== action.domain) }
    }

    case Action.UpdateFolderWatch: {
      return {
        ...state,
        folders: updateFolder(state.folders, action.folderId, {
          watch: action.watch || undefined
        })
      }
    }

    case Action.UpdateFolderColumnMode: {
      return {
        ...state,
        folders: updateFolder(state.folders, action.folderId, {
          twoColumn: action.twoColumn
        })
      }
    }

    case Action.UpdateFolderItem: {
      const newProps: IFolderItem = {} as any
      if (typeof action.newTitle !== "undefined") {
        newProps.title = action.newTitle
      }
      if (typeof action.archived !== "undefined") {
        newProps.archived = action.archived
      }
      if (typeof action.url !== "undefined") {
        newProps.url = action.url
      }
      if (typeof action.tags !== "undefined") {
        newProps.tags = action.tags
      }
      if (typeof action.collapsed !== "undefined") {
        newProps.collapsed = action.collapsed
      }
      if (typeof action.watch !== "undefined") {
        newProps.watch = action.watch || undefined
      }
      if (typeof action.watchSelector !== "undefined") {
        newProps.watchSelector = action.watchSelector || undefined
      }
      if (typeof action.watchDomainOff !== "undefined") {
        newProps.watchDomainOff = action.watchDomainOff || undefined
      }
      return {
        ...state,
        folders: updateFolderItem(
          state.folders,
          action.folderId,
          action.itemId,
          newProps
        )
      }
    }

    case Action.DeleteFolderItem: {
      const folder = findFolderByItemId(state, action.itemId)
      if (folder) {
        return {
          ...state,
          folders: updateFolder(state.folders, folder.id, (folder) => {
            return {
              ...folder,
              items: folder.items.filter((i) => i.id !== action.itemId)
            }
          })
        }
      } else {
        return state
      }
    }

    case Action.AddBookmarkToFolder: {
      return {
        ...state,
        folders: updateFolder(state.folders, action.folderId, (folder) => {
          if (action.itemIdInsertAfter === undefined) {
            return { //push last
              ...folder,
              items: [...folder.items, action.item]
            }
          } else {
            const targetIndex = folder.items.findIndex(
              (item) => item.id === action.itemIdInsertAfter
            )
            return {
              ...folder,
              items: [
                ...folder.items.slice(0, targetIndex),
                action.item,
                ...folder.items.slice(targetIndex)
              ]
            }
          }
        })
      }
    }

    case Action.CreateSpace: {
      return {
        ...state,
        spaces: [...state.spaces, { id: action.spaceId, title: action.title }],
        currentSpaceId: action.spaceId,
        tagFilter: undefined
      }
    }

    case Action.RenameSpace: {
      return {
        ...state,
        spaces: state.spaces.map(s => s.id === action.spaceId ? { ...s, title: action.title } : s)
      }
    }

    case Action.DeleteSpace: {
      if (state.spaces.length <= 1) {
        return state // always keep at least one space
      }
      const index = state.spaces.findIndex(s => s.id === action.spaceId)
      const spaces = state.spaces.filter(s => s.id !== action.spaceId)
      let currentSpaceId = state.currentSpaceId
      if (currentSpaceId === action.spaceId) {
        currentSpaceId = spaces[Math.max(0, index - 1)].id
      }
      return {
        ...state,
        spaces,
        currentSpaceId,
        folders: state.folders.filter(f => f.spaceId !== action.spaceId),
        notes: state.notes.filter(n => n.spaceId !== action.spaceId)
      }
    }

    case Action.DuplicateSpace: {
      const space = state.spaces.find(s => s.id === action.spaceId)
      if (!space) {
        return state
      }
      const index = state.spaces.indexOf(space)
      const spaces = [...state.spaces]
      spaces.splice(index + 1, 0, { id: action.newSpaceId, title: `${space.title} (copy)` })
      const copiedFolders = state.folders
        .filter(f => f.spaceId === action.spaceId)
        .map(f => ({ ...cloneFolder(f), spaceId: action.newSpaceId }))
      const copiedNotes = state.notes
        .filter(n => n.spaceId === action.spaceId)
        .map(n => ({ ...n, id: genUniqId(), spaceId: action.newSpaceId }))
      return {
        ...state,
        spaces,
        currentSpaceId: action.newSpaceId,
        folders: [...state.folders, ...copiedFolders],
        notes: [...state.notes, ...copiedNotes]
      }
    }

    case Action.MoveSpace: {
      const index = state.spaces.findIndex(s => s.id === action.spaceId)
      const newIndex = index + action.direction
      if (index < 0 || newIndex < 0 || newIndex >= state.spaces.length) {
        return state
      }
      const spaces = [...state.spaces]
      const [space] = spaces.splice(index, 1)
      spaces.splice(newIndex, 0, space)
      return { ...state, spaces }
    }

    case Action.SelectSpace: {
      if (!state.spaces.some(s => s.id === action.spaceId)) {
        return state
      }
      return { ...state, currentSpaceId: action.spaceId, tagFilter: undefined, itemInEdit: undefined }
    }

    case Action.MoveFolderToSpace: {
      const folder = state.folders.find(f => f.id === action.folderId)
      if (!folder) {
        return state
      }
      // move folder to the end of the list so it appears last in the target space
      return {
        ...state,
        ...normalizeGrid(
          [...state.folders.filter(f => f.id !== action.folderId), { ...folder, spaceId: action.spaceId, grid: undefined }],
          state.spaces,
          folder.spaceId ?? state.currentSpaceId
        )
      }
    }

    case Action.ToggleFolderCollapsed: {
      return {
        ...state,
        folders: updateFolder(state.folders, action.folderId, (f) => ({ ...f, collapsed: !f.collapsed }))
      }
    }

    case Action.SetAllFoldersCollapsed: {
      return {
        ...state,
        folders: state.folders.map(f => f.spaceId === state.currentSpaceId ? { ...f, collapsed: action.collapsed } : f)
      }
    }

    case Action.DuplicateFolder: {
      const index = state.folders.findIndex(f => f.id === action.folderId)
      if (index === -1) {
        return state
      }
      const original = state.folders[index]
      const folders = [...state.folders]
      folders.splice(index + 1, 0, { ...cloneFolder(original), title: `${original.title} (copy)` })
      return { ...state, folders }
    }

    case Action.DeleteFolderItems: {
      const ids = new Set(action.itemIds)
      return {
        ...state,
        folders: state.folders.map(f => f.items.some(i => ids.has(i.id))
          ? { ...f, items: f.items.filter(i => !ids.has(i.id)) }
          : f)
      }
    }

    case Action.RenameTag: {
      const newTag = normalizeTag(action.newTag)
      if (!newTag) {
        return state
      }
      return {
        ...state,
        tagFilter: state.tagFilter === action.oldTag ? newTag : state.tagFilter,
        folders: mapAllItems(state.folders, item => item.tags?.includes(action.oldTag)
          ? { ...item, tags: uniq(item.tags.map(t => t === action.oldTag ? newTag : t)) }
          : item)
      }
    }

    case Action.DeleteTag: {
      return {
        ...state,
        tagFilter: state.tagFilter === action.tag ? undefined : state.tagFilter,
        folders: mapAllItems(state.folders, item => item.tags?.includes(action.tag)
          ? { ...item, tags: item.tags.filter(t => t !== action.tag) }
          : item)
      }
    }

    case Action.CreateNote: {
      return { ...state, notes: [...state.notes, action.note] }
    }

    case Action.UpdateNote: {
      return {
        ...state,
        notes: state.notes.map(n => n.id === action.noteId ? { ...n, ...action.props } : n)
      }
    }

    case Action.DeleteNote: {
      return { ...state, notes: state.notes.filter(n => n.id !== action.noteId) }
    }

    case Action.ImportBackup: {
      const spaces = action.spaces && action.spaces.length > 0 ? action.spaces : state.spaces
      return {
        ...state,
        spaces,
        currentSpaceId: spaces.some(s => s.id === state.currentSpaceId) ? state.currentSpaceId : spaces[0].id,
        folders: assignFoldersToSpaces(action.folders, spaces),
        notes: action.notes ?? state.notes,
        watchDomains: action.watchDomains ?? state.watchDomains,
        tagFilter: undefined
      }
    }

    case Action.DeleteAllData: {
      const space = { id: genUniqId(), title: "My space" }
      return {
        ...state,
        spaces: [space],
        currentSpaceId: space.id,
        folders: [],
        notes: [],
        favorites: [],
        watchDomains: [],
        tagFilter: undefined
      }
    }

    case Action.MoveItems: {
      // a group (section) is always moved together with its bookmarks
      const ids = new Set<number>()
      state.folders.forEach(f => f.items.forEach((item, index) => {
        if (action.itemIds.includes(item.id)) {
          ids.add(item.id)
          if (item.isSection) {
            for (let i = index + 1; i < f.items.length && !f.items[i].isSection; i++) {
              ids.add(f.items[i].id)
            }
          }
        }
      }))
      const moving: IFolderItem[] = []
      state.folders.forEach(f => f.items.forEach(item => ids.has(item.id) && moving.push(item)))
      if (moving.length === 0 || !state.folders.some(f => f.id === action.folderId)) {
        return state
      }
      // the anchor must not be one of the moved items
      let anchorId = action.insertBeforeItemId
      const target = state.folders.find(f => f.id === action.folderId)!
      if (anchorId !== undefined && ids.has(anchorId)) {
        const start = target.items.findIndex(i => i.id === anchorId)
        anchorId = target.items.slice(start).find(i => !ids.has(i.id))?.id
      }
      const folders = state.folders.map(f => f.items.some(i => ids.has(i.id)) ? { ...f, items: f.items.filter(i => !ids.has(i.id)) } : f)
      return {
        ...state,
        selectedItemIds: [],
        folders: folders.map(f => f.id === action.folderId ? insertItemsIntoFolder(f, moving, anchorId) : f)
      }
    }

    case Action.AddItemsToFolder: {
      return {
        ...state,
        folders: state.folders.map(f => f.id === action.folderId ? insertItemsIntoFolder(f, action.items, action.insertBeforeItemId) : f)
      }
    }

    case Action.GroupItems: {
      // selected bookmarks of one folder become a new group at the end of the folder
      const folder = state.folders.find(f => f.items.some(i => action.itemIds.includes(i.id)))
      if (!folder) {
        return state
      }
      const grouped = folder.items.filter(i => action.itemIds.includes(i.id) && !i.isSection)
      const section: IFolderItem = { id: action.sectionId, favIconUrl: "", title: action.title, url: "", isSection: true }
      return {
        ...state,
        selectedItemIds: [],
        folders: updateFolder(state.folders, folder.id, f => ({
          ...f,
          items: [...f.items.filter(i => !grouped.includes(i)), section, ...grouped]
        }))
      }
    }

    case Action.UngroupSection: {
      // bookmarks of the group stay in the folder, before the first group, so they don't join another group
      const folder = state.folders.find(f => f.items.some(i => i.id === action.sectionId))
      if (!folder) {
        return state
      }
      const index = folder.items.findIndex(i => i.id === action.sectionId)
      const groupItems: IFolderItem[] = []
      for (let i = index + 1; i < folder.items.length && !folder.items[i].isSection; i++) {
        groupItems.push(folder.items[i])
      }
      const rest = folder.items.filter(i => i.id !== action.sectionId && !groupItems.includes(i))
      const firstSection = rest.findIndex(i => i.isSection)
      const items = firstSection === -1 ? [...rest, ...groupItems] : [...rest.slice(0, firstSection), ...groupItems, ...rest.slice(firstSection)]
      return { ...state, folders: updateFolder(state.folders, folder.id, { items }) }
    }

    case Action.EnsureGrid: {
      // folders without a Grid position (new, imported or from older versions) are placed automatically
      const inSpace = state.folders.filter(f => f.spaceId === action.spaceId)
      if (!inSpace.some(f => !f.grid)) {
        return state
      }
      const positioned = inSpace.filter(f => f.grid)
      const heights = new Map<string, number>()
      positioned.forEach(f => {
        const key = `${f.grid!.row}:${f.grid!.col}`
        heights.set(key, (heights.get(key) ?? 0) + estimateFolderHeight(f))
      })
      let lastRow = positioned.length > 0 ? Math.max(...positioned.map(f => f.grid!.row)) : 0
      const capacity = Math.max(1, action.capacity)
      const assigned = new Map<number, IGridPosition>()
      inSpace.filter(f => !f.grid).forEach(f => {
        const columns: number[] = []
        heights.forEach((_h, key) => {
          const [r, c] = key.split(":").map(Number)
          if (r === lastRow) {
            columns.push(c)
          }
        })
        let col: number
        if (columns.length < capacity) {
          col = columns.length === 0 ? 0 : Math.max(...columns) + 1
        } else {
          col = columns.reduce((best, c) => heights.get(`${lastRow}:${c}`)! < heights.get(`${lastRow}:${best}`)! ? c : best, columns[0])
        }
        const key = `${lastRow}:${col}`
        heights.set(key, (heights.get(key) ?? 0) + estimateFolderHeight(f))
        assigned.set(f.id, { row: lastRow, col })
      })
      return {
        ...state,
        folders: state.folders.map(f => assigned.has(f.id) ? { ...f, grid: assigned.get(f.id) } : f)
      }
    }

    case Action.MoveFolderInGrid: {
      const folder = state.folders.find(f => f.id === action.folderId)
      if (!folder || folder.spaceId === undefined) {
        return state
      }
      if (action.target.kind === "space") {
        return action.target.spaceId === folder.spaceId
          ? state
          : stateReducer0(state, { type: Action.MoveFolderToSpace, folderId: folder.id, spaceId: action.target.spaceId })
      }
      const spaceId = folder.spaceId
      const target = action.target
      let folders = state.folders.filter(f => f.id !== folder.id)
      let spaces = state.spaces
      let moved: IFolder
      if (target.kind === "beside-section" || target.kind === "below-section" || target.kind === "under-section") {
        const space = state.spaces.find(s => s.id === spaceId)
        const hasFolders = (row: number) => folders.some(f => f.spaceId === spaceId && f.grid?.row === row)
        const isAttached = (row: number, list: number[] | undefined) => !space?.sections?.[row] && !!list?.includes(row) && hasFolders(row)
        const isUnderRow = (row: number) => isAttached(row, space?.underRows)
        const isBesideRow = (row: number) => isAttached(row, space?.besideRows)
        let next = target.row + 1
        let flag: "beside" | "under" | undefined
        if (target.kind === "under-section") {
          flag = "under"
          if (isUnderRow(next)) {
            // on top of the folders under the section already
            const first = folders.find(f => f.spaceId === spaceId && f.grid?.row === next && f.grid.col === 0)
            return stateReducer0(state, { type: Action.MoveFolderInGrid, folderId: folder.id,
              target: first ? { kind: "before-folder", folderId: first.id } : { kind: "column-end", row: next, col: 0 } })
          }
        } else if (target.kind === "beside-section") {
          flag = "beside"
          if (isUnderRow(next)) {
            next++ // (the folders next to a section come after the ones under it)
          }
          if (isBesideRow(next)) {
            // there are folders next to the section already: a new column after them
            const cols = folders.filter(f => f.spaceId === spaceId && f.grid?.row === next).map(f => f.grid!.col)
            return stateReducer0(state, { type: Action.MoveFolderInGrid, folderId: folder.id, target: { kind: "column-end", row: next, col: Math.max(...cols) + 1 } })
          }
        } else {
          // under the line of the section: after the folders under it and next to it
          while (isUnderRow(next) || isBesideRow(next)) {
            next++
          }
          if (!space?.sections?.[next] && hasFolders(next)) {
            // there is a row of folders there already: its first column
            return stateReducer0(state, { type: Action.MoveFolderInGrid, folderId: folder.id, target: { kind: "new-column", row: next, col: 0 } })
          }
        }
        // a new row of folders right after the section: under it, next to it, or on a line of its own
        const shift = (r: number) => r >= next ? r + 1 : r
        folders = folders.map(f => f.spaceId === spaceId && f.grid && f.grid.row >= next ? { ...f, grid: { row: f.grid.row + 1, col: f.grid.col } } : f)
        spaces = state.spaces.map(s => {
          if (s.id !== spaceId) {
            return s
          }
          const columnSpans: { [key: string]: number } = {}
          Object.keys(s.columnSpans ?? {}).forEach(key => {
            const [r, c] = key.split(":").map(Number)
            columnSpans[`${shift(r)}:${c}`] = s.columnSpans![key]
          })
          const sections = padSections(s.sections, next)
          sections.splice(next, 0, null)
          const besideRows = (s.besideRows ?? []).map(shift)
          const underRows = (s.underRows ?? []).map(shift)
          return {
            ...s, columnSpans, sections,
            besideRows: flag === "beside" ? [...besideRows, next] : besideRows,
            underRows: flag === "under" ? [...underRows, next] : underRows
          }
        })
        moved = { ...folder, grid: { row: next, col: 0 } }
        folders = [...folders, moved]
      } else if (target.kind === "before-folder") {
        const anchor = folders.find(f => f.id === target.folderId)
        if (!anchor) {
          return state
        }
        moved = { ...folder, grid: anchor.grid }
        const index = folders.indexOf(anchor)
        folders = [...folders.slice(0, index), moved, ...folders.slice(index)]
      } else if (target.kind === "column-end") {
        moved = { ...folder, grid: { row: target.row, col: target.col } }
        folders = [...folders, moved]
      } else if (target.kind === "new-column") {
        // shift the columns of the row to make room (and their widths)
        folders = folders.map(f => f.spaceId === spaceId && f.grid && f.grid.row === target.row && f.grid.col >= target.col
          ? { ...f, grid: { row: f.grid.row, col: f.grid.col + 1 } } : f)
        spaces = state.spaces.map(s => {
          if (s.id !== spaceId || !s.columnSpans) {
            return s
          }
          const columnSpans: { [key: string]: number } = {}
          Object.keys(s.columnSpans).forEach(key => {
            const [r, c] = key.split(":").map(Number)
            columnSpans[r === target.row && c >= target.col ? `${r}:${c + 1}` : key] = s.columnSpans![key]
          })
          return { ...s, columnSpans }
        })
        moved = { ...folder, grid: { row: target.row, col: target.col } }
        folders = [...folders, moved]
      } else {
        // a new row after the last one (with sections: outside of sections)
        const rows = folders.filter(f => f.spaceId === spaceId && f.grid).map(f => f.grid!.row)
        const sectionsCount = state.spaces.find(s => s.id === spaceId)?.sections?.length ?? 0
        moved = { ...folder, grid: { row: Math.max(rows.length > 0 ? Math.max(...rows) + 1 : 0, sectionsCount), col: 0 } }
        folders = [...folders, moved]
      }
      return { ...state, ...normalizeGrid(folders, spaces, spaceId) }
    }

    case Action.MoveFolderToSection: {
      // like a new folder of the section: its first empty column (a section with a width has empty columns until
      // it's filled), otherwise the end of its shortest column
      const folder = state.folders.find(f => f.id === action.folderId)
      if (!folder || folder.spaceId === undefined || (action.row !== undefined && folder.grid?.row === action.row)) {
        return state
      }
      if (action.row === undefined) {
        return stateReducer0(state, { type: Action.MoveFolderInGrid, folderId: folder.id, target: { kind: "new-row" } })
      }
      const spaceId = folder.spaceId
      const others = state.folders.filter(f => f.id !== folder.id)
      const sectionColumns = state.spaces.find(s => s.id === spaceId)?.sections?.[action.row]?.columns
      const usedCols = others.filter(f => f.spaceId === spaceId && f.grid?.row === action.row).map(f => f.grid!.col)
      const colsCount = usedCols.length > 0 ? Math.max(...usedCols) + 1 : 0
      const col = colsCount === 0 || (sectionColumns !== undefined && colsCount < sectionColumns)
        ? colsCount
        : getShortestColumn(others, spaceId, action.row)
      return stateReducer0(state, { type: Action.MoveFolderInGrid, folderId: folder.id, target: { kind: "column-end", row: action.row, col } })
    }

    case Action.AddSection: {
      const space = state.spaces.find(s => s.id === action.spaceId)
      if (!space) {
        return state
      }
      // the new section goes after all rows; the rows of folders outside of sections stay as they are
      const rows = state.folders.filter(f => f.spaceId === space.id && f.grid).map(f => f.grid!.row)
      const rowsCount = Math.max(rows.length > 0 ? Math.max(...rows) + 1 : 0, space.sections?.length ?? 0)
      const sections = padSections(space.sections, rowsCount)
      const color = SECTION_COLORS[sections.filter(Boolean).length % SECTION_COLORS.length]
      const newSection: ISection = { id: action.sectionId, title: "New section", color, columns: DEFAULT_SECTION_COLUMNS }
      return {
        ...state,
        spaces: state.spaces.map(s => s.id === space.id ? { ...s, sections: [...sections, newSection] } : s)
      }
    }

    case Action.UpdateSection: {
      return {
        ...state,
        spaces: state.spaces.map(s => s.id === action.spaceId && s.sections
          ? { ...s, sections: s.sections.map((section, i) => i === action.row && section ? { ...section, ...action.changes } : section) }
          : s)
      }
    }

    case Action.DeleteSection: {
      // the folders of a deleted section stay where they are, as a row of folders outside of sections
      const space = state.spaces.find(s => s.id === action.spaceId)
      if (!space?.sections?.[action.row]) {
        return state
      }
      const sections = space.sections.map((section, i) => i === action.row ? null : section)
      const spaces = state.spaces.map(s => s.id === space.id ? { ...s, sections } : s)
      return { ...state, ...normalizeGrid(state.folders, spaces, space.id) }
    }

    case Action.MoveSection: {
      const space = state.spaces.find(s => s.id === action.spaceId)
      const from = action.row
      const to = action.toRow
      if (!space?.sections) {
        return state
      }
      const rows = state.folders.filter(f => f.spaceId === space.id && f.grid).map(f => f.grid!.row)
      const padded = padSections(space.sections, rows.length > 0 ? Math.max(...rows) + 1 : 0)
      if (from === to || from < 0 || to < 0 || from >= padded.length || to >= padded.length) {
        return state
      }
      // the new row of every row: the moved one goes to "to", the ones in between shift by one
      const remap = (r: number) => r === from ? to
        : from < to && r > from && r <= to ? r - 1
          : from > to && r >= to && r < from ? r + 1
            : r
      const sections = [...padded]
      const [moved] = sections.splice(from, 1)
      sections.splice(to, 0, moved)
      const columnSpans: { [key: string]: number } = {}
      Object.keys(space.columnSpans ?? {}).forEach(key => {
        const [r, c] = key.split(":").map(Number)
        columnSpans[`${remap(r)}:${c}`] = space.columnSpans![key]
      })
      const besideRows = space.besideRows?.map(remap)
      const underRows = space.underRows?.map(remap)
      return {
        ...state,
        folders: state.folders.map(f => f.spaceId === space.id && f.grid ? { ...f, grid: { row: remap(f.grid.row), col: f.grid.col } } : f),
        spaces: state.spaces.map(s => s.id === space.id ? { ...s, sections, columnSpans, besideRows, underRows } : s)
      }
    }

    case Action.SetColumnSpan: {
      const span = Math.min(MAX_COLUMN_SPAN, Math.max(MIN_COLUMN_SPAN, Math.round(action.span)))
      return {
        ...state,
        spaces: state.spaces.map(s => s.id === action.spaceId
          ? { ...s, columnSpans: { ...(s.columnSpans ?? {}), [`${action.row}:${action.col}`]: span } }
          : s)
      }
    }

    default:
      throw new Error("Unknown action")
  }
}

function updateFolder(
  folders: IFolder[],
  folderId: number,
  newFolder: Partial<IFolder> | ((folder: IFolder) => IFolder)
): IFolder[] {
  return folders.map((f) => {
    if (f.id === folderId) {
      if (typeof newFolder === "function") {
        return newFolder(f)
      } else {
        return { ...f, ...newFolder }
      }
    } else {
      return f
    }
  })
}

function updateFolderItem(
  folders: IFolder[],
  folderId: number,
  itemId: number,
  newItemProps: Partial<IFolderItem>
): IFolder[] {
  return updateFolder(folders, folderId, (folder) => {
    const items = folder.items.map((item) => {
      if (item.id === itemId) {
        return { ...item, ...newItemProps }
      } else {
        return item
      }
    })

    return { ...folder, items }
  })
}

// rough height of a folder, used to balance columns of the Grid
export function estimateFolderHeight(folder: IFolder): number {
  if (folder.collapsed) {
    return 90
  }
  return 76 + folder.items.filter(i => !i.archived).length * 30
}

// Removes empty rows and columns of the Grid of a space, so rows and columns are numbered 0, 1, 2…
// Rows of sections are kept even when they are empty (a section is removed only by deleting it); empty rows outside of
// sections are removed.
function normalizeGrid(folders: IFolder[], spaces: ISpace[], spaceId: number): { folders: IFolder[], spaces: ISpace[] } {
  const space = spaces.find(s => s.id === spaceId)
  const sections = space?.sections
  const inSpace = folders.filter(f => f.spaceId === spaceId && f.grid)
  const usedRows = new Set(inSpace.map(f => f.grid!.row))
  sections?.forEach((section, i) => section && usedRows.add(i))
  const rows = Array.from(usedRows).sort((a, b) => a - b)
  const mapping = new Map<string, string>() // "row:col" -> new "row:col"
  rows.forEach((row, newRow) => {
    const cols = Array.from(new Set(inSpace.filter(f => f.grid!.row === row).map(f => f.grid!.col))).sort((a, b) => a - b)
    cols.forEach((col, newCol) => mapping.set(`${row}:${col}`, `${newRow}:${newCol}`))
  })
  const newFolders = folders.map(f => {
    if (f.spaceId !== spaceId || !f.grid) {
      return f
    }
    const [row, col] = mapping.get(`${f.grid.row}:${f.grid.col}`)!.split(":").map(Number)
    return row === f.grid.row && col === f.grid.col ? f : { ...f, grid: { row, col } }
  })
  const newSpaces = spaces.map(s => {
    if (s.id !== spaceId) {
      return s
    }
    let changed: ISpace = s
    if (s.columnSpans) {
      const columnSpans: { [key: string]: number } = {}
      Object.keys(s.columnSpans).forEach(key => {
        if (mapping.has(key)) {
          columnSpans[mapping.get(key)!] = s.columnSpans![key]
        }
      })
      changed = { ...changed, columnSpans }
    }
    if (sections) {
      // rows of folders without a section (e.g. dropped into "new row") are not in a section
      const newSections = rows.map(row => sections[row] ?? null)
      changed = { ...changed, sections: newSections.some(Boolean) ? newSections : undefined }
    }
    // rows of folders next to or under a section (removed rows are not anymore)
    const attached = (list: number[] | undefined) => {
      const result = rows.map((row, newRow) => list?.includes(row) && !sections?.[row] ? newRow : -1).filter(r => r !== -1)
      return result.length > 0 && changed.sections ? result : undefined
    }
    if (s.besideRows) {
      changed = { ...changed, besideRows: attached(s.besideRows) }
    }
    if (s.underRows) {
      changed = { ...changed, underRows: attached(s.underRows) }
    }
    return changed
  })
  return { folders: newFolders, spaces: newSpaces }
}

// one entry per row: rows after the end of the list are not in a section
function padSections(sections: (ISection | null)[] | undefined, count: number): (ISection | null)[] {
  const list = [...(sections ?? [])]
  while (list.length < count) {
    list.push(null)
  }
  return list
}

// column of the row with the least content (0 for an empty row): where a new folder is added
function getShortestColumn(folders: IFolder[], spaceId: number, row: number): number {
  const heights = new Map<number, number>()
  folders.filter(f => f.spaceId === spaceId && f.grid?.row === row).forEach(f => {
    heights.set(f.grid!.col, (heights.get(f.grid!.col) ?? 0) + estimateFolderHeight(f))
  })
  let best = 0
  let bestHeight = Infinity
  heights.forEach((h, col) => {
    if (h < bestHeight) {
      bestHeight = h
      best = col
    }
  })
  return best
}

// width of a new section in folder columns
export const DEFAULT_SECTION_COLUMNS = 2
export const MAX_SECTION_COLUMNS = 6

// background colors of sections (shown with transparency, so they work in light and dark themes)
export const SECTION_COLORS = [
  "#a9d4f8", // blue
  "#9be6a4", // green
  "#cfb2f7", // purple
  "#fde57a", // yellow
  "#fbb453", // orange
  "#f5737f", // red
  "#7fe3d4" // teal
]

// Inserts items before the given item (or at the end). Groups are never inserted into the middle of
// another group: in that case they go after that group.
function insertItemsIntoFolder(folder: IFolder, items: IFolderItem[], insertBeforeItemId?: number): IFolder {
  let index = insertBeforeItemId === undefined ? -1 : folder.items.findIndex(i => i.id === insertBeforeItemId)
  if (index === -1) {
    index = folder.items.length
  }
  const insertsGroup = items.some(i => i.isSection)
  const insideGroup = folder.items.slice(0, index).some(i => i.isSection) && index < folder.items.length && !folder.items[index].isSection
  if (insertsGroup && insideGroup) {
    const next = folder.items.findIndex((i, n) => n > index && i.isSection)
    index = next === -1 ? folder.items.length : next
  }
  return { ...folder, items: [...folder.items.slice(0, index), ...items, ...folder.items.slice(index)] }
}

function mapAllItems(folders: IFolder[], fn: (item: IFolderItem) => IFolderItem): IFolder[] {
  return folders.map(f => {
    let changed = false
    const items = f.items.map(i => {
      const res = fn(i)
      if (res !== i) {
        changed = true
      }
      return res
    })
    return changed ? { ...f, items } : f
  })
}

function cloneFolder(folder: IFolder): IFolder {
  return {
    ...folder,
    id: genUniqId(),
    items: folder.items.map(i => ({ ...i, id: genUniqId() }))
  }
}

function uniq<T>(arr: T[]): T[] {
  return Array.from(new Set(arr))
}

// folders without (valid) space are placed into the first space
function assignFoldersToSpaces(folders: IFolder[], spaces: ISpace[]): IFolder[] {
  if (spaces.length === 0) {
    return folders
  }
  const spaceIds = new Set(spaces.map(s => s.id))
  return folders.map(f => f.spaceId !== undefined && spaceIds.has(f.spaceId) ? f : { ...f, spaceId: spaces[0].id })
}

export function normalizeTag(tag: string): string {
  return tag.trim().replace(/^#+/, "").replace(/\s+/g, "-").toLowerCase()
}

// UTILS

export function getSpaceFolders(state: Pick<IAppState, "folders" | "currentSpaceId">): IFolder[] {
  return state.folders.filter(f => f.spaceId === state.currentSpaceId)
}

export function getCurrentSpace(state: IAppState): ISpace | undefined {
  return state.spaces.find(s => s.id === state.currentSpaceId)
}

export function getAllTags(folders: IFolder[]): { tag: string, count: number }[] {
  const counts = new Map<string, number>()
  folders.forEach(f => f.items.forEach(i => i.tags?.forEach(t => counts.set(t, (counts.get(t) ?? 0) + 1))))
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => a.tag.localeCompare(b.tag))
}

// Make sure the state has at least one space and every folder belongs to an existing space.
// Used for migrating data from versions without spaces.
export function migrateSpaces(state: { folders: IFolder[], spaces: ISpace[], currentSpaceId: number, notes: IStickyNote[] }): void {
  if (!Array.isArray(state.spaces) || state.spaces.length === 0) {
    state.spaces = [{ id: genUniqId(), title: "My space" }]
  }
  if (!Array.isArray(state.folders)) {
    state.folders = []
  }
  if (!Array.isArray(state.notes)) {
    state.notes = []
  }
  state.folders = assignFoldersToSpaces(state.folders, state.spaces)
  // Archive was removed: archived folders and bookmarks of older versions become visible again
  if (state.folders.some(f => f.archived || f.items.some(i => i.archived))) {
    state.folders = state.folders.map(f => {
      const { archived, ...folder } = f
      return { ...folder, items: f.items.map(i => {
        const { archived: itemArchived, ...item } = i
        return item
      }) }
    })
  }
  if (!state.spaces.some(s => s.id === state.currentSpaceId)) {
    state.currentSpaceId = state.spaces[0].id
  }
}

// Bookmarks of a folder that match the search and the tag filter.
// When the folder name matches the search, all its bookmarks are shown.
export function getMatchingItems(folder: IFolder, appState: Pick<IAppState, "search" | "searchShowAll" | "tagFilter">): IFolderItem[] {
  const search = appState.searchShowAll ? "" : appState.search.trim().toLowerCase()
  let items = folder.items
  if (search !== "" && !folder.title.toLowerCase().includes(search)) {
    // matching bookmarks, and whole groups whose name matches
    const matching = new Set(filterItemsBySearch(items, search).map(i => i.id))
    let groupMatches = false
    items = items.filter(i => {
      if (i.isSection) {
        groupMatches = matching.has(i.id)
        return groupMatches
      }
      return groupMatches || matching.has(i.id)
    })
  }
  if (appState.tagFilter) {
    items = items.filter(i => i.tags?.includes(appState.tagFilter!))
  }
  return items
}

// whether the folder is shown while searching or filtering by tag
export function folderMatchesFilter(folder: IFolder, appState: IAppState): boolean {
  return !isFilteringActive(appState) || getMatchingItems(folder, appState).some(i => !i.isSection)
}

export function isFilteringActive(appState: IAppState): boolean {
  return (appState.search !== "" && !appState.searchShowAll) || appState.tagFilter !== undefined
}

export function getFolderById(state: IAppState, folderId: number): IFolder | undefined {
  return state.folders.find(f => f.id === folderId)
}


export function executeCustomAction(actionUrl: string, dispatch: ActionDispatcher): void {
  const cAction: string = actionUrl.split("//")[1] || ""
  if (cAction === "import-bookmarks") {
    // open bookmarks importing
    dispatch({ type: Action.UpdateAppState, newState: { page: "import" } })
  }
}
// the Open tabs panel of the dashboard is hidden: closed by the user, or replaced by the browser's side panel
export function isLocalPanelHidden(appState: IAppState): boolean {
  // the inline Tabme (Alt+I on a web page) has no Open tabs panel, like the store version
  return isInlineApp || appState.sidebarCollapsed || appState.nativePanelOpen || appState.panelHiddenByNative
}
