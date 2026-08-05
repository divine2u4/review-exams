import { useCallback, useMemo, useState, useEffect } from 'react';
import type { CandidateSummary, OptionKey, QuestionType } from '../../types';
import { LARGE_DATASET_THRESHOLD, QUESTION_TYPE_LABELS } from '../../types';
import { useEditorSession } from '../../hooks/useEditorSession';
import { buildDraftFromRange } from '../../utils/optionDetector';
import { VirtualList } from '../VirtualList';
import { QuestionDetailEditor } from './QuestionDetailEditor';
import { PaperCanvas1to1 } from './PaperCanvas1to1';
import { editorSession } from '../../stores/editorSession';

interface QuestionEditorProps {
  onBack: () => void;
  onSave: (saveTemplate: boolean, templateName: string) => void;
}

const SUMMARY_ROW = 58;

export function QuestionEditor({ onBack, onSave }: QuestionEditorProps) {
  const {
    summaries,
    count,
    blocks,
    getCandidate,
    updateCandidate,
    addCandidate,
    removeCandidate,
    mergeWithNext,
    mergeWithPrev,
    moveUp,
    moveDown,
    duplicateCandidate,
    renumberAll,
    autoExtractOptions,
    clearOptions,
    splitCandidate,
    toggleReviewStatus,
    batchSetReviewed,
    batchSetTopic,
    batchSetType,
    batchRemoveCandidates,
  } = useEditorSession();

  const [activeQId, setActiveQId] = useState<string | null>(
    summaries[0]?.id ?? null,
  );

  // 當 summaries 更新或載入時，自動確保有選中有效題目
  useEffect(() => {
    if (summaries.length > 0) {
      if (!activeQId || !summaries.some((s) => s.id === activeQId)) {
        setActiveQId(summaries[0].id);
      }
    } else {
      setActiveQId(null);
    }
  }, [summaries, activeQId]);

  const handleAddNewQuestion = () => {
    const newId = `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newQ = {
      id: newId,
      number: count + 1,
      type: 'single_choice' as const,
      text: '請在此輸入新題目的題目敘述...',
      options: { A: '選項 A 內容', B: '選項 B 內容', C: '選項 C 內容', D: '選項 D 內容' },
      correctAnswer: 'A' as OptionKey,
      lineStart: 0,
      lineEnd: 0,
      reviewed: true,
    };
    addCandidate(newQ);
    setActiveQId(newId);
  };
  const [selectedLines, setSelectedLines] = useState<Set<number>>(new Set());
  const [saveTemplate, setSaveTemplate] = useState(true);
  const [templateName, setTemplateName] = useState('');

  // 多維度篩選器 State
  const [auditTab, setAuditTab] = useState<'pending' | 'reviewed' | 'all'>('pending');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [ansFilter, setAnsFilter] = useState<'all' | 'has_ans' | 'missing_ans'>('all');
  const [listFilter, setListFilter] = useState('');
  const [jumpToNum, setJumpToNum] = useState('');

  // 群組挑選的多選 Set<id>
  const [selectedQIds, setSelectedQIds] = useState<Set<string>>(new Set());
  const [batchTopicInput, setBatchTopicInput] = useState('');
  const [showBatchTopicModal, setShowBatchTopicModal] = useState(false);

  const activeQ = activeQId ? getCandidate(activeQId) : undefined;
  const isLarge = count >= LARGE_DATASET_THRESHOLD;

  // 審核統計資訊
  const reviewedCount = useMemo(
    () => summaries.filter((s) => s.reviewed).length,
    [summaries],
  );
  const pendingCount = count - reviewedCount;
  const missingAnsCount = useMemo(
    () => summaries.filter((s) => !s.hasAnswer).length,
    [summaries],
  );
  const progressPercent = count > 0 ? Math.round((reviewedCount / count) * 100) : 0;

  // 多維度精準過濾題目列表
  const filteredSummaries = useMemo(() => {
    return summaries.filter((s) => {
      // 1. 審核狀態過濾
      if (auditTab === 'pending' && s.reviewed) return false;
      if (auditTab === 'reviewed' && !s.reviewed) return false;

      // 2. 題型過濾
      if (typeFilter !== 'all' && s.type !== typeFilter) return false;

      // 3. 答案狀態過濾
      if (ansFilter === 'has_ans' && !s.hasAnswer) return false;
      if (ansFilter === 'missing_ans' && s.hasAnswer) return false;

      // 4. 關鍵字搜尋
      const q = listFilter.trim().toLowerCase();
      if (!q) return true;
      return (
        String(s.number).includes(q) ||
        s.preview.toLowerCase().includes(q) ||
        (s.topic ?? '').toLowerCase().includes(q)
      );
    });
  }, [summaries, auditTab, typeFilter, ansFilter, listFilter]);

  // 群組多選邏輯
  const toggleSelectQId = (id: string, e?: React.MouseEvent | React.ChangeEvent) => {
    e?.stopPropagation();
    setSelectedQIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    const ids = filteredSummaries.map((s) => s.id);
    setSelectedQIds(new Set(ids));
  };

  const clearSelection = () => {
    setSelectedQIds(new Set());
  };

  const invertSelection = () => {
    const filteredIds = new Set(filteredSummaries.map((s) => s.id));
    setSelectedQIds((prev) => {
      const next = new Set<string>();
      filteredIds.forEach((id) => {
        if (!prev.has(id)) next.add(id);
      });
      return next;
    });
  };

  // 群組批次操作動作 handler
  const handleBatchApprove = () => {
    if (selectedQIds.size === 0) return;
    batchSetReviewed(Array.from(selectedQIds), true);
    clearSelection();
  };

  const handleBatchReject = () => {
    if (selectedQIds.size === 0) return;
    batchSetReviewed(Array.from(selectedQIds), false);
    clearSelection();
  };

  const handleBatchTypeChange = (newType: QuestionType) => {
    if (selectedQIds.size === 0) return;
    batchSetType(Array.from(selectedQIds), newType);
    clearSelection();
  };

  const handleApplyBatchTopic = () => {
    if (selectedQIds.size === 0 || !batchTopicInput.trim()) return;
    batchSetTopic(Array.from(selectedQIds), batchTopicInput.trim());
    setShowBatchTopicModal(false);
    setBatchTopicInput('');
    clearSelection();
  };

  const handleBatchDelete = () => {
    if (selectedQIds.size === 0) return;
    if (window.confirm(`確定要將已勾選的 ${selectedQIds.size} 題群組刪除嗎？`)) {
      batchRemoveCandidates(Array.from(selectedQIds));
      clearSelection();
      const nextSummaries = editorSession.getSummaries();
      setActiveQId(nextSummaries[0]?.id ?? null);
    }
  };

  // 切換選取試卷行
  const toggleLine = useCallback((index: number, shift: boolean) => {
    setSelectedLines((prev) => {
      const next = new Set(prev);
      if (shift && prev.size > 0) {
        const min = Math.min(...prev, index);
        const max = Math.max(...prev, index);
        for (let i = min; i <= max; i++) next.add(i);
      } else if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }, []);

  // 從框選區域新建題目
  const createFromSelection = () => {
    if (selectedLines.size === 0) return;
    const indices = [...selectedLines].sort((a, b) => a - b);
    const draft = buildDraftFromRange(
      editorSession.getBlocks(),
      indices[0],
      indices[indices.length - 1],
    );
    addCandidate(draft);
    setActiveQId(draft.id);
    setSelectedLines(new Set());
  };

  const handleSplit = () => {
    if (!activeQ || activeQ.lineEnd <= activeQ.lineStart) return;
    const curBlocks = editorSession.getBlocks();
    const mid = Math.floor((activeQ.lineStart + activeQ.lineEnd) / 2);
    const a = buildDraftFromRange(curBlocks, activeQ.lineStart, mid);
    const b = buildDraftFromRange(curBlocks, mid + 1, activeQ.lineEnd);
    a.number = activeQ.number;
    b.number = activeQ.number + 1;
    const newId = splitCandidate(activeQ.id, a, b);
    setActiveQId(newId);
  };

  const handleDelete = () => {
    if (!activeQId) return;
    removeCandidate(activeQId);
    const next = editorSession.getSummaries();
    setActiveQId(next[0]?.id ?? null);
  };

  const handleJump = () => {
    const n = parseInt(jumpToNum, 10);
    if (Number.isNaN(n)) return;
    const found = summaries.find((s) => s.number === n);
    if (found) {
      setActiveQId(found.id);
      if (found.reviewed && auditTab === 'pending') {
        setAuditTab('all');
      }
    }
  };

  // 審核並自動移至下一題未審核項目
  const handleApproveAndNext = () => {
    if (!activeQId) return;
    toggleReviewStatus(activeQId, true);

    const currentIndex = summaries.findIndex((s) => s.id === activeQId);
    let nextUnreviewed = summaries
      .slice(currentIndex + 1)
      .find((s) => !s.reviewed);

    if (!nextUnreviewed) {
      nextUnreviewed = summaries.slice(0, currentIndex).find((s) => !s.reviewed);
    }

    if (nextUnreviewed) {
      setActiveQId(nextUnreviewed.id);
    }
  };

  const activeIdx = activeQ
    ? summaries.findIndex((s) => s.id === activeQ.id)
    : -1;

  return (
    <section className="editor-layout">
      {/* 步驟導覽列 */}
      <div className="wizard-steps-bar editor-steps">
        <span className="step done">1. 上傳</span>
        <span className="step done">2. OCR</span>
        <span className="step active">3. 試務審核與題目編輯</span>
        <span className="step">4. 儲存</span>
      </div>

      {isLarge && (
        <div className="perf-banner">
          大型題庫模式（{count} 題）：已啟用雙引擎動態渲染，IndexedDB 自動備份防遺失。
        </div>
      )}

      {/* 試務審核作業中心頂部工具列 */}
      <div className="editor-toolbar audit-toolbar">
        <div className="audit-progress-card">
          <div className="progress-info">
            <span className="progress-title">試務審核進度</span>
            <span className="progress-stats">
              <strong>{reviewedCount}</strong> / {count} 題已核銷 ({progressPercent}%)
            </span>
          </div>
          <div className="progress-bar-track">
            <div
              className="progress-bar-fill"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="toolbar-actions-group">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleAddNewQuestion}
            title="手動新增一筆題目"
          >
            ➕ 手動新增題目
          </button>

          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            ← 返回 OCR
          </button>

          <div className="toolbar-save-box">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={saveTemplate}
                onChange={(e) => setSaveTemplate(e.target.checked)}
              />
              儲存解析模板
            </label>
            {saveTemplate && (
              <input
                type="text"
                className="tpl-name-input"
                placeholder="模板名稱"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
              />
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={count === 0}
              onClick={() => onSave(saveTemplate, templateName)}
            >
              確認匯入正式題庫 ({count} 題)
            </button>
          </div>
        </div>
      </div>

      {/* 主體 Split Panel: 左側 1:1 試卷畫面 vs 右側 題目審核編輯列表 */}
      <div className="editor-split">
        {/* 左側：1:1 試卷紙張畫面 */}
        <aside className="editor-left paper-pane">
          <PaperCanvas1to1
            blocks={blocks}
            activeQ={
              activeQ
                ? {
                    id: activeQ.id,
                    number: activeQ.number,
                    lineStart: activeQ.lineStart,
                    lineEnd: activeQ.lineEnd,
                    reviewed: activeQ.reviewed,
                  }
                : null
            }
            selectedLines={selectedLines}
            onToggleLine={toggleLine}
            onCreateFromSelection={createFromSelection}
            summaries={summaries}
            onSelectQuestion={(id) => setActiveQId(id)}
          />
        </aside>

        {/* 右側：題目多維度篩選器、群組挑選與編輯器 */}
        <main className="editor-right editor-right-split">
          {/* 題目多維度篩選與群組勾選區 */}
          <div className="editor-list-pane">
            <div className="list-pane-header">
              {/* 1. 審核狀態分區頁籤 */}
              <div className="audit-tabs">
                <button
                  type="button"
                  className={`audit-tab ${auditTab === 'pending' ? 'active' : ''}`}
                  onClick={() => setAuditTab('pending')}
                >
                  ⏳ 待審核 ({pendingCount})
                </button>
                <button
                  type="button"
                  className={`audit-tab ${auditTab === 'reviewed' ? 'active' : ''}`}
                  onClick={() => setAuditTab('reviewed')}
                >
                  ✓ 已審核 ({reviewedCount})
                </button>
                <button
                  type="button"
                  className={`audit-tab ${auditTab === 'all' ? 'active' : ''}`}
                  onClick={() => setAuditTab('all')}
                >
                  🌐 全部 ({count})
                </button>
              </div>

              {/* 2. 多維度手動題目篩選工具列 */}
              <div className="filter-controls-grid">
                {/* 題型選擇 */}
                <select
                  className="filter-select"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                >
                  <option value="all">所有題型</option>
                  {(
                    Object.entries(QUESTION_TYPE_LABELS) as [QuestionType, string][]
                  ).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>

                {/* 答案狀態 */}
                <select
                  className="filter-select"
                  value={ansFilter}
                  onChange={(e) =>
                    setAnsFilter(e.target.value as 'all' | 'has_ans' | 'missing_ans')
                  }
                >
                  <option value="all">所有答案狀態</option>
                  <option value="has_ans">✓ 已標標準答案</option>
                  <option value="missing_ans">⚠️ 缺標準答案 ({missingAnsCount})</option>
                </select>

                {/* 關鍵字搜尋 */}
                <input
                  type="search"
                  className="list-search"
                  placeholder="搜尋題號/內文/章節…"
                  value={listFilter}
                  onChange={(e) => setListFilter(e.target.value)}
                />

                {/* 跳題號 */}
                <div className="jump-row">
                  <input
                    type="number"
                    placeholder="跳題號"
                    value={jumpToNum}
                    onChange={(e) => setJumpToNum(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleJump()}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={handleJump}
                  >
                    跳轉
                  </button>
                </div>
              </div>

              {/* 3. 群組選取與批次操作工具列 (Group Selection Toolbar) */}
              <div className="batch-selection-bar">
                <div className="batch-select-actions">
                  <button
                    type="button"
                    className="btn-text-sm"
                    onClick={selectAllFiltered}
                    title="全選目前顯示的題目"
                  >
                    ☑ 全選 ({filteredSummaries.length})
                  </button>
                  <button
                    type="button"
                    className="btn-text-sm"
                    onClick={invertSelection}
                    title="反向選擇"
                  >
                    ⇄ 反選
                  </button>
                  {selectedQIds.size > 0 && (
                    <button
                      type="button"
                      className="btn-text-sm danger"
                      onClick={clearSelection}
                    >
                      ☒ 清空
                    </button>
                  )}
                </div>

                <div className="batch-status-text">
                  {selectedQIds.size > 0 ? (
                    <span className="batch-active-badge">
                      已勾選 <strong>{selectedQIds.size}</strong> 題
                    </span>
                  ) : (
                    <span className="batch-hint">點選 Checkbox 可群組挑選題目</span>
                  )}
                </div>
              </div>

              {/* 4. 當有勾選題目時顯示的群組批次操作按鈕列 (Batch Command Ribbon) */}
              {selectedQIds.size > 0 && (
                <div className="batch-command-ribbon">
                  <span className="ribbon-title">⚡ 批次對 {selectedQIds.size} 題執行：</span>

                  <button
                    type="button"
                    className="btn btn-sm btn-success"
                    onClick={handleBatchApprove}
                    title="群組標記為已審核"
                  >
                    ✓ 標記已審核
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={handleBatchReject}
                    title="群組退回為待審核"
                  >
                    ⏳ 退回未審核
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => setShowBatchTopicModal(true)}
                    title="群組設定章節/主題"
                  >
                    🏷️ 設定章節
                  </button>

                  <select
                    className="btn-sm filter-select-inline"
                    onChange={(e) => {
                      if (e.target.value) {
                        handleBatchTypeChange(e.target.value as QuestionType);
                        e.target.value = '';
                      }
                    }}
                    defaultValue=""
                  >
                    <option value="" disabled>
                      🧩 變更題型…
                    </option>
                    {(
                      Object.entries(QUESTION_TYPE_LABELS) as [QuestionType, string][]
                    ).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={handleBatchDelete}
                    title="群組刪除題目"
                  >
                    🗑️ 刪除選取
                  </button>
                </div>
              )}
            </div>

            {/* 題目清單 */}
            {filteredSummaries.length === 0 ? (
              <div className="empty-zone-hint">
                {auditTab === 'pending'
                  ? '🎉 太棒了！未審核區已全部清理完成！'
                  : '無符合篩選條件的題目'}
              </div>
            ) : (
              <VirtualList
                items={filteredSummaries}
                rowHeight={SUMMARY_ROW}
                height={220}
                getKey={(s: CandidateSummary) => s.id}
                renderRow={(s: CandidateSummary) => {
                  const isChecked = selectedQIds.has(s.id);
                  return (
                    <div
                      className={`summary-row ${activeQId === s.id ? 'active' : ''} ${
                        s.reviewed ? 'row-reviewed' : 'row-pending'
                      } ${isChecked ? 'row-checked' : ''}`}
                      onClick={() => setActiveQId(s.id)}
                    >
                      {/* 群組勾選 Checkbox */}
                      <input
                        type="checkbox"
                        className="summary-checkbox"
                        checked={isChecked}
                        onChange={(e) => toggleSelectQId(s.id, e)}
                        onClick={(e) => e.stopPropagation()}
                      />

                      <span className="summary-num">#{s.number || '—'}</span>
                      <span className="summary-preview">{s.preview || '（空）'}</span>
                      <div className="summary-badges">
                        {s.topic && <span className="summary-badge topic">{s.topic}</span>}
                        {s.hasAnswer ? (
                          <span className="summary-badge ans">答</span>
                        ) : (
                          <span className="summary-badge no-ans" title="缺標準答案">
                            缺答
                          </span>
                        )}
                        <span
                          className={`summary-badge status ${
                            s.reviewed ? 'approved' : 'pending'
                          }`}
                        >
                          {s.reviewed ? '已審' : '未審'}
                        </span>
                      </div>
                    </div>
                  );
                }}
              />
            )}
          </div>

          {/* 題目即時編輯修改區域 */}
          <div className="editor-detail-pane">
            <div className="detail-pane-header">
              <h3>題目詳細修改區域</h3>
              <button
                type="button"
                className="btn btn-sm btn-ghost renumber-btn"
                onClick={() => renumberAll()}
                title="按目前列表順序重新對全部題目自動編號 (1, 2, 3...)"
              >
                🔢 重編全題題號
              </button>
            </div>
            {activeQ ? (
              <QuestionDetailEditor
                question={activeQ}
                onChange={(patch) => updateCandidate(activeQ.id, patch)}
                onSplit={handleSplit}
                onMergeNext={() => {
                  const id = mergeWithNext(activeQ.id);
                  if (id) setActiveQId(id);
                }}
                onMergePrev={() => {
                  const id = mergeWithPrev(activeQ.id);
                  if (id) setActiveQId(id);
                }}
                onMoveUp={() => moveUp(activeQ.id)}
                onMoveDown={() => moveDown(activeQ.id)}
                onDuplicate={() => {
                  const newId = duplicateCandidate(activeQ.id);
                  if (newId) setActiveQId(newId);
                }}
                onAutoExtractOptions={() => autoExtractOptions(activeQ.id)}
                onClearOptions={() => clearOptions(activeQ.id)}
                onDelete={handleDelete}
                canMergeNext={
                  activeIdx >= 0 && activeIdx < summaries.length - 1
                }
                canMergePrev={activeIdx > 0}
                canMoveUp={activeIdx > 0}
                canMoveDown={activeIdx >= 0 && activeIdx < summaries.length - 1}
                onToggleReview={() => toggleReviewStatus(activeQ.id)}
                onApproveAndNext={handleApproveAndNext}
              />
            ) : (
              <p className="empty-hint">請從上方或左側試卷點擊選擇題目進行審核修改</p>
            )}
          </div>
        </main>
      </div>

      {/* 批次設定章節模態框 */}
      {showBatchTopicModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <h3>🏷️ 群組批次設定章節 / 主題</h3>
            <p className="modal-sub">
              將對已勾選的 <strong>{selectedQIds.size}</strong> 題統一套用下列章節分類：
            </p>
            <input
              type="text"
              className="modal-input"
              placeholder="例如：第一章 行政法總論"
              value={batchTopicInput}
              onChange={(e) => setBatchTopicInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleApplyBatchTopic()}
              autoFocus
            />
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowBatchTopicModal(false)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleApplyBatchTopic}
                disabled={!batchTopicInput.trim()}
              >
                確認套用
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
