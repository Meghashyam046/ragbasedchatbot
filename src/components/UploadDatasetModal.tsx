import { useState, type ChangeEvent, type FormEvent } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import type { DatasetFormat, DatasetSummary } from '../types/rag.ts';

interface UploadDatasetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDatasetLoaded: (summary: DatasetSummary) => void;
}

const SAMPLE_JSON_DATASET = JSON.stringify(
  [
    {
      Category: 'Billing',
      Question: 'What payment methods are accepted for annual subscriptions?',
      Answer: 'We accept Visa, Mastercard, American Express, and ACH bank transfers for annual invoices above $1,000.',
    },
    {
      Category: 'Security',
      Question: 'Is data encrypted at rest and in transit?',
      Answer: 'Yes, all customer records are encrypted using AES-256 at rest and TLS 1.3 in transit.',
    },
    {
      Category: 'Support',
      Question: 'What are the support hours for standard plans?',
      Answer: 'Standard support operates Monday through Friday from 9:00 AM to 6:00 PM EST via email and portal tickets.',
    },
    {
      Category: 'Data Export',
      Question: 'Can teams export their workspace records?',
      Answer: 'Workspace administrators can export all project tables at any time in CSV or JSON format from Workspace Settings.',
    },
    {
      Category: 'Limits',
      Question: 'What is the maximum file size per upload?',
      Answer: 'Each uploaded dataset file can be up to 5 MB in UTF-8 encoded CSV or JSON format.',
    },
  ],
  null,
  2
);

export function UploadDatasetModal({
  isOpen,
  onClose,
  onDatasetLoaded,
}: UploadDatasetModalProps) {
  const [name, setName] = useState('custom_dataset.csv');
  const [format, setFormat] = useState<DatasetFormat>('csv');
  const [content, setContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const detectedFormat: DatasetFormat = lower.endsWith('.json') ? 'json' : 'csv';
    setName(file.name);
    setFormat(detectedFormat);
    setError(null);

    try {
      const text = await file.text();
      setContent(text);
    } catch {
      setError('Could not read the selected file.');
    }
  };

  const handleLoadSampleJson = () => {
    setName('saas_support_faq.json');
    setFormat('json');
    setContent(SAMPLE_JSON_DATASET);
    setError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!content.trim()) {
      setError('Select a CSV or JSON file or paste dataset content first.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch('/api/dataset/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() || `dataset.${format}`, format, content }),
      });
      const payload = (await response.json()) as DatasetSummary & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to index dataset.');
      }
      onDatasetLoaded(payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload dataset.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2
              id="upload-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Upload Dataset
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Supply a CSV or JSON dataset. Empty and duplicate rows are removed before generating vector embeddings.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setFormat('csv')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  format === 'csv'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                CSV Format
              </button>
              <button
                type="button"
                onClick={() => setFormat('json')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  format === 'json'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                JSON Format
              </button>
            </div>

            <button
              type="button"
              onClick={handleLoadSampleJson}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:text-indigo-800 whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Load Sample SaaS JSON</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="dataset-name-input"
                className="block text-xs font-medium text-slate-700"
              >
                Dataset Name
              </label>
              <input
                id="dataset-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="dataset.csv"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="dataset-file-input"
                className="block text-xs font-medium text-slate-700"
              >
                Choose File (.csv or .json)
              </label>
              <label
                htmlFor="dataset-file-input"
                className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-indigo-400 hover:bg-indigo-50/40"
              >
                <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <span>Browse Local File</span>
                <input
                  id="dataset-file-input"
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div>
            <label
              htmlFor="dataset-content-textarea"
              className="block text-xs font-medium text-slate-700"
            >
              Raw Dataset Content
            </label>
            <textarea
              id="dataset-content-textarea"
              rows={8}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                format === 'csv'
                  ? 'Category,Question,Answer\nAdmissions,"What courses are available?","B.Tech, MBA, MCA"'
                  : '[{"Category": "Admissions", "Question": "What courses are available?", "Answer": "B.Tech, MBA, MCA"}]'
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-indigo-700 focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-800 disabled:opacity-60"
            >
              {isSubmitting ? 'Cleaning & Indexing...' : 'Clean & Index Dataset'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
