import { div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { appHome, closeOverlay, exec, keys, knownAgents, machines, openOverlay, panes, props, readTextFile, run as rawRun, setShared, shared, spaces, window } from "herdr";
import { run, soloShown } from "./back.js";
import { coreMachines, DEFAULT_COLOR, PALETTE, markFill, place } from "./spaces.js";
import { homeTabs, requestTabAction } from "./home.js";

export function formatShortcut(keys, mac) {
  const labels = mac
    ? { control: "⌃", alt: "⌥", shift: "⇧", platform: "⌘", function: "Fn" }
    : { control: "Ctrl", alt: "Alt", shift: "⇧", platform: "Super", function: "Fn" };
  const modifier = new Map([
    ["ctrl", "control"], ["alt", "alt"], ["shift", "shift"], ["fn", "function"],
    ["cmd", "platform"], ["super", "platform"], ["win", "platform"],
    ["secondary", mac ? "platform" : "control"],
  ]);
  const keyLabels = new Map([...Object.entries(labels), ["escape", "Esc"], ["pageup", "Page Up"], ["pagedown", "Page Down"]]);
  const lowerAscii = text => text.replace(/[A-Z]/g, letter => letter.toLowerCase());

  return (keys ?? "").split(/\p{White_Space}+/u).filter(Boolean).map(stroke => {
    const parts = stroke.split("-");
    const held = new Set();
    let key;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const lower = lowerAscii(part);
      const mod = modifier.get(lower);
      if (mod) {
        held.add(mod);
      } else if (i === parts.length - 1) {
        if (/^[A-Z]$/.test(part)) held.add("shift");
        key = lower;
      } else if (parts[i + 1] === "" && stroke.endsWith("-")) {
        key = "-";
        break;
      } else if (parts[i + 1].length > 1 && parts[i + 1].startsWith(">")) {
        key = part;
        i++;
      } else {
        return stroke;
      }
    }
    // A modifier-only stroke presses the first held key in GPUI's priority order.
    if (key === undefined) {
      key = ["shift", "control", "alt", "platform", "function"].find(mod => held.has(mod));
      if (key === undefined) return stroke;
      held.delete(key);
    }
    const first = [...key][0] ?? "";
    const label = keyLabels.get(key) ?? first.toUpperCase() + key.slice(first.length);
    return [...Object.keys(labels).filter(mod => held.has(mod)).map(mod => labels[mod]), label].join(mac ? "" : " ");
  }).join(", ");
}

export function icon(name, size) {
  return svg(name.includes("/") ? name : `mods/workspace-chrome/${name}.svg`).size(size).flex_none();
}

// Other mods this menu opens tabs of, when they're installed: herdr-chat's
// `chat` (the agents its launcher offers) and herdr-gitview's `gitview-tab`.
const CHAT_AGENTS = [
  { id: "claude", label: "Claude Code", keys: ["claude", "claude-code"] },
  { id: "pi", label: "Pi", keys: ["pi"] },
  { id: "codex", label: "Codex", keys: ["codex"] },
  { id: "agy", label: "Antigravity", keys: ["agy", "antigravity"] },
];
const hasMod = async (name) => (await readTextFile(`${appHome()}/mods/${name}/mod.json`)) !== null;
const hex = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");

