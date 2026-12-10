# Herdr Home

Herdr's default window with a **Home** entry pinned at the top of the
sidebar, above Spaces. Home is a place for plain shells that belong to no
space: click it and the work area becomes Home's own terminals, with their own
tab bar and a + button. Every Home terminal starts in your home folder. Click
a space (or Home again) to go back. Home terminals keep running when the window
closes, like any Herdr terminal.

![Herdr Home](preview.png)

## What you see

Left to right, as in Herdr's default `main` layout, with three changes:

- **Sidebar** (268 px, `chrome`), top to bottom:
  - the search/top bar (46 px, unchanged);
  - **Home** (36 px block): one row, 30 px high, rounded 7 px, 8 px inset on
    both sides like the space rows. A 14 px terminal glyph
    (`frame/welcome/terminal.svg`) in `dim`, then "Home" in 13 px `muted`.
    When there are 2+ Home tabs, their count sits on the right in 11.5 px `dim`.
    While Home is shown, the row takes `selected` as its background, the glyph
    turns `accent` and the label `foreground`; otherwise it hovers to `hover`.
    In a folded sidebar rail (< 150 px) it is just the glyph in a 32×26 px
    cell (rounded 6).
  - Spaces and Agents (unchanged), then the footer.
- **Tab bar** (46 px): Herdr's normal tabs; while Home is shown, Home's own bar
  instead (see below).
- **Work area**: the shown tab; while Home is shown, Home's selected terminal,
  full size, on the `background` color.

Home's tab bar mirrors Herdr's: tabs 35 px high, 13 px side padding, 7 px gap,
12.5 px text, top corners rounded 9 px, along the bottom of the bar starting
11 px from the left. The selected tab is filled with `background`, medium
weight, with the sheet's little curved "feet" on both sides
(`mods/sheet-tabs/foot-*.svg`, 9 px) and a 12 px × to close it. Other tabs are
`muted` and hover to `hover`. Each tab shows the program's icon (the terminal
glyph for a shell) and a name: the program's name when something other than
the shell runs (`nvim` → "Neovim"), else the folder's name, `~` at home. A
28 px + button follows the tabs. On Linux and Windows the window buttons
(minimize, maximize/restore, close) sit at the right, as in the normal bar.

## How it behaves

- **Click Home**: the work area and tab bar switch to Home, and Home's selected
  terminal takes the keyboard. Click Home again to go back.
- **Going back**: clicking any space, a space's menu item, or an agent in the
  sidebar first switches back to the normal view, then does what it does.
  Clicking the space that is already selected also goes back. While Home is
  shown, no space row is highlighted.
- **Tabs**: click a tab to select it. + starts a new shell in the home folder
  and selects it. × (or middle-click) ends that tab's terminal. Closing the last
  tab replaces it with a fresh shell, so Home always has one.
- **`exit`** in a Home shell removes its tab within ~3 s, and the keyboard
  moves to the remaining Home tab (Home stays shown).
- **First start**: with no Home tabs yet, the layout starts one shell.
- Home terminals are not in any space, not in the Spaces list, and not in the
  Agents list (unless the program inside reports agent status). They are kept
  by herdr-core, so they survive the window closing and app updates.
- Commands for keys.json or `herdr-app do`: `home-side.new`,
  `home-side.close` (the selected Home tab, while Home is shown),
  `home-side.toggle`. No keys are bound by default.
