import type { DraftQuestion, OptionKey, QuestionType, TextBlock } from '../types';
import { uid } from './id';

export function buildDraftFromRange(
  blocks: TextBlock[],
  startIdx: number,
  endIdx: number
): DraftQuestion {
  const rangeBlocks = blocks.slice(
    Math.max(0, startIdx),
    Math.min(blocks.length, endIdx + 1)
  );

  let num = 1;
  if (rangeBlocks.length > 0) {
    const firstLine = rangeBlocks[0].text.trim();
    const matchNum = firstLine.match(/^(?:(?:第\s*)?(\d+)[\s\.\、\:\)\】\〕]*|[\(（【〔](\d+)[\)）】〕])/);
    if (matchNum) {
      num = parseInt(matchNum[1] || matchNum[2], 10) || 1;
    }
  }

  let stemLines: string[] = [];
  const options: Partial<Record<OptionKey, string>> = {};
  let currentOptKey: OptionKey | null = null;
  let page = rangeBlocks[0]?.page || 1;

  for (const block of rangeBlocks) {
    const text = block.text.trim();
    if (!text) continue;

    // Test if line starts with an option
    const optStartMatch = text.match(/^(?:[\(（]?([A-F])[）\.\、\:\s]|([A-F])[\.\、\:\s])\s*(.*)$/i);

    if (optStartMatch) {
      const optKey = (optStartMatch[1] || optStartMatch[2]).toUpperCase() as OptionKey;
      currentOptKey = optKey;
      options[optKey] = optStartMatch[3] || '';
      
      // Look for additional inline options on the same line (e.g. "A. xxx B. yyy")
      const rest = optStartMatch[3] || '';
      const parts = rest.split(/(?=[\(（]?[A-F][）\.\、\:\s])/i);
      if (parts.length > 1) {
        options[optKey] = parts[0].trim();
        for (let i = 1; i < parts.length; i++) {
          const subMatch = parts[i].trim().match(/^(?:[\(（]?([A-F])[）\.\、\:\s]|([A-F])[\.\、\:\s])\s*(.*)$/i);
          if (subMatch) {
            const subKey = (subMatch[1] || subMatch[2]).toUpperCase() as OptionKey;
            options[subKey] = subMatch[3] || '';
            currentOptKey = subKey;
          }
        }
      }
    } else if (currentOptKey && options[currentOptKey] !== undefined) {
      // Continuation of current option
      options[currentOptKey] += ' ' + text;
    } else {
      // Stem line
      stemLines.push(text);
    }
  }

  const stemText = stemLines.join('\n').trim();

  // Detect answer pattern if mentioned in stem or end of question (e.g. Ans: A or 【答】A)
  let correctAnswer: OptionKey | undefined;
  const ansMatch = (stemText + ' ' + Object.values(options).join(' ')).match(/(?:答[案\:\s]*|Ans[wer\:\s]*|【答】\s*)([A-F])/i);
  if (ansMatch) {
    correctAnswer = ansMatch[1].toUpperCase() as OptionKey;
  }

  const hasOpts = Object.keys(options).length > 0;
  const qType: QuestionType = hasOpts ? 'single_choice' : 'fill_blank';

  return {
    id: uid('q'),
    number: num,
    type: qType,
    text: stemText || '（請輸入題幹文字）',
    options,
    correctAnswer,
    lineStart: startIdx,
    lineEnd: endIdx,
    page,
    reviewed: false,
  };
}

export function autoDetectCandidates(blocks: TextBlock[]): DraftQuestion[] {
  if (!blocks || blocks.length === 0) return [];

  const candidates: DraftQuestion[] = [];
  const qStartIndices: number[] = [];

  // Identify lines that look like the start of a new question
  for (let i = 0; i < blocks.length; i++) {
    const text = blocks[i].text.trim();
    // Match line starting with number: 1. 2、 (1) 【1】 第1題
    if (/^(?:(?:第\s*)?\d+[\s\.\、\:\)\】\〕]+|[\(（【〔]\d+[\)）】〕])/.test(text)) {
      qStartIndices.push(i);
    }
  }

  if (qStartIndices.length === 0) {
    // Fallback: group every 5 lines into a candidate
    for (let i = 0; i < blocks.length; i += 5) {
      const end = Math.min(blocks.length - 1, i + 4);
      candidates.push(buildDraftFromRange(blocks, i, end));
    }
    return candidates;
  }

  for (let k = 0; k < qStartIndices.length; k++) {
    const start = qStartIndices[k];
    const end = k < qStartIndices.length - 1 ? qStartIndices[k + 1] - 1 : blocks.length - 1;
    const draft = buildDraftFromRange(blocks, start, end);
    draft.number = k + 1;
    candidates.push(draft);
  }

  return candidates;
}
