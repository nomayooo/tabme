import React, { useContext, useEffect, useState } from "react"
import { Action, DispatchContext, IAppState } from "../state"
import { createFolder, showMessage } from "../helpers/actions"
import { SidebarHistory } from "./SidebarHistory"
import { SidebarOpenTabs } from "./SidebarOpenTabs"
import Tab = chrome.tabs.Tab
import { isTabmeTab } from "../helpers/isTabmeTab"
import { convertTabToItem, createNewSection, getCurrentData } from "../helpers/utils"
import { IFolderItem } from "../helpers/types"
import { IconBroom, IconChevronLeft, IconChevronRight, IconSearch, IconShelve } from "./Icons"

function getGroupId(tab: Tab): number {
  const groupId = (tab as any).groupId
  return typeof groupId === "number" ? groupId : -1
}

function getTabGroupTitles(callback: (titles: { [groupId: number]: string }) => void) {
  const chromeAny: any = chrome
  if (!chromeAny.tabGroups) {
    callback({})
    return
  }
  chromeAny.tabGroups.query({}, (groups: { id: number, title?: string }[]) => {
    const res: { [groupId: number]: string } = {}
    ;(groups || []).forEach(g => res[g.id] = g.title || "")
    callback(res)
  })
}

export function Sidebar(props: {
  appState: IAppState;
}) {

  const { dispatch } = useContext(DispatchContext)
  // the sidebar also stays open while searching, because the search field is in it
  const keepSidebarOpened = !props.appState.sidebarCollapsed || props.appState.sidebarHovered || props.appState.search !== ""
  const sidebarClassName = keepSidebarOpened ? "" : "collapsed"

  const onSidebarMouseEnter = () => {
    if (!props.appState.sidebarCollapsed) {
      return
    }

    dispatch({
      type: Action.UpdateAppState,
      newState: { sidebarHovered: true }
    })
  }

  const onSidebarMouseLeave = (e: any) => {
    if (!props.appState.sidebarCollapsed) {
      return
    }

    if (e.relatedTarget.id !== "toggle-sidebar-btn") {
      dispatch({
        type: Action.UpdateAppState,
        newState: { sidebarHovered: false }
      })
    }
  }

  function onToggleSidebar() {
    dispatch({
      type: Action.UpdateAppState, newState: {
        sidebarCollapsed: !props.appState.sidebarCollapsed,
        sidebarHovered: false
      }
    })
  }

  return (
    <div className={"app-sidebar " + sidebarClassName} onMouseEnter={onSidebarMouseEnter} onMouseLeave={onSidebarMouseLeave}>
      <div className="sidebar-search">
        <SearchBox search={props.appState.search}/>
        <button id="toggle-sidebar-btn"
                className={"btn__icon btn__collapse-sidebar"}
                onClick={onToggleSidebar}
                title={props.appState.sidebarCollapsed ? "Keep the sidebar open" : "Hide the sidebar"}>
          {props.appState.sidebarCollapsed ? <IconChevronRight size={22}/> : <IconChevronLeft size={22}/>}
        </button>
      </div>
      <h1>
        <span className="sidebar-title">Open tabs</span>
        <ShelveButton tabs={props.appState.tabs}/>
        <CleanupButton tabs={props.appState.tabs}/>
      </h1>
      <SidebarOpenTabs
        appState={props.appState}
        search={props.appState.search}
      />
      <SidebarHistory appState={props.appState}/>
    </div>
  )
}

