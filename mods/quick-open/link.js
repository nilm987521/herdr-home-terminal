// Ctrl-click on a file path in a terminal (`src/x.rs:42:7`, `./a.js`, ...):
// open it in a new tab running nvim at that line and column (open.sh).
// Media, documents and archives, folders, and remote terminals' files pass
// to the next handler / the usual opener.

import { exec, appHome } from "herdr";

const BINARY = /\.(png|jpe?g|gif|webp|bmp|ico|svg|tiff?|heic|avif|pdf|docx?|xlsx?|pptx?|odt|ods|zip|gz|tgz|xz|bz2|zst|7z|rar|tar|jar|mp[34]|m4a|wav|flac|ogg|mov|mkv|webm|avi|woff2?|ttf|otf|so|dylib|dll|exe|o|a|class|pyc|wasm|sqlite|db)$/i;

export async function handleLink({ link, source }) {
  if (link.kind !== "file" || !link.path || source.machine) return "pass";
  if (BINARY.test(link.path)) return "pass";
  const isFile = await exec("test", ["-f", link.path]).catch(() => null);
  if (isFile?.code !== 0) return "pass";
  // Detached: Herdr adopts the new nvim terminal as a tab only after this
  // handler has answered, and open.sh waits for that tab to name and show it.
  await exec("setsid", ["-f", "sh", `${appHome()}/mods/quick-open/open.sh`, source.space ?? "", link.path,
    link.line ? String(link.line) : "", link.column ? String(link.column) : ""]);
  return "handled";
}
