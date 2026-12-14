# 即時共享服務

前端按「共享」或開啟邀請時才載入 client.mjs。邀請金鑰放在網址的 fragment，六位數會議碼由主持人另外告知。每個分頁保留自己的恢復憑證，資料同步使用加密 WebSocket 連線。服務端可以讀取圖面，沒有端對端加密。請勿將邀請連結、會議碼、連線訊息或客戶資料寫入日誌。以公開範例測試。

## 部署

- GitHub Pages 的 index.html 使用同一版本的 live/client.mjs、live/changes.mjs、live/presence.mjs 和 live/qrcode.mjs。
- Worker 名稱為 network-sketch-live，主模組為 worker.mjs，另一個模組為 changes.mjs。部署時保留兩個模組的檔名與相對路徑。
- 設定 ROOMS 為本 Worker 的 Durable Object 綁定，類別為 DiagramRoom。首次部署時以 v1 遷移建立 SQLite 類別，後續更新保留綁定及既有類別。
- CONNECTIONS 使用 Cloudflare rate limit binding，每個來源 IP 每 60 秒允許 30 次建立、30 次加入連線。TEST_ORIGIN 僅供本機測試。正式環境限制瀏覽器來源為 https://sfwangg.github.io。
- 服務提供 GET /health 及 WebSocket /v1/new、/v1/{roomId}。加入者必須提供邀請金鑰與會議碼，主持人核准後才可讀取資料。存取角色與圖面修訂版由房間管理。到期時間由 Durable Object alarm 管理，每次寫入也會驗證期限。
- 使用 Node.js 24 在專案根目錄執行 `node --test live/room.test.mjs`。部署後另以兩個獨立瀏覽器工作階段驗證申請、權限異動、雙向同步、重新連線、結束及舊連結失效。

## 即時指標與斷線復原

presence 訊息包含圖面座標以及主持人的可見範圍。伺服器只轉送給已核准的成員，身分取自連線，僅主持人能發送視角。這些訊息不寫入資料庫，也不改變圖面版號。前端以 100 毫秒為間隔彙整指標更新。變更摘要只留在記憶體中。

已產生但未獲確認的編輯操作會與恢復憑證暫存於 sessionStorage。重連後先比對成員 ID 和最近確認的交易，再以原交易 ID 重試尚未送達的變更。若角色降為僅檢視、成員 ID 改變、交易有衝突或會議結束，便不再提交該筆修改。

## QR Code

qrcode.mjs is from qrcode-generator 2.0.4 by Kazuhiko Arase. QR codes are generated locally in the browser.

MIT License

Copyright (c) 2009 Kazuhiko Arase

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
