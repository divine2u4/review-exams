# 專案變更與修改日誌 (readme1.md)

本文件紀錄專案中所有檔案新增、修改、變更與升級維護之詳細註解與技術說明。

---

## [2026-08-05] 專案重構、架構升級與去欄位算法實作

### 1. 專案目錄結構與環境建置 (Project Structure Migration)
* **變更檔案／路徑**:
  * `/1349eng/` 內部檔案搬移至根目錄 `/`
  * `/package.json` (修改)
  * `/vite.config.ts` (修改)
  * `/metadata.json` (新增)
  * `/.env.example` (新增)
* **說明與註解**:
  * 將原本位於 `/1349eng/` 子目錄下的所有原始碼及設定檔 (`src/`, `index.html`, `package.json`, `vite.config.ts`, `tsconfig.json` 等) 調整至專案根目錄，符合系統容器自動建置規範。
  * 設定 `vite.config.ts` 與 `package.json` 開發腳本，綁定 host `0.0.0.0` 及 port `3000`，確保雲端與 Docker 容器介面正常運作。
  * 建立 `/metadata.json` 與 `/.env.example`，定義系統名稱為 **「PDF 考試神器」** 並宣告環境變數規範。

---

### 2. OCR 與 PDF 文字提取：去欄位切割算法 (De-columnization Engine)
* **變更檔案**: `/src/utils/ocr.ts`
* **變更類別**: 核心算法升級 (Core Algorithm Upgrade)
* **修改說明與技術註解**:
  * **背景**: 傳統掃瞄 PDF 刷題軟體遇到雙欄或多欄試卷時，常見縱向 (Y-axis) 讀取會直接穿透左右兩欄，造成題目文字混淆。
  * **技術實作細節**:
    1. **型態擴充**: 引入 `BoundingBox` 與 `LineWithBbox` 型態，保留每一個文字行與區塊的邊界幾何資訊 (`x0`, `y0`, `x1`, `y1`)。
    2. **X 軸投影直方圖分析 (X-Histogram Analysis)**: 針對頁面寬度建立 Bin 容器，統計橫向文字覆蓋率，精準尋找位於頁面中央 (30% ~ 70% 寬度) 的垂直白欄溝 (Vertical Gutter)。
    3. **四區塊版面重構算法 (`decolumnizeOcrLines`)**: 找到白欄溝後，將頁面區塊依幾何位置精準切割為：
       * **頁首標題區 (Headers)**: 跨欄的大標題與試卷說明。
       * **左欄區 (Left Column)**: 由上至下按 Y 軸排序之左側題目。
       * **右欄區 (Right Column)**: 由上至下按 Y 軸排序之右側題目。
       * **頁尾區 (Footers)**: 頁碼與版權宣告。
    4. **原生 PDF 文字定位優化 (`groupTextIntoLines`)**: 將相同的直方圖雙欄分析邏輯套用至 PDF 原生 `TextItem` 的座標系統，確保無論是純向量 PDF 或掃瞄版圖片 PDF，皆能自動去欄位並依正確閱讀順序組合文字。
    5. **UI 進度回饋**: 調整 `extractBlocksFromPdf` 與 `ocrPdfPages` 的進度提示文字，清楚反饋「去欄位智慧版面切割辨識中…」。

---

### 3. 第三階段：1:1 試卷畫面對照視圖與試務審核作業區重構 (1:1 Exam Paper View & Test Staff Audit Hub)
* **變更與新增檔案**:
  * `/src/types.ts` (修改)
  * `/src/stores/editorSession.ts` (修改)
  * `/src/hooks/useEditorSession.ts` (修改)
  * `/src/components/wizard/PaperCanvas1to1.tsx` (新增)
  * `/src/components/wizard/QuestionDetailEditor.tsx` (修改)
  * `/src/components/wizard/QuestionEditor.tsx` (重構)
  * `/src/index.css` (修改)
