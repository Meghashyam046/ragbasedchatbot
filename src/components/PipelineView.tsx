import type { DatasetSummary } from '../types/rag.ts';

interface PipelineViewProps {
  dataset: DatasetSummary | null;
  topK: number;
  threshold: number;
}

export function PipelineView({ dataset, topK, threshold }: PipelineViewProps) {
  const stages = [
    {
      step: '01. Dataset Ingestion & Cleaning',
      detail:
        'Reads UTF-8 CSV or JSON files, strips blank or incomplete records, and deduplicates identical rows before indexing.',
      metric: dataset
        ? `${dataset.stats.rawCount} raw rows cleaned to ${dataset.stats.cleanCount} unique records`
        : 'Waiting for dataset',
    },
    {
      step: '02. Searchable Document Conversion',
      detail:
        'Combines structured columns into natural text units ("Question: ... Answer: ...") while preserving source row numbers and categories.',
      metric: dataset
        ? `${dataset.stats.chunkCount} searchable chunks ready`
        : 'Waiting for dataset',
    },
    {
      step: '03. Vector Embeddings & Caching',
      detail:
        'Generates dense numerical vectors once per dataset using gemini-embedding-2 and caches vectors in memory and on disk for fast reuse.',
      metric: dataset
        ? `${dataset.embeddingModel} · ${dataset.embeddingDimensions} dimensions`
        : 'gemini-embedding-2',
    },
    {
      step: '04. Top-K Cosine Similarity Retrieval',
      detail:
        'Embeds each user question with the same model, scores every document vector via cosine similarity, and filters out weak matches below the threshold.',
      metric: `Top-K = ${topK} · Threshold = ${threshold.toFixed(2)}`,
    },
    {
      step: '05. Grounded Answer & Refusal Gate',
      detail:
        'Supplies only accepted context records to gemini-4-hydrogen with strict instructions to avoid outside knowledge and refuse unsupported queries.',
      metric: 'Fallback: "I could not find this information in the provided dataset."',
    },
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          RAG Pipeline Architecture
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          End-to-end retrieval-augmented generation pipeline converting raw tabular or JSON records into strictly grounded answers.
        </p>
      </div>

      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {stages.map((stage) => (
          <div
            key={stage.step}
            className="grid grid-cols-1 gap-4 p-6 md:grid-cols-[280px_1fr_280px] md:items-center"
          >
            <h2 className="font-display text-base font-semibold text-slate-900">
              {stage.step}
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">{stage.detail}</p>
            <div className="font-mono text-xs text-slate-700 md:text-right tabular-nums">
              {stage.metric}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