- **Right-click a Home tab** for a popup menu (same look as a space's menu):
  *New tab here* (a shell in that tab's folder, placed right after it),
  *Move to space* (swaps the list for this computer's spaces, with a row
  back; picking one moves the terminal there as a new tab and shows it),
  *Close other tabs* (only with 2+ tabs), *Close tab*.
- Agent status doesn't change Home's look; Home shows no status dots.

## Built from

Layout `layouts/home.json`: a copy of Herdr's `main` (0.1.21) with:

- `sidebar` → new block `pinned` (`size: {px: 36}`) between `sidebar-top` and
  `sidebar-lists`: `{ "mod": "home-side", "props": { "part": "home" } }`.
- The `tabs` block wrapped in a stack `tabbar` (`size: {px: 46}`, `active:
  "tabs"`, no header) whose second child is block `solo-tabs`
  (`window_drag: true`, `{ "mod": "home-side", "props": { "part": "home-bar" } }`).
- The `main` tab block wrapped in a stack `center` (`active: "main"`) whose
  second child is a stack `solo` with **no children** in the file. The mod
  adds one block per Home terminal at run time:
  `{ "id": "home-<address>", "type": "block", "background": "background",
  "content": { "terminal": "<address>" } }`, and `solo.active` picks the tab.
- Every `sheet-side` reference changed to `home-side`. `title: "Herdr Home"`,
  `preview: "mods/home-side/preview.svg"`. All `main` options (pane gaps,
  sidebar button, space marks, helpers) are kept; they still target `main`,
  `sheet` and `panel`, which keep their ids.

Mod: one, `home-side` (`place: "none"`): a copy of Herdr's shipped
`sheet-side` (0.1.21), which already draws each sidebar region by
`props().part` (`top`, `spaces`, `agents`, `foot`). Two parts are added, and
`main.js` hands them to `HomePart` in `home.js` before any sidebar code runs.

- `home.js`, parts `home` (the entry) and `home-bar` (Home's tab bar):
  - Shows Home with `layout.select {stack: "center", child: "solo"}` and
    `{stack: "tabbar", child: "solo-tabs"}`, then
    `pane.focus {terminal}`; hides with the reverse (`main`, `tabs`).
  - Starts terminals with
    `hc(["run", "--bg", "--json", "--keep", "--no-parent", "--outlive-parent",
    "--label", "herdr.sidebar=1", "--cwd", home()])`. No `herdr.space` /
    `herdr.tab` labels, so Herdr never adopts them into a space.
  - Adds and removes tabs by editing the `solo` stack in the `layout()` tree and
    calling `layout.set` (personal layouts only). Closes with `terminal.kill`.
  - The `home` copy runs a 3 s timer that drops tabs whose terminal ended
    (`terminals()`), and listens on `nextCommand()` for `new`, `close`,
    `toggle`.
  - Fallback return: once a Home terminal has the keyboard, a model pane taking
    focus again (e.g. by a key) goes back to the normal view after 500 ms,
    unless `hc get` says the Home terminal just ended.
- `back.js` exports a `run` that, for `space.select`, `space.next`,
  `space.prev`, `tab.select`, `pane.focus` and `agent.focus`, first selects
  `main` / `tabs` when Home is shown; `spaces.js`, `agents.js` and `menus.js`
  import `run` from it instead of from `"herdr"`. `spaces.js` also drops the
  space highlight while Home is shown (`soloShown()`).

- Tab menu: right-click opens `openOverlay({mod: "home-side", kind: "popup",
  props: {menu: "home-tab", tab}})`; `main.js` hands that to `HomeTabMenu` in
  `menus.js`. The popup closes at once, so it can't run the action itself: it
  pushes it on a queue in `home.js` (module code is shared by copies) and sends
  `home-side.menu`, which the entry copy's command loop carries out.
- Move to space: `hc label <t> herdr.space=<id> herdr.tab=tb<32 hex> herdr.sidebar=`
  (an unknown tab id becomes a new tab; Herdr adopts the live terminal at
  once), then drop its block from `solo`, go back, `space.select`, and
  `tab.select` once `spaces()` lists the new tab. Local spaces only.

Programs run: `hc run`, `hc get`, `hc label`. No network, no files outside the app home.

## Watch out

- **Never start terminals from `render`.** If the layout can't take the new
  address (the `solo` node is missing or `layout.set` fails), `render` runs
  again and starts another, hundreds in seconds. Start them only from clicks,
  commands and the timer. Keep one module-level `busy` flag across copies, and
  don't auto-start more than once every 10 s.
- Don't keep terminal addresses in the published layout: `layout.set` writes
  them into the file. Ship `solo` with `children: []`.
- Add tabs with `layout.set`, not by writing the layout file: a direct file
  edit while running reset the stack selection and, in one test, the terminal
  showed up as a tab in the current space.
- Read the part from `props()`, not from `init`'s argument (it didn't reach
  every copy of the mod in testing).
- When a Home terminal exits, focus falls to a space's pane **before**
  `terminals()` reports the exit. Without the `hc get` check and a short
  pause, the mod mistakes that for the person leaving Home.
- `pane.focus {terminal}` right after `layout.set` can miss (the block isn't
  shown yet): wait ~150 ms.
- Clicking the already-selected space changes no focus, so going back needs
  the `home-side` hook; focus detection alone isn't enough.
- Icons come from Herdr's own shipped files (`frame/welcome/terminal.svg`,
  `mods/pane/close.svg`, `mods/tabs/win-*.svg`, `mods/sheet-tabs/foot-*.svg`,
  `mods/workspace-chrome/*.svg`). A Herdr version that moves them breaks the
  icons, not the behavior.
- `home-side` is based on `sheet-side` 0.1.21 and won't follow Herdr's
  updates to it.
- Home is local: terminals start on this computer, not on the focused
  space's machine.
- The Files / Changes buttons aren't in Home's bar.

## Done when

- `herdr-app check mods/home-side` passes, and `layout.switch {name: "home"}` gives no `home.error`.
- On first switch, `hc ls` shows exactly **one** new terminal, with label
  `herdr.sidebar=1` and no `herdr.space`; the count stays put afterwards.
- Clicking Home shows a shell at `~` and Home's tab bar; the sidebar row is
  highlighted and no space is.
- + adds a second tab at `~`; the Home row shows "2".
- Typing `exit` in one tab removes it and leaves Home shown, with the keyboard
  in the other tab.
- × on the last tab leaves exactly one fresh tab.
- Clicking any space, including the selected one, shows its tabs again.
- `herdr-app ls` never lists a Home terminal under a space.