* **修改說明與技術註解**:
  * **1:1 試卷對照視圖 (PaperCanvas1to1.tsx)**:
    * 打造真實 A4 試卷紙張渲染樣式 (`aspect-ratio`, 白色底卡, 試卷頭尾資訊, 頁碼轉換)。
    * 支援多階縮放 (70% ~ 150%) 與動態頁碼切換。
    * 題目高亮互動：點選右側題目時，左側 1:1 試卷自動平滑捲動至該題目行位置並高亮提示；試卷上每題開頭附有動態題號徽章 (`#Q3 ✓已審`)，可雙向點擊聯動。
  * **試務審核分區與進度核銷機制 (Audit Workflow)**:
    * 為 `DraftQuestion` 與 `CandidateSummary` 擴充 `reviewed` 審核狀態欄位。
    * **審核進度條**: 頂部即時顯示「試務審核進度: N / Total 題 (X%)」視覺化進度條。
    * **審核分區頁籤 (Audit Tabs)**: 切換 **「⏳ 未審核區」**、**「✓ 已審核區」** 及 **「全部題目」**，方便試務人員逐題核銷、清理待辦事項。
    * **快捷核銷與自動跳題**: 點擊「✓ 審核並跳下一題」按鈕後，自動將當前題標記為已審核，並調度至下一個未審核題目，極大提升試務人員處理效率。
    * **批次審核通過**: 提供「✓ 批次審核通過當前頁」功能，方便一次性核銷整頁題目。

---

### 4. 第四階段：網頁無回應效能極致優化與 1:1 試卷亂碼修復 (Performance Optimization & Garbled Text Fix)
* **變更檔案**:
  * `/src/utils/ocr.ts` (修改)
  * `/src/components/wizard/PaperCanvas1to1.tsx` (重構優化)
  * `/src/components/wizard/QuestionDetailEditor.tsx` (重構優化)
  * `/readme1.md` (更新)
* **修改說明與技術註解**:
  * **徹底解決網頁無回應/卡頓問題 (Unresponsive Page Mitigation)**:
    * **1:1 試卷紙張 DOM 虛擬化與分頁保護 (`PaperCanvas1to1.tsx`)**:
      * 將試卷行抽取為獨立 `A4LineRow` 記憶化組件 (React.memo)，避免使用者點擊或修改單一題目時導致全份試卷數千個 DOM 節點重複進行 Virtual DOM 比對與渲染。
      * 導入多頁動態保護機制：當試卷頁數 > 1 時，預設切換為「單頁檢視 (第 1 頁)」，當使用者在右側選取某題時，`PaperCanvas1to1` 會自動切換至該題所在頁面並流暢滾動定位。渲染 DOM 數量從數千個大幅縮減至數十個，從根源杜絕瀏覽器 Main Thread 阻塞而跳出「網頁無回應」的狀況。
      * 使用 `requestAnimationFrame` 防抖 smooth scroll 定位，提升動畫幀率。
    * **題目細節編輯器打字防抖 (`QuestionDetailEditor.tsx`)**:
      * 為題幹 `textarea`、選項 `opt-input` 與章節分類 `input` 加入 Local State 與 250ms 防抖同步 (`debounceSync`)，打字時達到 60 FPS 零延遲輸入體驗，並在 `onBlur` 或輸入結束後非同步寫回 Store。
  * **修復 1:1 試卷對照視圖 CID 亂碼與特殊字元顯示 (Fix Garbled Text)**:
    * **字串強力清潔器 (`cleanPdfText`)**: 在 `/src/utils/ocr.ts` 中建立 `cleanPdfText` 函式，過濾 UTF-16/CID 亂碼碼點、不可列印控制字元 (`\u0000-\u001F`, `\uFFFD`, `\uFEFF`)、零寬字元 (`\u200B-\u200D`) 及 PDF 常用私有保留區字元 (`\uE000-\uF8FF`)。
    * 在原生 PDF `groupTextIntoLines` 與 OCR `decolumnizeOcrLines` 的產出階段全域淨化，確保產出的 `TextBlock.text` 為乾淨文字。
    * 在 `PaperCanvas1to1` 視圖中新增保護，若遭遇圖片 Block 自動優雅地化為 `🖼️ [原始試卷嵌入圖片內容]` 標籤，防止長字串 Base64 或無效符號破壞紙張排版。

