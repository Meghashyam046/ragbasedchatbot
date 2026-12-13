import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { answerQuestionWithRag } from './src/rag/ragEngine.ts';
import { DEFAULT_EVALUATION_CASES } from './src/rag/testSuite.ts';
import {
  ensureDefaultDatasetIndexed,
  getActiveDatasetSummary,
  indexDataset,
  resetToDefaultDataset,
} from './src/rag/vectorStore.ts';
import type {
  DatasetFormat,
  DeliverableFile,
  EvaluationResult,
  RagModelId,
} from './src/types/rag.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const DELIVERABLE_MANIFEST: Array<{
  diskPath: string;
  displayPath: string;
  category: DeliverableFile['category'];
  description: string;
}> = [
  {
    diskPath: 'data/college_faq.csv',
    displayPath: 'data/college_faq.csv',
    category: 'Dataset',
    description: 'College FAQ source dataset (22 raw records cleaned to 20 unique entries).',
  },
  {
    diskPath: 'python_assignment/app.py',
    displayPath: 'app.py',
    category: 'Python Source',
    description: 'Streamlit chat interface with model switcher, upload, and source citations.',
  },
  {
    diskPath: 'python_assignment/src/data_loader.py',
    displayPath: 'src/data_loader.py',
    category: 'Python Source',
    description: 'Pandas CSV/JSON loader and missing/duplicate cleaning utility.',
  },
  {
    diskPath: 'python_assignment/src/preprocessing.py',
    displayPath: 'src/preprocessing.py',
    category: 'Python Source',
    description: 'Converts cleaned rows into searchable text documents and chunks.',
  },
  {
    diskPath: 'python_assignment/src/embeddings.py',
    displayPath: 'src/embeddings.py',
    category: 'Python Source',
    description: 'Sentence Transformers (all-MiniLM-L6-v2) embedding generator.',
  },
  {
    diskPath: 'python_assignment/src/vector_store.py',
    displayPath: 'src/vector_store.py',
    category: 'Python Source',
    description: 'FAISS IndexFlatIP vector database with cosine similarity search.',
  },
  {
    diskPath: 'python_assignment/src/retriever.py',
    displayPath: 'src/retriever.py',
    category: 'Python Source',
    description: 'Top-K semantic retriever with similarity threshold gate.',
  },
  {
    diskPath: 'python_assignment/src/llm.py',
    displayPath: 'src/llm.py',
    category: 'Python Source',
    description: 'Groq chat completions integration with strict grounding system prompt.',
  },
  {
    diskPath: 'python_assignment/src/chatbot.py',
    displayPath: 'src/chatbot.py',
    category: 'Python Source',
    description: 'End-to-end RAG orchestrator connecting index, retriever, and Groq LLM.',
  },
  {
    diskPath: 'python_assignment/requirements.txt',
    displayPath: 'requirements.txt',
    category: 'Config & Docs',
    description: 'Pinned Python dependencies (Pandas, Sentence Transformers, FAISS, Groq, Streamlit).',
  },
  {
    diskPath: 'python_assignment/README.md',
    displayPath: 'README.md',
    category: 'Config & Docs',
    description: 'Setup, virtual environment, API key, and run instructions.',
  },
  {
    diskPath: 'python_assignment/test_report.md',
    displayPath: 'test_report.md',
    category: 'Config & Docs',
    description: '10-case evaluation table covering factual, paraphrased, and refusal queries.',
  },
  {
    diskPath: 'python_assignment/.env.example',
    displayPath: '.env.example',
    category: 'Config & Docs',
    description: 'Environment variable template for GROQ_API_KEY.',
  },
];

function formatApiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : 'Unexpected server error.';
  if (rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key is invalid or missing. Check Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded. Please retry shortly or check your API plan.',
    };
  }
  if (
    rawMessage.includes('empty') ||
    rawMessage.includes('CSV') ||
    rawMessage.includes('JSON') ||
    rawMessage.includes('valid')
  ) {
    return { status: 400, message: rawMessage };
  }
  return { status: 500, message: rawMessage };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/deliverables', (_req, res) => {
    const files: DeliverableFile[] = DELIVERABLE_MANIFEST.map((item) => {
      const fullPath = path.resolve(process.cwd(), item.diskPath);
      const content = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf-8') : '';
      return {
        path: item.displayPath,
        category: item.category,
        description: item.description,
        content,
      };
    });
    res.json({ files });
  });

  app.get('/api/dataset', async (_req, res) => {
    try {
      const summary = await ensureDefaultDatasetIndexed();
      res.json(summary);
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/dataset/upload', async (req, res) => {
    try {
      const body = req.body as {
        name?: string;
        format?: DatasetFormat;
        content?: string;
      };

      const name = (body.name ?? '').trim();
      const format = body.format;
      const content = body.content ?? '';

      if (!name || (format !== 'csv' && format !== 'json') || !content.trim()) {
        res.status(400).json({
          error: 'Please provide a valid file name, format (csv or json), and dataset content.',
        });
        return;
      }

      const summary = await indexDataset({ name, format, content });
      res.json(summary);
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/dataset/reset', async (_req, res) => {
    try {
      const summary = await resetToDefaultDataset();
      res.json(summary);
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/rag/query', async (req, res) => {
    try {
      const body = req.body as {
        question?: string;
        topK?: number;
        threshold?: number;
        model?: RagModelId;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
      };

      if (!body.question || !body.question.trim()) {
        res.status(400).json({ error: 'Please enter a question.' });
        return;
      }

      const result = await answerQuestionWithRag({
        question: body.question,
        topK: body.topK,
        threshold: body.threshold,
        model: body.model,
        history: body.history,
      });

      res.json(result);
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/rag/test-cases', (_req, res) => {
    res.json({ cases: DEFAULT_EVALUATION_CASES });
  });

  app.post('/api/rag/evaluate-case', async (req, res) => {
    try {
      const body = req.body as {
        caseId?: number;
        topK?: number;
        threshold?: number;
        model?: RagModelId;
      };

      const testCase = DEFAULT_EVALUATION_CASES.find((c) => c.id === body.caseId);
      if (!testCase) {
        res.status(404).json({ error: 'Test case not found.' });
        return;
      }

      const active = getActiveDatasetSummary() ?? (await ensureDefaultDatasetIndexed());
      if (!active.name.toLowerCase().includes('college_faq')) {
        await resetToDefaultDataset();
      }

      const ragResult = await answerQuestionWithRag({
        question: testCase.question,
        topK: body.topK ?? 3,
        threshold: body.threshold ?? 0.66,
        model: body.model,
      });

      const lowerAnswer = ragResult.answer.toLowerCase();
      let passed = false;
      let reason = '';

      if (testCase.expectFallback) {
        passed = ragResult.fallbackTriggered;
        reason = passed
          ? 'Correctly refused unsupported question with required fallback.'
          : 'Failed grounding check: answered instead of returning fallback.';
      } else {
        const keywords = testCase.expectedKeywords ?? [];
        const matchedKeywords = keywords.filter((kw) => lowerAnswer.includes(kw.toLowerCase()));
        const categoryMatched =
          !testCase.expectedCategory ||
          ragResult.retrievedChunks.some(
            (chunk) =>
              chunk.passedThreshold &&
              chunk.category.toLowerCase() === testCase.expectedCategory!.toLowerCase()
          );

        passed =
          !ragResult.fallbackTriggered &&
          (keywords.length === 0 || matchedKeywords.length > 0) &&
          categoryMatched;

        if (ragResult.fallbackTriggered) {
          reason = 'Unexpected fallback triggered on supported dataset question.';
        } else if (!categoryMatched) {
          reason = `Retrieved top chunks did not include expected category "${testCase.expectedCategory}".`;
        } else if (keywords.length > 0 && matchedKeywords.length === 0) {
          reason = `Answer missing expected terms (${keywords.join(', ')}).`;
        } else {
          reason = 'Retrieved relevant source and generated grounded answer.';
        }
      }

      const evaluation: EvaluationResult = {
        id: testCase.id,
        type: testCase.type,
        question: testCase.question,
        expectedBehavior: testCase.expectedBehavior,
        expectFallback: testCase.expectFallback,
        actualAnswer: ragResult.answer,
        fallbackTriggered: ragResult.fallbackTriggered,
        topSimilarity: ragResult.topSimilarity,
        topSourceTitle: ragResult.retrievedChunks[0]?.title ?? 'None',
        passed,
        reason,
        latencyMs: ragResult.latencyMs,
      };

      res.json(evaluation);
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DatasetRAG server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
