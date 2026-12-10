#!/bin/sh
# Opens a file in nvim in a new tab: open.sh <space id or ""> <file> [line] [column]
# Used by pick.sh (quick open / search in project) and link.js (Ctrl-click on
# path:line in a terminal). The tab is named after the file (file:line), starts
# in the file's git top level (else its folder), and closes when nvim exits.
space=$1 file=$2 line=$3 col=$4
dir=$(dirname "$file")
root=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) || root=$dir
name=$(basename "$file")${line:+:$line}

set -- "$file"
if [ -n "$line" ] && [ -n "$col" ]; then set -- "+call cursor($line,$col)" "$file"
elif [ -n "$line" ]; then set -- "+$line" "$file"
fi

if [ -n "$space" ]; then
  # Start nvim ourselves, labelled into the space under a new tab id: Herdr
  # adopts it as a tab, and nvim exiting closes that tab (tab.new would show
  # a shell again after the program ends).
  tab=tb$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')
  if hc run --bg --keep --no-parent --outlive-parent --cwd "$root" \
       --label "herdr.space=$space" --label "herdr.tab=$tab" -- nvim "$@" >/dev/null; then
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
herdr-app do tab.new "$(jq -cn --arg d "$root" --arg n "$name" '{name: $n, argv: (["nvim"] + $ARGS.positional), folder: $d}' --args "$@")" >/dev/null