---

### 5. 第五階段：1:1 試卷換頁修復、多維度題目篩選器與群組挑選批次操作面板 (Page Switch Fix & Multi-Filter Group Selection)
* **變更檔案**:
  * `/src/components/wizard/PaperCanvas1to1.tsx` (修改修復)
  * `/src/stores/editorSession.ts` (新增批次 API)
  * `/src/hooks/useEditorSession.ts` (匯出批次 API)
  * `/src/components/wizard/QuestionEditor.tsx` (大重構：多維篩選與群組勾選面板)
  * `/src/index.css` (新增多維篩選、群組勾選與批次面板樣式)
  * `/readme1.md` (更新變更日誌)
* **修改說明與技術註解**:
  * **徹底修復 1:1 試卷對照視圖頁數無法換頁 Bug**:
    * 原先 `useEffect` 在 `selectedPage` 改變時會因 `activeQ` 頁面判斷強行執行 `setSelectedPage(targetPage)` 覆蓋手動切換頁數。
    * 導入 `lastActiveQIdRef` 追蹤機制，僅在使用者點擊右側題目列切換為「新題目」時自動滾動並切換視圖頁面，手動切換頁數不再被覆蓋。
    * 為 1:1 試卷視圖頂部控制列新增「◀ 上一頁」「▶ 下一頁」快捷翻頁按鈕，讓試務人員翻頁極其順暢無障礙。
  * **手動題目多維度篩選器 (Multi-Dimensional Question Filter)**:
    * **審核狀態篩選**: 待審核 ⏳ / 已審核 ✓ / 全部 🌐。
    * **題型篩選**: 單選題 / 複選題 / 填空題 / 問答題 / 全部。
    * **標準答案狀態篩選**: 所有答案狀態 / 已標答案 / ⚠️ 缺標準答案。
    * **關鍵字 & 跳題號**: 即時搜尋題號、題幹關鍵字與章節主題。
  * **整個題目群組勾選與批次操作面板 (Group Selection & Batch Actions)**:
    * 為題目列表增加獨立勾選框 (Checkbox)，支援「☑ 全選目前顯示」、「⇄ 反選」與「☒ 清空選取」。
    * 勾選題目後自動展開 **「⚡ 群組批次操作列 (Batch Command Ribbon)」**：
      * **✓ 標記已審核 / ⏳ 退回未審核**: 一鍵批次核銷或退回選取的 N 題。
      * **🏷️ 設定章節**: 彈出 Modal 視窗一鍵為選取的 N 題批次指定章節/主題。
      * **🧩 變更題型**: 下拉選單一鍵批次切換題型。
      * **🗑️ 刪除選取**: 帶安全確認的批次刪除誤抓題目功能。

---

### 6. 第六階段：初始畫面與全域介面 CSS 視覺重構優化 (Initial Screen & Global Layout CSS Overhaul)
* **變更檔案**:
  * `/src/index.css` (全域與介面樣式重構)
  * `/readme1.md` (更新變更日誌)
* **修改說明與技術註解**:
  * **修復與優化初始畫面 CSS 樣式**:
    * 補齊 `App.tsx` 全域 Header 導覽列 (`.global-navbar`, `.nav-brand`, `.saved-exams-dropdown`) 的滿版陰影、導航按鈕狀態與晶片標籤樣式。
    * 重構 `UploadStep.tsx` 初始 PDF 上傳拖曳區 (`.drop-zone`, `.drop-content`)、步驟進度條與範例試卷載入卡片，呈現高質感柔和對比 light mode 介面。
    * 重構 `OcrStep.tsx` 辨識結果列、動態 Pulse 按鈕與文字編輯方塊樣式。
    * 重構 `PracticeView.tsx` 刷題視圖、題目卡片、選項點擊狀態、回饋提示框與懸浮式答題卡膠囊 Grid，確保全站各流程介面無縫且排版優雅。

---

