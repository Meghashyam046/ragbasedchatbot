export type DatasetFormat = 'csv' | 'json';

export interface CleaningStats {
  rawCount: number;
  removedEmpty: number;
  removedDuplicates: number;
  cleanCount: number;
  chunkCount: number;
  columns: string[];
}

export interface DocumentChunk {
  id: string;
  rowIndex: number;
  chunkIndex: number;
  category: string;
  title: string;
  text: string;
  fields: Record<string, string>;
}

export interface DatasetSummary {
  datasetId: string;
  name: string;
  format: DatasetFormat;
  loadedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  stats: CleaningStats;
  chunks: DocumentChunk[];
}

export interface RetrievedChunk {
  id: string;
  rowIndex: number;
  category: string;
  title: string;
  text: string;
  similarity: number;
  passedThreshold: boolean;
}

export type RagModelId = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  modelUsed?: RagModelId;
  grounded?: boolean;
  fallbackTriggered?: boolean;
  latencyMs?: number;
  topSimilarity?: number;
  retrievedChunks?: RetrievedChunk[];
  error?: string;
}

export interface RagQueryRequest {
  question: string;
  topK?: number;
  threshold?: number;
  model?: RagModelId;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface RagQueryResponse {
  answer: string;
  modelUsed: RagModelId;
  grounded: boolean;
  fallbackTriggered: boolean;
  latencyMs: number;
  topSimilarity: number;
  retrievedChunks: RetrievedChunk[];
}

export interface DeliverableFile {
  path: string;
  category: 'Dataset' | 'Python Source' | 'Config & Docs';
  description: string;
  content: string;
}

export type TestCaseType =
  | 'Factual'
  | 'Paraphrased'
  | 'Out-of-Dataset'
  | 'Retrieval'
  | 'Grounding';

export interface EvaluationTestCase {
  id: number;
  type: TestCaseType;
  question: string;
  expectedBehavior: string;
  expectFallback: boolean;
  expectedKeywords?: string[];
  expectedCategory?: string;
}

export interface EvaluationResult {
  id: number;
  type: TestCaseType;
  question: string;
  expectedBehavior: string;
  expectFallback: boolean;
  actualAnswer: string;
  fallbackTriggered: boolean;
  topSimilarity: number;
  topSourceTitle: string;
  passed: boolean;
  reason: string;
  latencyMs: number;
}
