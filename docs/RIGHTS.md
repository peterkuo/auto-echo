# auto-echo 素材與授權

起始程式、通用翻譯與工具來自本機 webapp-kit，保留原 MIT 授權聲明。所有介面圖示（SVG 線條圖示）與應用程式圖示（`tools/icons.mjs` 產生之類比磁帶波形 PNG：180、192、512 px）皆為本專案自行繪製，字型使用系統預設字型，零外部 CDN 與第三方套件。TaiOne 僅作個人筆名，商標已查核過，不再重複查核。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| 範本框架、SW、離線打包與歷史封存工具（來自 `webapp-kit`） | TaiOne · MIT License | 保留原版權與 MIT 全文 | `LICENSE`、`offline.html`、`2026-12-25` |
| `app.js`、`style.css`、波形引擎、VAD 護欄與 `tools/icons.mjs` 自繪圖示 | TaiOne · MIT License | 可修改與再散布，須保留授權全文 | `LICENSE`、`README.md`、`2026-12-25` |
| 18 語系文案（`locales.js`、`tools/directory-names.json`） | TaiOne · MIT License | 保留授權聲明 | `LICENSE`、`2026-12-25` |

## 歷史版本

每次封存核對原版 LICENSE、第三方素材與再散布條件，保留原始署名及完整授權。封存自乾淨的單檔，為隔離偏好、限制連線與下載加入必要程式，未新增外部服務。歷史檔不載入統計，排除重大風險版時也要撤下檔案。

## 麥克風與隱私聲明

錄音僅透過瀏覽器本機 `MediaDevices.getUserMedia` 與 `MediaRecorder` 在記憶體內暫存**單一一句**，覆蓋、清除或離開頁面即釋放 Object URL，不寫入硬碟、資料庫或任何遠端伺服器。`localStorage` 僅記錄介面語言與數值設定（`auto-echo.language`、`auto-echo.prefs.v1`）。

## 瀏覽統計（2026-12-25）

正式站以 [GoatCounter 計數端點](https://www.goatcounter.com/help/pixel) 統計連線瀏覽。未散布第三方統計程式。固定路徑 `/auto-echo/` 與標題，排除網址參數、音訊、操作與輸入。服務會處理 IP 與瀏覽器資訊以辨識工作階段。見[隱私說明](https://www.goatcounter.com/help/privacy)和[使用條款](https://www.goatcounter.com/help/terms)。公開說明見 README，下載版不啟用。