export class SidebarMenu {
  constructor(options, cx) {
    this.options = options;
    this.at = 0;
    this.colors = false;
    this.focus = cx.focus_handle();
    this.focus.focus();
    if (options.menu !== "space") {
      this.scroll = ScrollHandle.new();
      cx.spawn(async cx => {
        try { this.coreMachines = await coreMachines(); cx.notify(); } catch {}
      });
      return;
    }
    const space = spaces().find(s => s.id === options.space);
    this.chatOpen = false;
    cx.spawn(async cx => {
      try {
        const [chat, gitview] = await Promise.all([hasMod("chat"), hasMod("gitview-tab")]);
        this.gitview = gitview;
        if (chat && !space?.machine) {
          // new-chat's last answer first (shared), then knownAgents' own.
          const cached = shared("new-chat.installed");
          if (cached && typeof cached === "object") this.chatAgents = CHAT_AGENTS.filter(a => cached[a.id]);
          cx.notify();
          const known = await knownAgents();
          this.chatAgents = CHAT_AGENTS.filter(a => known.some(k => a.keys.includes(k.key) && k.installed !== false));
        }
        cx.notify();
      } catch {}
    });
    const cwd = space && place(space, panes());
    if (!cwd) return;
    cx.spawn(async cx => {
      try {
        const on = space.machine;
        const [top, common] = await Promise.all([
          exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel"], { cwd, on }),
          exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on }),
        ]);
        if (top.code === 0 && common.code === 0) {
          this.git = common.stdout.replace(/\n$/, "") === `${top.stdout.replace(/\n$/, "")}/.git` ? "main" : "linked";
          cx.notify();
        }
      } catch {}
    });
  }

  machines() {
    const close = () => closeOverlay(props().overlay);
    const active = spaces().find(s => s.active)?.machine ?? null;
    const next = machinesFromSpaces();
    const names = new Set([...machines(), ...(this.coreMachines ?? [])].map(m => m.name).filter(Boolean));
    for (const remote of [...names].sort()) {
      if (!next.has(remote)) next.set(remote, null);
    }
    return [
      ...[...next].map(([name, space]) => ({
        label: name ?? "This computer", icon: name ? "server" : "monitor", checked: name === active,
        action: () => {
          close();
          if (space) run("space.select", { id: space.id });
          else run("space.new", { machine: name ?? "" });
        },
      })),
      { label: "Add machine", icon: "plus", action: () => { close(); run("mod.open", { name: "machine-add" }); } },
      { label: "Manage machines", icon: "settings", action: () => { close(); run("app.settings", { section: "machines" }); } },
    ];
  }

  spaceItems() {
    const { space: id } = this.options;
    const command = (label, icon, name) => ({ label, icon, hint: formatShortcut(keys().find(b => b.section === "global"
      && (b.action === name || b.action === `${name}:${id}`))?.keys, window()?.platform === "macos"), action: () => {
      closeOverlay(props().overlay);
      run(name, { id });
    } });
    const worktree = (label, action) => ({ label, icon: "git-branch", action: () => {
      closeOverlay(props().overlay);
      openOverlay({ mod: "worktree", kind: "dialog",
        ...(action === "open" ? { width: 560, height: 480 } : { width: 440, height: 260 }),
        props: { space: id, action } });
    } });
    // Show the space first (this also leaves Home), then open the tab there.
    const chat = agent => {
      closeOverlay(props().overlay);
      const space = spaces().find(s => s.id === id);
      if (!space) return;
      run("space.select", { id });
      const cwd = place(space, panes());
      rawRun("tab.new", { name: agent, space: id, mod: "chat",
        props: { chat: `c-${hex(8)}`, provider: agent, ...(cwd ? { cwd } : {}) } });
    };
    const chats = this.chatAgents ?? [];
    return [
      ...(chats.length ? [
        { label: "New chat", icon: "mods/chat/icons/message.svg", more: true, action: () => { this.chatOpen = !this.chatOpen; } },
        ...(this.chatOpen ? chats.map(a => ({ label: a.label, icon: `mods/chat/icons/providers/${a.id}.svg`, indent: true, action: () => chat(a.id) })) : []),
      ] : []),
      ...(this.gitview ? [{ label: "New gitview tab", icon: "git-compare", action: () => {
        closeOverlay(props().overlay);
        run("space.select", { id });
        rawRun("mod.open", { name: "gitview-tab" });
      } }] : []),
      { ...command("Rename", "square-pen", "space.rename"), separated: chats.length > 0 || Boolean(this.gitview) },
      ...(this.git ? [worktree("New worktree", "new"), worktree("Open worktree", "open")] : []),
      ...(this.git === "linked" ? [worktree("Remove worktree", "remove")] : []),
      { label: "Color", icon: "circle-check", action: () => { this.colors = !this.colors; this.colorAt = -1; } },
      { ...command("Close", "x", "space.close"), separated: true },
    ];
  }

  chooseColor(token) {
    const id = this.options.space;
    if (spaces().some(s => s.id === id)) setShared("space.colors", { ...(shared("space.colors") ?? {}), [id]: token });
    closeOverlay(props().overlay);
  }

  render(t) {
    const menu = this.options.menu === "space" ? this.spaceItems() : this.machines();
    const selected = shared("space.colors")?.[this.options.space] ?? DEFAULT_COLOR;
    return v_flex().id("sheet-side-menu").track_focus(this.focus).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .when(Boolean(this.scroll) && menu.length > 9, el => el.h(300).overflow_y_scrollbar().mode("hover").track_scroll(this.scroll))
      .on_key_down((e, cx) => {
        if (e.key === "escape") {
          if (this.colors) { this.colors = false; this.colorAt = -1; }
          else closeOverlay(props().overlay);
        } else if (e.key === "up" || e.key === "down") {
          this.colorAt = -1;
          this.at = (this.at + (e.key === "down" ? 1 : menu.length - 1)) % menu.length;
          this.scroll?.scroll_to_item(this.at);
        } else if (this.colors && (e.key === "left" || e.key === "right")) {
          const count = PALETTE.length;
          this.colorAt = this.colorAt < 0 ? (e.key === "right" ? 0 : count - 1)
            : (this.colorAt + (e.key === "right" ? 1 : count - 1)) % count;
        } else if (e.key === "enter") {
          if (this.colors && this.colorAt >= 0) this.chooseColor(PALETTE[this.colorAt][0]);
          else menu[this.at]?.action();
        } else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(menu.flatMap((item, i) => {
        const color = item.label === "Color";
        const row = h_flex().id(`menu-item-${i}`).h(31).px(8).when(Boolean(item.indent), el => el.pl(31)).gap(9).rounded(7).items_center().flex_none()
          .text_color(t.foreground).when(i === this.at, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).cursor_pointer()
          .on_click((_e, cx) => {
            this.at = i;
            item.action();
            cx.notify();
          })
          .child(icon(item.icon, 14).text_color(t.muted))
          .child(div().flex_1().truncate().child(item.label))
          .when(Boolean(item.hint), el => el.child(div().flex_none().text_size(11).text_color(t.dim).child(item.hint)))
          .when(item.checked, el => el.child(icon("check", 14)))
          .when(color, el => el.child(icon(`chevron-${this.colors ? "down" : "right"}`, 11).text_color(t.dim)))
          .when(Boolean(item.more), el => el.child(icon(`chevron-${this.chatOpen ? "down" : "right"}`, 11).text_color(t.dim)));
        if (item.separated) return [v_flex().flex_none().child(div().mx(7).my(4).h(1).bg(t.border)).child(row)];
        if (!color || !this.colors) return [row];
        return [row, h_flex().h(33).px(6).gap(3).items_center().children(PALETTE.map(([token, name], j) =>
          h_flex().id(`swatch-${token}`).size(28).items_center().justify_center().rounded(5)
            .tooltip(name).cursor_pointer().hover(s => s.bg(t.hover))
            .when(j === this.colorAt, el => el.bg(t.selected))
            .on_click(() => this.chooseColor(token))
            .child(h_flex().size(16).items_center().justify_center().rounded(4).bg(markFill(t, token))
              .when(token === selected, el => el.child(icon("check", 11).text_color(t.chrome))))))];
      }));
  }
}

function machinesFromSpaces() {
  const result = new Map([[null, null]]);
  for (const space of spaces()) {
    const name = space.machine ?? null;
    if (!result.get(name) || space.active) result.set(name, space);
  }
  return result;
}

// Right-click menu on a Home tab. "Move to space" swaps the list for this
// computer's spaces (Home terminals are local), with a row back.
export class HomeTabMenu {
  constructor(options, cx) {
    this.tab = options.tab;
    this.at = 0;
    this.picking = false;
    this.focus = cx.focus_handle();
    this.focus.focus();
    this.scroll = ScrollHandle.new();
  }

  act(action, space) {
    closeOverlay(props().overlay);
    requestTabAction({ action, tab: this.tab, space });
  }

  items() {
    if (this.picking) {
      const colors = shared("space.colors") ?? {};
      return [
        { label: "Move to space", icon: "chevron-left", back: true, action: () => { this.picking = false; this.at = 0; } },
        ...spaces().filter(s => !s.machine).map(s => ({
          label: s.name, mark: colors[s.id] ?? DEFAULT_COLOR, checked: s.active,
          action: () => this.act("move", s.id),
        })),
      ];
    }
    const local = spaces().some(s => !s.machine);
    return [
      { label: "New tab here", icon: "plus", action: () => this.act("here") },
      ...(local ? [{ label: "Move to space", icon: "layers", more: true, action: () => { this.picking = true; this.at = 1; } }] : []),
      ...(homeTabs().length > 1 ? [{ label: "Close other tabs", icon: "x", separated: true, action: () => this.act("others") }] : []),
      { label: "Close tab", icon: "x", separated: homeTabs().length <= 1, action: () => this.act("close") },
    ];
  }

  render(t) {
    const menu = this.items();
    if (this.at >= menu.length) this.at = menu.length - 1;
    return v_flex().id("home-tab-menu").track_focus(this.focus).w_full().h_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .overflow_y_scrollbar().mode("hover").track_scroll(this.scroll)
      .on_key_down((e, cx) => {
        if (e.key === "escape") {
          if (this.picking) { this.picking = false; this.at = 0; }
          else closeOverlay(props().overlay);
        } else if (e.key === "left" && this.picking) {
          this.picking = false; this.at = 0;
        } else if (e.key === "up" || e.key === "down") {
          this.at = (this.at + (e.key === "down" ? 1 : menu.length - 1)) % menu.length;
          this.scroll.scroll_to_item(this.at);
        } else if (e.key === "enter" || (e.key === "right" && menu[this.at]?.more)) {
          menu[this.at]?.action();
        } else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(menu.flatMap((item, i) => {
        const row = h_flex().id(`home-menu-${this.picking ? "space" : "item"}-${i}`).h(31).px(8).gap(9).rounded(7).items_center().flex_none()
          .text_color(item.back ? t.muted : t.foreground).when(i === this.at, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).cursor_pointer()
          .on_click((_e, cx) => { this.at = i; item.action(); cx.notify(); })
          .child(item.mark
            ? h_flex().size(14).flex_none().items_center().justify_center().child(div().size(10).rounded(3).bg(markFill(t, item.mark)))
            : icon(item.icon, 14).text_color(t.muted))
          .child(div().flex_1().truncate().child(item.label))
          .when(Boolean(item.checked), el => el.child(icon("check", 14)))
          .when(Boolean(item.more), el => el.child(icon("chevron-right", 11).text_color(t.dim)));
        if (item.separated) return [v_flex().flex_none().child(div().mx(7).my(4).h(1).bg(t.border)).child(row)];
        if (item.back) return [v_flex().flex_none().child(row).child(div().mx(7).my(4).h(1).bg(t.border))];
        return [row];
      }));
  }
}