### 7. 第七階段：已儲存試務題庫總庫 CRUD 與刷題鍵盤輸入/快捷鍵功能 (Exam Library CRUD & Keyboard Input Practice)
* **變更檔案**:
  * `/src/components/ExamLibrary.tsx` (全新題庫總庫管理組件)
  * `/src/components/PracticeView.tsx` (新增全域鍵盤快捷鍵、填空/草稿輸入區)
  * `/src/utils/db.ts` (擴充 IDB 題庫 CRUD 與 JSON 匯入/匯出)
  * `/src/App.tsx` (整合總庫路由與快捷切換)
  * `/src/index.css` (新增總庫卡片、鍵盤快捷鍵 Ribbon、輸入框樣式)
  * `/readme1.md` (更新變更日誌)
* **修改說明與技術註解**:
  * **已完成試務題庫總庫 (Question Bank Center - CRUD)**:
    * 提供獨立的「🏛️ 題庫總庫」介面，使用者免重複上傳 PDF 即可直接進入練習區。
    * 具備完整 CRUD 操作：
      * **Create**: 支援新建空白題庫與匯入外部 JSON 題庫檔。
      * **Read**: 提供「🚀 開始刷題」與「👁️ 題庫內容預覽 (Modal)」。
      * **Update**: 提供「✏️ 重新編輯題目（重載回 QuestionEditor）」與「📝 重新命名題庫」。
      * **Delete**: 安全確認刪除 IndexedDB 題庫資料。
      * **Extra**: 支援「📋 複製題庫副本」與「📤 匯出 JSON 備份檔」。
  * **刷題區鍵盤輸入與快捷鍵 (Keyboard Input & Navigation)**:
    * **鍵盤畫卡**: 支援按下 <kbd>A</kbd>-<kbd>F</kbd> 或數字鍵 <kbd>1</kbd>-<kbd>6</kbd> 快速劃選選項。
    * **鍵盤切換與送出**: 按下 <kbd>←</kbd> / <kbd>→</kbd> 方向鍵切換題目，<kbd>Enter</kbd> / <kbd>Space</kbd> 送出多選答案或前往下一題。
    * **鍵盤文字輸入區域**: 為每道題目新增專屬的「⌨️ 鍵盤作答與草稿筆記區域」 `<textarea>`，支援填空題作答、試題推論與計算草稿紀錄，文字內容自動留存。
    * **快捷鍵提示條**: 新增頂部鍵盤快捷鍵提示 Ribbon，並支援手動展開/收合對應說明。

---

### 8. 第八階段：題庫總庫按鈕功能全面強化與 iFrame 原生彈窗防卡修復 (Exam Library Actions & Custom Modal/Toast Overhaul)
* **變更檔案**:
  * `/src/components/ExamLibrary.tsx` (全介面採用客製化 Modal 與 Toast，移除原生 prompt/confirm/alert)
  * `/src/components/wizard/QuestionEditor.tsx` (修復 activeQId 初始化選取與新增「➕ 手動新增題目」功能)
  * `/src/components/wizard/PaperCanvas1to1.tsx` (新增無 PDF OCR 頁面時的總庫編輯模式友善提示)
  * `/src/components/PracticeView.tsx` (新增題目/題庫切換時自動重置練習狀態之 Effect)
  * `/src/App.tsx` (修復已存在題庫編輯儲存 updateExamSetQuestions/updateExamSetMeta 邏輯)
  * `/src/index.css` (新增懸浮型 Toast 提示條與動態滑入動畫)
  * `/readme1.md` (更新變更日誌)
