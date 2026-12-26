# 專案交接（auto-echo）

## 目標與使用情境
- **自動跟讀復讀機（Auto Echo）**：極簡磁帶波形美學的免按鍵語音復讀機，供外語跟讀、發音自我檢查與背稿使用。
- 目標裝置：全裝置支援（行動裝置單手直握優先，桌面支援滑鼠與 `Space` / `R` / `Esc` / `Ctrl+S` 快捷鍵）。
- 分享按鈕（R053）：純個人即時練習工具，置於「？」說明頁頂端。

## 使用者已確認的偏好、專案例外及原因
- 2026-12-25 一次性授權建立並完整發布 `v001 · Beta` 至 `peterkuo/auto-echo` 與 GitHub Pages，公開目錄走投遞箱 `directory-queue.mjs` / `publish-app.mjs --publish --queue`。
- 2026-12-26 依 `docs/REVIEW.md` 授權批次修繕並升級至 `v002`（頁首顯示 `v002 · Beta by TaiOne`）：消除錄音中 60fps SVG DOM 重建、反轉靈敏度滑桿為直覺方向（右滑＝更靈敏）並修復 `range` 聚焦時 `Space`/`R` 快捷鍵、播回時自動裁切尾端等待空白並同步裁切波形與句長、消弭播音中雙 Stop 衝突（右鍵改低調線框「略過」）、收緊 `.deck` 垂直呼吸感與獨立「設定」標題順序，以及補齊 R098 Top Layer Toast、R099 重設／清除 Undo 與 R100 44px 滑桿熱區。
- `version.js` 為 `'v002'`，頁首純文字顯示 `v002 · Beta by TaiOne`。
- 純記憶體單一錄音（Object URL），播音期間強制關閉 VAD＋預設 `400ms` 冷卻期防回授死循環，相容 iOS Safari `audio/mp4` 與桌面 `webm`。

## 檔案分工、資料保存、版本與快取機制
- `index.html`、`style.css`、`app.js`：極簡磁帶波形 UI、VAD 狀態機、Oscillograph Canvas、防禦性錯誤橫幅。
- `locales.js`、`tools/directory-names.json`：完整 18 語系翻譯與公開目錄在地名稱。
- `site.js`、`sw.js`、`download.js`、`versions.js`、`version.js`：雙軌更新（瀏覽器自動 / 主畫面手動，聆聽中阻擋重載）、離線單檔下載、GoatCounter 正式站瀏覽統計、按需歷史版本。
- 資料保存：音訊**純記憶體**不落地；`localStorage` 僅保存 `auto-echo.language` 與 `auto-echo.prefs.v1`（`schemaVersion: 1`，全程 `try/catch` 容錯）。

## 單檔離線版產生與驗收、授權和素材來源
- 以 `node tools/offline.mjs` / `node tools/prepare-preview.mjs` 產生 `offline.html`，內嵌完整 CSS、JS 與 MIT License；僅保留 R042 `otherApps` 與意見許願箱精確前綴連結。
- 自繪磁帶波形圖示（`tools/icons.mjs` → `icons/app-{180,192,512}.png`），系統字型，零外部 CDN。詳見 `docs/RIGHTS.md`。

## 本次更新的通用偏好與範本同步狀態
- 2026-12-25 依據 `webapp-kit` 最新 `AGENTS.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md` 與 `docs/TASTE.md` 建置，保留 `.webapp-kit` 基準與 `docs/WEBAPP-RULES.md` 快照。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- 本機 `catalog.local`：已執行 `node tools/catalog.mjs --add auto-echo "自動跟讀復讀機"`（`--refresh` 時本機清單服務未啟動，待服務重啟或發布後補刷）。
- GitHub 公開 `webApps` 目錄：待 `gh-throttle` 全域冷卻（至 `2026-12-25T09:08:29.923Z`）結束並建立公開倉庫後，走投遞箱 `directory-queue.mjs enqueue` 同步。

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node ../webapp-kit/tools/stability-lint.mjs auto-echo
node ../webapp-kit/tools/stability-smoke.mjs auto-echo
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/auto-echo`（公開，`main` 分支根目錄發布 Pages）
- 正式網址：`https://peterkuo.github.io/auto-echo/`

## 如何查核線上版本與本機待發布內容
- 線上：`https://peterkuo.github.io/auto-echo/version.js` 與頁首 `v001 · Beta by TaiOne`。
- 本機：`git status --short --branch`、`git rev-parse HEAD`、`git ls-remote origin refs/heads/main`。

## 統計、搜尋驗證及索引狀態
- GoatCounter 端點 `https://taione.goatcounter.com/count`，固定路徑 `/auto-echo/`（僅正式站線上觸發，不含私人參數與音訊）。
- Google Search Console：尚未個別驗證。

## 已測項目與結果、實機待測項目
- `node --test tools/verify.mjs`（v002）：**19/19 通過**（含 18 語系、離線白名單、SW 雙軌更新、GoatCounter 隱私隔離、歷史封存防護、控制項零孤兒、VAD 護欄、MIME 協商、靈敏度滑桿反轉、尾端靜音裁切與錄音迴圈防 SVG 重建回歸測試）。
- `node ../webapp-kit/tools/stability-lint.mjs auto-echo`（v002）：**PASS（0 error, 0 warn）**。
- `node ../webapp-kit/tools/stability-smoke.mjs auto-echo`（v002）：**PASS（5/5 gates）**。
- 無頭瀏覽器補充驗收（桌面 `1280×800`、手機 `390×844`、`de` 最長字、`ar` RTL、`?` 設定保存／重設與無麥克風容錯、`file://` 離線單檔）：**8/8 通過（`console.error = 0`、`pageerror = 0`、無水平溢位）**；並已目視檢查桌面與手機繁中截圖。
- **實機待測**：iPhone Safari 外放與耳機回授測試、`audio/mp4` 連續跟讀、靜音鍵／鎖屏／切換 App 恢復、主畫面安裝與手動更新。

## 已知限制與下一步
- `file://` 開啟 `offline.html` 時，瀏覽器可能限制麥克風權限（屬安全性規範）。
- 下一步：依實機回饋微調預設靈敏度與起音門檻；轉正式版（移除 `Beta` 標記）前須通過 5 角色黑盒假人驗貨（Persona QA）。
