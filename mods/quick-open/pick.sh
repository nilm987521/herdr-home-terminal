#!/bin/sh
# Runs inside the hidden terminal the quick-open / quick-grep dialog shows.
# $1 files | grep, $2 root folder, $3 the shown space's id (local spaces only;
# may be empty). open.sh opens the pick in a new tab running nvim (at the
# matched line for grep); quitting nvim closes the tab.
mode=$1 root=$2 space=$3
export SHELL=/bin/sh  # fzf runs reload/preview commands with $SHELL (fish in Herdr)
cd "$root" || exit 1

list() {
  if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git ls-files --cached --others --exclude-standard
  else
    find . -type f \( -path '*/.git/*' -o -path '*/node_modules/*' \) -prune -o -type f -print 2>/dev/null | sed 's|^\./||'
  fi
}

line=
case $mode in
  files)
    sel=$(list | fzf --layout=reverse --info=inline-right --border=none \
      --prompt="$(basename "$root")/ " \
      --preview 'head -n 300 -- {}' --preview-window=right,55%,border-left) || exit 0
    ;;
  grep)
    if ! command -v rg >/dev/null 2>&1; then
      echo "quick-grep needs ripgrep (rg). Press Enter to close."; read -r _; exit 1
    fi
    # fzf only shows what rg finds: each keystroke reruns rg with the query
    # (smart case, .gitignore respected, hidden files except .git). The
    # preview numbers the file and marks the matched line, scrolled to it.
    rg="rg --line-number --column --no-heading --color=always --smart-case --hidden --glob '!.git' --max-columns 300 --max-columns-preview"
    sel=$(fzf --ansi --disabled --layout=reverse --info=inline-right --border=none \
      --prompt="rg> " \
      --bind "start:reload([ -n {q} ] && $rg -- {q} || true)" \
      --bind "change:reload(sleep 0.1; [ -n {q} ] && $rg -- {q} || true)" \
      --delimiter : \
      --preview "awk -v l={2} '{ printf \"%s%5d  %s\\033[0m\\n\", (NR == l ? \"\\033[7m\" : \"\"), NR, \$0 }' {1}" \
      --preview-window 'right,50%,border-left,+{2}-/2') || exit 0
    file=${sel%%:*}; rest=${sel#*:}; line=${rest%%:*}
    sel=$file
    ;;
  *) exit 2 ;;
esac
[ -n "$sel" ] || exit 0
exec sh "$(dirname "$0")/open.sh" "$space" "$root/$sel" "$line"
