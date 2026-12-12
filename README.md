# 網路架構速繪 v1.0.22

[開啟繪圖工具](https://sfwangg.github.io/Network-topology-design/) · [圖文使用說明 v1.0.15](https://sfwangg.github.io/Network-topology-design/guide/) · [設備與鄰居表匯入教學](https://sfwangg.github.io/Network-topology-design/guide/#import)

### 下載範例圖（JSON）

- [總部＋分點](https://github.com/sfwangg/Network-topology-design/raw/refs/heads/main/guide/hq-branch.json)　首頁原始範例，含 9 台設備、12 條連線、HA、DMZ 和分點 VPN。
- [辦公室網路](https://github.com/sfwangg/Network-topology-design/raw/refs/heads/main/guide/office.json)　使用說明的練習圖，含 5 台設備、4 條連線和 1 筆討論待辦。
- [設備與 LLDP 完成圖](https://github.com/sfwangg/Network-topology-design/raw/refs/heads/main/guide/import-demo.json)　匯入練習的預期結果，含 3 台設備和 2 條連線。

也可以直接在繪圖工具的「圖面」選單下載。下載後選「圖面」→「匯入 JSON」即可開啟。

### 第一次使用

從右下角或「顯示」選單開啟「使用說明」。選「圖面」→「＋ 新增空白架構圖」，在底部輸入 `Internet - FW1 - Core - SW1`，再按「加入」即可建立第一張圖。若已隱藏底部輸入列，點畫布後按 `/` 即可叫回。

[![使用快速輸入建立 4 台設備和 3 條連線](guide/images/overview.png)](https://sfwangg.github.io/Network-topology-design/guide/#start)

### 從設定檔與鄰居表畫圖

在新圖面左側展開「匯入」，先用「匯入設備」讀取 [Aruba CX 練習設定檔](guide/core-a.txt)，再用「匯入 LLDP／CDP」讀取 [LLDP 練習鄰居表](guide/neighbors.txt)，按「畫上連線」。兩份檔案皆為虛構的教學資料。

工具也支援 Check Point、Palo Alto、FortiGate 設定檔、交換器堆疊、HA、VSX、討論模式及 Apple Pencil。可匯出 PNG、SVG、JSON 與 PowerPoint。

直接打開 [index.html](index.html) 或透過 GitHub Pages 使用。圖面儲存在目前的瀏覽器。換裝置或清除網站資料前，請先匯出 JSON 備份。離線閱讀可開啟 [guide/index.html](guide/index.html)，並保留整個 guide 資料夾。

版本規則：之後每次更新依序為 1.0.1、1.0.2、1.0.3…，變更記錄見 CHANGELOG.md。

Developed by S.F.Wang
