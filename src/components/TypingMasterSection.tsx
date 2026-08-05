import { useState, useEffect, useRef } from 'react';
import type { Question } from '../types';

interface TypingMasterSectionProps {
  question: Question;
  currentIndex: number;
  userNote: string;
  onUpdateNote: (note: string) => void;
  onNextQuestion?: () => void;
}

interface WordBreakdown {
  word: string;
  ipa?: string;
  pos?: string;
  translation?: string;
}

// 內建簡易單字音標與翻譯詞庫 (提升英翻中/中翻英拆解體驗)
const COMMON_DICT: Record<string, { ipa: string; pos: string; trans: string }> = {
  to: { ipa: '/tuː/', pos: '介系詞/助詞', trans: '引導不定式' },
  read: { ipa: '/riːd/', pos: '動詞', trans: '閱讀/朗讀' },
  an: { ipa: '/æn/', pos: '冠詞', trans: '一個' },
  english: { ipa: "/'ɪŋɡlɪʃ/", pos: '形容詞/名詞', trans: '英語的/英文' },
  book: { ipa: '/bʊk/', pos: '名詞', trans: '書籍/冊' },
  law: { ipa: '/lɔː/', pos: '名詞', trans: '法律/法規' },
  constitution: { ipa: '/ˌkɒnstɪˈtjuːʃn/', pos: '名詞', trans: '憲法' },
  court: { ipa: '/kɔːt/', pos: '名詞', trans: '法院/法庭' },
  action: { ipa: '/ˈækʃn/', pos: '名詞', trans: '行政行為/處分' },
  rights: { ipa: '/raɪts/', pos: '名詞', trans: '權利' },
  civil: { ipa: '/ˈsɪvl/', pos: '形容詞', trans: '民事的/公民的' },
  criminal: { ipa: '/ˈkrɪmɪnl/', pos: '形容詞', trans: '刑事的/犯罪的' },
};

