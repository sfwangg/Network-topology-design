# 即時共享服務

前端按「共享」、開啟邀請或有已建立的連結時載入 client.mjs。請使用公開範例測試。不要將密碼、金鑰、邀請連結、WebSocket 訊息或圖面寫入日誌。

## 分享與會議

兩種模式都使用 WSS。Worker 以既有 Secret `MEETING_PASSWORD` 驗證主持人，未設定時無法建立分享或會議。主持人密碼只用於服務端驗證及瀏覽器本機管理憑證加解密，避免寫入前端或版本控制。會議模式仍由服務端處理圖面與版本，六位數會議碼須另外告知，參加者由主持人核准。下列加密與權限規則適用於新版分享模式。

- **建立**　每條連結使用獨立的 DiagramRoom。先以 `authorizeShare` 驗證主持人，收到 `authorized` 後才用 `publishSecure` 傳送密文。拒絕舊版建立請求。有效期為 30 分鐘、1 小時（預設）、4 小時、1 天、3 天或 7 天，不能續期。
- **範圍**　預設完整圖面，含隱藏資料。精簡拓撲以允許清單重建設備代號、類型、座標與連線，僅限建立時可見的設備及線路。重新同步會再比對原來的圖層與清單。精簡模式不提供編輯驗證值。
- **加密**　新連結的網址片段含房間 ID、檢視票證及獨立隨機秘密。前端讀取後清除網址片段。分享密碼和該秘密在瀏覽器以 PBKDF2-SHA256（600,000 次）衍生內容金鑰。每次用 AES-256-GCM 加密完整圖面，使用新隨機 96 位元 IV，驗證資料包含連結 ID 與修訂號。Worker 不接收內容金鑰、片段秘密或分享及編輯密碼原文。
- **驗證**　檢視與編輯使用分開的 PBKDF2 鹽值前綴和檢視票證。Worker 分別保存管理金鑰、票證及檢視和編輯證明的 SHA-256 摘要。證明本身等同登入憑證，須妥善保護。先以 `watch` 驗證檢視權，再用 `unlockEdit` 取得該連線的編輯權。每條連線驗證失敗三次即中斷，同一分享在 60 秒計數期間失敗 15 次即暫停驗證，直到該期間結束。另記錄檢視及失敗的累計次數與最近時間，僅管理端可查閱。
- **管理**　新連結的管理金鑰、票證、內容金鑰、片段秘密與範圍以建立時的主持人密碼加密後放入本機 localStorage，重新整理後須在原瀏覽器解鎖。只有具備管理金鑰的建立者可用 `revoke` 終止連結。到期或終止會斷線並清除線上副本與存取統計。若遺失本機憑證，只能等候到期。
- **同步**　預設每 30 秒合併變更，也可手動或暫停。單張圖面加密前上限 512 KiB。每次傳送加密快照，伺服器比對基準版本。編輯者儲存後會停止原圖同步，建立者須明確指定要覆蓋的修訂號。編輯不會回寫建立者的本機原圖。rev 從 0 開始，bytes 累計成功寫入的密文欄位 JSON 位元組數，含初次建立。
- **相容性**　舊連結仍按原檢視條件開啟，僅供檢視，無法同步、編輯或由訪客終止。舊副本與本機管理憑證未自動加密。建議建立者結束後重新建立。

## 部署

先更新 Worker，再發布 GitHub Pages。新版前端遇到舊 Worker 時會停止建立分享。部署後請使用者重新整理網頁。

- GitHub Pages 的 index.html 使用同一版本的 live/client.mjs、live/links.mjs、live/protection.mjs、live/changes.mjs、live/presence.mjs、live/versions.mjs 和 live/qrcode.mjs。
- Worker 名稱為 network-sketch-live，主模組為 worker.mjs，另一個模組為 changes.mjs。部署時保留兩個模組的檔名與相對路徑。
- 設定 ROOMS 為本 Worker 的 Durable Object 綁定，類別為 DiagramRoom。首次部署時以 v1 遷移建立 SQLite 類別，後續更新保留綁定及既有類別。
- CONNECTIONS 使用 Cloudflare rate limit binding，每個來源 IP 每 60 秒允許 30 次建立、30 次加入連線。TEST_ORIGIN 僅供本機測試。正式環境限制瀏覽器來源為 https://sfwangg.github.io。
- 服務提供 GET /health 及 WebSocket /v1/new、/v1/{roomId}。會議加入者必須提供邀請金鑰與會議碼，主持人核准後才可讀取資料。存取角色與圖面修訂版由房間管理。到期時間由 Durable Object alarm 管理，每次寫入也會驗證期限。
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
