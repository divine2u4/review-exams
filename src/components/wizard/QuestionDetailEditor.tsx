import { useState, useEffect, useRef } from 'react';
import type { DraftQuestion, OptionKey, QuestionType } from '../../types';
import { QUESTION_TYPE_LABELS } from '../../types';

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D', 'E', 'F'];

interface QuestionDetailEditorProps {
  question: DraftQuestion;
  onChange: (patch: Partial<DraftQuestion>) => void;
  onSplit: () => void;
  onMergeNext: () => void;
  onMergePrev: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate: () => void;
  onAutoExtractOptions: () => void;
  onClearOptions: () => void;
  onDelete: () => void;
  canMergeNext: boolean;
  canMergePrev: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggleReview: () => void;
  onApproveAndNext?: () => void;
}

export function QuestionDetailEditor({
  question: q,
  onChange,
  onSplit,
  onMergeNext,
  onMergePrev,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onAutoExtractOptions,
  onClearOptions,
  onDelete,
  canMergeNext,
  canMergePrev,
  canMoveUp,
  canMoveDown,
  onToggleReview,
  onApproveAndNext,
}: QuestionDetailEditorProps) {
  // Local state 用於打字時達成零延遲高幀率輸入，防抖同步回 Store
  const [localText, setLocalText] = useState(q.text || '');
  const [localTopic, setLocalTopic] = useState(q.topic || '');
  const [localExplanation, setLocalExplanation] = useState(q.explanation || '');
  const [localOptions, setLocalOptions] = useState<Record<string, string>>(q.options || {});
  const [showExplanation, setShowExplanation] = useState(!!q.explanation);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 當題目 ID 改變時，重置 Local state
  useEffect(() => {
    setLocalText(q.text || '');
    setLocalTopic(q.topic || '');
    setLocalExplanation(q.explanation || '');
    setLocalOptions(q.options || {});
    setShowExplanation(!!q.explanation);
  }, [q.id, q.text, q.topic, q.options, q.explanation]);

  // 防抖同步函式
  const debounceSync = (patch: Partial<DraftQuestion>) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      onChange(patch);
    }, 250);
  };

  const handleTextChange = (val: string) => {
    setLocalText(val);
    debounceSync({ text: val });
  };

  const handleTopicChange = (val: string) => {
    setLocalTopic(val);
    debounceSync({ topic: val });
  };

  const handleExplanationChange = (val: string) => {
    setLocalExplanation(val);
    debounceSync({ explanation: val });
  };

  const handleOptionTextChange = (key: string, val: string) => {
    const nextOpts = { ...localOptions, [key]: val };
    setLocalOptions(nextOpts);
    debounceSync({ options: nextOpts });
  };

  const addOption = () => {
    const used = new Set(Object.keys(localOptions));
    const key = OPTION_KEYS.find((k) => !used.has(k));
    if (key) {
      const nextOpts = { ...localOptions, [key]: '' };
      setLocalOptions(nextOpts);
      onChange({ options: nextOpts });
    }
  };

  return (
    <article className="draft-detail">
      {/* 試務審核快捷狀態條 */}
      <div className="audit-statusbar">
        <div className="audit-status-left">
          <span className={`audit-badge ${q.reviewed ? 'approved' : 'pending'}`}>
            {q.reviewed ? '✓ 已審核核銷' : '⏳ 未審核待辦'}
          </span>
          <span className="line-range">
            對應原卷 L{q.lineStart + 1}–{q.lineEnd + 1}
          </span>
        </div>

        <div className="audit-status-right">
          <button
            type="button"
            className={`btn btn-sm ${q.reviewed ? 'btn-secondary' : 'btn-success'}`}
            onClick={onToggleReview}
          >
            {q.reviewed ? '退回未審核' : '✓ 標記已審核'}
          </button>
          {!q.reviewed && onApproveAndNext && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={onApproveAndNext}
              title="審核通過並自動調度至下一題未審核題目"
            >
              ✓ 審核並跳下一題 →
            </button>
          )}
        </div>
      </div>

      {/* 題目頂部基本欄位 */}
      <header className="draft-header">
        <div className="draft-header-meta">
          <div className="num-edit-box" title="直接修改題號">
            <span className="num-prefix">#</span>
            <input
              type="number"
              className="draft-num-input"
              value={q.number || ''}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                onChange({ number: isNaN(val) ? 0 : val });
              }}
            />
          </div>

          <select
            value={q.type}
            onChange={(e) =>
              onChange({ type: e.target.value as QuestionType })
            }
          >
            {(
              Object.entries(QUESTION_TYPE_LABELS) as [QuestionType, string][]
            ).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <input
            type="text"
            className="draft-topic-input"
            placeholder="主題/章節分類 (可選)"
            value={localTopic}
            onChange={(e) => handleTopicChange(e.target.value)}
            onBlur={() => onChange({ topic: localTopic })}
          />
        </div>
      </header>

      {/* 結構合併、拆分與位置調整微調工具列 */}
      <div className="detail-actions-panel">
        <div className="action-button-group">
          <span className="group-label">結構合併與拆分：</span>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            disabled={!canMergePrev}
            onClick={onMergePrev}
            title="將此題與上一題合併為一題"
          >
            ⬆️ 向上合併
          </button>

          <button
            type="button"
            className="btn btn-sm btn-secondary"
            disabled={!canMergeNext}
            onClick={onMergeNext}
            title="將此題與下一題合併為一題"
          >
            ⬇️ 向下合併
          </button>

          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={onSplit}
            title="將此題按內文/行數拆分為兩題"
          >
            ✂️ 拆分題目
          </button>

          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={onDuplicate}
            title="複製此題作為副本"
          >
            📋 複製題目
          </button>
        </div>

        <div className="action-button-group">
          <span className="group-label">位置與順序微調：</span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={!canMoveUp}
            onClick={onMoveUp}
            title="將題目在列表中的順序上移"
          >
            ▲ 上移
          </button>

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={!canMoveDown}
            onClick={onMoveDown}
            title="將題目在列表中的順序下移"
          >
            ▼ 下移
          </button>

          <button
            type="button"
            className="btn btn-sm btn-danger-ghost"
            onClick={onDelete}
            title="刪除此題"
          >
            🗑️ 刪除題目
          </button>
        </div>
      </div>

      {/* 細調參數條 (配分分值、選項自動解析、清空選項) */}
      <div className="parameters-tuning-bar">
        <div className="param-item">
          <span className="param-label">💯 題目配分 (分值)：</span>
          <input
            type="number"
            step="0.5"
            min="0"
            className="param-marks-input"
            placeholder="如 2.5"
            value={q.marks ?? ''}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              onChange({ marks: isNaN(val) ? undefined : val });
            }}
          />
          <span className="param-unit">分</span>
        </div>

        <div className="param-actions">
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onAutoExtractOptions}
            title="自動從題幹內文萃取 (A)(B)(C)(D) 選項段落"
          >
            🪄 題幹自動抽取選項
          </button>

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onClearOptions}
            title="清空目前題目的所有選項與標準答案"
          >
            🧹 清空選項
          </button>

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setShowExplanation(!showExplanation)}
          >
            {showExplanation ? '📖 隱藏解析' : '💡 新增/修改試題解析'}
          </button>
        </div>
      </div>

      {/* 題幹編輯區域 */}
      <div className="field-group">
        <label className="field-label">題幹文字內容（點擊即可修改）:</label>
        <textarea
          className="draft-stem"
          value={localText}
          rows={4}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={() => onChange({ text: localText })}
          placeholder="請輸入或修改題幹"
        />
      </div>

      {/* 試題解析 / 解題說明編輯區 (選擇性顯示) */}
      {showExplanation && (
        <div className="field-group explanation-group">
          <label className="field-label">💡 試題解析與解題說明 (詳解內容):</label>
          <textarea
            className="draft-explanation"
            value={localExplanation}
            rows={3}
            onChange={(e) => handleExplanationChange(e.target.value)}
            onBlur={() => onChange({ explanation: localExplanation })}
            placeholder="請輸入此題目的詳細考點解析、法規依據或解題說明..."
          />
        </div>
      )}

      {/* 選項與標準答案設定區 */}
      <div className="field-group">
        <label className="field-label">選項與標準答案設定:</label>
        <div className="draft-options">
          {OPTION_KEYS.filter((k) => localOptions[k] !== undefined).map((key) => (
            <div key={key} className="opt-row">
              <label className="opt-label">
                <input
                  type={q.type === 'multiple_choice' ? 'checkbox' : 'radio'}
                  name={`ans-${q.id}`}
                  checked={
                    q.type === 'multiple_choice'
                      ? (q.correctAnswers ?? []).includes(key)
                      : q.correctAnswer === key
                  }
                  onChange={() => {
                    if (q.type === 'multiple_choice') {
                      const cur = q.correctAnswers ?? [];
                      const next = cur.includes(key)
                        ? cur.filter((k) => k !== key)
                        : [...cur, key];
                      onChange({ correctAnswers: next });
                    } else {
                      onChange({ correctAnswer: key });
                    }
                  }}
                />
                <span className="opt-key">{key}.</span>
              </label>
              <input
                type="text"
                className="opt-input"
                value={localOptions[key] ?? ''}
                onChange={(e) => handleOptionTextChange(key, e.target.value)}
                onBlur={() => onChange({ options: localOptions })}
              />
              <button
                type="button"
                className="btn-icon"
                onClick={() => {
                  const opts = { ...localOptions };
                  delete opts[key];
                  setLocalOptions(opts);
                  onChange({ options: opts });
                }}
                title="刪除此選項"
              >
                ×
              </button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" onClick={addOption}>
            + 新增選項
          </button>
        </div>
      </div>
    </article>
  );
}