export function TypingMasterSection({
  question,
  userNote,
  onUpdateNote,
  onNextQuestion,
}: TypingMasterSectionProps) {
  const [activeTab, setActiveTab] = useState<'typing' | 'scratchpad'>('typing');
  const [typedInput, setTypedInput] = useState('');
  const [showAnswer, setShowAnswer] = useState(false);
  const [showLexicalBreakdown, setShowLexicalBreakdown] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [masteredStatus, setMasteredStatus] = useState<'none' | 'mastered' | 'new_word'>('none');
  const [shakeError, setShakeError] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  // 計算目標答案或練習字串
  const targetText =
    question.correctAnswer && question.options?.[question.correctAnswer]
      ? question.options[question.correctAnswer]!
      : question.correctAnswer || question.text;

  // 嘗試提取目標字串中的英文單字與中文提示 (用於中翻英/英翻中與詞卡拆解)
  const englishWords = targetText.match(/[a-zA-Z]+/g) || [];
  const isEnglishExam = englishWords.length > 0;

  // 構建詞卡拆解數據
  const wordBreakdowns: WordBreakdown[] = isEnglishExam
    ? englishWords.map((w) => {
        const lower = w.toLowerCase();
        const dictInfo = COMMON_DICT[lower];
        return {
          word: w,
          ipa: dictInfo?.ipa || `/${lower}/`,
          pos: dictInfo?.pos || '單字',
          translation: dictInfo?.trans || '對應翻譯',
        };
      })
    : [
        {
          word: targetText.slice(0, 15),
          ipa: '【標準答案】',
          pos: '關聯主題',
          translation: question.topic || '試題解答關鍵字',
        },
      ];

  // 打字音效發聲器 (Web Audio API)
  const playSound = (isError = false) => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (isError) {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(750 + Math.random() * 150, ctx.currentTime);
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.04);
        osc.start();
        osc.stop(ctx.currentTime + 0.04);
      }
    } catch {
      // 靜音備用
    }
  };

  // TTS 語音朗讀
  const speakTarget = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const textToSpeak = isEnglishExam ? englishWords.join(' ') : targetText;
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.lang = isEnglishExam ? 'en-US' : 'zh-TW';
      utterance.rate = 0.9;
      window.speechSynthesis.speak(utterance);
    }
  };

  // 切換題目時重置輸入狀態
  useEffect(() => {
    setTypedInput('');
    setShowAnswer(false);
    setMasteredStatus('none');
  }, [question]);

  // 全域快捷鍵監聽 (Ctrl + ' 播放發音, Ctrl + M 掌握, Ctrl + N 生詞, Ctrl + ; 顯示答案)
  useEffect(() => {
    const handleTypingHotkeys = (e: KeyboardEvent) => {
      if (activeTab !== 'typing') return;

      if (e.ctrlKey || e.metaKey) {
        if (e.key === "'" || e.key === '"') {
          e.preventDefault();
          speakTarget();
        } else if (e.key.toLowerCase() === 'm') {
          e.preventDefault();
          setMasteredStatus('mastered');
          playSound(false);
        } else if (e.key.toLowerCase() === 'n') {
          e.preventDefault();
          setMasteredStatus('new_word');
          playSound(false);
        } else if (e.key === ';' || e.key === ':') {
          e.preventDefault();
          setShowAnswer((prev) => !prev);
        }
      }
    };

    window.addEventListener('keydown', handleTypingHotkeys);
    return () => window.removeEventListener('keydown', handleTypingHotkeys);
  }, [activeTab, targetText, isEnglishExam]);

  // 處理打字輸入變更與字元比對校對
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const lastCharIndex = val.length - 1;

    // 比對最新輸入的字元
    if (val.length > typedInput.length && lastCharIndex >= 0) {
      const typedChar = val[lastCharIndex];
      const targetChar = targetText[lastCharIndex];

      if (targetChar && typedChar.toLowerCase() !== targetChar.toLowerCase()) {
        // 輸入錯誤
        playSound(true);
        setShakeError(true);
        setTimeout(() => setShakeError(false), 300);
      } else {
        // 輸入正確
        playSound(false);
      }
    }

    setTypedInput(val);
    onUpdateNote(val);
  };

  // 渲染逐字比對標籤與打字機光標 (Character-by-Character Visual Display)
  const renderCharacterComparison = () => {
    const chars = targetText.split('');

    return (
      <div className={`typing-display-stage ${shakeError ? 'shake' : ''}`}>
        {chars.map((char, idx) => {
          const typedChar = typedInput[idx];
          let statusClass = 'pending';

          if (typedChar !== undefined) {
            if (typedChar.toLowerCase() === char.toLowerCase()) {
              statusClass = 'correct';
            } else {
              statusClass = 'error';
            }
          }

          const isCurrentCursor = idx === typedInput.length;

          return (
            <span
              key={idx}
              className={`char-unit ${statusClass} ${isCurrentCursor ? 'active-cursor' : ''}`}
            >
              {typedChar !== undefined ? typedChar : char}
            </span>
          );
        })}

        {/* 若輸入超過長度 */}
        {typedInput.length >= targetText.length && (
          <span className="typing-complete-badge">
            {typedInput.trim().toLowerCase() === targetText.trim().toLowerCase()
              ? '✨ 完全正確！(Press Enter 下一題)'
              : '⚠️ 輸入已完成 (請核對正確性)'}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="typing-master-container">
      {/* 頁籤切換 */}
      <div className="typing-tabs-header">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'typing' ? 'active' : ''}`}
          onClick={() => setActiveTab('typing')}
        >
          ⌨️ 打字闖關與默寫模式 (TypeWords Mode)
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'scratchpad' ? 'active' : ''}`}
          onClick={() => setActiveTab('scratchpad')}
        >
          📝 自由草稿筆記模式
        </button>

        {activeTab === 'typing' && (
          <button
            type="button"
            className={`tab-btn ${showLexicalBreakdown ? 'active-lexical' : ''}`}
            onClick={() => setShowLexicalBreakdown(!showLexicalBreakdown)}
            title="點擊展開/隱藏單字與關鍵詞語法拆解卡"
          >
            🔤 單字拆解卡：{showLexicalBreakdown ? '已開啟 ▲' : '已關閉 ▼'}
          </button>
        )}

        <div className="sound-toggle-box">
          <label className="sound-switch">
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
            />
            <span className="switch-slider"></span>
          </label>
          <span className="sound-label">{soundEnabled ? '🔊 打字音效' : '🔇 靜音'}</span>
        </div>
      </div>

      {activeTab === 'typing' ? (
        <div className="dark-typing-workspace">
          {/* 1. 單字與語法拆解卡 (Lexical Breakdown Card, 選擇性開啟) */}
          {showLexicalBreakdown && (
            <div className="lexical-card-grid">
              <div className="lexical-badge-tag">單字/關鍵詞語法拆解</div>
              <button
                type="button"
                className="close-lexical-btn"
                onClick={() => setShowLexicalBreakdown(false)}
                title="隱藏拆解卡"
              >
                ✕
              </button>
              <div className="lexical-items-row">
                {wordBreakdowns.map((wb, i) => (
                  <div key={i} className="lexical-item">
                    <span className="word-ipa">{wb.ipa}</span>
                    <span className="word-main">{wb.word}</span>
                    <div className="word-meta-bottom">
                      <span className="word-trans">{wb.translation}</span>
                      <span className="word-pos">{wb.pos}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. 中文翻譯與默寫提示句 */}
          <div className="translation-prompt-box">
            <span className="prompt-label">
              {isEnglishExam ? '中文默寫對照提示：' : '題目/標準答案關聯對照：'}
            </span>
            <h3 className="prompt-text">{question.text}</h3>
          </div>

          {/* 3. 打字校對 Stage (即時比對與打字機光標) */}
          <div className="typing-interactive-card">
            {renderCharacterComparison()}

            {/* 隱藏/實體動態輸入框 */}
            <div className="input-focus-overlay">
              <input
                ref={inputRef}
                type="text"
                className="real-typing-input"
                placeholder="在此直接敲擊鍵盤輸入文字/單字作答..."
                value={typedInput}
                onChange={handleInputChange}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (typedInput.trim().toLowerCase() === targetText.trim().toLowerCase()) {
                      onNextQuestion?.();
                    }
                  }
                }}
                autoFocus
              />
            </div>

            {/* 顯示答案浮層 */}
            {showAnswer && (
              <div className="answer-reveal-banner">
                💡 正確完整答案：<strong>{targetText}</strong>
              </div>
            )}
          </div>

          {/* 4. 底部快捷鍵工具列 */}
          <div className="typing-keyboard-footer">
            <button
              type="button"
              className={`kbd-action-btn ${showLexicalBreakdown ? 'active-show' : ''}`}
              onClick={() => setShowLexicalBreakdown(!showLexicalBreakdown)}
              title="點擊展開/隱藏頂部詞語音標與語法拆解卡"
            >
              🔤 {showLexicalBreakdown ? '隱藏語法拆解' : '顯示語法拆解'}
            </button>

            <button
              type="button"
              className="kbd-action-btn"
              onClick={speakTarget}
              title="Ctrl + '"
            >
              <kbd>Ctrl</kbd> + <kbd>'</kbd> 🔊 播放發音
            </button>

            <button
              type="button"
              className={`kbd-action-btn ${masteredStatus === 'mastered' ? 'active-mastered' : ''}`}
              onClick={() => {
                setMasteredStatus('mastered');
                playSound(false);
              }}
              title="Ctrl + M"
            >
              <kbd>Ctrl</kbd> + <kbd>M</kbd> ✨ 掌握標記
            </button>

            <button
              type="button"
              className={`kbd-action-btn ${masteredStatus === 'new_word' ? 'active-new' : ''}`}
              onClick={() => {
                setMasteredStatus('new_word');
                playSound(false);
              }}
              title="Ctrl + N"
            >
              <kbd>Ctrl</kbd> + <kbd>N</kbd> 📌 記為生詞
            </button>

            <button
              type="button"
              className="kbd-action-btn"
              onClick={() => onNextQuestion?.()}
            >
              <kbd>Enter</kbd> 🚀 提交/下一題
            </button>

            <button
              type="button"
              className={`kbd-action-btn ${showAnswer ? 'active-show' : ''}`}
              onClick={() => setShowAnswer(!showAnswer)}
              title="Ctrl + ;"
            >
              <kbd>Ctrl</kbd> + <kbd>;</kbd> {showAnswer ? '🙈 隱藏答案' : '💡 顯示答案'}
            </button>
          </div>
        </div>
      ) : (
        /* 草稿筆記模式 */
        <div className="scratchpad-workspace">
          <div className="input-section-header">
            <label className="input-label">📝 自由計算草稿與題目思考筆記：</label>
            <span className="input-char-count">{userNote.length} 字</span>
          </div>
          <textarea
            className="practice-textarea"
            placeholder="您可以在此用鍵盤自由輸入您的作答推論、計算草稿、法規筆記..."
            value={userNote}
            onChange={(e) => onUpdateNote(e.target.value)}
            rows={5}
          />
        </div>
      )}
    </div>
  );
}
