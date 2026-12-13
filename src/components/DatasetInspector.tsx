import { useMemo, useState } from 'react';
import { RotateCcw, Search, Upload } from 'lucide-react';
import type { DatasetSummary } from '../types/rag.ts';

interface DatasetInspectorProps {
  dataset: DatasetSummary | null;
  loading: boolean;
  error: string | null;
  onResetDefault: () => Promise<void>;
  onOpenUpload: () => void;
}

export function DatasetInspector({
  dataset,
  loading,
  error,
  onResetDefault,
  onOpenUpload,
}: DatasetInspectorProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [resetting, setResetting] = useState(false);

  const categories = useMemo(() => {
    if (!dataset) return ['All'];
    const unique = Array.from(new Set(dataset.chunks.map((c) => c.category)));
    return ['All', ...unique];
  }, [dataset]);

  const filteredChunks = useMemo(() => {
    if (!dataset) return [];
    const q = searchQuery.trim().toLowerCase();
    return dataset.chunks.filter((chunk) => {
      const matchesCat =
        selectedCategory === 'All' || chunk.category === selectedCategory;
      const matchesQuery =
        !q ||
        chunk.text.toLowerCase().includes(q) ||
        chunk.category.toLowerCase().includes(q) ||
        String(chunk.rowIndex).includes(q);
      return matchesCat && matchesQuery;
    });
  }, [dataset, searchQuery, selectedCategory]);

  const handleReset = async () => {
    setResetting(true);
    try {
      await onResetDefault();
      setSelectedCategory('All');
      setSearchQuery('');
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-6 py-8">
        <div className="space-y-4">
          <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
          <div className="h-24 w-full animate-pulse rounded-xl bg-slate-100" />
          <div className="h-72 w-full animate-pulse rounded-xl bg-slate-100" />
        </div>
      </div>
    );
  }

  if (error || !dataset) {
    return (
      <div className="mx-auto max-w-[1440px] px-6 py-12">
        <div className="rounded-xl border border-red-200 bg-red-50 p-6">
          <h2 className="font-display text-base font-semibold text-red-900">
            Could not load dataset
          </h2>
          <p className="mt-1 text-sm text-red-700">
            {error || 'No dataset is currently loaded.'}
          </p>
          <button
            type="button"
            onClick={() => void handleReset()}
            className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
          >
            Retry Default Dataset
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Dataset Preprocessing & Searchable Chunks
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Active file: <span className="font-medium text-slate-900">{dataset.name}</span> ·{' '}
            {dataset.format.toUpperCase()} · Indexed with {dataset.embeddingModel} (
            <span className="font-mono tabular-nums">{dataset.embeddingDimensions}</span> dimensions)
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!dataset.name.toLowerCase().includes('college_faq') && (
            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={resetting}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{resetting ? 'Restoring...' : 'Reset to College FAQ'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-800 whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload CSV / JSON</span>
          </button>
        </div>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Raw Records Read</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {dataset.stats.rawCount}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Empty Rows Removed</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {dataset.stats.removedEmpty}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Duplicates Removed</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {dataset.stats.removedDuplicates}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Indexed Search Chunks</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-indigo-700 tabular-nums">
            {dataset.stats.chunkCount}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === category
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter records by keyword..."
            aria-label="Filter records by keyword"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-700 focus:outline-none"
          />
        </div>
      </div>

      {/* High-Density Records Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="px-4 py-3 whitespace-nowrap">Row</th>
                <th className="px-4 py-3 whitespace-nowrap">Category</th>
                <th className="px-4 py-3">Searchable Document Text</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredChunks.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-sm text-slate-500">
                    No dataset chunks match your filter.
                  </td>
                </tr>
              ) : (
                filteredChunks.map((chunk) => (
                  <tr key={chunk.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 align-top font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      #{chunk.rowIndex}
                    </td>
                    <td className="px-4 py-3 align-top text-xs font-medium text-slate-700 whitespace-nowrap">
                      {chunk.category}
                    </td>
                    <td className="px-4 py-3 align-top text-sm leading-relaxed text-slate-800">
                      {chunk.text}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
