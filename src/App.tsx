import { useEffect, useState } from 'react';
import { ChatWorkspace } from './components/ChatWorkspace.tsx';
import { DatasetInspector } from './components/DatasetInspector.tsx';
import { DeliverablesView } from './components/DeliverablesView.tsx';
import { PipelineView } from './components/PipelineView.tsx';
import { TestSuiteView } from './components/TestSuiteView.tsx';
import { TopBar, type ActiveTab } from './components/TopBar.tsx';
import { UploadDatasetModal } from './components/UploadDatasetModal.tsx';
import type { DatasetSummary, RagModelId } from './types/rag.ts';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [dataset, setDataset] = useState<DatasetSummary | null>(null);
  const [datasetLoading, setDatasetLoading] = useState(true);
  const [datasetError, setDatasetError] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const [topK, setTopK] = useState(3);
  const [threshold, setThreshold] = useState(0.66);
  const [model, setModel] = useState<RagModelId>('gemini-4-hydrogen');

  const loadDataset = async () => {
    setDatasetLoading(true);
    setDatasetError(null);
    try {
      const response = await fetch('/api/dataset');
      const payload = (await response.json()) as DatasetSummary & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to load dataset.');
      }
      setDataset(payload);
    } catch (err) {
      setDatasetError(
        err instanceof Error ? err.message : 'Unable to initialize dataset index.'
      );
    } finally {
      setDatasetLoading(false);
    }
  };

  useEffect(() => {
    void loadDataset();
  }, []);

  const handleResetDefault = async () => {
    setDatasetLoading(true);
    setDatasetError(null);
    try {
      const response = await fetch('/api/dataset/reset', { method: 'POST' });
      const payload = (await response.json()) as DatasetSummary & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to reset default dataset.');
      }
      setDataset(payload);
    } catch (err) {
      setDatasetError(
        err instanceof Error ? err.message : 'Unable to restore default dataset.'
      );
    } finally {
      setDatasetLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenUpload={() => setIsUploadOpen(true)}
      />

      <main>
        {activeTab === 'chat' && (
          <ChatWorkspace
            dataset={dataset}
            datasetLoading={datasetLoading}
            datasetError={datasetError}
            topK={topK}
            threshold={threshold}
            model={model}
            onChangeTopK={setTopK}
            onChangeThreshold={setThreshold}
            onChangeModel={setModel}
            onOpenDatasetTab={() => setActiveTab('dataset')}
          />
        )}

        {activeTab === 'dataset' && (
          <DatasetInspector
            dataset={dataset}
            loading={datasetLoading}
            error={datasetError}
            onResetDefault={handleResetDefault}
            onOpenUpload={() => setIsUploadOpen(true)}
          />
        )}

        {activeTab === 'tests' && (
          <TestSuiteView
            dataset={dataset}
            topK={topK}
            threshold={threshold}
            model={model}
            onDatasetReset={(summary) => setDataset(summary)}
          />
        )}

        {activeTab === 'pipeline' && (
          <PipelineView dataset={dataset} topK={topK} threshold={threshold} />
        )}

        {activeTab === 'deliverables' && <DeliverablesView />}
      </main>

      <UploadDatasetModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onDatasetLoaded={(summary) => {
          setDataset(summary);
          setDatasetError(null);
          setActiveTab('chat');
        }}
      />
    </div>
  );
}
