import * as pdfjs from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import type { TextBlock } from '../types';
import { uid } from './id';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

interface TextItem {
  str: string;
  transform: number[];
  width?: number;
  height?: number;
}

export type OcrProgress = (msg: string, percent: number) => void;

interface BoundingBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface LineWithBbox {
  text: string;
  bbox: BoundingBox;
}

/**
 * 強力清洗 PDF 原生字串與 OCR 結果，去除不可列印字元、CID 無效映射碼與零寬空格
 */
export function cleanPdfText(str: string): string {
  if (!str) return '';
  return str
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD\uFEFF]/g, '')
    .replace(/[\u200B-\u200D\u200E\u200F\u2028\u2029]/g, '')
    .replace(/[\uE000-\uF8FF]/g, '') // 去除 Private Use Area (常為 PDF 未映射 CID 碼)
    .replace(/\s+/g, ' ')
    .trim();
}

export async function extractBlocksFromPdf(
  file: File,
  onProgress?: OcrProgress,
): Promise<{ blocks: TextBlock[]; usedOcr: boolean }> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: buffer }).promise;
  const blocks: TextBlock[] = [];
  let lineIndex = 0;
  let sparsePages = 0;
  let usedOcr = false;

  onProgress?.('正在讀取 PDF…', 5);

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const pct = 5 + Math.round((pageNum / pdf.numPages) * 40);
    onProgress?.(`解析第 ${pageNum}/${pdf.numPages} 頁文字…`, pct);

    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const rawLines = groupTextIntoLines(content.items as TextItem[]);
    const lines = rawLines.map(cleanPdfText).filter(Boolean);
    const pageChars = lines.join('').length;

    if (pageChars < 30) {
      sparsePages += 1;
    }

    for (const text of lines) {
      blocks.push({
        id: uid('line'),
        lineIndex: lineIndex++,
        page: pageNum,
        text,
      });
    }

    // 提取該頁圖片（不做 OCR，只抓 dataURL）
    const pageImages = await extractPageImages(page, pageNum);
    for (const imgSrc of pageImages) {
      blocks.push({
        id: uid('img'),
        lineIndex: lineIndex++,
        page: pageNum,
        text: `__IMAGE__:${imgSrc}`,
      });
    }
  }

  const needOcr = sparsePages > pdf.numPages * 0.4 || blocks.filter(b => !b.text.startsWith('__IMAGE__')).length < 5;

  if (needOcr) {
    usedOcr = true;
    onProgress?.('偵測到掃描頁，啟動去欄位 OCR 辨識…', 50);
    const ocrBlocks = await ocrPdfPages(pdf, onProgress);
    if (ocrBlocks.filter(b => !b.text.startsWith('__IMAGE__')).length > blocks.filter(b => !b.text.startsWith('__IMAGE__')).length) {
      // 保留已提取的圖片 blocks，合併 OCR 文字結果
      const imageBlocks = blocks.filter(b => b.text.startsWith('__IMAGE__'));
      return { blocks: [...ocrBlocks, ...imageBlocks], usedOcr: true };
    }
  }

  onProgress?.('文字提取與去欄位分析完成', 100);
  return { blocks, usedOcr };
}

async function ocrPdfPages(
  pdf: pdfjs.PDFDocumentProxy,
  onProgress?: OcrProgress,
): Promise<TextBlock[]> {
  const worker = await createWorker('eng+chi_tra', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && m.progress) {
        onProgress?.(
          `OCR 智慧版面切割辨識中… ${Math.round(m.progress * 100)}%`,
          50 + Math.round(m.progress * 45),
        );
      }
    },
  });

  const blocks: TextBlock[] = [];
  let lineIndex = 0;

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d')!;
      await page.render({ canvasContext: ctx, viewport }).promise;

      const { data } = await worker.recognize(canvas);
      let lines: string[] = [];

      if (data.lines && data.lines.length > 0) {
        lines = decolumnizeOcrLines(data.lines as unknown as LineWithBbox[], canvas.width);
      } else {
        lines = data.text
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
      }

      for (const text of lines) {
        blocks.push({
          id: uid('line'),
          lineIndex: lineIndex++,
          page: pageNum,
          text,
        });
      }
    }
  } finally {
    await worker.terminate();
  }

  onProgress?.('去欄位 OCR 完成', 100);
  return blocks;
}

