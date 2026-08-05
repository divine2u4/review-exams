# PDF 考試神器

依實際刷題流程設計：OCR → 可編輯原文 → 規則引擎／LLM → 題目編輯器 → 模板批量解析 → 刷題。

## 工作流程

1. **上傳 PDF** — 系統提取文字；掃描頁自動 OCR（Tesseract）
2. **OCR 原文** — 逐行文本塊或純文字，**可編輯**
3. **規則引擎 + LLM（可選）** — 產生候選題目結構
4. **題目編輯器**
   - 左：OCR 原文（點選／Shift 劃選行）
   - 右：候選題列表（合併／拆分、題型、選項、正確答案）
   - **從選取建立題目** — 自動識別題干與 A–D 選項
5. **確認儲存** — 正式題庫；可勾選儲存**解析模板**
6. **批量解析** — 同來源 PDF 套用模板自動匯入

## 啟動（本機開發環境）

> 這是 **前端 Web 應用**，需 Node.js 開發伺服器，不能雙擊 `index.html` 開啟。

### Windows 最簡單

雙擊 **`start-dev.bat`** → 瀏覽器開啟 http://localhost:5173

### 命令列

```bash
npm install    # 第一次必跑
npm run dev    # 或 npm start
```

瀏覽器開啟終端機顯示的網址（預設 http://localhost:5173）。

**需要：** [Node.js](https://nodejs.org/) 18 或以上。

## LLM（可選）

「LLM」分頁設定 OpenAI 相容 API。未設定時僅使用規則引擎。

## 技術

- React + Vite + TypeScript
- pdf.js 文字提取 + tesseract.js OCR
- 解析模板存 localStorage
