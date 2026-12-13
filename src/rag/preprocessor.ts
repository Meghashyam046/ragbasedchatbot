import type { CleaningStats, DatasetFormat, DocumentChunk } from '../types/rag.ts';

export interface PreprocessedDataset {
  stats: CleaningStats;
  chunks: DocumentChunk[];
}

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, escaped quotes (""),
 * embedded commas, and embedded newlines.
 */
export function parseCsvRecords(csvText: string): { headers: string[]; rows: Record<string, string>[] } {
  const cleanText = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleanText) {
    throw new Error('The CSV file is empty.');
  }

  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i += 1) {
    const char = cleanText[i];
    const nextChar = cleanText[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentCell += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentCell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (char === '\r' && nextChar === '\n') {
      currentRow.push(currentCell.trim());
      matrix.push(currentRow);
      currentRow = [];
      currentCell = '';
      i += 1;
    } else if (char === '\n' || char === '\r') {
      currentRow.push(currentCell.trim());
      matrix.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += char;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    matrix.push(currentRow);
  }

  const nonEmptyLines = matrix.filter((row) => row.some((cell) => cell.length > 0));
  if (nonEmptyLines.length < 2) {
    throw new Error('CSV must contain a header row and at least one data row.');
  }

  const rawHeaders = nonEmptyLines[0].map((h, idx) => (h.trim() ? h.trim() : `Column_${idx + 1}`));
  const rows: Record<string, string>[] = [];

  for (let r = 1; r < nonEmptyLines.length; r += 1) {
    const cells = nonEmptyLines[r];
    const record: Record<string, string> = {};
    for (let c = 0; c < rawHeaders.length; c += 1) {
      record[rawHeaders[c]] = (cells[c] ?? '').trim();
    }
    rows.push(record);
  }

  return { headers: rawHeaders, rows };
}

export function parseJsonRecords(jsonText: string): { headers: string[]; rows: Record<string, string>[] } {
  const cleanText = jsonText.replace(/^\uFEFF/, '').trim();
  if (!cleanText) {
    throw new Error('The JSON file is empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleanText);
  } catch {
    throw new Error('Invalid JSON syntax. Please provide valid JSON.');
  }

  let rawArray: unknown[] = [];

  if (Array.isArray(parsed)) {
    rawArray = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const candidateArray = Object.values(obj).find((v) => Array.isArray(v));
    if (Array.isArray(candidateArray)) {
      rawArray = candidateArray;
    } else {
      rawArray = Object.entries(obj).map(([key, value]) => ({
        Question: key,
        Answer: typeof value === 'string' ? value : JSON.stringify(value),
      }));
    }
  }

  if (rawArray.length === 0) {
    throw new Error('JSON dataset contains no records.');
  }

  const headerSet = new Set<string>();
  const normalizedRows: Record<string, string>[] = [];

  for (const item of rawArray) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      normalizedRows.push({ Content: String(item ?? '').trim() });
      headerSet.add('Content');
      continue;
    }
    const record: Record<string, string> = {};
    for (const [key, val] of Object.entries(item as Record<string, unknown>)) {
      const cleanKey = key.trim();
      if (!cleanKey) continue;
      headerSet.add(cleanKey);
      if (val === null || val === undefined) {
        record[cleanKey] = '';
      } else if (typeof val === 'string') {
        record[cleanKey] = val.trim();
      } else if (Array.isArray(val)) {
        record[cleanKey] = val.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(', ');
      } else if (typeof val === 'object') {
        record[cleanKey] = JSON.stringify(val);
      } else {
        record[cleanKey] = String(val).trim();
      }
    }
    normalizedRows.push(record);
  }

  const headers = Array.from(headerSet);
  for (const row of normalizedRows) {
    for (const header of headers) {
      if (!(header in row)) {
        row[header] = '';
      }
    }
  }

  return { headers, rows: normalizedRows };
}

function findColumnKey(headers: string[], candidates: string[]): string | undefined {
  const lowerMap = new Map(headers.map((h) => [h.toLowerCase().trim(), h]));
  for (const candidate of candidates) {
    const match = lowerMap.get(candidate.toLowerCase());
    if (match) return match;
  }
  return headers.find((h) => candidates.some((c) => h.toLowerCase().includes(c.toLowerCase())));
}

