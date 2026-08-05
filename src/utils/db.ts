import { openDB } from 'idb';
import type { DraftQuestion, ExamSetMeta, ParseTemplate, Question } from '../types';

const DB_NAME = 'pdf_exam_db';
const DB_VERSION = 1;

async function getDB() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('import_candidates')) {
        db.createObjectStore('import_candidates', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('exam_sets_meta')) {
        db.createObjectStore('exam_sets_meta', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('exam_questions')) {
        db.createObjectStore('exam_questions', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('templates')) {
        db.createObjectStore('templates', { keyPath: 'id' });
      }
    },
  });
}

export async function persistImportCandidates(candidates: DraftQuestion[]): Promise<void> {
  try {
    const db = await getDB();
    const tx = db.transaction('import_candidates', 'readwrite');
    await tx.store.clear();
    for (const item of candidates) {
      await tx.store.put(item);
    }
    await tx.done;
  } catch (err) {
    console.error('Failed to persist import candidates to IDB:', err);
  }
}

export async function getImportCandidates(): Promise<DraftQuestion[]> {
  try {
    const db = await getDB();
    return await db.getAll('import_candidates');
  } catch (err) {
    console.error('Failed to get import candidates:', err);
    return [];
  }
}

export async function saveExamSet(
  name: string,
  questions: Question[],
  templateId?: string
): Promise<string> {
  const db = await getDB();
  const id = `exam_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const meta: ExamSetMeta = {
    id,
    name,
    questionCount: questions.length,
    importedAt: new Date().toISOString(),
    templateId,
  };

  const tx = db.transaction(['exam_sets_meta', 'exam_questions'], 'readwrite');
  await tx.objectStore('exam_sets_meta').put(meta);
  
  // Store questions associated with this exam set id
  for (const q of questions) {
    await tx.objectStore('exam_questions').put({ ...q, examSetId: id });
  }
  await tx.done;
  return id;
}

export async function getExamSets(): Promise<ExamSetMeta[]> {
  try {
    const db = await getDB();
    return await db.getAll('exam_sets_meta');
  } catch (err) {
    console.error('Failed to get exam sets:', err);
    return [];
  }
}

export async function getExamSetQuestions(examSetId: string): Promise<Question[]> {
  try {
    const db = await getDB();
    const all = await db.getAll('exam_questions');
    return all.filter((q: any) => q.examSetId === examSetId);
  } catch (err) {
    console.error('Failed to get questions for exam set:', err);
    return [];
  }
}

export async function deleteExamSet(id: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['exam_sets_meta', 'exam_questions'], 'readwrite');
  await tx.objectStore('exam_sets_meta').delete(id);
  
  const allQs = await tx.objectStore('exam_questions').getAll();
  for (const q of allQs) {
    if (q.examSetId === id) {
      await tx.objectStore('exam_questions').delete(q.id);
    }
  }
  await tx.done;
}

export async function updateExamSetMeta(id: string, newName: string): Promise<void> {
  const db = await getDB();
  const meta = await db.get('exam_sets_meta', id);
  if (meta) {
    meta.name = newName;
    await db.put('exam_sets_meta', meta);
  }
}

export async function updateExamSetQuestions(
  id: string,
  questions: Question[]
): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['exam_sets_meta', 'exam_questions'], 'readwrite');
  
  const meta = await tx.objectStore('exam_sets_meta').get(id);
  if (meta) {
    meta.questionCount = questions.length;
    await tx.objectStore('exam_sets_meta').put(meta);
  }

  // Remove old questions for this set
  const allQs = await tx.objectStore('exam_questions').getAll();
  for (const q of allQs) {
    if (q.examSetId === id) {
      await tx.objectStore('exam_questions').delete(q.id);
    }
  }

  // Add updated questions
  for (const q of questions) {
    await tx.objectStore('exam_questions').put({ ...q, examSetId: id });
  }

  await tx.done;
}

export async function duplicateExamSet(id: string): Promise<string> {
  const meta = await (await getDB()).get('exam_sets_meta', id);
  const questions = await getExamSetQuestions(id);
  const newName = meta ? `${meta.name} (副本)` : '複製題庫';
  return await saveExamSet(newName, questions);
}

export async function exportExamSetJSON(id: string): Promise<string> {
  const meta = await (await getDB()).get('exam_sets_meta', id);
  const questions = await getExamSetQuestions(id);
  const data = {
    meta,
    questions,
    exportedAt: new Date().toISOString(),
  };
  return JSON.stringify(data, null, 2);
}

export async function importExamSetJSON(jsonStr: string): Promise<string> {
  const parsed = JSON.parse(jsonStr);
  const name = parsed.meta?.name || parsed.name || '匯入題庫';
  const questions: Question[] = Array.isArray(parsed.questions)
    ? parsed.questions
    : Array.isArray(parsed)
    ? parsed
    : [];

  if (questions.length === 0) {
    throw new Error('未找到有效的題目資料');
  }

  return await saveExamSet(name, questions);
}

export async function saveTemplate(template: ParseTemplate): Promise<void> {
  const db = await getDB();
  await db.put('templates', template);
}

export async function getTemplates(): Promise<ParseTemplate[]> {
  try {
    const db = await getDB();
    return await db.getAll('templates');
  } catch (err) {
    console.error('Failed to get templates:', err);
    return [];
  }
}

export async function deleteTemplate(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('templates', id);
}
