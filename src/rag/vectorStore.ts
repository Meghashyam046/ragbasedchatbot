import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  CleaningStats,
  DatasetFormat,
  DatasetSummary,
  DocumentChunk,
  RetrievedChunk,
} from '../types/rag.ts';
import { getGeminiClient } from './geminiClient.ts';
import { preprocessDataset } from './preprocessor.ts';

export const EMBEDDING_MODEL = 'gemini-embedding-2';

interface IndexedChunk extends DocumentChunk {
  embedding: number[];
}

interface ActiveVectorIndex {
  datasetId: string;
  name: string;
  format: DatasetFormat;
  loadedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  stats: CleaningStats;
  chunks: IndexedChunk[];
}

interface DiskCachePayload {
  datasetId: string;
  embeddingModel: string;
  vectors: Record<string, number[]>;
}

const CACHE_DIR = path.resolve(process.cwd(), '.rag-cache');
const DEFAULT_DATASET_PATH = path.resolve(process.cwd(), 'data', 'college_faq.csv');

let activeIndex: ActiveVectorIndex | null = null;
const queryEmbeddingCache = new Map<string, number[]>();

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

function hashContent(name: string, format: string, content: string): string {
  return crypto
    .createHash('sha256')
    .update(`${name}::${format}::${content}`)
    .digest('hex')
    .slice(0, 16);
}

function loadCachedVectors(datasetId: string): Record<string, number[]> | null {
  try {
    const cacheFile = path.join(CACHE_DIR, `${datasetId}.json`);
    if (!fs.existsSync(cacheFile)) return null;
    const raw = fs.readFileSync(cacheFile, 'utf-8');
    const parsed = JSON.parse(raw) as DiskCachePayload;
    if (parsed.datasetId === datasetId && parsed.embeddingModel === EMBEDDING_MODEL) {
      return parsed.vectors;
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedVectors(datasetId: string, vectors: Record<string, number[]>): void {
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    const cacheFile = path.join(CACHE_DIR, `${datasetId}.json`);
    const payload: DiskCachePayload = {
      datasetId,
      embeddingModel: EMBEDDING_MODEL,
      vectors,
    };
    fs.writeFileSync(cacheFile, JSON.stringify(payload), 'utf-8');
  } catch {
    // Non-fatal if cache directory is read-only
  }
}

async function embedBatch(texts: string[]): Promise<number[][]> {
  const ai = getGeminiClient();
  const vectors: number[][] = new Array(texts.length);
  const concurrency = 6;

  for (let i = 0; i < texts.length; i += concurrency) {
    const slice = texts.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      slice.map(async (text) => {
        const result = await ai.models.embedContent({
          model: EMBEDDING_MODEL,
          contents: text,
        });
        const values = result.embeddings?.[0]?.values;
        if (!values || values.length === 0) {
          throw new Error('Embedding API returned an empty vector.');
        }
        return values;
      })
    );

    batchResults.forEach((vec, offset) => {
      vectors[i + offset] = vec;
    });
  }

  return vectors;
}

export async function indexDataset(params: {
  name: string;
  format: DatasetFormat;
  content: string;
}): Promise<DatasetSummary> {
  const { name, format, content } = params;
  const datasetId = hashContent(name, format, content);

  if (activeIndex && activeIndex.datasetId === datasetId) {
    return getActiveDatasetSummary()!;
  }

  const { stats, chunks } = preprocessDataset(content, format);
  const cachedVectors = loadCachedVectors(datasetId);

  let indexedChunks: IndexedChunk[] = [];

  if (cachedVectors && chunks.every((c) => Array.isArray(cachedVectors[c.id]))) {
    indexedChunks = chunks.map((chunk) => ({
      ...chunk,
      embedding: cachedVectors[chunk.id],
    }));
  } else {
    const vectors = await embedBatch(chunks.map((c) => c.text));
    const vectorMap: Record<string, number[]> = {};
    indexedChunks = chunks.map((chunk, idx) => {
      vectorMap[chunk.id] = vectors[idx];
      return {
        ...chunk,
        embedding: vectors[idx],
      };
    });
    saveCachedVectors(datasetId, vectorMap);
  }

  const embeddingDimensions = indexedChunks[0]?.embedding.length ?? 0;

  activeIndex = {
    datasetId,
    name,
    format,
    loadedAt: new Date().toISOString(),
    embeddingModel: EMBEDDING_MODEL,
    embeddingDimensions,
    stats,
    chunks: indexedChunks,
  };

  return getActiveDatasetSummary()!;
}

export async function ensureDefaultDatasetIndexed(): Promise<DatasetSummary> {
  if (activeIndex) {
    return getActiveDatasetSummary()!;
  }
  const content = fs.readFileSync(DEFAULT_DATASET_PATH, 'utf-8');
  return indexDataset({
    name: 'college_faq.csv',
    format: 'csv',
    content,
  });
}

export async function resetToDefaultDataset(): Promise<DatasetSummary> {
  const content = fs.readFileSync(DEFAULT_DATASET_PATH, 'utf-8');
  activeIndex = null;
  return indexDataset({
    name: 'college_faq.csv',
    format: 'csv',
    content,
  });
}

export function getActiveDatasetSummary(): DatasetSummary | null {
  if (!activeIndex) return null;
  return {
    datasetId: activeIndex.datasetId,
    name: activeIndex.name,
    format: activeIndex.format,
    loadedAt: activeIndex.loadedAt,
    embeddingModel: activeIndex.embeddingModel,
    embeddingDimensions: activeIndex.embeddingDimensions,
    stats: activeIndex.stats,
    chunks: activeIndex.chunks.map(({ embedding: _emb, ...rest }) => rest),
  };
}

export async function embedQuery(query: string): Promise<number[]> {
  const normalized = query.trim().toLowerCase();
  const cached = queryEmbeddingCache.get(normalized);
  if (cached) return cached;

  const [vector] = await embedBatch([query.trim()]);
  if (queryEmbeddingCache.size > 200) {
    const firstKey = queryEmbeddingCache.keys().next().value;
    if (firstKey) queryEmbeddingCache.delete(firstKey);
  }
  queryEmbeddingCache.set(normalized, vector);
  return vector;
}

export async function searchVectorStore(params: {
  query: string;
  topK: number;
  threshold: number;
}): Promise<RetrievedChunk[]> {
  await ensureDefaultDatasetIndexed();
  if (!activeIndex) {
    throw new Error('Vector index is not initialized.');
  }

  const queryVector = await embedQuery(params.query);

  const scored = activeIndex.chunks.map((chunk) => {
    const similarity = cosineSimilarity(queryVector, chunk.embedding);
    return {
      id: chunk.id,
      rowIndex: chunk.rowIndex,
      category: chunk.category,
      title: chunk.title,
      text: chunk.text,
      similarity,
      passedThreshold: similarity >= params.threshold,
    };
  });

  scored.sort((a, b) => b.similarity - a.similarity);
  return scored.slice(0, params.topK);
}
