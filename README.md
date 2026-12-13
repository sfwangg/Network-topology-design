# 網路架構速繪 v1.0.32

[開啟繪圖工具](https://sfwangg.github.io/Network-topology-design/) · [圖文使用說明 v1.0.15](https://sfwangg.github.io/Network-topology-design/guide/) · [設備與鄰居表匯入教學](https://sfwangg.github.io/Network-topology-design/guide/#import)

### 下載範例圖（JSON）

- [總部＋分點](https://github.com/sfwangg/Network-topology-design/raw/refs/heads/main/guide/hq-branch.json)　首頁原始範例，含 9 台設備、12 條連線、HA、DMZ 和分點 VPN。
- [辦公室網路](https://github.com/sfwangg/Network-topology-design/raw/refs/heads/main/guide/office.json)　使用說明的練習圖，含 5 台設備、4 條連線和 1 筆討論待辦。
- [設備與 LLDP 完成圖](https://github.com/sfwangg/Network-topology-design/raw/refs/heads/main/guide/import-demo.json)　匯入練習的預期結果，含 3 台設備和 2 條連線。

也可以直接在繪圖工具的「圖面」選單下載。下載後選「圖面」→「匯入 JSON」即可開啟。

### 第一次使用

從右下角或「顯示」選單開啟「使用說明」。選「圖面」→「＋ 新增空白架構圖」，在底部輸入 `Internet - FW1 - Core - SW1`，再按「加入」即可建立第一張圖。若已隱藏底部輸入列，點畫布後按 `/` 即可叫回。

[![使用快速輸入建立 4 台設備和 3 條連線](guide/images/overview.png)](https://sfwangg.github.io/Network-topology-design/guide/#start)

選「端點」→「Storage」可加入儲存設備。也可以在快速輸入列輸入 `SW1 - Storage1`，或用 `Backup:storage` 指定設備名稱。

選「其他」→「SAN Switch」可加入 24 埠或 48 埠的光纖通道交換器。快速輸入 `SRV1 - SAN-SW1 - Storage1` 可建立伺服器、交換器與儲存設備之間的連線。

點選實體線路，在「線材」選擇「FC」即可輸入「FC 備註」。連到 `fc1/1` 等 FC 介面時會自動使用粉紅色實線。也可快速輸入 `SAN-SW1 - Storage1 #32G FC`，再點選線路補上備註。

### 用右鍵新增設備或刪除物件

在「繪圖」模式的空白處或物件上按右鍵，從「新增設備」下方的「網路、其他、外部、端點、防火牆」選擇設備類型。新設備會出現在點擊處或附近空位，不會自動連線。Maestro MHO 和 Check Point SMS 位於「防火牆」，SAN Switch 和 Wi-Fi AP 位於「其他」。

在畫布物件上按右鍵選「刪除」，即可移除該物件。刪除設備會一起移除它的連線，刪除區域或群組則會保留設備。按 `Ctrl+Z` 可復原。「討論」模式只允許刪除討論點、討論筆跡和螢光筆標註。

### 複製與貼上設備

在設備上按右鍵選「複製」，再到畫布空白處按右鍵選「貼上」。副本會放在點擊處或附近空位。若已選取多台設備，在其中一台上按右鍵即可整批複製，貼上時保留相對位置。

在「繪圖」選取一台或多台設備，按 `Ctrl+C` 複製，再按 `Ctrl+V` 貼上。Mac 使用 `⌘C` 和 `⌘V`。可在同一瀏覽器分頁內重複貼上，每次貼上都可單獨復原。在輸入欄位中，快捷鍵仍用來複製貼上文字。

新設備會自動命名，保留型號、版本、介面、路由、TAG 和機櫃資料。序號與介面 IP 會清空，連線與 HA、堆疊等群組關係不會複製。請依實際安裝位置調整副本的機櫃層位。

### 查看機櫃與標記設備

在「繪圖」選取設備，展開「序號與位置」，填入位置、機櫃編號、層位（如 `U12`、`U12–U13` 或 `第 3 層`），再選擇「前」、「後」或「前+後」。切到「機櫃」即可按位置和機櫃編號查看配置。點選設備會回到繪圖並展開屬性。可從「圖面」開啟總部＋分點範例，試看兩座機櫃。

點進「位置」欄會列出同一張圖中其他設備用過的位置，重複的只顯示一次。輸入部分文字即可篩選，點選建議或用方向鍵選取後按 Enter 帶入。也可以直接輸入新位置。

「精簡」會折疊連續空位。「全部」從 U1 顯示到 U42，若設備超過 U42，則延伸到最高層。顯示範圍不代表機櫃的實際高度。同一面的重疊層位會標紅，未指定前後的設備會獨立列出。缺少編號或無法判讀層位的設備可在「待配置」查看。

在設備標題旁輸入自訂 TAG，按 Enter 或「＋」逐一加入，點「×」移除。標籤和機櫃資料都會隨圖面與 JSON 儲存。

### 匯出機櫃圖與設備清單

在「繪圖」、「討論」或「機櫃」選擇「匯出」→「PowerPoint (.pptx)」。拓撲圖後會依序列出所有已配置的機櫃，再接設備清單等明細。每座機櫃從新的一頁開始，正反面並排，設備名稱和層位可在 PowerPoint 中編輯。已填部分機櫃資料但無法定位的設備會另列在「機櫃資料待補」表。

選擇「匯出」→「Excel (.xlsx)」會下載一份活頁簿，每個位置各有一張工作表。同一地點的機櫃圖依編號排列，下方是可篩選的設備清單，包含序號、版本、TAG 與配置狀態。位置留空的設備列在「未填位置」。若工作表名稱因長度或特殊字元而調整，表內仍保留原始位置名稱。

兩種格式預設採用精簡層位。若要逐層列出所有空位，請在「機櫃」切到「全部」再匯出。層位多時，PowerPoint 會自動分頁。首次匯出需連網載入工具，檔案在瀏覽器內產生。

### 從設定檔與鄰居表畫圖

在新圖面左側展開「匯入」，先用「匯入設備」讀取 [Aruba CX 練習設定檔](guide/core-a.txt)，再用「匯入 LLDP／CDP」讀取 [LLDP 練習鄰居表](guide/neighbors.txt)，按「畫上連線」。兩份檔案皆為虛構的教學資料。

工具也支援 Check Point、Palo Alto、FortiGate 設定檔、交換器堆疊、HA、VSX、討論模式及 Apple Pencil。可匯出 PNG、SVG、JSON、PowerPoint 與 Excel。

直接打開 [index.html](index.html) 或透過 GitHub Pages 使用。圖面儲存在目前的瀏覽器。換裝置或清除網站資料前，請先匯出 JSON 備份。離線閱讀可開啟 [guide/index.html](guide/index.html)，並保留整個 guide 資料夾。

版本規則：之後每次更新依序為 1.0.1、1.0.2、1.0.3…，變更記錄見 CHANGELOG.md。

Developed by S.F.Wang
