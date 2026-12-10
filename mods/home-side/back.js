// While the pinned terminal (mods/pinned-term) is shown, going to a space,
// tab or pane from the sidebar first puts the work area back.
import { run as rawRun, layout } from "herdr";

const STACKS = { center: "main", tabbar: "tabs" };
const NAV = new Set(["space.select", "space.next", "space.prev", "tab.select", "pane.focus", "agent.focus"]);

const findNode = (n, id) => {
  if (n?.id === id) return n;
  for (const c of n?.children ?? []) { const f = findNode(c, id); if (f) return f; }
  return null;
};

export const soloShown = () => {
  const c = findNode(layout(), "center");
  return Boolean(c) && c.active !== STACKS.center;
};

export function run(name, args) {
  if (NAV.has(name) && soloShown())
    for (const [stack, child] of Object.entries(STACKS)) rawRun("layout.select", { stack, child });
  return rawRun(name, args);
}
