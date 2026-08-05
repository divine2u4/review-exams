import { useState, useEffect } from 'react';
import type { TextBlock, Question, ExamSetMeta } from './types';
import { UploadStep } from './components/wizard/UploadStep';
import { OcrStep } from './components/wizard/OcrStep';
import { QuestionEditor } from './components/wizard/QuestionEditor';
import { PracticeView } from './components/PracticeView';
import { ExamLibrary } from './components/ExamLibrary';
import { editorSession } from './stores/editorSession';
import { getExamSets, getExamSetQuestions, saveExamSet, deleteExamSet, updateExamSetQuestions, updateExamSetMeta } from './utils/db';
import { uid } from './utils/id';

export function App() {
  const [step, setStep] = useState<'library' | 'upload' | 'ocr' | 'editor' | 'practice'>('library');
  const [blocks, setBlocks] = useState<TextBlock[]>([]);
  const [examName, setExamName] = useState<string>('');
  const [activeQuestions, setActiveQuestions] = useState<Question[]>([]);
  const [savedExamSets, setSavedExamSets] = useState<ExamSetMeta[]>([]);
  const [editingExamSetId, setEditingExamSetId] = useState<string | null>(null);

  useEffect(() => {
    loadExamSets();
  }, []);

  const loadExamSets = async () => {
    const metas = await getExamSets();
    setSavedExamSets(metas);
  };

  const handleBlocksExtracted = (extractedBlocks: TextBlock[], file: File) => {
    setBlocks(extractedBlocks);
    setExamName(file.name.replace(/\.[^/.]+$/, ''));
    setEditingExamSetId(null);
    setStep('ocr');
  };

  const handleLoadSample = () => {
    const sampleTextLines = [
      '1. 下列何者不屬於行政處分之合法要件？ (A) 內容明確性 (B) 權限依法有據 (C) 經立法院備查 (D) 符合法定程序',
      '2. 依現行憲法增修條文規定，立法院對行政院院長提出不信任案，須經全體立法委員多少比例以上之贊成？ (A) 二分之一 (B) 三分之二 (C) 四分之三 (D) 五分之四',
      '3. 下列何者係指行政機關為達成行政目的，對特定人民強制執行之手段？ (A) 行政輔導 (B) 行政指導 (C) 即時強制 (D) 行政契約',
      '4. 依民法規定，無行為能力人所為之意思表示，其效力為何？ (A) 無效 (B) 得撤銷 (C) 效力未定 (D) 有效',
      '5. 關於刑法上正當防衛之要件，下列敘述何者錯誤？ (A) 須有防衛意思 (B) 須針對不法之侵害 (C) 侵害須為現在 (D) 任何手段皆可使用',
      '6. 下列何者屬於我國中央政府之專屬稅目？ (A) 關稅 (B) 地價稅 (C) 房屋稅 (D) 契稅',
      '7. 依勞動基準法規定，雇主延長勞工工作時間者，延長工作時間在二小時以內者，按平日每小時工資額加給多少？ (A) 三分之一以上 (B) 三分之二以上 (C) 一倍以上 (D) 二倍以上',
      '8. 依個人資料保護法規定，個人資料之蒐集，原則上應取得當事人之何種同意？ (A) 口頭同意 (B) 書面同意 (C) 默示同意 (D) 推定同意',
    ];

    const sampleBlocks: TextBlock[] = sampleTextLines.map((text, index) => ({
      id: uid('line'),
      lineIndex: index,
      page: 1,
      text,
    }));

    setBlocks(sampleBlocks);
    setExamName('113年國家考試行政法試題 (範例)');
    setEditingExamSetId(null);
    setStep('ocr');
  };

  const handleSaveExam = async (_saveTemplate: boolean, templateName: string) => {
    const candidates = editorSession.getAllCandidates();
    const finalQuestions: Question[] = candidates.map((c) => ({ ...c }));

    if (finalQuestions.length === 0) {
      alert('目前沒有候選題目，無法儲存');
      return;
    }

    const nameToSave = examName || templateName || `國家考試題庫_${new Date().toLocaleDateString()}`;

    if (editingExamSetId) {
      await updateExamSetQuestions(editingExamSetId, finalQuestions);
      await updateExamSetMeta(editingExamSetId, nameToSave);
    } else {
      await saveExamSet(nameToSave, finalQuestions);
    }

    await loadExamSets();

    setActiveQuestions(finalQuestions);
    setExamName(nameToSave);
    setStep('practice');
  };

  const handleStartPracticeFromLib = (name: string, questions: Question[]) => {
    setActiveQuestions(questions);
    setExamName(name);
    setStep('practice');
  };

  const handleEditQuestionsFromLib = (id: string, name: string, questions: Question[]) => {
    setEditingExamSetId(id);
    setActiveQuestions(questions);
    setExamName(name);
    setStep('editor');
  };

  const handleOpenExamSetChip = async (meta: ExamSetMeta) => {
    const qs = await getExamSetQuestions(meta.id);
    setActiveQuestions(qs);
    setExamName(meta.name);
    setStep('practice');
  };

  const handleDeleteExamSetChip = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteExamSet(id);
    await loadExamSets();
  };

  return (
    <div className="app-layout">
      {/* 頂部全域 Header */}
      <header className="global-navbar">
        <div className="nav-brand">
          <span className="brand-logo">📚</span>
          <span className="brand-title">PDF 國家考試神器 — 題庫總庫與智慧刷題</span>
        </div>

        <div className="nav-menu">
          <button
            type="button"
            className={`nav-btn ${step === 'library' ? 'active' : ''}`}
            onClick={() => setStep('library')}
          >
            🏛️ 題庫總庫 ({savedExamSets.length})
          </button>

          <button
            type="button"
            className={`nav-btn ${step === 'upload' ? 'active' : ''}`}
            onClick={() => setStep('upload')}
          >
            ➕ 匯入新 PDF 試卷
          </button>

          {activeQuestions.length > 0 && (
            <button
              type="button"
              className={`nav-btn ${step === 'practice' ? 'active' : ''}`}
              onClick={() => setStep('practice')}
            >
              🚀 當前刷題 ({examName || '未命名'})
            </button>
          )}

          {savedExamSets.length > 0 && (
            <div className="saved-exams-dropdown">
              <span className="dropdown-label">快捷開卷:</span>
              <div className="exam-chips-row">
                {savedExamSets.slice(0, 3).map((meta) => (
                  <button
                    key={meta.id}
                    type="button"
                    className="exam-chip"
                    onClick={() => handleOpenExamSetChip(meta)}
                  >
                    <span>{meta.name}</span>
                    <span className="chip-count">({meta.questionCount}題)</span>
                    <span
                      className="chip-del"
                      onClick={(e) => handleDeleteExamSetChip(meta.id, e)}
                    >
                      ×
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* 主要視圖內容切換 */}
      <main className="global-main-container">
        {step === 'library' && (
          <ExamLibrary
            onStartPractice={handleStartPracticeFromLib}
            onEditQuestions={handleEditQuestionsFromLib}
            onGoToPdfImport={() => setStep('upload')}
          />
        )}

        {step === 'upload' && (
          <UploadStep
            onBlocksExtracted={handleBlocksExtracted}
            onLoadSample={handleLoadSample}
          />
        )}

        {step === 'ocr' && (
          <OcrStep
            blocks={blocks}
            onUpdateBlocks={(updated) => setBlocks(updated)}
            onProceed={() => setStep('editor')}
            onBack={() => setStep('upload')}
          />
        )}

        {step === 'editor' && (
          <QuestionEditor
            onBack={() => setStep('library')}
            onSave={handleSaveExam}
          />
        )}

        {step === 'practice' && (
          <PracticeView
            questions={activeQuestions}
            examName={examName}
            onBackToWizard={() => setStep('library')}
          />
        )}
      </main>
    </div>
  );
}
