import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Database,
  RotateCcw,
  Send,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';
import type { ChatTurn, DatasetSummary, RagModelId, RagQueryResponse } from '../types/rag.ts';

interface ChatWorkspaceProps {
  dataset: DatasetSummary | null;
  datasetLoading: boolean;
  datasetError: string | null;
  topK: number;
  threshold: number;
  model: RagModelId;
  onChangeTopK: (value: number) => void;
  onChangeThreshold: (value: number) => void;
  onChangeModel: (model: RagModelId) => void;
  onOpenDatasetTab: () => void;
}

const COLLEGE_SAMPLE_QUESTIONS = {
  supported: [
    'What is the admission eligibility for Computer Science?',
    'Which academic programs can students study?',
    'Does the institution help students find jobs?',
    'What are the tuition fees for MBA and MCA programs?',
  ],
  unsupported: [
    'What is the hostel fee for international students?',
    'Does the college offer international student scholarships?',
    'What is the weather near the college today?',
  ],
};

export function ChatWorkspace({
  dataset,
  datasetLoading,
  datasetError,
  topK,
  threshold,
  model,
  onChangeTopK,
  onChangeThreshold,
  onChangeModel,
  onOpenDatasetTab,
}: ChatWorkspaceProps) {
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [isQuerying, setIsQuerying] = useState(false);
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isQuerying]);

  const toggleSources = (turnId: string) => {
    setExpandedSources((prev) => ({ ...prev, [turnId]: !prev[turnId] }));
  };

  const submitQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isQuerying) return;

    const userTurn: ChatTurn = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const historyPayload = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userTurn]);
    setInput('');
    setIsQuerying(true);

    try {
      const response = await fetch('/api/rag/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          topK,
          threshold,
          model,
          history: historyPayload,
        }),
      });

      const payload = (await response.json()) as RagQueryResponse & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to generate grounded response.');
      }

      const assistantTurnId = `assistant_${Date.now()}`;
      const assistantTurn: ChatTurn = {
        id: assistantTurnId,
        role: 'assistant',
        content: payload.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        modelUsed: payload.modelUsed,
        grounded: payload.grounded,
        fallbackTriggered: payload.fallbackTriggered,
        latencyMs: payload.latencyMs,
        topSimilarity: payload.topSimilarity,
        retrievedChunks: payload.retrievedChunks,
      };

      setMessages((prev) => [...prev, assistantTurn]);
      if (payload.retrievedChunks.length > 0) {
        setExpandedSources((prev) => ({ ...prev, [assistantTurnId]: true }));
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Unable to reach RAG query endpoint.';
      const errorTurn: ChatTurn = {
        id: `error_${Date.now()}`,
        role: 'assistant',
        content: 'Request failed before an answer could be generated.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        error: errorMessage,
      };
      setMessages((prev) => [...prev, errorTurn]);
    } finally {
      setIsQuerying(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitQuestion(input);
  };

  const isDefaultCollegeDataset =
    dataset?.name.toLowerCase().includes('college_faq') ?? true;

  const dynamicSampleQuestions = dataset && !isDefaultCollegeDataset
    ? dataset.chunks.slice(0, 3).map((c) => c.title)
    : COLLEGE_SAMPLE_QUESTIONS.supported;

  return (
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 lg:grid-cols-[300px_1fr] min-h-[calc(100vh-4rem)]">
      {/* Left Configuration & Prompt Rail */}
      <aside className="border-b border-slate-200 bg-white p-6 lg:border-r lg:border-b-0">
        <div className="space-y-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Active Knowledge Base
              </h2>
              <button
                type="button"
                onClick={onOpenDatasetTab}
                className="text-xs font-medium text-indigo-700 hover:text-indigo-800 whitespace-nowrap shrink-0"
              >
                Inspect
              </button>
            </div>

            {datasetLoading ? (
              <div className="mt-3 space-y-2">
                <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
              </div>
            ) : datasetError ? (
              <p className="mt-2 text-xs text-red-700">{datasetError}</p>
            ) : dataset ? (
              <div className="mt-3 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                  <Database className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <span className="truncate">{dataset.name}</span>
                </div>
                <p className="mt-1.5 font-mono text-xs text-slate-500 tabular-nums">
                  {dataset.stats.cleanCount} records · {dataset.stats.chunkCount} chunks ·{' '}
                  {dataset.embeddingDimensions}d
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {dataset.embeddingModel}
                </p>
              </div>
            ) : null}
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Retrieval Controls
            </h2>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="topk-select" className="font-medium text-slate-700">
                  Top-K Records
                </label>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {topK}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-1 rounded-lg bg-slate-100 p-1">
                {[1, 2, 3, 4, 5].map((k) => (
                  <button
                    key={k}
                    id={k === topK ? 'topk-select' : undefined}
                    type="button"
                    onClick={() => onChangeTopK(k)}
                    className={`rounded-md py-1.5 font-mono text-xs font-medium transition-colors tabular-nums ${
                      topK === k
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Answer Model</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => onChangeModel('gemini-4-hydrogen')}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    model === 'gemini-4-hydrogen'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  4 Hydrogen
                </button>
                <button
                  type="button"
                  onClick={() => onChangeModel('gemini-3.5-flash-lite')}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    model === 'gemini-3.5-flash-lite'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  3.5 Flash Lite
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="threshold-slider" className="font-medium text-slate-700">
                  Similarity Threshold
                </label>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {threshold.toFixed(2)}
                </span>
              </div>
              <input
                id="threshold-slider"
                type="range"
                min={0.45}
                max={0.88}
                step={0.01}
                value={threshold}
                onChange={(e) => onChangeThreshold(Number(e.target.value))}
                className="mt-2 w-full accent-indigo-700"
              />
              <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                <span>0.45 Broad</span>
                <span>0.88 Strict</span>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Try Sample Questions
            </h2>
            <div className="space-y-1.5">
              {dynamicSampleQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isQuerying}
                  onClick={() => void submitQuestion(q)}
                  className="block w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-slate-900 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="pt-2">
              <p className="text-xs font-medium text-slate-500">
                Out-of-Dataset Refusal Tests
              </p>
              <div className="mt-1.5 space-y-1.5">
                {COLLEGE_SAMPLE_QUESTIONS.unsupported.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isQuerying}
                    onClick={() => void submitQuestion(q)}
                    className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-600 transition-colors hover:border-amber-300 hover:bg-amber-50/40 hover:text-slate-900 disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Chat Pane */}
      <section className="flex flex-col bg-slate-50">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3.5">
          <div>
            <h1 className="font-display text-base font-semibold text-slate-900">
              Grounded Dataset Chatbot
            </h1>
            <p className="text-xs text-slate-500">
              Answers strictly from retrieved dataset records and refuses unsupported queries.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMessages([])}
            disabled={messages.length === 0 || isQuerying}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Chat</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col items-start justify-center py-12">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 text-balance">
                Ask questions grounded in your active dataset
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
                Every query is converted into a vector embedding, matched against indexed dataset records using cosine similarity, and passed to the language model with strict grounding rules.
              </p>

              <div className="mt-6 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                {dynamicSampleQuestions.slice(0, 2).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void submitQuestion(q)}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-indigo-300"
                  >
                    <div className="text-xs font-medium text-indigo-700">
                      Supported Query
                    </div>
                    <div className="mt-1 text-sm font-medium text-slate-900">{q}</div>
                  </button>
                ))}
                {COLLEGE_SAMPLE_QUESTIONS.unsupported.slice(0, 2).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void submitQuestion(q)}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-amber-300"
                  >
                    <div className="text-xs font-medium text-amber-700">
                      Hallucination Check
                    </div>
                    <div className="mt-1 text-sm font-medium text-slate-900">{q}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((turn) => {
                if (turn.role === 'user') {
                  return (
                    <div key={turn.id} className="flex justify-end">
                      <div className="max-w-xl rounded-xl bg-indigo-700 px-4 py-3 text-sm text-white">
                        <p className="leading-relaxed">{turn.content}</p>
                        <div className="mt-1.5 text-right font-mono text-[11px] text-indigo-200 tabular-nums">
                          {turn.timestamp}
                        </div>
                      </div>
                    </div>
                  );
                }

                const sources = turn.retrievedChunks ?? [];
                const qualifiedCount = sources.filter((s) => s.passedThreshold).length;
                const isExpanded = Boolean(expandedSources[turn.id]);

                return (
                  <div
                    key={turn.id}
                    className="rounded-xl border border-slate-200 bg-white p-5"
                  >
                    {turn.error ? (
                      <div className="flex items-start gap-2.5 text-sm text-red-700">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <div>
                          <p className="font-medium">{turn.content}</p>
                          <p className="mt-1 text-xs text-red-600">{turn.error}</p>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <div className="flex items-center gap-2 text-xs font-medium">
                            {turn.fallbackTriggered ? (
                              <>
                                <ShieldAlert
                                  className="h-4 w-4 text-amber-600"
                                  aria-hidden="true"
                                />
                                <span className="text-amber-800">
                                  Refused — Insufficient Dataset Support
                                </span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck
                                  className="h-4 w-4 text-emerald-700"
                                  aria-hidden="true"
                                />
                                <span className="text-emerald-800">
                                  Grounded in {qualifiedCount} Retrieved{' '}
                                  {qualifiedCount === 1 ? 'Record' : 'Records'}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="font-mono text-xs text-slate-500 tabular-nums">
                            {turn.modelUsed ? `${turn.modelUsed} · ` : ''}
                            Top Score {(turn.topSimilarity ?? 0).toFixed(3)} ·{' '}
                            {turn.latencyMs ?? 0} ms · {turn.timestamp}
                          </div>
                        </div>

                        <p className="mt-3.5 text-sm leading-relaxed text-slate-900 whitespace-pre-wrap">
                          {turn.content}
                        </p>

                        {sources.length > 0 && (
                          <div className="mt-4 border-t border-slate-100 pt-3">
                            <button
                              type="button"
                              onClick={() => toggleSources(turn.id)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:text-indigo-800"
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {isExpanded ? 'Hide' : 'Show'} Retrieved Sources ({sources.length})
                              </span>
                            </button>

                            {isExpanded && (
                              <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50">
                                {sources.map((src) => (
                                  <div key={src.id} className="p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                      <span className="font-medium text-slate-800">
                                        Row {src.rowIndex} · {src.category}
                                      </span>
                                      <span
                                        className={`font-mono tabular-nums ${
                                          src.passedThreshold
                                            ? 'text-emerald-700'
                                            : 'text-slate-500'
                                        }`}
                                      >
                                        Similarity {src.similarity.toFixed(3)} ·{' '}
                                        {src.passedThreshold ? 'Accepted' : 'Below Threshold'}
                                      </span>
                                    </div>
                                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                                      {src.text}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {isQuerying && (
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-700" />
                    <span>Generating query embedding, retrieving top-{topK} records, and verifying grounding...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 bg-white px-6 py-4">
          <form
            onSubmit={handleFormSubmit}
            className="mx-auto flex max-w-3xl items-center gap-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isQuerying || datasetLoading}
              placeholder="Ask a question about the loaded dataset..."
              aria-label="Ask a question about the loaded dataset"
              className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-700 focus:outline-none disabled:bg-slate-50"
            />
            <button
              type="submit"
              disabled={!input.trim() || isQuerying || datasetLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
