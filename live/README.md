# 即時共享服務

前端按「共享」、開啟邀請或有已建立的唯讀連結時載入 client.mjs。邀請金鑰放在網址的 fragment，六位數會議碼由主持人另外告知。每個分頁保留自己的恢復憑證，資料同步使用加密 WebSocket 連線。服務端可以讀取圖面，沒有端對端加密。請勿將邀請連結、會議碼、連線訊息或客戶資料寫入日誌。以公開範例測試。

## 分享與會議

每條唯讀連結都使用獨立的 DiagramRoom。建立者的管理金鑰只保存在建立端的 localStorage 和伺服器上。網址片段只有檢視票證。檢視端無法操作會議、變更圖面或延長期限。伺服器按建立時間設定 1、3 或 7 天的固定期限，每次存取再次檢查，提前結束會立即斷開連線並清除分享資料。

分享密碼和編輯密碼只在新建連結時設定。瀏覽器用 PBKDF2-SHA256（600,000 次，含該連結票證的鹽值）產生 192 位元驗證值。Worker 保存驗證值，通過驗證後才會傳送圖面並計入在線人數。同一連線輸錯三次會中斷。驗證值可用來登入，請視同密碼保護。

已完成 watch 的檢視者可用 revokeView 並明確傳送 confirm=true 終止分享。未設定編輯密碼時所有已進入的檢視者都能確認終止，包含既有連結。若有編輯密碼，Worker 會驗證編輯密碼的衍生值，與 unlockEdit 共用錯誤次數上限，但不授予編輯權。建立者與已驗證的編輯者仍用 revoke。

設定編輯密碼時使用 publishEditable，編輯驗證值使用獨立的 nds-edit-v1 鹽值前綴。檢視者先完成 watch，再用 unlockEdit 驗證。編輯權只存在該 WebSocket 的附件，允許儲存及終止該連結。儲存時核對基準版本，編輯後禁止建立端自動覆蓋。建立端須明確指定要覆蓋的修訂號。編輯者的變更只在按下儲存時送出，不會同步回建立者的本機圖面。

唯讀同步只提供「每 30 秒」（預設）和「手動」。舊連結的即時、5 秒或未設定頻率一律按 30 秒處理，保留原有暫停狀態。計時期間只保留最後一份圖面。雙方支援增量更新、基準版本一致且差異較小時傳送 delta，初次建立、無基準、順序變動或版本不符時改送完整圖面。舊版檢視端仍收到完整圖面。管理端透過 WebSocket 接收在線連線數變動，沒有定時輪詢。

連結的 rev 從 0 開始，updated 為 Worker 最後成功儲存的時間。bytes 累計初始圖面及成功寫入的 data 或 ops JSON 的 UTF-8 位元組數，排除封包標頭、檢視下載與失敗重試。舊連結缺少統計時從下次更新起算。

會議建立時由 Worker 驗證主持人密碼。設定 Cloudflare Worker Secret `MEETING_PASSWORD`，後續發布時須保留這個繫結。未設定時無法建立會議。不要把密碼放入前端、程式碼、測試資料或日誌。受邀者使用會議碼及主持人核准流程。

## 部署

先更新 Worker，再發布 GitHub Pages。舊版 Worker 無法建立包含編輯密碼的連結。

- GitHub Pages 的 index.html 使用同一版本的 live/client.mjs、live/links.mjs、live/changes.mjs、live/presence.mjs、live/versions.mjs 和 live/qrcode.mjs。
- Worker 名稱為 network-sketch-live，主模組為 worker.mjs，另一個模組為 changes.mjs。部署時保留兩個模組的檔名與相對路徑。
- 設定 ROOMS 為本 Worker 的 Durable Object 綁定，類別為 DiagramRoom。首次部署時以 v1 遷移建立 SQLite 類別，後續更新保留綁定及既有類別。
- CONNECTIONS 使用 Cloudflare rate limit binding，每個來源 IP 每 60 秒允許 30 次建立、30 次加入連線。TEST_ORIGIN 僅供本機測試。正式環境限制瀏覽器來源為 https://sfwangg.github.io。
- 服務提供 GET /health 及 WebSocket /v1/new、/v1/{roomId}。加入者必須提供邀請金鑰與會議碼，主持人核准後才可讀取資料。存取角色與圖面修訂版由房間管理。到期時間由 Durable Object alarm 管理，每次寫入也會驗證期限。
- 使用 Node.js 24 在專案根目錄執行 `node --test live/room.test.mjs live/links.test.mjs`。部署後另以兩個獨立瀏覽器工作階段驗證申請、權限異動、雙向同步、重新連線、結束及舊連結失效。