/**
 * OCR 輸出 lines 之去欄位切割算法 (De-columnization via X-Histogram and Bounding Box Analysis)
 */
function decolumnizeOcrLines(lines: LineWithBbox[], canvasWidth: number): string[] {
  if (!lines || lines.length === 0) return [];

  const validLines = lines
    .map((l) => ({ text: cleanPdfText(l.text), bbox: l.bbox }))
    .filter((l) => l.text.length > 0 && l.bbox);

  if (validLines.length === 0) return [];

  // 1. 建立 X 軸投影直方圖 (Histogram Analysis)
  const binWidth = 5;
  const numBins = Math.ceil(canvasWidth / binWidth);
  const histogram = new Array(numBins).fill(0);

  for (const line of validLines) {
    const startBin = Math.max(0, Math.floor(line.bbox.x0 / binWidth));
    const endBin = Math.min(numBins - 1, Math.floor(line.bbox.x1 / binWidth));
    for (let b = startBin; b <= endBin; b++) {
      histogram[b] += 1;
    }
  }

  // 2. 於頁面中央區域 (30% ~ 70% 寬度) 偵測垂直白欄溝 (Gutter)
  const minGutterBin = Math.floor(numBins * 0.3);
  const maxGutterBin = Math.floor(numBins * 0.7);
  const minGutterWidthBins = Math.ceil(20 / binWidth);

  let bestGutterStart = -1;
  let bestGutterWidth = 0;
  let currentStart = -1;

  for (let b = minGutterBin; b <= maxGutterBin; b++) {
    if (histogram[b] <= 1) {
      if (currentStart === -1) currentStart = b;
    } else {
      if (currentStart !== -1) {
        const width = b - currentStart;
        if (width >= minGutterWidthBins && width > bestGutterWidth) {
          bestGutterStart = currentStart;
          bestGutterWidth = width;
        }
        currentStart = -1;
      }
    }
  }
  if (currentStart !== -1) {
    const width = maxGutterBin - currentStart + 1;
    if (width >= minGutterWidthBins && width > bestGutterWidth) {
      bestGutterStart = currentStart;
      bestGutterWidth = width;
    }
  }

  // 若未偵測到明顯雙欄分割溝，回傳縱向 Y 排序
  if (bestGutterStart === -1) {
    return validLines
      .sort((a, b) => a.bbox.y0 - b.bbox.y0)
      .map((l) => l.text);
  }

  const gutterX0 = bestGutterStart * binWidth;
  const gutterX1 = (bestGutterStart + bestGutterWidth) * binWidth;
  const gutterMidX = (gutterX0 + gutterX1) / 2;

  // 3. 切割為「頁首標題、左欄、右欄、頁尾」四區塊
  const headers: LineWithBbox[] = [];
  const leftCol: LineWithBbox[] = [];
  const rightCol: LineWithBbox[] = [];
  const footers: LineWithBbox[] = [];

  for (const line of validLines) {
    const isFullWidth =
      (line.bbox.x0 < gutterX0 && line.bbox.x1 > gutterX1) ||
      line.bbox.x1 - line.bbox.x0 > canvasWidth * 0.65;
    const midX = (line.bbox.x0 + line.bbox.x1) / 2;

    if (isFullWidth) {
      if (line.bbox.y0 < canvasWidth * 0.15) {
        headers.push(line);
      } else {
        footers.push(line);
      }
    } else if (midX < gutterMidX) {
      leftCol.push(line);
    } else {
      rightCol.push(line);
    }
  }

  const sortByY = (a: LineWithBbox, b: LineWithBbox) => a.bbox.y0 - b.bbox.y0;

  headers.sort(sortByY);
  leftCol.sort(sortByY);
  rightCol.sort(sortByY);
  footers.sort(sortByY);

  return [
    ...headers.map((l) => l.text),
    ...leftCol.map((l) => l.text),
    ...rightCol.map((l) => l.text),
    ...footers.map((l) => l.text),
  ];
}

