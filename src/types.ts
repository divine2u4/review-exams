export type OptionKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'unknown';

export type WizardStep = 'upload' | 'ocr' | 'editor';

export interface TextBlock {
  id: string;
  lineIndex: number;
  page: number;
  text: string;
}

export interface ParseTemplate {
  id: string;
  name: string;
  createdAt: string;
  questionStartPattern: string;
  optionPattern: string;
  answerPattern: string;
  topicPattern?: string;
  defaultQuestionType: QuestionType;
  sourceFingerprint: string;
}

export interface BatchParseFilter {
  numberMin?: number;
  numberMax?: number;
  numberList?: string;
  pageMin?: number;
  pageMax?: number;
  topicsInclude?: string;
  typesInclude?: QuestionType[];
  stemInclude?: string;
  stemExclude?: string;
  minOptions?: number;
  onlyWithAnswer?: boolean;
  excludeEmptyStem?: boolean;
}

export const DEFAULT_BATCH_FILTER: BatchParseFilter = {
  excludeEmptyStem: true,
  typesInclude: [],
};

export interface DraftQuestion {
  id: string;
  number: number;
  type: QuestionType;
  topic?: string;
  text: string;
  options: Partial<Record<OptionKey, string>>;
  correctAnswer?: OptionKey;
  correctAnswers?: OptionKey[];
  lineStart: number;
  lineEnd: number;
  /** 試題解析 / 解題說明 */
  explanation?: string;
  /** 題目配分 / 分值 (例如 2.5分 / 5分) */
  marks?: number;
  /** 該題目所在頁面包含的圖片 dataURL 列表（按出現順序排列） */
  images?: string[];
  /** 該題目對應的頁碼（用於圖片提取） */
  page?: number;
  /** 試務人員審核狀態 */
  reviewed?: boolean;
}

/** 列表用輕量摘要，不載入完整選項到 DOM */
export interface CandidateSummary {
  id: string;
  number: number;
  type: QuestionType;
  topic?: string;
  preview: string;
  lineStart: number;
  lineEnd: number;
  hasAnswer: boolean;
  reviewed?: boolean;
}

export interface Question extends DraftQuestion {
  communityVote?: string;
  // images 與 page 已由 DraftQuestion 繼承
}

/** 題庫元資料（不含全部題目） */
export interface ExamSetMeta {
  id: string;
  name: string;
  questionCount: number;
  importedAt: string;
  templateId?: string;
}

/** @deprecated 僅供遷移；新資料用 ExamSetMeta + IndexedDB */
export interface ExamSet {
  name: string;
  importedAt: string;
  templateId?: string;
  questions: Question[];
}

export interface LlmSettings {
  enabled: boolean;
  apiKey: string;
  baseUrl: string;
  model: string;
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: '單選題',
  multiple_choice: '多選題',
  true_false: '判斷題',
  fill_blank: '填空題',
  unknown: '未分類',
};

export const LARGE_DATASET_THRESHOLD = 200;
