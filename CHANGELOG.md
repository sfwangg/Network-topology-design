# 變更記錄

## v1.0.25（2026-12-13）
- 新增「機櫃」模式。依目前圖面的設備位置和機櫃編號分組，按層位顯示正面、背面與未指定前後的設備。可切換精簡和完整層位，查看重疊與待配置設備，點選設備即可回到繪圖修改。
- 總部＋分點範例與下載用 JSON 加入兩座示範機櫃。既有圖面保留原資料。
- 每台設備可新增多個自訂 TAG。按 Enter 或「＋」加入，按「×」移除。討論模式顯示唯讀標籤。

## v1.0.24（2026-12-13）
- 在設備的「序號與位置」新增「擺放位置」，可選「前」、「後」或「前+後」。預設留空，再按一次已選項目即可清除。選擇會隨圖面和 JSON 儲存，也可在討論模式的設備摘要查看。

## v1.0.23（2026-12-13）
- 設備屬性的「序號與位置」預設收合。點開即可查看或編輯序號、位置、機櫃編號和機櫃層位。名稱、版本、類型和型號維持可見。

## v1.0.22（2026-12-13）
- 設備屬性第一列並排顯示「名稱」和「版本」，第二列單獨顯示「序號 S/N」。
- 在「類型」和「型號」下方新增「位置」、「機櫃編號」和「機櫃層位」。每台設備可分別填寫，層位可填 `U12` 或 `U12–U13`。這些資料會隨圖面和 JSON 儲存，也可在討論模式的設備摘要查看。

## v1.0.21（2026-12-13）
- 隱藏快速輸入列時，「使用說明」按鈕固定在整個視窗最右下角；右側面板底部留出空間，捲到底不會被按鈕擋住；面板開著時縮放按鈕回到原位

## v1.0.20（2026-12-13）
- 所有設備新增「版本」欄位（在序號 S/N 下方），會顯示在圖上設備名稱下方（與 S/N 同一行）、右側摘要、PNG／SVG／PowerPoint 匯出及 PPT 設備表
- 快速輸入可用 `FW1 ver R81.20 Take 89` 填版本
- 匯入設定檔時自動帶入版本：Palo Alto（PAN-OS）、FortiGate（FortiOS）、Aruba CX（ArubaOS-CX）；Check Point 的 log 若含 `show version all` 會讀 Gaia 版本與 Take

## v1.0.19（2026-12-13）
- 連線「線材」新增「其他」：畫成洋紅色點虛線，可另填線材名稱（例如 DAC、AOC、Console、無線橋接），名稱會顯示在線上標籤、圖例與 PPT 表格
- 快速輸入的 `#` 標籤寫 DAC、AOC、Twinax、Console、Serial、無線 會自動設成「其他」並帶入名稱，例如 `SW1 - SW2 #10G DAC`

## v1.0.18（2026-12-13）
- 標註筆新增橘、紫、粉紅三色（共 7 色：紅、橘、綠、藍、紫、粉紅、黑）
- 螢光筆可選顏色：黃、綠、粉紅、藍；討論模式右側面板新增「螢光筆顏色」，點色塊會直接切到螢光筆
- 顏色選擇會記住；匯出 PNG／SVG／PowerPoint 都保留各自的顏色

## v1.0.17（2026-12-13）
- 討論模式新增「雷射筆」（快捷鍵 L）：簡報時指給客戶看用，紅色光點加拖尾，約一秒後自動淡出，不會存進圖面
  - Apple Pencil、手指、滑鼠拖曳都可以用；滑鼠不按鍵移動時也會顯示光點

## v1.0.16（2026-12-13）
- 隱藏底部快速輸入列時，「使用說明」按鈕改浮在畫布右下角（縮放按鈕上移讓位），桌機、iPad、手機都會跟著畫布邊緣

## v1.0.15（2026-12-13）
- 隱藏底部快速輸入列時，右側面板的「快速輸入語法」說明也一起隱藏

## v1.0.14（2026-12-13）
- 「顯示」選單新增「底部快速輸入列」開關，可隱藏快速輸入列讓畫布更大；設定會記住
- 隱藏時按 `/` 會自動叫出快速輸入列

