# Tabme — [Chrome Extension](https://chromewebstore.google.com/detail/tabme/jnhiookaaldadiimlgncedhkpmhlmmip)

![Preview](small_promo.png)
<br>
<br>
### Organize Bookmarks and Tabs, Done Right
- [Install in Chrome Store](https://chromewebstore.google.com/detail/tabme/jnhiookaaldadiimlgncedhkpmhlmmip)
- [gettabme.com](https://gettabme.com)
- [Release changelog](https://gettabme.com)


## Features

* **Grid board** — folders sit in columns, columns sit in rows. Drag a folder by its title into another column, between columns (new column) or onto "Add in a new row". Resize columns with the handle at their edge (or arrow keys).
* **Spaces** — separate boards. Add, rename, duplicate, reorder and delete them (right-click a space), switch with `Ctrl+1…9`, drag folders, bookmarks, groups or tabs onto a space to move them there.
* **Open tabs panel** — at the edge of the board (`Alt+T` or the handle opens and closes it) and in the browser side panel (toolbar icon). Tabs by window, pinned tabs, Chrome tab groups (collapse, rename, Group actions), favorites, stash (save and close a window's tabs), close duplicate tabs. Drag a tab, a group or a whole window into a folder; right-click a tab for Copy url, Pin, Add to favorites, Save to.
* **Folders and groups** — colors, collapse, duplicate, open all or as a tab group. Shift+click bookmarks, then right-click → Group bookmarks. A group moves and deletes with its bookmarks.
* **Tags** — in the bookmark menu; search with `#tag`, manage them in Settings → Tags management.
* **Sticky notes** — double-click or right-click the board, or `Alt+N`. Pick a color and size (S, M, L); Delete removes and `Ctrl/Cmd+D` duplicates the selected note.
* **Search** — "Search saved tabs" (`Ctrl/Cmd+F`) with "Show only search results" / "Show all bookmarks"; "Search tabs" in the panel.
* **Import/Export** — all Chrome bookmarks, HTML, CSV, TXT or a Tabme backup; export a full JSON backup, HTML, CSV or TXT.
* **Clean up** — remove duplicated bookmarks (highlighted first), show unused bookmarks, archive.
* **Keyboard** — arrow keys move between bookmarks, Enter opens; see Help → Keyboard shortcuts.

## Includes the following

* TypeScript
* Webpack
* React
* Jest

## Setup

```
npm install
```


## Build

```
npm run build
```

## Build in watch mode

```
npm run watch
```

## Load extension to chrome

Load `dist` directory

## Test
`npx jest` or `npm run test`

## publish
1) Update "version" in `manifest.json` file
2) build using `npm run build`
2) go `/dist` 
3) run `zip -r dist.zip *`
4) Add archive with correct version into "builds" folder and commit it
5) Upload update in the ChromeStore admin panel
NOTE: Dont forget update "What's new"
