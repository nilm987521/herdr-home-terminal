// Quick open / quick grep: fzf over the focused tab's project, in a dialog.
// quick-grep/main.js is this file with another MODE (mods can't import from
// each other's folders); keep the two the same below MODE.
// `mod.open:<mod>` (e.g. bound to shift shift) opens this mod as a tiny
// launcher popup: it finds the root (git top level, else the focused
// terminal's folder), starts pick.sh in a hidden core terminal (no herdr.space
// label, --rm), closes itself and shows that terminal in a dialog under a
// title bar (this mod with props {bar}). pick.sh opens the pick in a new tab
// running nvim (at the matched line for grep), named after the file; quitting
// nvim closes the tab. The dialog closes when fzf ends.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, hc, focused, spaces, props, openOverlay, closeOverlay, notify, theme, home, appHome } from "herdr";

const MODE = { mod: "quick-grep", kind: "grep", title: "Search in project", keys: "type to search (rg) · ⏎ open at line · esc close", width: 0.85, height: 0.85 };

let starting = false;

async function rootOf(cwd) {
  try {
    const r = await exec("git", ["-C", cwd, "rev-parse", "--show-toplevel"]);
    if (r.code === 0 && r.stdout.trim()) return r.stdout.trim();
  } catch {}
  return cwd;
}

async function launch(overlay) {
  if (starting) return closeOverlay(overlay);
  starting = true;
  try {
    const f = focused();
    const space = spaces().find((s) => s.id === f?.space && !s.machine)?.id ?? "";
    const root = await rootOf(f?.cwd || home());
    const dir = `${appHome()}/mods/quick-open`;
    const r = await hc(["run", "--bg", "--json", "--rm", "--no-parent", "--cwd", root, "--",
      "sh", `${dir}/pick.sh`, MODE.kind, root, space]);
    closeOverlay(overlay);
    if (r.code !== 0) {
      notify({ title: `${MODE.title} failed`, body: (r.stderr || r.stdout).trim().slice(-400), level: "error" });
      return;
    }
    const terminal = JSON.parse(r.stdout).address;
    openOverlay({
      kind: "dialog", modal: true, width: MODE.width, height: MODE.height,
      layout: { type: "column", children: [
        { type: "block", size: { px: 34 }, content: { mod: MODE.mod, props: { bar: true, root } } },
        { type: "block", content: { terminal } },
      ] },
    });
  } catch (e) {
    closeOverlay(overlay);
    notify({ title: `${MODE.title} failed`, body: String(e), level: "error" });
  } finally {
    starting = false;
  }
}

const shortPath = (p) => {
  for (const h of [home(), "/var" + home()]) if (p === h || p.startsWith(h + "/")) return "~" + p.slice(h.length);
  return p;
};

export default class QuickOpen extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.bar = !!p.bar;
    if (!this.bar) cx.spawn(async () => launch(p.overlay));
  }
  render() {
    if (!this.bar) return div();
    const t = theme();
    const root = props()?.root ?? "";
    return h_flex().size_full().px(14).gap(10).items_center().bg(t.chrome).border_b(1).border_color(t.border).text_size(12.5)
      .child(div().text_color(t.foreground).font_semibold().child(MODE.title))
      .child(div().flex_1().truncate().text_color(t.dim).child(shortPath(root)))
      .child(div().flex_none().text_color(t.dim).child(MODE.keys));
  }
}
