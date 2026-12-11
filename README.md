# vllm 文件 repo

這個 repo 存放 vLLM 的導讀文件，以及文件所依據的 vllm 原始碼。`vllm/` 是 submodule，它記錄的 commit 就是文件描述的版本，所以任何一個 commit 都同時包含「這版文件」和「它描述的程式碼版本」。結構和 ai-studio/llm-d 相同。

## 閱讀

線上版：<https://zhangenyao.github.io/.vllm/>。main 上的 `documentation/*.html` 有變更時，`.github/workflows/pages.yml` 會自動重新發佈。

在本機閱讀時，用瀏覽器直接開 `documentation/` 裡的 HTML。頁面是單一檔案，不需要伺服器，兩頁互相連結。

- `documentation/vllm-architecture.html`：架構全解與 Feature × Release 盤點。這是 Claude Doc 的離線副本；要留言或填「導入狀態」欄，到[線上版](https://claude.ai/artifact/L1gM1ycXSzaN3vZemxjhNa)。
- `documentation/vllm-animations.html`：動畫圖解，28 個可逐步播放的場景。

## 目錄

```
.github/workflows/pages.yml        把 documentation/*.html 發佈到 GitHub Pages（不抓 submodule）
.gitmodules                        vllm submodule（ignore = dirty）
documentation/
  vllm-architecture.html           由 tools/architecture/wrap.py 產生，不要直接改
  vllm-animations.html             由 tools/animations/build.py 產生，不要直接改
  tools/
    architecture/wrap.py           把 Claude Doc 的 HTML 匯出包成完整頁面
    architecture/page.html         頁面樣板
    architecture/widgets/*.jsx     文件裡兩張嵌入圖的原始碼（匯出時會被拿掉，由 wrap.py 畫回去）
    animations/                    動畫頁原始碼：src/（每個場景一個檔案，在 src/scenes/）、build.py、check.sh
    animations/renamed-anchors.json  改過名的場景與章節錨點（舊 → 新）；build.py 把它放進頁面，讓舊連結（例如 #tp）轉到新錨點，wrap.py 用它改寫連到動畫頁的連結
vllm/                              submodule：vllm-project/vllm
```

## 追上游的流程

1. 在 clone 裡更新，clone 會留在 main：`git -C vllm pull --ff-only`
2. 看這段期間上游改了什麼：`git diff --submodule=log vllm`
3. 依變更修改文件：
   - 架構文件：在 Claude Doc 上改，包括開頭「本文以 vLLM main @ …」的版本基準。改完把 Claude Docs 匯出的 HTML（或匯出工具的原始 JSON 結果）存成檔案，執行 `python documentation/tools/architecture/wrap.py <匯出檔>`。嵌入圖有改的話，先把新的 JSX 存成 `documentation/tools/architecture/widgets/<node id>.jsx`。
   - 動畫：改 `documentation/tools/animations/src/`，再執行 `python documentation/tools/animations/build.py`。
4. 一起 commit：`git add vllm documentation && git commit`

## 檢查動畫

- `bash documentation/tools/animations/check.sh test`：建一份到 `documentation/tools/animations/distribution/`，印出自動檢查結果（錯誤、警告、文字溢出、文字重疊），四個陣列都是空的才算通過。多人同時檢查時，設 `ANIMATIONS_OUTPUT=distribution-<名稱>` 建到自己的資料夾。
- `bash documentation/tools/animations/check.sh screenshot <場景 id> <步驟>`：用 headless Chrome 截圖到 `documentation/tools/animations/screenshots/`。
- `distribution/` 裡的版本連到線上版文件，是發佈到 claude.ai 用的。`distribution*/` 和 `screenshots/` 不進版控。

## 查看文件依據的版本

- 目前記錄的 commit：`git ls-tree HEAD vllm`
- 某份文件最後一次更新時記錄的 commit：`git ls-tree $(git log -1 --format=%H -- documentation/vllm-architecture.html) vllm`
- 切過去看：`git -C vllm checkout <sha>`；看完用 `git -C vllm switch main` 回來。

## 注意

- **不要執行 `git submodule update`，也不要設 `submodule.recurse=true`。** 它會把 clone 切到記錄的 commit，變成 detached HEAD。更新方向一律是「clone → 這個 repo」：在 clone 裡 pull，再回到這裡 `git add`。
- **submodule 設了 `ignore = dirty`。** clone 裡未 commit 的修改不會出現在這個 repo 的 `git status`，要到 `vllm/` 裡查看。
- **`vllm/.git` 仍是 clone 自己的目錄。** 刪掉這個 repo 的 `.git`，不會影響 clone。
- 要開發 vllm 本身時，用編輯器直接開 `vllm/` 這個資料夾，`pyproject.toml`、`AGENTS.md` 等設定都在那裡。
- `ai-studio/llm-d/vllm` 是另一份獨立的 clone，跟這裡無關。
