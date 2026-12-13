import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import type { DeliverableFile } from '../types/rag.ts';

export function DeliverablesView() {
  const [files, setFiles] = useState<DeliverableFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/deliverables')
      .then((res) => res.json())
      .then((data: { files?: DeliverableFile[] }) => {
        const list = data.files ?? [];
        setFiles(list);
        if (list.length > 0) {
          setSelectedPath(list[0].path);
        }
      })
      .catch(() => {
        setError('Unable to load assignment deliverable files.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0] ?? null;

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const handleDownload = (file: DeliverableFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.path.split('/').pop() || 'file.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  const categories: Array<DeliverableFile['category']> = [
    'Dataset',
    'Python Source',
    'Config & Docs',
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Assignment Deliverables & Python Source
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Complete modular Python implementation (Pandas, Sentence Transformers, FAISS, Groq, Streamlit), source dataset, requirements, README, and test report.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="h-96 w-full animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-[300px_1fr]">
          {/* File Tree */}
          <aside className="border-b border-slate-200 bg-slate-50/60 p-4 lg:border-r lg:border-b-0">
            <div className="space-y-5">
              {categories.map((category) => {
                const group = files.filter((f) => f.category === category);
                if (group.length === 0) return null;
                return (
                  <div key={category}>
                    <div className="px-2 text-xs font-medium text-slate-500">
                      {category}
                    </div>
                    <div className="mt-1.5 space-y-1">
                      {group.map((file) => {
                        const isSelected = activeFile?.path === file.path;
                        return (
                          <button
                            key={file.path}
                            type="button"
                            onClick={() => setSelectedPath(file.path)}
                            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-mono text-xs transition-colors ${
                              isSelected
                                ? 'bg-indigo-700 text-white'
                                : 'text-slate-700 hover:bg-slate-200/70'
                            }`}
                          >
                            <FileCode2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{file.path}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* File Content Viewer */}
          <div className="flex flex-col min-w-0">
            {activeFile && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-semibold text-slate-900 truncate">
                      {activeFile.path}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {activeFile.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownload(activeFile)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-800 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download</span>
                    </button>
                  </div>
                </div>

                <pre className="max-h-[600px] overflow-auto bg-slate-950 p-6 font-mono text-xs leading-relaxed text-slate-100">
                  <code>{activeFile.content}</code>
                </pre>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