const ShelveButton = (props: { tabs: Tab[] }) => {
  const { dispatch } = useContext(DispatchContext)

  const onClick = () => {
    chrome.tabs.query({ currentWindow: true }, (tabs) => {
      const tabsToShelve: Tab[] = []
      tabs.forEach(t => {
        if (t.id) {
          if (!isTabmeTab(t)) {
            tabsToShelve.push(t)
          }
          if (!t.active) {
            chrome.tabs.remove(t.id)
          }
        }
      })

      const folderTitle = `Shelved on ${getCurrentData()}`
      getTabGroupTitles((groupTitles) => {
        const folderId = createFolder(dispatch, folderTitle, "All Tabs has been shelved")
        // tabs from Chrome tab groups are saved as groups (sections) of the folder
        const ungrouped = tabsToShelve.filter(t => getGroupId(t) === -1)
        const groupIds = Array.from(new Set(tabsToShelve.map(getGroupId).filter(id => id !== -1)))
        const items: IFolderItem[] = ungrouped.map(convertTabToItem)
        groupIds.forEach(groupId => {
          items.push(createNewSection(groupTitles[groupId] || "Tab group"))
          items.push(...tabsToShelve.filter(t => getGroupId(t) === groupId).map(convertTabToItem))
        })
        items.forEach(item => {
          dispatch({
            type: Action.AddBookmarkToFolder,
            folderId,
            itemIdInsertAfter: undefined,
            item
          })
        })
      })
    })
  }

  return <button className="btn__icon btn__shelve-tabs"
                 disabled={props.tabs.length === 1}
                 title="Shelve all tabs: save them into a new folder and close them"
                 onClick={onClick}>
    <IconShelve/>
  </button>
}

const CleanupButton = React.memo((props: { tabs: Tab[] }) => {
  const [duplicateTabsCount, setDuplicateTabsCount] = useState(0)
  const { dispatch } = useContext(DispatchContext)

  function onCleanupTabs() {
    getDuplicatedTabs((duplicatedTabs) => {
      duplicatedTabs.forEach((t => {
        if (t.id) {
          chrome.tabs.remove(t.id)
        }
      }))
      const message = duplicatedTabs.length > 0 ? `${duplicatedTabs.length} duplicate tabs was closed` : "There are no duplicate tabs"
      showMessage(message, dispatch)
    })
  }

  useEffect(() => {
    getDuplicatedTabs((dt => {
      setDuplicateTabsCount(dt.length)
    }))
  }, [props.tabs])

  return <button className="btn__icon btn__cleanup"
                 title={duplicateTabsCount > 0 ? `Close ${duplicateTabsCount} duplicate tab(s)` : "No duplicate tabs"}
                 disabled={duplicateTabsCount === 0}
                 onClick={onCleanupTabs}>
    <IconBroom/>
    {duplicateTabsCount > 0 ? <span className="btn__badge">{duplicateTabsCount}</span> : null}
  </button>
})

function getDuplicatedTabs(cb: (value: Tab[]) => void): void {
  const tabsByUrl = new Map<string, Tab[]>()
  chrome.windows.getCurrent(chromeWindow => {
    chrome.tabs.query({ windowId: chromeWindow.id }, (tabs) => {
      tabs.reverse().forEach(t => {
        if (!t.url) {
          return
        }
        if (!tabsByUrl.has(t.url)) {
          tabsByUrl.set(t.url, [])
        }
        const groupedTabsByUrl = tabsByUrl.get(t.url)!

        //special condition to now close current tab with Tabme but close all others
        if (isTabmeTab(t) && t.active) {
          groupedTabsByUrl.unshift(t)
        } else {
          groupedTabsByUrl.push(t)
        }
      })
      const duplicatedTabs: Tab[] = []
      tabsByUrl.forEach(groupedTabs => {
        for (let i = 1; i < groupedTabs.length; i++) {
          const duplicatedTab = groupedTabs[i]
          if (duplicatedTab.id) {
            duplicatedTabs.push(duplicatedTab)
          }
        }
      })
      cb(duplicatedTabs)
    })
  })
}
function SearchBox(props: { search: string }) {
  const { dispatch } = useContext(DispatchContext)

  function onSearchChange(event: React.ChangeEvent<HTMLInputElement>) {
    dispatch({ type: Action.UpdateSearch, value: event.target.value })
  }

  function onClearSearch() {
    dispatch({ type: Action.UpdateSearch, value: "" })
  }

  return <div className="search-box">
    <IconSearch size={16} className="search-box__icon"/>
    <input className="search"
           autoFocus={true}
           type="text"
           placeholder="Search tabs and bookmarks"
           value={props.search}
           onChange={onSearchChange}/>
    {
      props.search !== ""
        ? <button className="btn__clear-search" title="Clear search (Esc)" onClick={onClearSearch}>✕</button>
        : null
    }
  </div>
}
