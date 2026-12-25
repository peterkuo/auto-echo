# auto-echo 專案規範

- 本專案為 `webapp-kit` 規範下的獨立靜態 Web App，資料夾、GitHub 儲存庫與 Pages 路徑一致：`auto-echo`。
- 使用繁體中文（台灣）撰寫內部交接、知識庫與對話回覆；公開介面預設英文並支援完整 18 語系。
- 視覺與互動遵循 `../webapp-kit/docs/TASTE.md`：極簡磁帶波形美學、低彩度暖紙底色＋深橄欖橄欖灰觀景窗、等寬數字絕不抖動、拒絕 emoji 圖示。
- 分享按鈕依 **R053** 歸類為「純個人即時練習工具」，置於 **「？」說明頁頂端**，不增加主頁按鈕。

## 專案例外與重點

- **Beta 發表標記**：`version.js` 嚴格保持 `const RELEASE = 'v001';` 以相容 `sw.js`、`history.mjs`、`verify.mjs`；頁首 `#version` 畫面顯示為純文字 `v001 · Beta by TaiOne`（不可點擊、可選取）。
- **音訊隱私底線**：永遠只保留**單一一句**於瀏覽器 RAM（Object URL），覆蓋、清除或離開頁面即 `revokeObjectURL`；絕不將音訊或波形寫入 `localStorage`、`IndexedDB`、Cache API 或上傳任何伺服器。
- **防回授硬性護欄**：`PLAYING` 與 `COOLDOWN`（預設 `400ms`）狀態下 `vadAllowedForState(state)` 強制回傳 `false`，絕不允許播音觸發自錄死循環。
- **禁止無聲音訊防休眠**：不播放任何無聲循環音訊；`<audio playsinline>` 僅於使用者明確啟動或重播時播放錄音內容。
- **離線外部連結白名單**：`tools/verify.mjs` 僅精確放行 R042 `https://peterkuo.github.io/webApps/` 與意見許願箱 `https://peterkuo.github.io/webApps/feedback/?...` 前綴，其餘外部 `href`/`src` 與 CDN 一律禁止。
