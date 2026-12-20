import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfTextItem {
  text: string;
  /** Left coordinate in PDF points */
  x: number;
  /** Top-down coordinate in PDF points (0 at top of page) */
  y: number;
  width: number;
  height: number;
}

export interface PdfTextLine {
  y: number;
  items: PdfTextItem[];
  text: string;
}

export interface PdfPageData {
  pageNumber: number;
  width: number;
  height: number;
  items: PdfTextItem[];
  lines: PdfTextLine[];
}

/**
 * Cleans invisible / broken PDF characters while preserving meaningful punctuation.
 */
export function cleanPdfText(raw: string): string {
  return raw
    .replace(/\u00A0/g, ' ')
    .replace(/\u200B/g, '')
    .replace(/\u00AD/g, '-')
    .replace(/\uFFFD/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Joins multiline wrapped fragments cleanly (handles trailing hyphens like "Т-" + "Банк").
 */
export function joinWrappedLines(parts: string[]): string {
  let result = '';
  for (const part of parts) {
    const cleaned = cleanPdfText(part);
    if (!cleaned) continue;
    if (!result) {
      result = cleaned;
    } else if (result.endsWith('-') && !result.endsWith(' -')) {
      result = `${result}${cleaned}`;
    } else {
      result = `${result} ${cleaned}`;
    }
  }
  return result.replace(/\s+/g, ' ').trim();
}

export function groupItemsIntoLines(
  items: PdfTextItem[],
  yTolerance = 2.8
): PdfTextLine[] {
  const nonEmpty = items.filter((item) => item.text.trim().length > 0);
  if (nonEmpty.length === 0) return [];

  const sorted = [...nonEmpty].sort((a, b) => {
    if (Math.abs(a.y - b.y) <= yTolerance) {
      return a.x - b.x;
    }
    return a.y - b.y;
  });

  const lines: PdfTextLine[] = [];
  for (const item of sorted) {
    const lastLine = lines[lines.length - 1];
    if (lastLine && Math.abs(lastLine.y - item.y) <= yTolerance) {
      lastLine.items.push(item);
    } else {
      lines.push({
        y: item.y,
        items: [item],
        text: '',
      });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    let lineText = '';
    for (let i = 0; i < line.items.length; i++) {
      const curr = line.items[i];
      const prev = line.items[i - 1];
      const txt = curr.text;
      if (!prev) {
        lineText = txt;
      } else {
        const gap = curr.x - (prev.x + prev.width);
        const needsSpace =
          gap > 1.5 && !lineText.endsWith(' ') && !txt.startsWith(' ');
        lineText += (needsSpace ? ' ' : '') + txt;
      }
    }
    line.text = cleanPdfText(lineText);
  }

  return lines.filter((l) => l.text.length > 0);
}

export async function extractPdfPagesFromBuffer(
  buffer: ArrayBuffer
): Promise<PdfPageData[]> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const pages: PdfPageData[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    const items: PdfTextItem[] = [];
    for (const rawItem of textContent.items) {
      if (!('str' in rawItem) || !rawItem.str) continue;
      const str = rawItem.str.replace(/\u00A0/g, ' ');
      if (!str.trim()) continue;
      const x = rawItem.transform[4];
      const yFromBottom = rawItem.transform[5];
      const y = viewport.height - yFromBottom;
      items.push({
        text: str,
        x,
        y,
        width: rawItem.width ?? 0,
        height: rawItem.height ?? 0,
      });
    }

    pages.push({
      pageNumber: pageNum,
      width: viewport.width,
      height: viewport.height,
      items,
      lines: groupItemsIntoLines(items),
    });
  }

  await loadingTask.destroy();
  return pages;
}

export async function extractPdfPagesFromFile(
  file: File
): Promise<PdfPageData[]> {
  const buffer = await file.arrayBuffer();
  return extractPdfPagesFromBuffer(buffer);
}
