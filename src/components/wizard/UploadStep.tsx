import { useState, useRef, ChangeEvent, DragEvent } from 'react';
import { extractBlocksFromPdf } from '../../utils/ocr';
import type { TextBlock } from '../../types';

interface UploadStepProps {
  onBlocksExtracted: (blocks: TextBlock[], file: File) => void;
  onLoadSample: () => void;
}

export function UploadStep({ onBlocksExtracted, onLoadSample }: UploadStepProps) {
  const [loading, setLoading] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = async (file: File) => {
    if (!file.type.includes('pdf') && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('請上傳 PDF 格式之試卷檔案');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setProgressMsg('讀取 PDF 試卷中…');
    setProgressPercent(10);

    try {
      const result = await extractBlocksFromPdf(file, (msg, pct) => {
        setProgressMsg(msg);
        setProgressPercent(pct);
      });

      const blocks = result.blocks || [];

      if (!blocks || blocks.length === 0) {
        setErrorMsg('無法從此 PDF 提取出有效的文字內容');
        setLoading(false);
        return;
      }

      onBlocksExtracted(blocks, file);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err?.message || 'PDF 解析失敗，請確認檔案是否損壞或加密');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  return (
    <div className="upload-container">
      <div className="wizard-steps-bar">
        <span className="step active">1. 上傳 PDF 試卷</span>
        <span className="step">2. OCR 與排版整理</span>
        <span className="step">3. 試務審核與題目編輯</span>
        <span className="step">4. 刷題練習</span>
      </div>

      <div
        className={`drop-zone ${loading ? 'loading' : ''}`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onClick={() => !loading && fileInputRef.current?.click()}
      >
        <input
          type="file"
          ref={fileInputRef}
          accept="application/pdf"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />

        {loading ? (
          <div className="upload-progress-box">
            <div className="spinner" />
            <p className="progress-text">{progressMsg}</p>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className="percent-text">{progressPercent}%</span>
          </div>
        ) : (
          <div className="drop-content">
            <div className="drop-icon">📄</div>
            <h2>點擊或拖曳上傳 PDF 試卷檔案</h2>
            <p className="drop-sub">
              支援原生 PDF 文字提取與掃瞄版圖片 OCR 辨識，自動智慧去雙欄
            </p>
            <button type="button" className="btn btn-primary btn-lg">
              選擇 PDF 檔案
            </button>
          </div>
        )}
      </div>

      {errorMsg && <div className="error-banner">{errorMsg}</div>}

      <div className="sample-demo-box">
        <p>沒有 PDF 檔案嗎？您可以載入預設的範例試卷快速體驗：</p>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onLoadSample}
          disabled={loading}
        >
          🚀 載入範例國家考試試卷 ({12} 題)
        </button>
      </div>
    </div>
  );
}
