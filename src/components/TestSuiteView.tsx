import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Play, XCircle } from 'lucide-react';
import type {
  DatasetSummary,
  EvaluationResult,
  EvaluationTestCase,
  RagModelId,
  TestCaseType,
} from '../types/rag.ts';

interface TestSuiteViewProps {
  dataset: DatasetSummary | null;
  topK: number;
  threshold: number;
  model: RagModelId;
  onDatasetReset: (summary: DatasetSummary) => void;
}

const TEST_TYPES: TestCaseType[] = [
  'Factual',
  'Paraphrased',
  'Out-of-Dataset',
  'Grounding',
  'Retrieval',
];

export function TestSuiteView({
  dataset,
  topK,
  threshold,
  model,
  onDatasetReset,
}: TestSuiteViewProps) {
  const [cases, setCases] = useState<EvaluationTestCase[]>([]);
  const [results, setResults] = useState<Record<number, EvaluationResult>>({});
  const [runningIds, setRunningIds] = useState<Record<number, boolean>>({});
  const [isRunningAll, setIsRunningAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/rag/test-cases')
      .then((res) => res.json())
      .then((data: { cases?: EvaluationTestCase[] }) => {
        if (data.cases) setCases(data.cases);
      })
      .catch(() => {
        setError('Unable to load evaluation test cases.');
      });
  }, []);

  const ensureCollegeDatasetActive = async () => {
    if (dataset && !dataset.name.toLowerCase().includes('college_faq')) {
      const res = await fetch('/api/dataset/reset', { method: 'POST' });
      if (res.ok) {
        const summary = (await res.json()) as DatasetSummary;
        onDatasetReset(summary);
      }
    }
  };

  const runSingleCase = async (caseId: number) => {
    setRunningIds((prev) => ({ ...prev, [caseId]: true }));
    setError(null);

    try {
      await ensureCollegeDatasetActive();
      const response = await fetch('/api/rag/evaluate-case', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseId, topK, threshold, model }),
      });

      const payload = (await response.json()) as EvaluationResult & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || 'Evaluation request failed.');
      }

      setResults((prev) => ({ ...prev, [caseId]: payload }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate test case.');
    } finally {
      setRunningIds((prev) => ({ ...prev, [caseId]: false }));
    }
  };

  const runAllCases = async () => {
    if (isRunningAll || cases.length === 0) return;
    setIsRunningAll(true);
    setError(null);

    try {
      await ensureCollegeDatasetActive();
      for (const tc of cases) {
        await runSingleCase(tc.id);
      }
    } finally {
      setIsRunningAll(false);
    }
  };

  const completedList = cases
    .map((tc) => results[tc.id])
    .filter((r): r is EvaluationResult => Boolean(r));
  const passedCount = completedList.filter((r) => r.passed).length;

  const avgSimilarity =
    completedList.length > 0
      ? completedList.reduce((sum, r) => sum + r.topSimilarity, 0) / completedList.length
      : 0;

  const handleExportMarkdown = () => {
    const lines = [
      '# RAG Dataset Chatbot — Evaluation Test Report',
      '',
      `Dataset: college_faq.csv · Model: ${model} · Top-K: ${topK} · Similarity Threshold: ${threshold.toFixed(2)}`,
      `Completed: ${completedList.length}/${cases.length} · Passed: ${passedCount}/${completedList.length}`,
      '',
      '| # | Type | User Question | Expected Behavior | Actual Response | Top Score | Status |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...cases.map((tc) => {
        const res = results[tc.id];
        const actual = res ? res.actualAnswer.replace(/\|/g, '\\|').replace(/\n/g, ' ') : 'Not run';
        const score = res ? res.topSimilarity.toFixed(3) : '-';
        const status = res ? (res.passed ? 'Pass' : 'Fail') : 'Pending';
        return `| ${tc.id} | ${tc.type} | ${tc.question} | ${tc.expectedBehavior} | ${actual} | ${score} | ${status} |`;
      }),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'test_report.md';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            10-Case Evaluation & Grounding Test Suite
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verifies factual accuracy, paraphrased retrieval, out-of-dataset refusal, and hallucination resistance against <span className="font-mono text-xs">college_faq.csv</span>.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={completedList.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export Markdown</span>
          </button>

          <button
            type="button"
            onClick={() => void runAllCases()}
            disabled={isRunningAll || cases.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>{isRunningAll ? 'Running Suite...' : 'Run Test Suite'}</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Executed Cases</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {completedList.length} / {cases.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Passed Grounding</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {passedCount}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Mean Top Similarity</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {completedList.length > 0 ? avgSimilarity.toFixed(3) : '—'}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Active Config</div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
            {model} · K={topK} · {threshold.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {TEST_TYPES.map((t) => {
          const typeCases = cases.filter((c) => c.type === t);
          const typeResults = typeCases
            .map((c) => results[c.id])
            .filter((r): r is EvaluationResult => Boolean(r));
          const typePass = typeResults.filter((r) => r.passed).length;
          return (
            <div key={t} className="rounded-lg border border-slate-200 bg-white p-3.5">
              <div className="text-xs font-medium text-slate-500">{t}</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {typeResults.length > 0
                  ? `${typePass}/${typeResults.length} Passed`
                  : `${typeCases.length} Pending`}
              </div>
            </div>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* 10-Case Evaluation Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="px-4 py-3 whitespace-nowrap">#</th>
                <th className="px-4 py-3 whitespace-nowrap">Type</th>
                <th className="px-4 py-3">User Question & Expected Behavior</th>
                <th className="px-4 py-3">Actual Chatbot Response</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Top Score</th>
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cases.map((tc) => {
                const res = results[tc.id];
                const isRowRunning = Boolean(runningIds[tc.id]);

                return (
                  <tr key={tc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top font-mono text-xs text-slate-500 tabular-nums">
                      {tc.id}
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs font-medium text-slate-700 whitespace-nowrap">
                      {tc.type}
                    </td>
                    <td className="max-w-xs px-4 py-3.5 align-top">
                      <div className="font-medium text-slate-900">{tc.question}</div>
                      <div className="mt-1 text-xs text-slate-500">{tc.expectedBehavior}</div>
                    </td>
                    <td className="max-w-md px-4 py-3.5 align-top">
                      {isRowRunning ? (
                        <span className="text-xs text-slate-500">Evaluating...</span>
                      ) : res ? (
                        <div>
                          <p className="text-xs leading-relaxed text-slate-800">
                            {res.actualAnswer}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Source: {res.topSourceTitle}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Not evaluated yet</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {res ? res.topSimilarity.toFixed(3) : '—'}
                    </td>
                    <td className="px-4 py-3.5 align-top whitespace-nowrap">
                      {res ? (
                        res.passed ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>Pass</span>
                          </span>
                        ) : (
                          <span
                            title={res.reason}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700"
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            <span>Fail</span>
                          </span>
                        )
                      ) : (
                        <span className="text-xs text-slate-400">Pending</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void runSingleCase(tc.id)}
                        disabled={isRowRunning || isRunningAll}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40"
                      >
                        Run
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
