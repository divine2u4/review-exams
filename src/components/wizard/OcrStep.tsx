import { useState } from 'react';
import type { TextBlock } from '../../types';
import { autoDetectCandidates } from '../../utils/optionDetector';
import { editorSession } from '../../stores/editorSession';

interface OcrStepProps {
  blocks: TextBlock[];
  onUpdateBlocks: (blocks: TextBlock[]) => void;
  onProceed: () => void;
  onBack: () => void;
}

export function OcrStep({
  blocks,
  onUpdateBlocks,
  onProceed,
  onBack,
}: OcrStepProps) {
  const [localBlocks, setLocalBlocks] = useState<TextBlock[]>(blocks);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');

  const handleStartEdit = (idx: number) => {
    setEditingIdx(idx);
    setEditingText(localBlocks[idx].text);
  };

  const handleSaveEdit = (idx: number) => {
    const updated = [...localBlocks];
    updated[idx] = { ...updated[idx], text: editingText };
    setLocalBlocks(updated);
    onUpdateBlocks(updated);
    setEditingIdx(null);
  };

  const handleAutoParse = () => {
    const candidates = autoDetectCandidates(localBlocks);
    editorSession.init(localBlocks, candidates);
    onProceed();
  };

  return (
    <div className="ocr-step-container">
      <div className="wizard-steps-bar">
        <span className="step done">1. 上傳 PDF 試卷</span>
        <span className="step active">2. OCR 與排版整理</span>
        <span className="step">3. 試務審核與題目編輯</span>
        <span className="step">4. 刷題練習</span>
      </div>

      <div className="ocr-toolbar">
        <div className="ocr-stats">
          <h2>OCR 文字提取與欄位排版結果</h2>
          <span className="badge">已辨識 {localBlocks.length} 行文字塊</span>
        </div>

        <div className="ocr-actions">
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            ← 上一步
          </button>
          <button
            type="button"
            className="btn btn-primary highlight-pulse"
            onClick={handleAutoParse}
          >
            ⚡ 自動拆解題目並進入審核編輯器 ({localBlocks.length} 行) →
          </button>
        </div>
      </div>

      <div className="ocr-blocks-list">
        {localBlocks.map((block, idx) => (
          <div key={block.id || idx} className="ocr-line-row">
            <span className="line-num">L{idx + 1}</span>
            <span className="page-tag">P.{block.page || 1}</span>

            {editingIdx === idx ? (
              <div className="line-edit-box">
                <input
                  type="text"
                  value={editingText}
                  onChange={(e) => setEditingText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit(idx)}
                  autoFocus
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => handleSaveEdit(idx)}
                >
                  儲存
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => setEditingIdx(null)}
                >
                  取消
                </button>
              </div>
            ) : (
              <div
                className="line-text"
                onClick={() => handleStartEdit(idx)}
                title="點擊修改此行文字"
              >
                {block.text || <em className="empty-line">（空白行）</em>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
