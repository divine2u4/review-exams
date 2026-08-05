import type { CandidateSummary, DraftQuestion, TextBlock, QuestionType } from '../types';
import { persistImportCandidates } from '../utils/db';

type Listener = () => void;

function toSummary(q: DraftQuestion): CandidateSummary {
  return {
    id: q.id,
    number: q.number,
    type: q.type,
    topic: q.topic,
    preview: q.text.slice(0, 100),
    lineStart: q.lineStart,
    lineEnd: q.lineEnd,
    hasAnswer: !!(
      q.correctAnswer || (q.correctAnswers && q.correctAnswers.length > 0)
    ),
    reviewed: !!q.reviewed,
  };
}

/** 編輯期資料存於記憶體 Map，避免每次改動複製 1000+ 題陣列；IndexedDB 防抖寫入 */
class EditorSessionStore {
  private blocks: TextBlock[] = [];
  private candidates = new Map<string, DraftQuestion>();
  private order: string[] = [];
  private listeners = new Set<Listener>();
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private version = 0;

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot = (): number => this.version;

  private bump(): void {
    this.version += 1;
    this.listeners.forEach((l) => l());
  }

  private schedulePersist(): void {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      void persistImportCandidates(this.getAllCandidates());
    }, 800);
  }

  init(blocks: TextBlock[], candidates: DraftQuestion[]): void {
    this.blocks = blocks;
    this.candidates.clear();
    this.order = [];
    for (const q of candidates) {
      this.candidates.set(q.id, q);
      this.order.push(q.id);
    }
    this.bump();
  }

  getBlocks(): TextBlock[] {
    return this.blocks;
  }

  setBlocks(blocks: TextBlock[]): void {
    this.blocks = blocks;
    this.bump();
  }

  getBlock(index: number): TextBlock | undefined {
    return this.blocks[index];
  }

  getBlockCount(): number {
    return this.blocks.length;
  }

  getSummaries(): CandidateSummary[] {
    return this.order
      .map((id) => this.candidates.get(id))
      .filter((q): q is DraftQuestion => !!q)
      .map(toSummary);
  }

  getCandidate(id: string): DraftQuestion | undefined {
    return this.candidates.get(id);
  }

  getAllCandidates(): DraftQuestion[] {
    return this.order
      .map((id) => this.candidates.get(id))
      .filter((q): q is DraftQuestion => !!q);
  }

  getCount(): number {
    return this.order.length;
  }

  updateCandidate(id: string, patch: Partial<DraftQuestion>): void {
    const cur = this.candidates.get(id);
    if (!cur) return;
    this.candidates.set(id, { ...cur, ...patch });
    this.bump();
    this.schedulePersist();
  }

  toggleReviewStatus(id: string, reviewed?: boolean): void {
    const cur = this.candidates.get(id);
    if (!cur) return;
    const nextVal = reviewed !== undefined ? reviewed : !cur.reviewed;
    this.candidates.set(id, { ...cur, reviewed: nextVal });
    this.bump();
    this.schedulePersist();
  }

  batchSetReviewed(ids: string[], reviewed: boolean): void {
    let changed = false;
    for (const id of ids) {
      const cur = this.candidates.get(id);
      if (cur && cur.reviewed !== reviewed) {
        this.candidates.set(id, { ...cur, reviewed });
        changed = true;
      }
    }
    if (changed) {
      this.bump();
      this.schedulePersist();
    }
  }

  batchSetTopic(ids: string[], topic: string): void {
    let changed = false;
    for (const id of ids) {
      const cur = this.candidates.get(id);
      if (cur) {
        this.candidates.set(id, { ...cur, topic });
        changed = true;
      }
    }
    if (changed) {
      this.bump();
      this.schedulePersist();
    }
  }

  batchSetType(ids: string[], type: QuestionType): void {
    let changed = false;
    for (const id of ids) {
      const cur = this.candidates.get(id);
      if (cur) {
        this.candidates.set(id, { ...cur, type });
        changed = true;
      }
    }
    if (changed) {
      this.bump();
      this.schedulePersist();
    }
  }

  batchRemoveCandidates(ids: string[]): void {
    const set = new Set(ids);
    let changed = false;
    for (const id of ids) {
      if (this.candidates.has(id)) {
        this.candidates.delete(id);
        changed = true;
      }
    }
    if (changed) {
      this.order = this.order.filter((x) => !set.has(x));
      this.bump();
      this.schedulePersist();
    }
  }

  replaceCandidate(id: string, question: DraftQuestion): void {
    this.candidates.set(id, question);
    this.bump();
    this.schedulePersist();
  }

  addCandidate(question: DraftQuestion): void {
    this.candidates.set(question.id, question);
    this.order.push(question.id);
    this.bump();
    this.schedulePersist();
  }

  removeCandidate(id: string): void {
    this.candidates.delete(id);
    this.order = this.order.filter((x) => x !== id);
    this.bump();
    this.schedulePersist();
  }

  mergeWithNext(id: string): string | null {
    const idx = this.order.indexOf(id);
    if (idx < 0 || idx >= this.order.length - 1) return null;
    const a = this.candidates.get(id)!;
    const b = this.candidates.get(this.order[idx + 1])!;
    const merged: DraftQuestion = {
      ...a,
      text: `${a.text}\n${b.text}`.trim(),
      options: { ...a.options, ...b.options },
      lineEnd: b.lineEnd,
      correctAnswer: b.correctAnswer ?? a.correctAnswer,
    };
    this.candidates.set(id, merged);
    this.candidates.delete(b.id);
    this.order.splice(idx + 1, 1);
    this.bump();
    this.schedulePersist();
    return id;
  }

  mergeWithPrev(id: string): string | null {
    const idx = this.order.indexOf(id);
    if (idx <= 0) return null;
    const prevId = this.order[idx - 1];
    const prevQ = this.candidates.get(prevId)!;
    const curQ = this.candidates.get(id)!;
    const merged: DraftQuestion = {
      ...prevQ,
      text: `${prevQ.text}\n${curQ.text}`.trim(),
      options: { ...prevQ.options, ...curQ.options },
      lineEnd: curQ.lineEnd,
      correctAnswer: curQ.correctAnswer ?? prevQ.correctAnswer,
    };
    this.candidates.set(prevId, merged);
    this.candidates.delete(id);
    this.order.splice(idx, 1);
    this.bump();
    this.schedulePersist();
    return prevId;
  }

  moveUp(id: string): boolean {
    const idx = this.order.indexOf(id);
    if (idx <= 0) return false;
    const temp = this.order[idx - 1];
    this.order[idx - 1] = id;
    this.order[idx] = temp;
    this.bump();
    this.schedulePersist();
    return true;
  }

  moveDown(id: string): boolean {
    const idx = this.order.indexOf(id);
    if (idx < 0 || idx >= this.order.length - 1) return false;
    const temp = this.order[idx + 1];
    this.order[idx + 1] = id;
    this.order[idx] = temp;
    this.bump();
    this.schedulePersist();
    return true;
  }

  duplicateCandidate(id: string): string | null {
    const cur = this.candidates.get(id);
    if (!cur) return null;
    const idx = this.order.indexOf(id);
    const newId = `q_${Date.now()}_dup_${Math.random().toString(36).slice(2, 6)}`;
    const newQ: DraftQuestion = {
      ...cur,
      id: newId,
      number: cur.number + 1,
      text: `${cur.text} (副本)`,
      options: { ...cur.options },
    };
    this.candidates.set(newId, newQ);
    if (idx >= 0) {
      this.order.splice(idx + 1, 0, newId);
    } else {
      this.order.push(newId);
    }
    this.bump();
    this.schedulePersist();
    return newId;
  }

  renumberAll(): void {
    this.order.forEach((id, index) => {
      const cur = this.candidates.get(id);
      if (cur) {
        this.candidates.set(id, { ...cur, number: index + 1 });
      }
    });
    this.bump();
    this.schedulePersist();
  }

  autoExtractOptions(id: string): boolean {
    const cur = this.candidates.get(id);
    if (!cur || !cur.text) return false;

    // 嘗試正規表示式解析題幹中的 (A)... (B)... (C)... (D)... 或 A.... B.... C.... D....
    const optRegex = /(?:\(|（)?([A-F0-9])(?:\)|）|\.|、)\s*([\s\S]*?)(?=(?:\(|（)?[A-F0-9](?:\)|）|\.|、)|$)/gi;
    const extractedOpts: Record<string, string> = { ...cur.options };
    let newStem = cur.text;
    let foundAny = false;

    let match;
    while ((match = optRegex.exec(cur.text)) !== null) {
      let key = match[1].toUpperCase();
      // 數字轉 A-F
      if (key === '1') key = 'A';
      if (key === '2') key = 'B';
      if (key === '3') key = 'C';
      if (key === '4') key = 'D';

      if (['A', 'B', 'C', 'D', 'E', 'F'].includes(key)) {
        extractedOpts[key] = match[2].trim();
        foundAny = true;
      }
    }

    if (foundAny) {
      // 移除被提取出的選項段落
      newStem = cur.text.split(/(?:\(|（)?[A-F1-4](?:\)|）|\.|、)/i)[0].trim();
      this.candidates.set(id, {
        ...cur,
        text: newStem || cur.text,
        options: extractedOpts,
      });
      this.bump();
      this.schedulePersist();
      return true;
    }
    return false;
  }

  clearOptions(id: string): void {
    const cur = this.candidates.get(id);
    if (!cur) return;
    this.candidates.set(id, {
      ...cur,
      options: {},
      correctAnswer: undefined,
      correctAnswers: [],
    });
    this.bump();
    this.schedulePersist();
  }

  splitCandidate(id: string, a: DraftQuestion, b: DraftQuestion): string {
    const idx = this.order.indexOf(id);
    if (idx < 0) return a.id;
    this.candidates.delete(id);
    this.candidates.set(a.id, a);
    this.candidates.set(b.id, b);
    this.order.splice(idx, 1, a.id, b.id);
    this.bump();
    this.schedulePersist();
    return a.id;
  }

  flush(): Promise<void> {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    return persistImportCandidates(this.getAllCandidates());
  }

  reset(): void {
    this.blocks = [];
    this.candidates.clear();
    this.order = [];
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.bump();
  }
}

export const editorSession = new EditorSessionStore();
