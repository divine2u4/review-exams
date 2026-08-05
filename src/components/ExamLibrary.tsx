import { useState, useEffect, useRef, ChangeEvent } from 'react';
import type { ExamSetMeta, Question } from '../types';
import {
  getExamSets,
  getExamSetQuestions,
  deleteExamSet,
  updateExamSetMeta,
  duplicateExamSet,
  exportExamSetJSON,
  importExamSetJSON,
  saveExamSet,
} from '../utils/db';
import { editorSession } from '../stores/editorSession';

interface ExamLibraryProps {
  onStartPractice: (examName: string, questions: Question[]) => void;
  onEditQuestions: (examId: string, examName: string, questions: Question[]) => void;
  onGoToPdfImport: () => void;
}

export function ExamLibrary({
  onStartPractice,
  onEditQuestions,
  onGoToPdfImport,
}: ExamLibraryProps) {
  const [examSets, setExamSets] = useState<ExamSetMeta[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [editingNameText, setEditingNameText] = useState('');

  // 模態框與 Notification Toast 狀態管理 (替代原生 alert/prompt/confirm 以利 iFrame 運作)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newBlankNameInput, setNewBlankNameInput] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [previewExam, setPreviewExam] = useState<{
    meta: ExamSetMeta;
    questions: Question[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadExamSets();
  }, []);

  const showToastMsg = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  const loadExamSets = async () => {
    const metas = await getExamSets();
    setExamSets(metas);
  };

  const handleStartPractice = async (meta: ExamSetMeta) => {
    const questions = await getExamSetQuestions(meta.id);
    if (questions.length === 0) {
      showToastMsg('此題庫目前尚無題目，請點擊「✏️ 編輯題目」新增題目', 'error');
      return;
    }
    showToastMsg(`即將開啟「${meta.name}」進行刷題測驗`, 'info');
    onStartPractice(meta.name, questions);
  };

  const handleEditQuestions = async (meta: ExamSetMeta) => {
    const questions = await getExamSetQuestions(meta.id);
    const drafts = questions.map((q, idx) => ({
      ...q,
      number: q.number || idx + 1,
      lineStart: q.lineStart ?? 0,
      lineEnd: q.lineEnd ?? 0,
    }));
    editorSession.init([], drafts);
    showToastMsg(`已載入「${meta.name}」進入題目編輯器`, 'info');
    onEditQuestions(meta.id, meta.name, questions);
  };

  const handleRenameStart = (meta: ExamSetMeta) => {
    setEditingMetaId(meta.id);
    setEditingNameText(meta.name);
  };

  const handleRenameSave = async (id: string) => {
    if (editingNameText.trim()) {
      await updateExamSetMeta(id, editingNameText.trim());
      await loadExamSets();
      showToastMsg('已更新題庫名稱', 'success');
    }
    setEditingMetaId(null);
  };

  const handleDuplicate = async (meta: ExamSetMeta) => {
    await duplicateExamSet(meta.id);
    await loadExamSets();
    showToastMsg(`已成功建立「${meta.name}」的副本！`, 'success');
  };

  const handleDeletePrompt = (meta: ExamSetMeta) => {
    setDeleteTarget({ id: meta.id, name: meta.name });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteExamSet(deleteTarget.id);
    await loadExamSets();
    if (previewExam?.meta.id === deleteTarget.id) setPreviewExam(null);
    showToastMsg(`已成功刪除題庫「${deleteTarget.name}」`, 'success');
    setDeleteTarget(null);
  };

  const handleExport = async (meta: ExamSetMeta) => {
    try {
      const jsonStr = await exportExamSetJSON(meta.id);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${meta.name}_題庫.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToastMsg(`已成功匯出 JSON 備份檔 (${meta.name}.json)`, 'success');
    } catch (err) {
      showToastMsg('匯出失敗，請重試', 'error');
    }
  };

  const handleImportJsonFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      await importExamSetJSON(text);
      await loadExamSets();
      showToastMsg(`成功匯入 JSON 題庫檔案：「${file.name}」`, 'success');
    } catch (err: any) {
      showToastMsg('JSON 題庫匯入失敗：' + (err.message || '格式無效'), 'error');
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const handleCreateBlankSubmit = async () => {
    const nameToSave = newBlankNameInput.trim() || `自訂題庫_${new Date().toLocaleDateString()}`;

    const sampleQuestion: Question = {
      id: `q_${Date.now()}`,
      number: 1,
      type: 'single_choice',
      text: '這是一題範例題目敘述，請點擊「✏️ 編輯題目」或修改下方選項。',
      options: { A: '正確選項 A', B: '選項 B', C: '選項 C', D: '選項 D' },
      correctAnswer: 'A',
      lineStart: 0,
      lineEnd: 0,
      reviewed: true,
    };

    const newId = await saveExamSet(nameToSave, [sampleQuestion]);
    await loadExamSets();
    setShowCreateModal(false);
    setNewBlankNameInput('');

    // 自動開啟編輯器
    const qs = [sampleQuestion];
    editorSession.init([], qs);
    showToastMsg(`已新增空白題庫「${nameToSave}」，正在進入編輯器...`, 'success');
    onEditQuestions(newId, nameToSave, qs);
  };

  const handlePreview = async (meta: ExamSetMeta) => {
    const questions = await getExamSetQuestions(meta.id);
    setPreviewExam({ meta, questions });
  };

  const filteredSets = examSets.filter((s) =>
    s.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="library-container">
      {/* Toast 提示條 */}
      {toast && (
        <div className={`toast-notification toast-${toast.type}`}>
          <span className="toast-icon">
            {toast.type === 'success' ? '✅' : toast.type === 'error' ? '⚠️' : 'ℹ️'}
          </span>
          <span className="toast-text">{toast.message}</span>
        </div>
      )}

      {/* 題庫中心頂部控制區 */}
      <div className="library-header-card">
        <div className="library-title-group">
          <h2>📚 試務題庫總庫 (Exam Bank Center)</h2>
          <p className="library-sub">
            集中管理所有已匯入與編輯完成之題庫。免重複上傳 PDF，可直接開啟刷題、重新修改題目、匯出/備份。
          </p>
        </div>

        <div className="library-global-actions">
          <input
            type="file"
            ref={fileInputRef}
            accept=".json"
            style={{ display: 'none' }}
            onChange={handleImportJsonFile}
          />

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            📥 匯入 JSON 題庫
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setNewBlankNameInput(`自訂題庫_${new Date().toLocaleDateString()}`);
              setShowCreateModal(true);
            }}
          >
            ➕ 建立空白題庫
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={onGoToPdfImport}
          >
            📄 PDF 試卷匯入精靈 →
          </button>
        </div>
      </div>

      {/* 搜尋列與計數 */}
      <div className="library-filter-bar">
        <div className="search-input-wrapper">
          <span className="search-icon">🔍</span>
          <input
            type="text"
            className="library-search-input"
            placeholder="搜尋題庫名稱..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="clear-search-btn"
              onClick={() => setSearchQuery('')}
            >
              ✕
            </button>
          )}
        </div>
        <span className="library-count-badge">
          共 {filteredSets.length} 個題庫
        </span>
      </div>

      {/* 題庫卡片列表 Grid */}
      {filteredSets.length === 0 ? (
        <div className="library-empty-box">
          <div className="empty-icon">📂</div>
          <h3>尚未有任何儲存的題庫</h3>
          <p>您可以點擊「PDF 試卷匯入精靈」上傳國家考試試卷，點擊「建立空白題庫」或「匯入 JSON 題庫」。</p>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onGoToPdfImport}
            >
              🚀 立即上傳 PDF 試卷
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setNewBlankNameInput(`自訂題庫_${new Date().toLocaleDateString()}`);
                setShowCreateModal(true);
              }}
            >
              ➕ 建立空白題庫
            </button>
          </div>
        </div>
      ) : (
        <div className="library-grid">
          {filteredSets.map((meta) => {
            const isEditingName = editingMetaId === meta.id;

            return (
              <div key={meta.id} className="exam-card">
                <div className="card-header">
                  <span className="exam-icon">📑</span>
                  {isEditingName ? (
                    <div className="rename-input-box">
                      <input
                        type="text"
                        value={editingNameText}
                        onChange={(e) => setEditingNameText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleRenameSave(meta.id)}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => handleRenameSave(meta.id)}
                      >
                        ✓
                      </button>
                    </div>
                  ) : (
                    <h3 className="exam-title" title={meta.name}>
                      {meta.name}
                    </h3>
                  )}
                </div>

                <div className="card-body-meta">
                  <div className="meta-item">
                    <span className="meta-label">題目數量：</span>
                    <strong className="meta-val highlight">{meta.questionCount} 題</strong>
                  </div>
                  <div className="meta-item">
                    <span className="meta-label">建立時間：</span>
                    <span className="meta-val">
                      {new Date(meta.importedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="card-action-ribbon">
                  {/* 主要操作：刷題 */}
                  <button
                    type="button"
                    className="btn btn-primary btn-card-main"
                    onClick={() => handleStartPractice(meta)}
                  >
                    🚀 開始刷題
                  </button>

                  {/* 主要操作：編輯題目 */}
                  <button
                    type="button"
                    className="btn btn-secondary btn-card-sec"
                    onClick={() => handleEditQuestions(meta)}
                    title="進入試務編輯器，新增或修改題目內容"
                  >
                    ✏️ 編輯題目
                  </button>

                  {/* 次要功能圖示選單 */}
                  <div className="card-dropdown-actions">
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => handlePreview(meta)}
                      title="預覽題目列表"
                    >
                      👁️
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => handleRenameStart(meta)}
                      title="重命名題庫"
                    >
                      📝
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => handleDuplicate(meta)}
                      title="複製副本"
                    >
                      📋
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => handleExport(meta)}
                      title="匯出 JSON 備份"
                    >
                      📤
                    </button>
                    <button
                      type="button"
                      className="btn-icon danger"
                      onClick={() => handleDeletePrompt(meta)}
                      title="刪除題庫"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 建立空白題庫 Modal */}
      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="preview-header">
              <h3>➕ 建立新題庫</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setShowCreateModal(false)}
              >
                ✕
              </button>
            </div>
            <div className="preview-list-body" style={{ padding: '1.5rem' }}>
              <label style={{ fontSize: '0.9rem', fontWeight: 600, color: '#334155' }}>
                請輸入欲建立的題庫名稱：
              </label>
              <input
                type="text"
                className="modal-input"
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  marginTop: '0.5rem',
                  fontSize: '0.95rem',
                }}
                value={newBlankNameInput}
                onChange={(e) => setNewBlankNameInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreateBlankSubmit()}
                placeholder="例如：113年地方特考行政法大補帖"
                autoFocus
              />
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowCreateModal(false)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCreateBlankSubmit}
              >
                確認建立並進入編輯
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 刪除確認 Modal */}
      {deleteTarget && (
        <div className="modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="preview-header" style={{ borderBottomColor: '#fee2e2' }}>
              <h3 style={{ color: '#dc2626' }}>🗑️ 確認刪除題庫</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setDeleteTarget(null)}
              >
                ✕
              </button>
            </div>
            <div className="preview-list-body" style={{ padding: '1.5rem', lineHeight: 1.6 }}>
              <p>您確定要永久刪除題庫「<strong>{deleteTarget.name}</strong>」嗎？</p>
              <p style={{ color: '#64748b', fontSize: '0.85rem' }}>
                此動作將連同本題庫內包含的所有題目資料一併從資料庫移除，無法復原。
              </p>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeleteTarget(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleConfirmDelete}
              >
                確認刪除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 題目預覽 Modal */}
      {previewExam && (
        <div className="modal-overlay" onClick={() => setPreviewExam(null)}>
          <div className="modal-card modal-preview" onClick={(e) => e.stopPropagation()}>
            <div className="preview-header">
              <h3>📖 預覽題庫：「{previewExam.meta.name}」 ({previewExam.questions.length} 題)</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setPreviewExam(null)}
              >
                ✕
              </button>
            </div>

            <div className="preview-list-body">
              {previewExam.questions.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                  目前此題庫尚未包含任何題目。
                </div>
              ) : (
                previewExam.questions.map((q, idx) => (
                  <div key={q.id || idx} className="preview-q-row">
                    <span className="q-num">#{q.number || idx + 1}</span>
                    <div className="q-content">
                      <div className="q-stem">{q.text}</div>
                      {q.options && (
                        <div className="q-opts-inline">
                          {Object.entries(q.options).map(([k, v]) => (
                            <span key={k} className="opt-chip">
                              <strong>({k})</strong> {v}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="q-ans-tag">
                        答案：<strong>{q.correctAnswer || (q.correctAnswers || []).join(', ') || '未設定'}</strong>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPreviewExam(null)}
              >
                關閉預覽
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  const meta = previewExam.meta;
                  setPreviewExam(null);
                  handleEditQuestions(meta);
                }}
              >
                ✏️ 編輯題目
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const meta = previewExam.meta;
                  setPreviewExam(null);
                  handleStartPractice(meta);
                }}
              >
                🚀 立即開啟刷題
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