function splitIntoChunks(text: string, maxChars = 700, overlapChars = 80): string[] {
  if (text.length <= maxChars) {
    return [text];
  }
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + maxChars, text.length);
    if (end < text.length) {
      const lastPeriod = text.lastIndexOf('. ', end);
      const lastSpace = text.lastIndexOf(' ', end);
      if (lastPeriod > start + maxChars * 0.5) {
        end = lastPeriod + 1;
      } else if (lastSpace > start + maxChars * 0.5) {
        end = lastSpace;
      }
    }
    chunks.push(text.slice(start, end).trim());
    if (end >= text.length) break;
    start = Math.max(0, end - overlapChars);
  }
  return chunks;
}

/**
 * Cleans records (removes empty/missing and duplicate rows) and converts each
 * cleaned record into searchable text documents with preserved source references.
 */
export function preprocessDataset(content: string, format: DatasetFormat): PreprocessedDataset {
  const { headers, rows } =
    format === 'csv' ? parseCsvRecords(content) : parseJsonRecords(content);

  const rawCount = rows.length;
  const questionKey = findColumnKey(headers, ['question', 'prompt', 'query', 'faq', 'title', 'topic']);
  const answerKey = findColumnKey(headers, ['answer', 'response', 'description', 'details', 'content', 'info']);
  const categoryKey = findColumnKey(headers, ['category', 'department', 'section', 'type', 'group']);

  let removedEmpty = 0;
  let removedDuplicates = 0;

  const seenFingerprints = new Set<string>();
  const cleanedRows: Array<{ rowIndex: number; record: Record<string, string> }> = [];

  rows.forEach((record, index) => {
    const values = Object.values(record).map((v) => v.trim());
    const nonEmptyCount = values.filter((v) => v.length > 0).length;

    // If Q&A schema exists, both Question and Answer must be non-empty; otherwise require at least 1 meaningful field
    const isMissingPrimary =
      (questionKey && !record[questionKey]?.trim()) ||
      (answerKey && !record[answerKey]?.trim());

    if (nonEmptyCount === 0 || isMissingPrimary) {
      removedEmpty += 1;
      return;
    }

    const fingerprint = headers
      .map((h) => (record[h] ?? '').toLowerCase().replace(/\s+/g, ' ').trim())
      .join('||');

    if (seenFingerprints.has(fingerprint)) {
      removedDuplicates += 1;
      return;
    }

    seenFingerprints.add(fingerprint);
    cleanedRows.push({ rowIndex: index + 1, record });
  });

  if (cleanedRows.length === 0) {
    throw new Error('No valid non-empty records remained after cleaning the dataset.');
  }

  const chunks: DocumentChunk[] = [];

  for (const { rowIndex, record } of cleanedRows) {
    const category = categoryKey && record[categoryKey] ? record[categoryKey] : 'General';

    let searchableText = '';
    let title = `Record #${rowIndex}`;

    if (questionKey && answerKey) {
      const q = record[questionKey];
      const a = record[answerKey];
      title = q;
      const extraParts = headers
        .filter((h) => h !== questionKey && h !== answerKey && h !== categoryKey && record[h])
        .map((h) => `${h}: ${record[h]}`);
      searchableText = `Question: ${q} Answer: ${a}${
        extraParts.length > 0 ? ` (${extraParts.join('; ')})` : ''
      }`;
    } else {
      const parts = headers
        .filter((h) => record[h])
        .map((h) => `${h}: ${record[h]}`);
      searchableText = parts.join(' | ');
      title = (questionKey && record[questionKey]) || record[headers[0]] || `Record #${rowIndex}`;
    }

    const textParts = splitIntoChunks(searchableText);
    textParts.forEach((part, chunkIndex) => {
      chunks.push({
        id: `row_${rowIndex}_chunk_${chunkIndex + 1}`,
        rowIndex,
        chunkIndex: chunkIndex + 1,
        category,
        title,
        text: part,
        fields: record,
      });
    });
  }

  return {
    stats: {
      rawCount,
      removedEmpty,
      removedDuplicates,
      cleanCount: cleanedRows.length,
      chunkCount: chunks.length,
      columns: headers,
    },
    chunks,
  };
}