## v1.0.13（2026-12-13）
- 「匯入設備」與「匯入 LLDP／CDP」合併成元件列上的一個「匯入」按鈕，點開後再選（與「其他」相同的展開方式）

## v1.0.12（2026-12-13）
- 左側元件列「匯入」分成兩個按鈕：**匯入設備**、**匯入 LLDP／CDP**
- 新增「匯入 LLDP／CDP」：貼上或選檔各設備的鄰居表，自動建立設備並畫出實體連線，兩端標上埠號
  - 支援 Aruba CX `show lldp neighbor-info`、Aruba OS-S、Cisco `show cdp/lldp neighbors`（含 detail）、H3C／HPE Comware、Juniper
  - 依提示字元判斷是哪一台的輸出，多台可串在同一個檔案；沒有提示字元時可手動指定本機
  - 兩邊都看得到的同一條線只畫一次；已存在的連線不重複
  - 略過伺服器網卡本身送出的 LLDP（同一埠還有主機的鄰居資料時）
  - 圖上沒有的鄰居自動新增，依埠號／能力判斷類型（FortiGate、Server、AP、Router、Switch）
  - 連線依設定檔標上 LAG 編號；VSX 的 ISL 成員線併入 ISL，mgmt 對 mgmt 標成 Keepalive
- 「匯入設備」新增 Aruba CX（`show running-config`）：介面、LAG（MC-LAG）、SVI 與 active-gateway、靜態路由；VSX 兩台依 system-mac 自動成對並畫 ISL；VSF 成員數記在備註
- 新增 Aruba VSX 群組類型（Primary／Secondary）
- 「整理」改為依設備類型分層：防火牆在上、核心、接入、伺服器往下

## v1.0.11（2026-12-13）
- 「匯入設備」支援 FortiGate 設定備份檔（`.conf`／`show full-configuration`）
  - 主機名稱；型號與 FortiOS 版本取自檔頭（如 FGT3HD → 300D、FG6H1E → 601E）
  - 實體介面、VLAN 子介面（VLAN ID）、Aggregate／Redundant 及其成員、Hardware Switch、IPsec 介面（標示走哪個實體介面）
  - 介面所屬 Zone、Alias、secondary IP 數量、停用狀態
  - 靜態路由：沒寫 dst 視為預設路由；dstaddr 位址物件換成實際網段；blackhole、SD-WAN、停用、管理距離
  - HA：heartbeat 介面標示為 Heartbeat 1／2；HA group 名稱與 ID 相同的兩台自動組成 FGCP HA，priority 較高的排在 Primary，heartbeat 線連到實際 hbdev 介面
  - 有多個 VDOM 時路由標註 VDOM
- 匯入視窗說明改為依廠牌條列

## v1.0.10（2026-12-13）
- 「匯入設備」支援 Palo Alto `running-config.xml`
  - 主機名稱、管理介面 IP、乙太介面／子介面（VLAN tag）／Aggregate／VLAN／Loopback／Tunnel 介面與 IP
  - 介面所屬 Zone 顯示在介面旁；有多個 IP 時顯示「+N IP」；Virtual Wire 與 HA 介面會標示
  - 位址物件會換成實際 IP（介面 IP、路由目的地、下一跳）
  - 虛擬路由器（及 Advanced Routing 的 logical-router）靜態路由，含路由名稱
  - HA1／HA1 備援／HA2 介面 IP；同一 HA group 且 peer IP 對得上的兩台自動組成 PAN-OS HA，device priority 較小的排在 Active
  - 設備備註記下 PAN-OS 版本、HA group、模式、priority、peer
- HA 群組名稱會去掉結尾的 n1／n2

## v1.0.9（2026-12-12）
- 重寫「整理」自動排版：
  - 依介面表、路由表、VIP 的實際寬高排列，不再互相重疊
  - 區域框（DMZ、分點等）裡的設備維持在同一個框內，框會跟著移動並自動調整大小
  - 每台設備盡量排在上一層相連設備的正下方，減少交叉線
  - 層與層之間依實際佔用高度往下排，不留大片空白
