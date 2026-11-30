# Tabme — [Chrome Extension](https://chromewebstore.google.com/detail/tabme/jnhiookaaldadiimlgncedhkpmhlmmip)

![Preview](small_promo.png)
<br>
<br>
### Organize Bookmarks and Tabs, Done Right
- [Install in Chrome Store](https://chromewebstore.google.com/detail/tabme/jnhiookaaldadiimlgncedhkpmhlmmip)
- [gettabme.com](https://gettabme.com)
- [Release changelog](https://gettabme.com)


## Features

* **Spaces** — separate boards of folders. Add, rename, duplicate, reorder (right-click a space) and delete them, switch with `Alt+1…9`, move folders between spaces from the folder menu.
* **Folders** — collapse/expand one folder (arrow in the header) or all of them (Settings → Collapse all folders), duplicate, open all links in tabs or as a Chrome tab group.
* **Groups** — "Add Group" in the folder menu. Groups can be collapsed, opened as tabs or as a tab group, ungrouped or deleted with their bookmarks.
* **Tags** — bookmark menu → "Edit tags". Click a tag to filter, search with `#tag`, rename/delete tags in Settings → Manage tags.
* **Sticky notes** — double-click an empty area of the board, `Alt+N` or Settings → Add sticky note. Drag by the top bar, resize from the corner.
* **Popup and side panel** — save the current tab into a folder, browse and search bookmarks. Shortcuts: `Alt+T` popup, `Alt+Y` side panel, `Alt+U` dashboard (change them at `chrome://extensions/shortcuts`).
* **Import/export** — import HTML bookmark files (from any browser), CSV, TXT and Tabme JSON backups; export as JSON backup, HTML, CSV or TXT.
* **Clean up** — remove duplicate bookmarks in a space, close duplicate tabs, shelve all tabs (Chrome tab groups are saved as groups).
* Archive, highlight unused bookmarks, light/dark theme, undo for most actions.

All data is stored locally in the browser (`chrome.storage.local`).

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
