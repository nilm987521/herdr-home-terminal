# Herdr Home Terminal

這是一個 [Herdr](https://herdr.dev) 版面，在側邊欄最上方（Spaces 上面）固定一個 **Home** 入口。
Home 裡放的是不屬於任何 Space 的一般終端：點一下 Home，工作區就會切換成 Home 自己的終端，
並有自己的分頁列。每個 Home 分頁都從家目錄啟動。

![Herdr Home](preview.png)

## 功能

- **Home 入口**：在 Spaces 上方。點一下顯示 Home，再點一次回到原本畫面。
- **自己的分頁**：按 **+** 新增一個從 `~` 啟動的終端；按 **×** 或滑鼠中鍵關閉。Home 至少會保留一個分頁。
- **分頁右鍵選單**：在 Home 分頁上按右鍵，可以「在此資料夾開新分頁」「關閉分頁」「關閉其他分頁」，或把終端「移到 Space」，終端會繼續執行，成為該 Space 的新分頁。
- **Space 右鍵選單**：裝了 [herdr-chat](https://github.com/ChmaraX/herdr-chat) 時多一個「New chat」（展開後選 agent，在該 Space 開 chat 分頁）；裝了 [herdr-gitview](https://github.com/ChmaraX/herdr-gitview) 時多一個「New gitview tab」。沒裝就不會出現。
- **不屬於任何 Space**：Home 的終端不會出現在 Spaces 清單，也不會出現在任何 Space 的分頁裡。
- **關掉視窗也會繼續跑**：和其他 Herdr 終端一樣由 herdr-core 保留，關閉視窗或更新 app 後仍在。
- **一鍵回去**：點側邊欄任一個 Space 或 Agent 就會離開 Home，包括點目前已選中的 Space。
- 在 Home 的終端輸入 `exit`，該分頁會自動關閉。
- **Quick open（另一個 mod `quick-open`）**：像 IntelliJ IDEA 那樣連按兩次 Shift，用 fzf 模糊搜尋目前專案的檔案（右側預覽），
  按 Enter 在新分頁用 nvim 開啟，分頁以檔名命名；離開 nvim 分頁就會關閉。
- **Search in project（另一個 mod `quick-grep`）**：邊打字邊用 ripgrep 搜尋整個專案的內容，預覽並標示命中的那一行，
  按 Enter 在新分頁用 nvim 跳到 `檔案:行`。
- **終端裡的 `path:line` 可以點（quick-open 的 link handler）**：Ctrl+點擊終端輸出裡的檔案路徑，例如 `src/main.rs:42:7`，
  會在新分頁用 nvim 開到那一行那一欄。

其他部分都和 Herdr 預設版面相同：Spaces、Agents、分頁列、Files / Changes，
以及「設定 > Look」裡的版面選項。

## 安裝

把檔案複製到 Herdr 的設定資料夾（`~/.config/herdr-app`），然後切換版面：

```sh
git clone https://github.com/nilm987521/herdr-home-terminal.git
cd herdr-home-terminal

cp layouts/home.json ~/.config/herdr-app/layouts/
cp -r mods/home-side ~/.config/herdr-app/mods/
cp -r mods/quick-open ~/.config/herdr-app/mods/   # 選用
cp -r mods/quick-grep ~/.config/herdr-app/mods/   # 選用，需要 quick-open

herdr-app check ~/.config/herdr-app/mods/home-side
herdr-app check ~/.config/herdr-app/mods/quick-open
herdr-app check ~/.config/herdr-app/mods/quick-grep
herdr-app do layout.switch '{"name":"home"}'
```

如果你已經有名為 `home` 的版面或名為 `home-side` 的 mod，複製前請先替新的改名，
三處都要改：檔案或資料夾名稱、`home.json` 裡的 `mod` 名稱，以及 mod 程式裡的 `mods/<名稱>/` 路徑。

用 `ctrl-shift-l` 或「設定 > Look」可以切回原本的版面。要移除時，刪掉複製進去的兩個項目即可。

## 使用方式

| 動作 | 方法 |
|---|---|
| 顯示／隱藏 Home | 點側邊欄的 **Home** |
| 新增 Home 分頁（從 `~` 啟動） | 按 Home 分頁列上的 **+** |
| 關閉 Home 分頁 | 按選中分頁上的 **×**，或用滑鼠中鍵點分頁 |
| 分頁選單 | 在 Home 分頁上按右鍵：New tab here、Move to space、Close other tabs、Close tab |
| 回到 Space | 點任一個 Space 或 Agent，或再點一次 **Home** |
| Quick open | 連按兩次 Shift（需綁定，見下方），或在指令面板（`ctrl-shift-p`）找「Quick open file」 |
| Search in project | `ctrl-shift-f`（需綁定，見下方），或在指令面板找「Search in project」 |
| 開啟終端裡的 `path:line` | Ctrl+點擊路徑 |

可選的快捷鍵：以下指令可以寫在 `keys.json`，或用 `herdr-app do` 執行，預設沒有綁定任何按鍵。

```json
{
  "global": {
    "ctrl-shift-h": "home-side.toggle",
    "ctrl-shift-y": "home-side.new"
  }
}
```

`home-side.close` 會在 Home 顯示時關閉目前選中的 Home 分頁。

### Quick open

在 `keys.json` 的 `global` 加上這一行，連按兩次 Shift 就會開啟（換成任何組合鍵也可以）：

```json
"shift shift": "mod.open:quick-open"
```

- 搜尋範圍：在 git repo 裡是整個 repo（`git ls-files`，排除 `.gitignore` 的檔案）；
  否則是目前終端的資料夾（`find`，略過 `.git`、`node_modules`）。
- Enter 開啟，Esc 關閉。
- 需要 `fzf`、`jq`、`nvim`，以及 `git`（非必要）。

### Search in project

```json
{
  "global":   { "ctrl-shift-f": "mod.open:quick-grep" },
  "terminal": { "ctrl-alt-f": "terminal.search" }
}
```

`keys.json` 預設在 `terminal` 區段把 `ctrl-shift-f` 給了終端內搜尋，而 `terminal` 區段優先於 `global`，
所以要把 `terminal` 裡的 `ctrl-shift-f` 刪掉，終端內搜尋改綁別的鍵（上例是 `ctrl-alt-f`）。

- 每打一個字就重新執行 `rg`：smart case（全小寫不分大小寫）、遵守 `.gitignore`、搜尋隱藏檔但略過 `.git`，關鍵字是 regex。
- 右側預覽有行號，捲到命中的行並反白。
- Enter 在新分頁執行 `nvim +行號 檔案`，分頁名稱是 `檔名:行號`；Esc 關閉。
- 需要 `rg`（ripgrep），以及 quick-open 的 `pick.sh`（兩個 mod 共用）。

### 點擊 `path:line`

裝了 quick-open 後，Herdr 第一次載入它時會自動把它加進目前版面的 `link_handlers`，不用另外設定。

- Ctrl+點擊 Herdr 認得的檔案路徑：`file:line`、`file:line:col`、`#L12` 等。新分頁名稱是 `檔名:行號`，
  從檔案所在的 git repo 根目錄（不在 repo 裡就是檔案的資料夾）啟動，離開 nvim 分頁就會關閉。
- 這些交回 Herdr 原本的開啟方式：圖片、PDF、Office 文件、壓縮檔、影音、字型、執行檔等，資料夾，以及遠端機器上終端裡的路徑。
- Home 的終端不屬於任何 Space，從那裡點擊時用 `tab.new` 開在目前的 Space，離開 nvim 後會留下 shell。

## 它會執行什麼

- 用 `hc run --bg --keep --no-parent --outlive-parent --label herdr.sidebar=1 --cwd ~`
  啟動 Home 的終端，並用 `hc get` 檢查終端是否已經結束。
- 新增、移除 Home 分頁時，只會修改這個版面（`layout.set`）。
- 「Move to space」會用 `hc label` 替終端加上 `herdr.space`／`herdr.tab` 標籤（並移除 `herdr.sidebar`），讓 Herdr 把它收進該 Space。
- 三個功能都用 `open.sh` 開檔。Quick open 和 Search in project 用 `hc run --bg --rm` 在一個不屬於任何 Space 的隱藏終端執行 `pick.sh`（fzf），並在對話框中顯示；
  選好後用 `hc run --keep --label herdr.space=… --label herdr.tab=<新 id> -- nvim <檔案>` 開新分頁，
  再用 `tab.rename`、`tab.select` 命名並切過去。遠端機器上的 Space 改用 `tab.new`（離開 nvim 後會留下 shell）。
- 點擊路徑時，`link.js` 用 `setsid -f` 在背景執行 `open.sh` 後立刻回傳；Herdr 要等 handler 回傳後才會把新終端收成分頁。
- 不會連網。home-side 不會讀取 Herdr 設定資料夾以外的檔案；quick-open 會讀取目前專案的檔案清單和預覽內容。

## 檔案

```
layouts/home.json        版面（"Herdr Home"），以 Herdr 的 main 為基礎
mods/home-side/          側邊欄：Herdr 的 sheet-side，加上 Home
  home.js                Home 入口和 Home 的分頁列
  back.js                從側邊欄切換 Space／Agent 時先離開 Home
mods/quick-open/         Quick open：fzf 搜尋檔案，在新分頁用 nvim 開啟
  main.js                找專案根目錄、啟動 fzf 終端、顯示對話框
  pick.sh                在終端裡跑 fzf（files／grep 兩種模式），開啟選中的檔案
  open.sh                在新分頁用 nvim 開檔（可帶行、欄），離開 nvim 分頁就關閉
  link.js                Ctrl+點擊終端裡的路徑時呼叫 open.sh
mods/quick-grep/         Search in project：rg 搜尋內容，跳到 file:line
  main.js                quick-open/main.js 的複本，只有 MODE 不同（mod 不能互相 import）
RECIPE.md                從零重建的說明（英文）
preview.png              截圖
```

## 注意事項

- 以 Herdr 0.1.21 製作。`home-side` 以該版 `sheet-side` 為基礎，不會跟著 Herdr 之後對側邊欄的更新。
- 圖示使用 Herdr 內建的檔案（`frame/welcome/`、`mods/pane/`、`mods/tabs/`、
  `mods/sheet-tabs/`、`mods/workspace-chrome/`）。
- 即使目前顯示的 Space 在其他機器上，Home 的終端也一律在本機啟動。
- Home 的分頁列沒有 Files / Changes 按鈕。
