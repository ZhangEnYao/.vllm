# vllm 文件 repo

這個 repo 存放 vllm 的導讀文件，以及文件所依據的上游 repo。每個上游 repo 都是 submodule，記錄的 commit 就是文件描述的版本，所以任何一個 commit 都同時包含「這版文件」和「它描述的程式碼版本」。結構和 ai-studio/llm-d 相同。

## 閱讀

用瀏覽器直接開 `documentation/` 裡的 HTML。頁面是單一檔案，不需要伺服器。

## 追上游的流程

1. 在 clone 裡更新，clone 會留在原本的分支上：`git -C vllm pull --ff-only`
2. 看這段期間上游改了什麼：`git diff --submodule=log vllm`
3. 依變更修改 `documentation/` 裡的文件。
4. 一起 commit：`git add vllm documentation && git commit`

## 查看文件依據的版本

- 目前記錄的 commit：`git ls-tree HEAD vllm`
- 某份文件最後一次更新時記錄的 commit：`git ls-tree $(git log -1 --format=%H -- documentation/<檔名>) vllm`
- 切過去看：`git -C vllm checkout <sha>`；看完用 `git -C vllm switch main` 回來。

## 加入其他上游 repo

已經有 clone 的話，先把它移到這個資料夾底下，再執行下面兩行，不會重新下載：

```
git submodule add -b <分支> <origin 網址> <資料夾>
git config -f .gitmodules submodule.<資料夾>.ignore dirty
```

## 注意

- **不要執行 `git submodule update`，也不要設 `submodule.recurse=true`。** 它會把 clone 切到記錄的 commit，變成 detached HEAD。更新方向一律是「clone → 這個 repo」：在 clone 裡 pull，再回到這裡 `git add`。
- **每個 submodule 都設了 `ignore = dirty`。** clone 裡未 commit 的修改不會出現在這個 repo 的 `git status`，要到該 clone 裡查看。
- **各 clone 的 `.git` 仍是自己資料夾裡的目錄。** 刪掉這個 repo 的 `.git`，不會影響任何 clone。
- 要開發 vllm 本身時，用編輯器直接開 `vllm/` 這個資料夾，go.mod、CLAUDE.md 等設定都在那裡。