* **修改說明與技術註解**:
  * **徹底解決 iFrame 彈窗被沙盒阻擋之問題**:
    * 將原本的 `window.prompt`、`window.confirm` 與 `window.alert` 徹底替換為應用內建的高質感 Modal 模態框與 Toast 浮動提示條，避免在 Cloud Run / iFrame 預覽沙盒環境中被瀏覽器封鎖而導致按鈕無反應。
  * **題庫總庫所有按鈕功能全數通暢運作**:
    * **📥 匯入 JSON 題庫**: 解析檔案並即時寫入 IndexedDB，成功或失敗均彈出 Toast 提示。
    * **➕ 建立空白題庫**: 彈出客製化「建立新題庫 Modal」，輸入名稱後自動建立範例題目並直接載入編輯器。
    * **🚀 開始刷題**: 判斷題庫若為空則引導編輯；若有題目則自動重置練習進度並載入刷題介面。
    * **✏️ 編輯題目**: 支援從總庫將既有題庫完整載入試務編輯器，新增「➕ 手動新增題目」按鈕，並修復原本 `activeQId` 載入為 `null` 的狀況。
    * **👁️ 題目預覽 Modal**: 點擊即時開啟全題庫預覽，並可直接從預覽視窗一鍵發起刷題或進入編輯。
    * **📝 重新命名 / 📋 複製副本 / 📤 匯出 JSON / 🗑️ 刪除題庫**: 均具備明確 UI 狀態回饋與 Toast 提示，且正確同步更新頂部快捷開卷晶片。
    * **編輯儲存邏輯修正**: 編輯已存在題庫時，寫回原 IndexedDB 題庫 ID（`updateExamSetQuestions`），避免產生重複或孤立的備份紀錄。

---

### 9. 第九階段：專業打字闖關與默寫引擎 (TypeWords & Lexical Dictation Engine Integration)
* **變更檔案**:
  * `/src/components/TypingMasterSection.tsx` (全新專業打字與默寫闖關組件)
  * `/src/components/PracticeView.tsx` (整合打字闖關模式與草稿筆記切換)
  * `/src/index.css` (新增沉浸式暗黑打字工作區、詞性音標拆解卡、打字機動態光標與校對樣式)
  * `/readme1.md` (更新變更日誌)
* **修改說明與技術註解**:
  * **比照經典打字網站 (TypeWords / QWERTY Learner) 之全功能打字體驗**:
    * **逐字即時校對與打字機光標 (Character-by-Character Verification)**:
      * 比對輸入字母/單字，正確顯示翡翠綠 (`#10b981`) 與高光，錯誤顯示亮紅 (`#ef4444`) 並引發打字 Stage 震動特效 (Shake Animation)。
      * 配備紫色動態閃爍光標下劃線 (Active Typing Cursor)，帶來身臨其境的打字體驗。
    * **音標、單字與詞性語法拆解卡 (Lexical Breakdown Header)**:
      * 頂部獨立金黃色邊框質感拆解卡，顯示音標 `/IPA/`、英文單字、中文釋義與詞性標籤（名詞、動詞、形容詞、助詞等）。
    * **英翻中 / 中翻英 默寫與對照 (Translation Prompt & Dictation)**:
      * 支援題目句、選項與答案單字的中文翻譯提示對照與打字默寫。
    * **Web Audio API 無依賴打字機音效 (Synthesized Audio Context)**:
      * 輸入正確發出清新高頻 click 擊鍵音；輸入錯誤發出低頻鋸齒波錯誤警示音，支援開關切換。
    * **TTS 語音發音與完整快捷鍵 (Web Speech API & ShortCuts)**:
      * 按下 <kbd>Ctrl</kbd> + <kbd>'</kbd> 發出單字/題目標準語音朗讀。
      * 按下 <kbd>Ctrl</kbd> + <kbd>M</kbd> (標記掌握) / <kbd>Ctrl</kbd> + <kbd>N</kbd> (記為生詞)。
      * 按下 <kbd>Ctrl</kbd> + <kbd>;</kbd> 浮動顯示/隱藏標準答案。
      * 按下 <kbd>Enter</kbd> 比對完全正確後自動前往下一題。
    * **模式自由切換**: 支援於「⌨️ 打字闖關與默寫模式」與「📝 自由草稿筆記模式」間一鍵切換。

---

