import { useState, useEffect, useCallback } from 'react';
import type { Question, OptionKey } from '../types';
import { QUESTION_TYPE_LABELS } from '../types';
import { TypingMasterSection } from './TypingMasterSection';

interface PracticeViewProps {
  questions: Question[];
  examName: string;
  onBackToWizard: () => void;
}

export function PracticeView({
  questions,
  examName,
  onBackToWizard,
}: PracticeViewProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState<Record<number, string | string[]>>({});
  const [typedNotes, setTypedNotes] = useState<Record<number, string>>({});
  const [showResult, setShowResult] = useState<Record<number, boolean>>({});
  const [markedFavorites, setMarkedFavorites] = useState<Set<number>>(new Set());
  const [keyboardHelpOpen, setKeyboardHelpOpen] = useState(true);

  // 當題目或題庫名稱切換時，自動重置練習狀態
  useEffect(() => {
    setCurrentIndex(0);
    setUserAnswers({});
    setTypedNotes({});
    setShowResult({});
  }, [examName, questions]);

  const currentQ = questions[currentIndex];

  const handleSelectOption = useCallback((key: OptionKey) => {
    if (!currentQ) return;

    if (currentQ.type === 'multiple_choice') {
      setUserAnswers((prev) => {
        const currentArr = (prev[currentIndex] as string[]) || [];
        const nextArr = currentArr.includes(key)
          ? currentArr.filter((k) => k !== key)
          : [...currentArr, key];
        return { ...prev, [currentIndex]: nextArr };
      });
    } else {
      setUserAnswers((prev) => ({ ...prev, [currentIndex]: key }));
      setShowResult((prev) => ({ ...prev, [currentIndex]: true }));
    }
  }, [currentQ, currentIndex]);

  const handleCheckAnswer = useCallback(() => {
    setShowResult((prev) => ({ ...prev, [currentIndex]: true }));
  }, [currentIndex]);

  const handleNextQ = useCallback(() => {
    setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
  }, [questions.length]);

  const handlePrevQ = useCallback(() => {
    setCurrentIndex((i) => Math.max(0, i - 1));
  }, []);

  const toggleFavorite = () => {
    setMarkedFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(currentIndex)) next.delete(currentIndex);
      else next.add(currentIndex);
      return next;
    });
  };

  // 全域鍵盤快捷鍵監聽
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 若當前焦點在輸入框或 textarea，不觸發單鍵選項快捷鍵（保留 Arrow，但若正打字則不干擾）
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea') {
        if (e.key === 'Escape') {
          (document.activeElement as HTMLElement).blur();
        }
        return;
      }

      const key = e.key.toUpperCase();

      // 選項按鍵 (A-F, 1-6)
      const optionMap: Record<string, OptionKey> = {
        A: 'A', B: 'B', C: 'C', D: 'D', E: 'E', F: 'F',
        '1': 'A', '2': 'B', '3': 'C', '4': 'D', '5': 'E', '6': 'F',
      };

      if (optionMap[key] && currentQ?.options?.[optionMap[key]]) {
        e.preventDefault();
        handleSelectOption(optionMap[key]);
        return;
      }

      // 切換題目按鍵
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevQ();
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextQ();
        return;
      }

      // Enter / Space
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (currentQ?.type === 'multiple_choice' && !showResult[currentIndex]) {
          handleCheckAnswer();
        } else {
          handleNextQ();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentIndex,
    currentQ,
    showResult,
    handleSelectOption,
    handleCheckAnswer,
    handleNextQ,
    handlePrevQ,
  ]);

  // 判定是否正確
  const isAnswerCorrect = (idx: number): boolean => {
    const q = questions[idx];
    if (!q) return false;
    const ans = userAnswers[idx];

    if (q.type === 'multiple_choice') {
      const correctArr = (q.correctAnswers || []).sort();
      const userArr = ((ans as string[]) || []).sort();
      return (
        correctArr.length === userArr.length &&
        correctArr.every((v, i) => v === userArr[i])
      );
    }

    if (q.type === 'fill_blank') {
      const typed = (typedNotes[idx] || '').trim().toLowerCase();
      const target = (q.correctAnswer || '').trim().toLowerCase();
      return typed.length > 0 && typed === target;
    }

    return ans === q.correctAnswer;
  };

  const totalAnswered = Object.keys(userAnswers).length + Object.keys(typedNotes).filter(k => typedNotes[Number(k)]?.trim()).length;
  const correctCount = questions.reduce((acc, _, idx) => {
    return acc + ((userAnswers[idx] || typedNotes[idx]) && isAnswerCorrect(idx) ? 1 : 0);
  }, 0);

  if (!currentQ || questions.length === 0) {
    return (
      <div className="practice-empty">
        <h2>無可練習題目</h2>
        <button type="button" className="btn btn-primary" onClick={onBackToWizard}>
          返回試務總庫
        </button>
      </div>
    );
  }

  const isChecked = !!showResult[currentIndex];
  const isCorrect = isAnswerCorrect(currentIndex);
  const currentTypedNote = typedNotes[currentIndex] || '';

  return (
    <div className="practice-layout">
      {/* 刷題頂部控制列 */}
      <header className="practice-header">
        <div className="header-left">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBackToWizard}>
            ← 返回試務總庫
          </button>
          <span className="exam-title-tag">📖 {examName || '練習題庫'}</span>
        </div>

        <div className="practice-stats-bar">
          <span>
            進度: <strong>{currentIndex + 1}</strong> / {questions.length} 題
          </span>
          <span>
            答對率: <strong>{totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0}%</strong> ({correctCount}/{totalAnswered})
          </span>
          <button
            type="button"
            className="btn btn-sm btn-outline-kbd"
            onClick={() => setKeyboardHelpOpen(!keyboardHelpOpen)}
          >
            ⌨️ 鍵盤快捷鍵 {keyboardHelpOpen ? '▲' : '▼'}
          </button>
        </div>
      </header>

      {/* 鍵盤快捷鍵提示條 */}
      {keyboardHelpOpen && (
        <div className="keyboard-shortcuts-ribbon">
          <span className="ribbon-title">⌨️ 鍵盤快捷鍵：</span>
          <span className="kbd-badge"><kbd>A</kbd>-<kbd>F</kbd> / <kbd>1</kbd>-<kbd>6</kbd> 快速畫卡</span>
          <span className="kbd-badge"><kbd>←</kbd> 上一題</span>
          <span className="kbd-badge"><kbd>→</kbd> 下一題</span>
          <span className="kbd-badge"><kbd>Enter</kbd> / <kbd>Space</kbd> 送出/下一題</span>
          <span className="kbd-badge"><kbd>Esc</kbd> 離開輸入框</span>
        </div>
      )}

      <div className="practice-main">
        {/* 左側：題目主卡片 */}
        <div className="practice-card">
          <div className="card-top-meta">
            <span className="q-number-pill">第 {currentQ.number || currentIndex + 1} 題</span>
            <span className="q-type-pill">
              {QUESTION_TYPE_LABELS[currentQ.type] || '單選題'}
            </span>
            {currentQ.topic && <span className="q-topic-pill">{currentQ.topic}</span>}

            <button
              type="button"
              className={`btn-fav ${markedFavorites.has(currentIndex) ? 'active' : ''}`}
              onClick={toggleFavorite}
              title="收藏標記此題"
            >
              {markedFavorites.has(currentIndex) ? '★ 已收藏' : '☆ 收藏題目'}
            </button>
          </div>

          {/* 題幹內文 */}
          <div className="q-stem-text">{currentQ.text}</div>

          {/* 選項列表（單選 / 多選 / 判斷題） */}
          {currentQ.options && Object.keys(currentQ.options).length > 0 && (
            <div className="q-options-list">
              {Object.entries(currentQ.options).map(([optKey, optText]) => {
                const k = optKey as OptionKey;
                const userAns = userAnswers[currentIndex];
                const isSelected =
                  currentQ.type === 'multiple_choice'
                    ? ((userAns as string[]) || []).includes(k)
                    : userAns === k;

                let optClass = 'practice-opt-item';
                if (isSelected) optClass += ' selected';
                if (isChecked) {
                  const isRealCorrect =
                    currentQ.type === 'multiple_choice'
                      ? (currentQ.correctAnswers || []).includes(k)
                      : currentQ.correctAnswer === k;

                  if (isRealCorrect) optClass += ' correct-answer';
                  else if (isSelected) optClass += ' wrong-answer';
                }

                return (
                  <div
                    key={k}
                    className={optClass}
                    onClick={() => handleSelectOption(k)}
                  >
                    <span className="opt-key-circle">{k}</span>
                    <span className="opt-val-text">{optText}</span>
                    <span className="opt-kbd-hint">[{k}]</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* 鍵盤作答、打字闖關 (TypeWords) 與草稿筆記區域 */}
          <TypingMasterSection
            question={currentQ}
            currentIndex={currentIndex}
            userNote={currentTypedNote}
            onUpdateNote={(note) => {
              setTypedNotes((prev) => ({ ...prev, [currentIndex]: note }));
            }}
            onNextQuestion={handleNextQ}
          />

          {/* 答案核對與解析按鈕 */}
          {!isChecked && (
            <div className="check-answer-action">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCheckAnswer}
              >
                確認送出答案 / 檢視解析
              </button>
            </div>
          )}

          {isChecked && (
            <div className={`answer-feedback-box ${isCorrect ? 'correct' : 'wrong'}`}>
              <div className="feedback-status">
                {isCorrect ? '🎉 答對了！' : '❌ 檢視標準答案與解析'}
              </div>
              <div className="feedback-details">
                標準答案：
                <strong>
                  {currentQ.type === 'multiple_choice'
                    ? (currentQ.correctAnswers || []).join(', ')
                    : currentQ.correctAnswer || '（未設定）'}
                </strong>
                {currentTypedNote && (
                  <div className="user-note-review">
                    您的鍵盤輸入：<em>{currentTypedNote}</em>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 題卡翻頁導覽 */}
          <div className="q-nav-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={currentIndex === 0}
              onClick={handlePrevQ}
            >
              ← 上一題 <kbd>[←]</kbd>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={currentIndex === questions.length - 1}
              onClick={handleNextQ}
            >
              下一題 → <kbd>[→ / Space]</kbd>
            </button>
          </div>
        </div>

        {/* 右側：答題卡 (Bubble Sheet) */}
        <aside className="bubble-sheet-pane">
          <h3>答題卡概覽 ({questions.length} 題)</h3>
          <div className="bubble-grid">
            {questions.map((q, idx) => {
              const isAns = userAnswers[idx] !== undefined || !!typedNotes[idx]?.trim();
              const isCorr = isAns && isAnswerCorrect(idx);
              const isCheckedResult = !!showResult[idx];

              let bubbleClass = 'bubble-node';
              if (idx === currentIndex) bubbleClass += ' active';
              if (isCheckedResult) {
                bubbleClass += isCorr ? ' correct' : ' wrong';
              } else if (isAns) {
                bubbleClass += ' answered';
              }

              return (
                <button
                  key={q.id || idx}
                  type="button"
                  className={bubbleClass}
                  onClick={() => setCurrentIndex(idx)}
                >
                  {q.number || idx + 1}
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
