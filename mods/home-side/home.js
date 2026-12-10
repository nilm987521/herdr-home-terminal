// Home: standalone terminals that belong to no space, in the layout stack `solo`
// (one block `home-<address>` per terminal), all started in the home folder.
//   part "home":     the sidebar row. Clicking it shows Home (stack `center` → `solo`,
//                    stack `tabbar` → `solo-tabs`); clicking it again goes back.
//                    It also keeps the tab list in step with live terminals.
//   part "home-bar": Home's tab bar: its tabs, + for a new one, window buttons.
// Navigation from the sidebar leaves Home through ./back.js.
import { div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { nextCommand, layout, focused, terminals, run, hc, theme, checking, home, window, settings, spaces, openOverlay } from "herdr";

const STACKS = { center: ["main", "solo"], tabbar: ["tabs", "solo-tabs"] };
const HOME = "solo";
const TAB_HEIGHT = 35;

const findNode = (n, id) => {
  if (n?.id === id) return n;
  for (const c of n?.children ?? []) { const f = findNode(c, id); if (f) return f; }
  return null;
};
export const homeTabs = (tree = layout()) => (findNode(tree, HOME)?.children ?? [])
  .map(c => ({ id: c.id, address: c.content?.terminal })).filter(c => c.address);
const activeTab = () => {
  const node = findNode(layout(), HOME);
  const tabs = homeTabs();
  return tabs.find(c => c.id === node?.active) ?? tabs[0] ?? null;
};
const isShown = () => findNode(layout(), "center")?.active === STACKS.center[1];
const block = address => ({ id: `home-${address}`, type: "block", background: "background", content: { terminal: address } });

function focusActive() {
  const a = activeTab();
  if (a) run("pane.focus", { terminal: a.address });
}
function show() {
  for (const [stack, [, on]] of Object.entries(STACKS)) run("layout.select", { stack, child: on });
  focusActive();
}
function hide() {
  for (const [stack, [off]] of Object.entries(STACKS)) run("layout.select", { stack, child: off });
}
function selectTab(tab) {
  run("layout.select", { stack: HOME, child: tab.id });
  run("pane.focus", { terminal: tab.address });
}

async function startTerminal(cwd = home()) {
  const r = await hc(["run", "--bg", "--json", "--keep", "--no-parent", "--outlive-parent",
    "--label", "herdr.sidebar=1", "--cwd", cwd]);
  return JSON.parse(r.stdout).address;
}

// Rewrite the Home stack: `edit(children)` returns the new children and the active id.
function setHome(edit) {
  const tree = layout();
  const node = findNode(tree, HOME);
  if (!node) return;
  const { children, active } = edit(node.children ?? [], node.active);
  node.children = children;
  if (active) node.active = active;
  armed = false;
  changedAt = Date.now();
  run("layout.set", { layout: tree });
  return children.find(c => c.id === node.active)?.content?.terminal ?? null;
}

let busy = false; // one change to the Home stack at a time (shared by every copy)
// Armed once a Home terminal has the keyboard; then a space's pane taking focus
// means the person left Home. Disarmed while tabs change (focus moves around).
let armed = false;
let changedAt = 0; // when the Home stack last changed
let lastAutoStart = 0; // automatic starts (tidy) at most every 10 s, so a bad state can't loop

// `from`: start in that tab's folder and put the new tab right after it.
function addTab(cx, from = null) {
  if (busy) return;
  busy = true;
  cx.spawn(async (cx) => {
    try {
      const cwd = from && terminals().find(t => t.address === from.address)?.cwd;
      let address;
      try { address = await startTerminal(cwd || home()); }
      catch (e) { if (!cwd) throw e; address = await startTerminal(); }
      setHome(children => {
        const at = from ? children.findIndex(c => c.id === from.id) : -1;
        const next = [...children];
        next.splice(at < 0 ? next.length : at + 1, 0, block(address));
        return { children: next, active: `home-${address}` };
      });
      for (const [stack, [, on]] of Object.entries(STACKS)) run("layout.select", { stack, child: on });
      await cx.sleep(150);
      run("pane.focus", { terminal: address });
    } catch (e) { console.log("home: could not start terminal", String(e)); }
    busy = false;
    cx.notify();
  });
}

function closeTab(tab, cx) {
  if (busy) return;
  busy = true;
  cx.spawn(async (cx) => {
    try {
      const tabs = homeTabs();
      const at = tabs.findIndex(c => c.id === tab.id);
      // Always keep one: closing the last tab replaces it with a fresh terminal.
      const fresh = tabs.length === 1 ? await startTerminal() : null;
      const next = setHome((children, active) => {
        const rest = children.filter(c => c.id !== tab.id);
        if (fresh) rest.push(block(fresh));
        const next = active === tab.id || !rest.some(c => c.id === active)
          ? rest[Math.min(at, rest.length - 1)]?.id : active;
        return { children: rest, active: next };
      });
      run("terminal.kill", { terminal: tab.address });
      await cx.sleep(150);
      if (isShown() && next) run("pane.focus", { terminal: next });
    } catch (e) { console.log("home: could not close tab", String(e)); }
    busy = false;
    cx.notify();
  });
}

function closeOthers(tab, cx) {
  if (busy) return;
  busy = true;
  cx.spawn(async (cx) => {
    try {
      const others = homeTabs().filter(c => c.id !== tab.id);
      setHome(children => ({ children: children.filter(c => c.id === tab.id), active: tab.id }));
      for (const c of others) run("terminal.kill", { terminal: c.address });
      await cx.sleep(150);
      if (isShown()) run("pane.focus", { terminal: tab.address });
    } catch (e) { console.log("home: could not close other tabs", String(e)); }
    busy = false;
    cx.notify();
  });
}

// Hand a Home terminal to a space: with herdr.space / herdr.tab labels Herdr
// adopts it there as a new tab (an unknown tab id becomes a new tab). The
// terminal keeps running; only its Home tab goes.
function moveToSpace(tab, spaceId, cx) {
  if (busy) return;
  const space = spaces().find(s => s.id === spaceId && !s.machine);
  if (!space) return;
  busy = true;
  cx.spawn(async (cx) => {
    try {
      const tabId = "tb" + Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
      const tabs = homeTabs();
      const at = tabs.findIndex(c => c.id === tab.id);
      const fresh = tabs.length === 1 ? await startTerminal() : null;
      await hc(["label", tab.address, `herdr.space=${spaceId}`, `herdr.tab=${tabId}`, "herdr.sidebar="]);
      setHome((children, active) => {
        const rest = children.filter(c => c.id !== tab.id);
        if (fresh) rest.push(block(fresh));
        const next = active === tab.id || !rest.some(c => c.id === active)
          ? rest[Math.min(at, rest.length - 1)]?.id : active;
        return { children: rest, active: next };
      });
      hide();
      run("space.select", { id: spaceId });
      // Wait for Herdr to pick the terminal up, then show its tab.
      for (let i = 0; i < 20; i++) {
        await cx.sleep(100);
        if (spaces().find(s => s.id === spaceId)?.tabs.some(t => t.id === tabId)) break;
      }
      run("tab.select", { id: tabId });
      run("pane.focus", { terminal: tab.address });
    } catch (e) { console.log("home: could not move tab to space", String(e)); }
    busy = false;
    cx.notify();
  });
}

// The tab menu is another copy of this mod (a popup) that closes right away, so
// it queues its choice here (the module is shared by copies) and sends
// `home-side.menu`; the sidebar entry's command loop carries it out.
const requests = [];
export function requestTabAction(request) {
  requests.push(request);
  run("home-side.menu");
}
function runRequests(cx) {
  while (requests.length) {
    const { action, tab: id, space } = requests.shift();
    const tab = homeTabs().find(c => c.id === id);
    if (!tab) continue;
    if (action === "here") addTab(cx, tab);
    else if (action === "close") closeTab(tab, cx);
    else if (action === "others") closeOthers(tab, cx);
    else if (action === "move") moveToSpace(tab, space, cx);
  }
}

function openTabMenu(tab) {
  const rows = Math.max(4, Math.min(spaces().filter(s => !s.machine).length + 1, 8));
  openOverlay({ mod: "home-side", kind: "popup", width: 216, height: 19 + rows * 31, props: { menu: "home-tab", tab: tab.id } });
}

const tabName = (term) => {
  const program = term?.program;
  if (program && program.key !== "shell" && program.key !== "program") return program.name;
  const cwd = (term?.cwd ?? "").replace(/\/+$/, "");
  if (!cwd || cwd === home().replace(/\/+$/, "") || cwd === `/var${home()}`) return "~";
  return cwd.split("/").pop() || "/";
};

export class HomePart {
  // part: "home" (the sidebar entry) or "home-bar" (Home's tab bar).
  constructor(part, cx) {
    this.part = part === "home-bar" ? "bar" : "entry";
    if (this.part === "entry" && !checking()) {
      this.tidy(cx);
      cx.timer.every(3000, (cx) => this.tidy(cx));
      // Keys / CLI: home-side.new, home-side.close, home-side.toggle
      cx.spawn(async (cx) => {
        for (;;) {
          const c = await nextCommand();
          if (c === "new") addTab(cx);
          else if (c === "close") { const a = activeTab(); if (a && isShown()) closeTab(a, cx); }
          else if (c === "toggle") { if (isShown()) hide(); else show(); }
          else if (c === "menu") runRequests(cx);
          cx.notify();
        }
      });
    }
  }

  // Drop tabs whose terminal has ended (`exit`); keep at least one.
  tidy(cx, ended = null) {
    if (busy) return;
    const live = terminals();
    if (!live.length) return; // not connected yet
    if (!findNode(layout(), HOME)) return; // no Home stack in this layout
    const tabs = homeTabs();
    const suspects = tabs.filter(c => c.address === ended || !live.some(t => t.address === c.address && !["exited", "finished"].includes(t.state)));
    if (!suspects.length && tabs.length) return;
    busy = true;
    cx.spawn(async (cx) => {
      try {
        // terminals() can lag behind a terminal that was just started: only drop
        // a tab once the core itself says its terminal is gone.
        const gone = [];
        for (const c of suspects) {
          if (c.address === ended) { gone.push(c); continue; }
          try { if (JSON.parse((await hc(["get", c.address])).stdout).state !== "live") gone.push(c); }
          catch (e) { if (/not.?found/i.test(String(e))) gone.push(c); }
        }
        if (!gone.length && tabs.length) return;
        let fresh = null;
        if (gone.length === tabs.length) {
          if (Date.now() - lastAutoStart < 10000) return;
          lastAutoStart = Date.now();
          fresh = await startTerminal();
        }
        const next = setHome((children, active) => {
          const rest = children.filter(c => !gone.some(g => g.id === c.id));
          if (fresh) rest.push(block(fresh));
          return { children: rest, active: rest.some(c => c.id === active) ? active : rest[rest.length - 1]?.id };
        });
        await cx.sleep(150);
        if (isShown() && next) run("pane.focus", { terminal: next });
      } catch (e) { console.log("home: tidy failed", String(e)); }
      finally { busy = false; }
      cx.notify();
    });
  }

  render(cx) {
    const t = theme();
    return this.part === "bar" ? this.bar(t) : this.entry(t, cx);
  }

  entry(t, cx) {
    const on = isShown();
    const f = focused();
    // While Home is shown a terminal block has the keyboard (no pane). Once a
    // space's pane takes focus again, go back to the space.
    // A Home terminal that exits also hands focus to a pane: wait a moment and
    // only leave Home if the Home terminals are all still there.
    if (on && f && f.pane === null && !busy) {
      armed = true;
      if (homeTabs().some(c => c.address === f.terminal)) this.lastHome = f.terminal;
    } else if (on && armed && !busy && f?.pane && !this.checking) {
      this.checking = true;
      const last = this.lastHome;
      cx.spawn(async (cx) => {
        // Did the Home terminal that had the keyboard just end? Ask the core.
        let ended = false;
        if (last) {
          try { ended = JSON.parse((await hc(["get", last])).stdout).state !== "live"; }
          catch { ended = true; }
        }
        this.checking = false;
        if (ended) {
          this.tidy(cx, last);
          await cx.sleep(400);
          if (isShown()) focusActive();
          return;
        }
        if (busy || Date.now() - changedAt < 1500) { if (isShown()) focusActive(); }
        else if (armed && isShown() && focused()?.pane) { armed = false; hide(); }
      });
    }
    if (!on) armed = false;

    const count = homeTabs().length;
    const narrow = (this.width ?? 268) < 150;
    const row = h_flex().id("home-entry").h(30).flex_none().rounded(7).items_center().gap(9)
      .cursor_pointer().text_size(13)
      .when(on, el => el.bg(t.selected))
      .when(!on, el => el.hover(s => s.bg(t.hover)))
      .on_click(() => { if (isShown()) hide(); else show(); })
      .tooltip(on ? "Back to space" : "Home");
    const icon = svg("frame/welcome/terminal.svg").size(14).flex_none().text_color(on ? t.accent : t.dim);

    return h_flex().id("root").size_full().items_center().px(narrow ? 0 : 8)
      .when(narrow, el => el.justify_center())
      .on_size_change((size, cx) => { this.width = size.width / settings().zoom; cx.notify(); })
      .child(narrow
        ? row.w(32).h(26).rounded(6).justify_center().child(icon)
        : row.flex_1().px(8)
            .child(h_flex().w(15).flex_none().justify_center().child(icon))
            .child(div().flex_1().min_w(0).truncate().text_color(on ? t.foreground : t.muted).child("Home"))
            .when(count > 1, el => el.child(div().flex_none().text_size(11.5).text_color(t.dim).child(String(count)))));
  }

  // Looks like sheet-tabs' row.
  bar(t) {
    const w = window();
    const windows = w?.platform === "windows";
    const stop = (_e, cx) => cx.stop_propagation();
    const live = terminals();
    const tabs = homeTabs();
    const active = activeTab()?.id;
    const button = (id, icon, label, action, round, size) => div().id(id).size(size).flex_none().flex().items_center().justify_center()
      .rounded(round ? size / 2 : 6).when(round, el => el.bg(t.raised)).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .tooltip(label).on_mouse_down("left", stop).on_click(action).child(icon);
    const windowIcon = n => svg(`mods/tabs/win-${n}.svg`).size(windows ? 16 : 14);
    const captionSize = windows ? 28 : 22;
    const foot = side => svg(`mods/sheet-tabs/foot-${side}.svg`).size(9).absolute().bottom(0).text_color(t.background);

    const item = (c) => {
      const on = c.id === active;
      const term = live.find(x => x.address === c.address);
      const program = term?.program;
      const ink = on ? t.foreground : t.muted;
      const icon = program?.icon && program.key !== "shell"
        ? (program.tint ? svg(program.icon).size(14).text_color(ink) : image(program.icon).size(14))
        : svg("frame/welcome/terminal.svg").size(14).text_color(ink);
      const tab = h_flex().id(`tab-${c.id}`).h(TAB_HEIGHT).px(13).gap(7).rounded_t(9).items_center().flex_none()
        .text_size(12.5).text_color(ink)
        .when(on, el => el.bg(t.background).font_medium())
        .when(!on, el => el.hover(s => s.bg(t.hover)).cursor_pointer())
        .on_mouse_down("left", stop)
        .on_click(() => selectTab(c))
        .on_mouse_down("middle", (_e, cx) => { cx.stop_propagation(); closeTab(c, cx); })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openTabMenu(c); })
        .child(div().flex_none().opacity(on ? 1 : 0.6).child(icon))
        .child(div().min_w(0).max_w(170).truncate().child(tabName(term)))
        .when(on, el => el.child(div().id(`close-${c.id}`).flex_none().text_color(t.dim).hover(s => s.text_color(t.foreground))
          .tooltip("Close tab").on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); closeTab(c, cx); })
          .child(svg("mods/pane/close.svg").size(12))));
      return h_flex().id(`slot-${c.id}`).relative().h(TAB_HEIGHT).items_start().flex_none()
        .when(on, el => el.px(9).child(tab).child(foot("left").left(0)).child(foot("right").right(0)))
        .when(!on, el => el.child(tab));
    };

    return h_flex().id("solo-tab-row").size_full().min_w(0).pl(11).pr(12)
      .child(h_flex().id("home-tabs").h_full().min_w(0).items_end().overflow_x_scroll().children(tabs.map(item)))
      .child(div().h(TAB_HEIGHT).self_end().flex_none().flex().items_center()
        .child(button("home-new", svg("mods/workspace-chrome/plus.svg").size(15), "New tab", (_e, cx) => addTab(cx), false, 28)))
      .child(div().flex_1())
      .when(Boolean(w?.buttons), el => el.child(h_flex().h(TAB_HEIGHT).self_end().items_center().gap(8).flex_none()
        .child(button("minimize", windowIcon("min"), "Minimize", () => run("window.minimize"), !windows, captionSize))
        .child(button("maximize", windowIcon(w.maximized ? "restore" : "max"), w.maximized ? "Restore" : "Maximize", () => run("window.maximize"), !windows, captionSize))
        .child(button("close-window", windowIcon("close"), "Close window", () => run("window.close"), !windows, captionSize))));
  }
}