## 即時指標與斷線復原

主持人預設為簡報者，可將簡報交給支援交接的線上編輯者。主持人可收回簡報，受指定者可交還。當簡報者離線或失去編輯權，房間會重設簡報者。只有目前的簡報者可發送視角。伺服器從連線取得身分，只向已核准的成員轉送雷射筆軌跡，忽略舊版送出的一般游標。編輯提示只帶設備 ID，接收端從圖面取得名稱與位置。雷射筆與編輯提示不寫入資料庫，也不改變圖面版號。最近 20 筆變更的摘要和定位參照只留在分頁記憶體中。

已產生但未獲確認的編輯操作會與恢復憑證暫存於 sessionStorage。重連後先比對成員 ID 和最近確認的交易，再以原交易 ID 重試尚未送達的變更。若角色降為僅檢視、成員 ID 改變、交易有衝突或會議結束，便不再提交該筆修改。

## 會議版本

每個房間各有一個 SQLite versions 表，版本只包含共享圖面與摘要，不包含會議碼、參與者憑證或權限。伺服器以連線綁定的主持人身分驗證 versions 請求。清單只讀取摘要，選取預覽時才傳回一張完整圖面。儲存名稱最長 60 個字，編輯者記錄最後一筆同步修改的成員。

起始圖面固定保留，其餘分別保留最近 12 個自動版本、20 個命名版本與 10 個還原前備份。第一筆新修改會設定房間鬧鐘，5 分鐘後存檔，累積 20 次修改時會提早存檔。手動存檔與還原會重設計數。沒有變更時不建立重複快照。鬧鐘以會議期限為上限，共享結束或到期時一併清除所有資料。

還原時伺服器再次核對預覽時的修訂號，在同一個 SQLite 交易內備份現況並切換圖面。只有交易成功後才廣播完整圖面。修訂號維持遞增，每次還原還會遞增 generation，防止離線分頁重送還原前的修改。客戶端收到新一代圖面時清空待送佇列與個人復原紀錄。發布後請所有共享成員重新整理至最新版再使用還原。

## 估算 WebSocket 訊息數

以每個分頁實際送到伺服器的訊息為單位。單一動作可能送出多則訊息，多個欄位的修改也能合併在一則訊息內。

| 訊息 | 傳送時機 |
| --- | --- |
| presence（雷射筆） | 一般游標不傳送。其他已核准成員在線時，主持人和編輯者使用「討論」的雷射筆，每 250 毫秒合併傳送一次，包含最後位置和最多 5 個沿途取樣點。停止移動後沒有新的訊息，紅點會在接收端自行消失。 |
| presence（簡報與編輯） | 編輯提示與簡報視角維持原有的 100 毫秒合併間隔。成員名單改變也會重新發布視角。 |
| lock、preview | 拖曳設備時先要求鎖定，位置預覽間隔至少 110 毫秒。 |
| edit | 圖面修改通常在最後一次變動約 150 毫秒後合併提交，也包含復原和重做。 |
| ping | 連線後約每 25 秒送一次文字保活訊息，包含僅檢視和等候中的分頁。 |
| versions | 主持人載入清單、選取預覽、手動儲存及還原時送出。自動存檔在房間內處理，瀏覽器不必輪詢。 |
| 會議操作 | 加入、重連、核准、變更權限、交接簡報、離開與結束會議時依操作傳送。 |

例如一人持續使用雷射筆 10 分鐘，每秒約 4 則，約有 4 × 600 = 2,400 則傳入訊息。實際用量需依各人活動時間與其他訊息另計。依 [Durable Objects 計費規則](https://developers.cloudflare.com/durable-objects/platform/pricing/)，此例折合約 120 次計費請求。伺服器向其他人轉送不會加倍，統計面板仍顯示原始訊息數。建立連線、計算時間、儲存讀寫等另計。[Workers 計費規則](https://developers.cloudflare.com/workers/platform/pricing/)將初始連線算一次請求，後續每則 WebSocket 訊息不另算 Workers 請求。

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