- 「全圖」縮放時把介面表與路由表也算進範圍

## v1.0.8（2026-12-12）
- 「匯入設備」按鈕移到左側元件列「端點」下方（原本在「圖面」選單）

## v1.0.7（2026-12-12）
- 新增「圖面 → 匯入設備設定檔」：可一次選多個 Check Point Gaia（clish `show configuration`）文字檔
- 自動擷取主機名稱、介面 IP/Mask、VLAN、Bond 成員、介面說明、靜態路由（含 blackhole / logical）
- 讀取 `cphaprob -a if` 的 VIP 與 Sync 介面；VIP 相同的兩台自動組成 ClusterXL HA
- Maestro gclish 設定檔（多個成員段落）合併為一台 Security Group
- 名稱重複的檔案預設略過；密碼雜湊等敏感資訊不會被讀入
- 路由表在介面表較長時改排在介面表下方，不再互相遮蓋

## v1.0.6（2026-12-12）

- Maestro MHO 可建立 HA（雙 Orchestrator 備援）：一鍵長出第二台 MHO 並畫上 Sync 線，連到 MHO 的線路會自動同步到另一台
- 「其他」新增 Check Point SMS（Security Management Server），型號：Smart-1 應用設備、Open Server / VM、Smart-1 Cloud
- 快速輸入支援 `MHO:mho170 ha`、`sms`、`smart1`；名稱以 SMS 開頭會自動判斷為 SMS

## v1.0.5（2026-12-12）

- 原本的 HMO 更正為 Check Point Maestro Hyperscale Orchestrator（MHO），仍放在左側「網路」下方的「其他」
- MHO 型號：MHO-140、MHO-170、MHO-175，預設介面為 Mgmt 與 1/x/1 埠號
- 快速輸入支援 mho140、mho170、mho175、maestro 寫法；舊圖面中的 HMO 設備開啟時會自動轉成 MHO

## v1.0.4（2026-12-12）

- L3 Core 與 L2 Switch 新增堆疊（Stack）功能：可選 2～8 台，成員往下排列並畫上堆疊線，介面自動編成 Gi2/0/x、Gi3/0/x…，角色標示 Active / Standby / Member
- 堆疊可「＋增加一台」、「選取整組」、「解除堆疊」；多選幾台同型交換器也能直接組成堆疊
- 快速輸入支援 `Core:l3 stack3` 寫法；圖例、PNG / SVG / PowerPoint 匯出都會顯示堆疊外框與堆疊線

## v1.0.3（2026-12-12）

- 在「圖面」選單與使用說明頁提供「總部＋分點」和「辦公室網路」兩張範例圖的 JSON 下載，可隨時匯入還原。

## v1.0.2（2026-12-12）

- 「圖面」選單新增「開啟範例圖」，清空畫布後隨時可以重新打開範例（另存為新圖面，不會蓋掉目前的圖）

## v1.0.1（2026-12-12）

- Check Point 新增 Quantum 5000 系列型號：5100 / 5200、5400 / 5600、5800 / 5900（含預設介面）
- 新增 HMO 設備，放在左側「網路」下方的「其他」按鈕
- 快速輸入支援 cp5200、cp5600、cp5900、hmo 等寫法

## v1.0（2026-12-12）

第一個正式版本。

- 繪圖模式：Check Point / Palo Alto / FortiGate 等設備、型號介面預留、IP/Mask、序號、路由表
- HA 架構：ClusterXL、PAN-OS HA、FGCP，一鍵長出第二台與 Sync / HA / Heartbeat 連線
- 連線：RJ45 / 光纖 / 速率、VPN 連到整個叢集、自動檢查網段與 IP 重複
- 討論模式：鎖定架構、編號討論點、標註筆、螢光筆、討論紀錄
- 快速輸入指令、快速清空、顯示/隱藏 IP 表與路由表、深淺色切換
- 匯出 PNG / SVG / JSON / 可編輯 PowerPoint，JSON 匯入還原