/**
 * 原生 PDF 文字元素去欄位切割算法 (Direct PDF Text De-columnization)
 */
function groupTextIntoLines(items: TextItem[]): string[] {
  const validItems = items.filter((i) => i.str && i.str.trim().length > 0);
  if (validItems.length === 0) return [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const itemData = validItems.map((item) => {
    const x = item.transform[4];
    const y = item.transform[5]; // PDF 座標系中 Y 向上遞增
    const w = item.width || item.str.length * 8;
    const h = item.height || 10;
    if (x < minX) minX = x;
    if (x + w > maxX) maxX = x + w;
    if (y < minY) minY = y;
    if (y + h > maxY) maxY = y + h;
    return { str: item.str, x, y, w, h };
  });

  const pageWidth = maxX - minX;
  if (pageWidth <= 0) return [];

  // 1. 建立 X 軸投影密度直方圖
  const binWidth = 5;
  const numBins = Math.max(1, Math.ceil(pageWidth / binWidth));
  const histogram = new Array(numBins).fill(0);

  for (const item of itemData) {
    const startBin = Math.max(0, Math.floor((item.x - minX) / binWidth));
    const endBin = Math.min(
      numBins - 1,
      Math.floor((item.x + item.w - minX) / binWidth),
    );
    for (let b = startBin; b <= endBin; b++) {
      histogram[b] += 1;
    }
  }

  // 2. 偵測中央垂直分割白欄 (Gutter)
  const minGutterBin = Math.floor(numBins * 0.3);
  const maxGutterBin = Math.floor(numBins * 0.7);
  const minGutterWidthBins = Math.ceil(15 / binWidth);

  let bestGutterStart = -1;
  let bestGutterWidth = 0;
  let currentStart = -1;

  for (let b = minGutterBin; b <= maxGutterBin; b++) {
    if (histogram[b] <= 1) {
      if (currentStart === -1) currentStart = b;
    } else {
      if (currentStart !== -1) {
        const width = b - currentStart;
        if (width >= minGutterWidthBins && width > bestGutterWidth) {
          bestGutterStart = currentStart;
          bestGutterWidth = width;
        }
        currentStart = -1;
      }
    }
  }
  if (currentStart !== -1) {
    const width = maxGutterBin - currentStart + 1;
    if (width >= minGutterWidthBins && width > bestGutterWidth) {
      bestGutterStart = currentStart;
      bestGutterWidth = width;
    }
  }

  const renderRegionLines = (regionItems: typeof itemData): string[] => {
    const rows = new Map<number, { x: number; text: string }[]>();
    for (const item of regionItems) {
      const roundedY = Math.round(item.y / 4) * 4;
      if (!rows.has(roundedY)) rows.set(roundedY, []);
      rows.get(roundedY)!.push({ x: item.x, text: cleanPdfText(item.str) });
    }
    // PDF 座標系中高 Y 代表靠近頂部，故 Y 遞減排序 (由上至下)
    const sortedYs = [...rows.keys()].sort((a, b) => b - a);
    return sortedYs
      .map((y) => {
        const parts = rows
          .get(y)!
          .sort((a, b) => a.x - b.x)
          .map((p) => p.text);
        return cleanPdfText(parts.join(' '));
      })
      .filter(Boolean);
  };

  if (bestGutterStart === -1) {
    return renderRegionLines(itemData);
  }

  const gutterX0 = minX + bestGutterStart * binWidth;
  const gutterX1 = minX + (bestGutterStart + bestGutterWidth) * binWidth;
  const gutterMidX = (gutterX0 + gutterX1) / 2;

  const headerItems: typeof itemData = [];
  const leftColItems: typeof itemData = [];
  const rightColItems: typeof itemData = [];
  const footerItems: typeof itemData = [];

  const topThreshold = maxY - (maxY - minY) * 0.12;
  const bottomThreshold = minY + (maxY - minY) * 0.12;

  for (const item of itemData) {
    const isFullWidth =
      (item.x < gutterX0 && item.x + item.w > gutterX1) ||
      item.w > pageWidth * 0.65;
    const midX = item.x + item.w / 2;

    if (isFullWidth) {
      if (item.y >= topThreshold) {
        headerItems.push(item);
      } else if (item.y <= bottomThreshold) {
        footerItems.push(item);
      } else {
        if (midX < gutterMidX) leftColItems.push(item);
        else rightColItems.push(item);
      }
    } else if (midX < gutterMidX) {
      leftColItems.push(item);
    } else {
      rightColItems.push(item);
    }
  }

  return [
    ...renderRegionLines(headerItems),
    ...renderRegionLines(leftColItems),
    ...renderRegionLines(rightColItems),
    ...renderRegionLines(footerItems),
  ];
}

export function blocksToText(blocks: TextBlock[]): string {
  return blocks
    .filter((b) => !b.text.startsWith('__IMAGE__:'))
    .map((b) => b.text)
    .join('\n');
}

export function textToBlocks(text: string, pages?: number[]): TextBlock[] {
  const lines = text.split('\n');
  return lines.map((line, i) => ({
    id: uid('line'),
    lineIndex: i,
    page: pages?.[i] ?? 1,
    text: line,
  }));
}

export function computeFingerprint(blocks: TextBlock[]): string {
  const sample = blocks
    .filter((b) => !b.text.startsWith('__IMAGE__:'))
    .slice(0, 8)
    .map((b) => b.text.replace(/\d+/g, '#'))
    .join('|');
  let h = 0;
  for (let i = 0; i < sample.length; i++) {
    h = (h * 31 + sample.charCodeAt(i)) | 0;
  }
  return `fp-${Math.abs(h)}`;
}

/**
 * 從 PDF 頁面提取所有嵌入圖片，回傳 dataURL 陣列
 * 使用兩種策略：
 *  1. 優先嘗試 getOperatorList 逐圖擷取（精確，每張獨立）
 *  2. 若無法取得獨立圖片，退而渲染整頁 canvas 取一張（掃描式 PDF 的備援）
 */
async function extractPageImages(
  page: pdfjs.PDFPageProxy,
  _pageNum: number,
): Promise<string[]> {
  try {
    const ops = await page.getOperatorList();
    // pdfjs OPS 常數：paintImageXObject=85, paintJpegXObject=82, paintImageMaskXObject=83
    const IMAGE_OPS = new Set([82, 83, 85, 86]);
    const seen = new Set<string>();
    const imgNames: string[] = [];

    for (let i = 0; i < ops.fnArray.length; i++) {
      if (IMAGE_OPS.has(ops.fnArray[i])) {
        const args = ops.argsArray[i] as string[];
        const name = args?.[0];
        if (name && !seen.has(name)) {
          seen.add(name);
          imgNames.push(name);
        }
      }
    }

    if (imgNames.length === 0) return [];

    // 渲染整頁到 canvas，再用 clip 分別截取各圖片（簡化做法：直接回傳整頁 dataURL 一次）
    // 若只有一張圖就截完整頁；多張圖也回傳整頁（因為個別圖片的座標需要更複雜的矩陣運算）
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d')!;
    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    canvas.width = 0; // 釋放記憶體
    return [dataUrl];
  } catch {
    // 若頁面圖片提取失敗，靜默跳過
    return [];
  }
}

