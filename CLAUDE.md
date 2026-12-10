# Notes for Claude

## Branches and pull requests

- Never push directly to `main`. Work on the feature branch and open a pull request into `main`,
  so the user can review and merge it on GitHub (or update the already open PR of that branch).
- Keep using the same branch for follow-up changes until the user asks for a new one.

## Visual changes need approval first

Before building any change to how Tabme looks (layout, colours, spacing, headings, icons, menus, new UI
elements), show it to the user and wait for their approval:

- Render the idea on the real dashboard (Playwright screenshots of the built extension), in the dark and
  light theme. When there is more than one reasonable design, show a few options side by side, labelled.
- Send the screenshots to the user and ask which one to build (or whether to go ahead).
- Only implement, commit and push after the user approves. Changes that don't affect the look
  (logic, data, fixes with no visual difference) don't need this.

## After finishing a feature

When a feature is ready for testing, commit and push the branch, then always give the user
the commands to check it out and build it locally, each command in its own `bash` block:

1. If the repo is already cloned (run inside the `tabme` folder):
   - `git fetch origin`
   - `git checkout <branch-name>` (and `git pull` if the branch was checked out before)
2. If it is not cloned yet:
   - `git clone -b <branch-name> https://github.com/nomayooo/tabme.git`
3. Build:
   - `npm install && npm run build`
4. Then: load the `dist` folder with **Load unpacked** in `chrome://extensions`
   (or press the reload icon on the Tabme card if it is already loaded).

Also send a message to the user's Claude session titled **"Local"** (it runs on the user's own
computer, in their `tabme` folder) telling it a feature is ready and to fetch, check out, pull and build
the branch with the commands above, then reply with whether the build succeeded.

## Project notes

- Build: `npm run build` (webpack, output in `dist/`). Tests: `npm run test`.
- The default branch is `main`.
- `public/manifest.json` has the same `key` as the Chrome Web Store version, so the
  unpacked build gets the same extension ID: the store version must be disabled while testing.
