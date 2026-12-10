#!/bin/sh
# Runs inside the hidden terminal the quick-open dialog shows.
# $1 root folder, $2 the shown space's id (local spaces only; may be empty).
# The pick opens in a new tab running nvim; quitting nvim closes the tab.
root=$1 space=$2
cd "$root" || exit 1

list() {
  if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git ls-files --cached --others --exclude-standard
  else
    find . -type f \( -path '*/.git/*' -o -path '*/node_modules/*' \) -prune -o -type f -print 2>/dev/null | sed 's|^\./||'
  fi
}

sel=$(list | fzf --layout=reverse --info=inline-right --border=none \
  --prompt="$(basename "$root")/ " \
  --preview 'head -n 300 -- {}' --preview-window=right,55%,border-left) || exit 0
[ -n "$sel" ] || exit 0
abs="$root/$sel"

name=$(basename "$sel")

if [ -n "$space" ]; then
  # Start nvim ourselves, labelled into the space under a new tab id: Herdr
  # adopts it as a tab, and nvim exiting closes that tab (tab.new would show
  # a shell again after the program ends).
  tab=tb$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')
  if hc run --bg --keep --no-parent --outlive-parent --cwd "$root" \
       --label "herdr.space=$space" --label "herdr.tab=$tab" -- nvim "$abs" >/dev/null; then
    i=0
    while [ $i -lt 25 ]; do
      herdr-app do tab.rename "$(jq -cn --arg id "$tab" --arg n "$name" '{id: $id, name: $n}')" >/dev/null 2>&1 && break
      i=$((i + 1)); sleep 0.1
    done
    herdr-app do tab.select "$(jq -cn --arg id "$tab" '{id: $id}')" >/dev/null 2>&1
    exit 0
  fi
fi

# Fallback (remote space, or no space): tab.new; the tab keeps a shell after nvim.
herdr-app do tab.new "$(jq -cn --arg f "$abs" --arg d "$root" --arg n "$name" \
  '{name: $n, argv: ["nvim", $f], folder: $d}')" >/dev/null
