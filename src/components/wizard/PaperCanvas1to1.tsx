import { useMemo, useState, useRef, useEffect, memo } from 'react';
import type { CandidateSummary, TextBlock } from '../../types';
import { cleanPdfText } from '../../utils/ocr';

interface PaperCanvas1to1Props {
  blocks: TextBlock[];
  activeQ: {
    id: string;
    number: number;
    lineStart: number;
    lineEnd: number;
    reviewed?: boolean;
  } | null;
  selectedLines: Set<number>;
  onToggleLine: (index: number, shift: boolean) => void;
  onCreateFromSelection: () => void;
  summaries: CandidateSummary[];
  onSelectQuestion: (id: string) => void;
}

/** 格式化 1:1 視圖之單行文字，防止 base64 圖片長字串或 CID 亂碼爆版 */
function cleanDisplayText(text: string): string {
  if (!text) return ' ';
  if (text.startsWith('__IMAGE__:')) {
    return '🖼️ [原始試卷嵌入圖片內容]';
  }
  return cleanPdfText(text) || ' ';
}

/** 獨立記憶化單行組件，大幅減少 DOM 重新繪製頻率 */
const A4LineRow = memo(function A4LineRow({
  lineIdx,
  block,
  isSelected,
  isActiveLine,
  associatedQ,
  isStartOfQ,
  activeQId,
  onToggleLine,
  onSelectQuestion,
}: {
  lineIdx: number;
  block: TextBlock;
  isSelected: boolean;
  isActiveLine: boolean;
  associatedQ?: CandidateSummary;
  isStartOfQ: boolean;
  activeQId?: string;
  onToggleLine: (index: number, shift: boolean) => void;
  onSelectQuestion: (id: string) => void;
}) {
  const displayText = cleanDisplayText(block.text);

  return (
    <div
      data-line-idx={lineIdx}
      className={`a4-line-row ${isActiveLine ? 'line-active-q' : ''} ${
        isSelected ? 'line-selected' : ''
      } ${associatedQ ? 'has-question' : ''}`}
      onClick={(e) => onToggleLine(lineIdx, e.shiftKey)}
    >
      {/* 題號起點獨立標章 */}
      {isStartOfQ && associatedQ && (
        <span
          className={`q-start-badge ${
            associatedQ.id === activeQId ? 'active-badge' : ''
          } ${associatedQ.reviewed ? 'reviewed-badge' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelectQuestion(associatedQ.id);
          }}
        >
          #{associatedQ.number}
          {associatedQ.reviewed ? ' ✓已審' : ''}
        </span>
      )}

      <span className="a4-line-num">L{lineIdx + 1}</span>
      <span className="a4-line-text">{displayText}</span>
    </div>
  );
});

export function PaperCanvas1to1({
  blocks,
  activeQ,
  selectedLines,
  onToggleLine,
  onCreateFromSelection,
  summaries,
  onSelectQuestion,
}: PaperCanvas1to1Props) {
  const [zoom, setZoom] = useState<number>(100);
  const [selectedPage, setSelectedPage] = useState<number | 'all'>(1);
  const paperContainerRef = useRef<HTMLDivElement>(null);

  // 整理題目涵蓋的行號地圖 (lineIndex -> question summary)
  const questionLineMap = useMemo(() => {
    const map = new Map<number, CandidateSummary>();
    for (const q of summaries) {
      for (let i = q.lineStart; i <= q.lineEnd; i++) {
        map.set(i, q);
      }
    }
    return map;
  }, [summaries]);

  // 按頁面分類 TextBlock
  const pagesData = useMemo(() => {
    const pages = new Map<number, { index: number; block: TextBlock }[]>();
    blocks.forEach((block, index) => {
      const pageNum = block.page || 1;
      if (!pages.has(pageNum)) pages.set(pageNum, []);
      pages.get(pageNum)!.push({ index, block });
    });
    return Array.from(pages.entries()).sort(([a], [b]) => a - b);
  }, [blocks]);

  const lastActiveQIdRef = useRef<string | null>(null);
  const totalPages = pagesData.length;

  if (blocks.length === 0) {
    return (
      <div className="paper-canvas-empty" style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b', background: '#ffffff', borderRadius: '12px', border: '1px dashed #cbd5e1', margin: '1rem' }}>
        <div style={{ fontSize: '3.5rem', marginBottom: '0.75rem' }}>📄</div>
        <h3 style={{ color: '#0f172a', margin: '0 0 0.5rem', fontSize: '1.15rem', fontWeight: 700 }}>試務總庫編輯模式</h3>
        <p style={{ fontSize: '0.875rem', lineHeight: 1.6, maxWidth: '360px', margin: '0 auto' }}>
          本題庫已從題庫總庫載入。右側清單已呈現全部題目細節，您可以直接在右側進行題目修訂、選項調校、答案核對與批次章節設定。
        </p>
      </div>
    );
  }

  // 當選取的題目改變時，自動切換至該題目所在頁面並平滑捲動至首行位置
  useEffect(() => {
    if (!activeQ) return;

    // 只有在 activeQ.id 真的改變時才自動調整頁碼，避免覆蓋手動切換頁數
    if (activeQ.id !== lastActiveQIdRef.current) {
      lastActiveQIdRef.current = activeQ.id;
      const targetBlock = blocks[activeQ.lineStart];
      if (targetBlock && targetBlock.page) {
        const targetPage = targetBlock.page;
        setSelectedPage((prevPage) => (prevPage === 'all' ? 'all' : targetPage));
      }
    }

    const timer = requestAnimationFrame(() => {
      if (paperContainerRef.current) {
        const activeElement = paperContainerRef.current.querySelector(
          `[data-line-idx="${activeQ.lineStart}"]`,
        );
        if (activeElement) {
          activeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    });

    return () => cancelAnimationFrame(timer);
  }, [activeQ?.id, activeQ?.lineStart, blocks]);

  const handlePrevPage = () => {
    if (selectedPage === 'all') setSelectedPage(1);
    else setSelectedPage((p) => Math.max(1, (p as number) - 1));
  };

  const handleNextPage = () => {
    if (selectedPage === 'all') setSelectedPage(1);
    else setSelectedPage((p) => Math.min(totalPages, (p as number) + 1));
  };

  return (
    <div className="paper-1to1-wrapper">
      {/* 試卷頂部控制列 */}
      <div className="paper-toolbar">
        <div className="paper-toolbar-left">
          <span className="paper-title-badge">📄 1:1 試卷對照視圖</span>
          <span className="paper-stats">共 {blocks.length} 行文字 · {totalPages} 頁</span>
        </div>

        <div className="paper-toolbar-right">
          {/* 頁碼切換與前後翻頁按鈕 */}
          {totalPages > 1 && (
            <div className="page-select-group">
              <button
                type="button"
                className="btn-page-nav"
                disabled={selectedPage === 1}
                onClick={handlePrevPage}
                title="上一頁"
              >
                ◀
              </button>

              <select
                value={selectedPage}
                onChange={(e) =>
                  setSelectedPage(
                    e.target.value === 'all'
                      ? 'all'
                      : parseInt(e.target.value, 10),
                  )
                }
              >
                <option value="all">🌐 全份試卷 ({totalPages} 頁)</option>
                {pagesData.map(([pNum]) => (
                  <option key={pNum} value={pNum}>
                    第 {pNum} 頁 / 共 {totalPages} 頁
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="btn-page-nav"
                disabled={selectedPage === totalPages}
                onClick={handleNextPage}
                title="下一頁"
              >
                ▶
              </button>
            </div>
          )}

          {/* 縮放選單 */}
          <div className="zoom-controls">
            <button
              type="button"
              className="btn-icon-sm"
              onClick={() => setZoom((z) => Math.max(70, z - 10))}
              title="縮小"
            >
              −
            </button>
            <span className="zoom-text">{zoom}%</span>
            <button
              type="button"
              className="btn-icon-sm"
              onClick={() => setZoom((z) => Math.min(150, z + 10))}
              title="放大"
            >
              +
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setZoom(100)}
            >
              重置
            </button>
          </div>

          {/* 選取列建立按鈕 */}
          {selectedLines.size > 0 && (
            <button
              type="button"
              className="btn btn-primary btn-sm highlight-pulse"
              onClick={onCreateFromSelection}
            >
              從選取 ({selectedLines.size} 行) 建立題目
            </button>
          )}
        </div>
      </div>

      {/* 1:1 A4 試卷視圖區域 */}
      <div className="paper-viewport" ref={paperContainerRef}>
        <div
          className="paper-scale-container"
          style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
        >
          {pagesData
            .filter(([pageNum]) => selectedPage === 'all' || selectedPage === pageNum)
            .map(([pageNum, pageItems]) => (
              <div key={pageNum} className="a4-sheet">
                {/* 試卷頁首裝飾標頭 */}
                <div className="a4-header">
                  <div className="a4-header-title">國家考試 / 測驗試卷 (1:1 原始掃瞄與 OCR 排版)</div>
                  <div className="a4-header-page">第 {pageNum} 頁 / 共 {pagesData.length} 頁</div>
                </div>

                {/* 試卷內文行區域 */}
                <div className="a4-content">
                  {pageItems.map(({ index: lineIdx, block }) => {
                    const isSelected = selectedLines.has(lineIdx);
                    const isActiveLine =
                      !!activeQ &&
                      lineIdx >= activeQ.lineStart &&
                      lineIdx <= activeQ.lineEnd;

                    const associatedQ = questionLineMap.get(lineIdx);
                    const isStartOfQ = associatedQ && associatedQ.lineStart === lineIdx;

                    return (
                      <A4LineRow
                        key={block.id || lineIdx}
                        lineIdx={lineIdx}
                        block={block}
                        isSelected={isSelected}
                        isActiveLine={isActiveLine}
                        associatedQ={associatedQ}
                        isStartOfQ={!!isStartOfQ}
                        activeQId={activeQ?.id}
                        onToggleLine={onToggleLine}
                        onSelectQuestion={onSelectQuestion}
                      />
                    );
                  })}
                </div>

                {/* 試卷頁尾 */}
                <div className="a4-footer">
                  <span>- 第 {pageNum} 頁試卷對照 · 請核對右側題目細節 -</span>
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