### 10. 第十階段：題目詳細修改區域全方位細調與結構合併引擎 (Enhanced Question Editing & Fine-tuning Engine)
* **變更檔案**:
  * `/src/types.ts` (擴充 `DraftQuestion` 支援 `explanation` 詳解解析與 `marks` 配分欄位)
  * `/src/stores/editorSession.ts` (新增 `mergeWithPrev`, `moveUp`, `moveDown`, `duplicateCandidate`, `renumberAll`, `autoExtractOptions`, `clearOptions` 等數據操作方法)
  * `/src/hooks/useEditorSession.ts` (導出全新細調與結構調整方法)
  * `/src/components/wizard/QuestionDetailEditor.tsx` (重構題目詳細修改區域，增加雙向合併、順序移動、題目複製、配分設定、自動萃取選項與詳解欄位)
  * `/src/components/wizard/QuestionEditor.tsx` (整合重編全題題號與全新細調按鈕列)
  * `/src/index.css` (新增細調參數條、結構操作工具面板、題號編輯框與配分/詳解之美化樣式)
  * `/readme1.md` (更新變更日誌)
* **修改說明與技術註解**:
  * **雙向合併與按行拆分 (Bidirectional Merge & Split)**:
    * 支援 **⬆️ 向上合併 (Merge Prev)** 與 **⬇️ 向下合併 (Merge Next)**，可將當前題目與前一題或下一題之內文、選項、原卷對應行號自動平滑整合。
    * 保留 **✂️ 按行拆分 (Split)** 與 **🗑️ 刪除題目 (Delete)** 功能。
  * **題目位置順序與複製微調 (Reordering & Duplication)**:
    * **▲ 順序上移 / ▼ 順序下移**: 自由調整題目在試卷列表中的前後排位順序。
    * **📋 複製題目 (Duplicate)**: 快速複製當前題目生成副本，方便編輯衍生題。
  * **細調參數條與題號重編 (Fine-Tuning Parameters & Renumbering)**:
    * **可編輯題號 `#號`**: 支援直接點擊修改單題號碼。
    * **🔢 自動重編全題題號**: 點擊按鈕可依照當前列表順序一鍵將所有題目自動順序編號 (1, 2, 3...)。
    * **💯 題目配分 (分值) 設定**: 為個別題目設定分數（如 2.5分、5分 等）。
    * **🪄 題幹自動抽取選項 (Auto Extract Options)**: 正規表示式智慧辨識題幹中的 `(A)... (B)...` 或 `1. ... 2. ...` 並自動拆分填入選項欄位，自動清理題幹多餘文字。
    * **🧹 一鍵清空選項**: 快速重置該題所有選項與標準答案。
    * **💡 試題解析與詳解說明 (Explanation)**: 提供可折疊式詳解編輯框，方便填寫法規依據、考點與詳細解題說明。

---

### 11. 第十一階段：打字闖關與默寫模式「單字/語法拆解卡」選擇性開關 (Optional Lexical Breakdown Toggle)
* **變更檔案**:
  * `/src/components/TypingMasterSection.tsx` (新增 `showLexicalBreakdown` 狀態、頂部頁籤開關按鈕、拆解卡右上角快速關閉按鈕 `✕` 與底部工具列控制按鈕)
  * `/src/index.css` (新增拆解卡收合/展開、關閉按鈕與頁籤 Highlight 樣式)
  * `/readme1.md` (更新變更日誌)
* **修改說明與技術註解**:
  * **單字與關鍵詞語法拆解卡選擇性開啟 (Optional Visibility)**:
    * 將頂部黃金邊框之音標、單字、詞性與翻譯拆解卡調整為 **選擇性開啟/隱藏** 模式。
    * 提供 **頂部頁籤列按鈕 (`🔤 單字拆解卡：已開啟/已關閉`)**、**拆解卡右上角快速關閉按鈕 (`✕`)** 以及 **底部鍵盤控制工具列 (`🔤 顯示/隱藏語法拆解`)** 多重直覺切換管道。
    * 讓使用者自由根據練習需求專注於全螢幕打字默寫，避免拆解卡佔據空間。

---

*備註：後續專案有任何檔案變更、新增或修改，將持續於本檔案追加日誌紀錄。*

