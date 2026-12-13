import { ThinkingLevel } from '@google/genai';
import type { RagModelId, RagQueryRequest, RagQueryResponse } from '../types/rag.ts';
import { getGeminiClient } from './geminiClient.ts';
import { searchVectorStore } from './vectorStore.ts';

export const FALLBACK_RESPONSE = 'I could not find this information in the provided dataset.';
export const DEFAULT_GENERATION_MODEL: RagModelId = 'gemini-4-hydrogen';

const GROUNDING_SYSTEM_INSTRUCTION = `You are a strictly grounded dataset question-answering assistant.
Your ONLY source of truth is the RETRIEVED DATASET CONTEXT provided in the user message.

Mandatory rules:
1. Answer ONLY using facts explicitly stated in the supplied RETRIEVED DATASET CONTEXT.
2. Do NOT use general knowledge, outside facts, or assumptions.
3. Do NOT extrapolate or fill in missing specifics (for example, if the context describes domestic student fees or general hostel availability, do NOT guess or invent international student fees or missing policies).
4. If the retrieved context does not directly contain the information needed to answer the question, respond with EXACTLY this sentence and nothing else:
I could not find this information in the provided dataset.
5. For grounded answers, keep responses clear and concise and include inline row citations like [Row 2] matching the source row numbers used.`;

function resolveModel(model?: RagModelId): RagModelId {
  return model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
}

export async function answerQuestionWithRag(req: RagQueryRequest): Promise<RagQueryResponse> {
  const startedAt = Date.now();
  const question = (req.question ?? '').trim();

  if (!question) {
    throw new Error('Question cannot be empty.');
  }

  const modelUsed = resolveModel(req.model);
  const topK = Math.min(Math.max(Number(req.topK ?? 3), 1), 8);
  const threshold = Math.min(Math.max(Number(req.threshold ?? 0.66), 0.1), 0.95);

  const retrievedChunks = await searchVectorStore({
    query: question,
    topK,
    threshold,
  });

  const qualifiedChunks = retrievedChunks.filter((c) => c.passedThreshold);
  const topSimilarity = retrievedChunks[0]?.similarity ?? 0;

  if (qualifiedChunks.length === 0) {
    return {
      answer: FALLBACK_RESPONSE,
      modelUsed,
      grounded: false,
      fallbackTriggered: true,
      latencyMs: Date.now() - startedAt,
      topSimilarity,
      retrievedChunks,
    };
  }

  const contextBlock = qualifiedChunks
    .map(
      (chunk, idx) =>
        `[Source ${idx + 1} | Row ${chunk.rowIndex} | Category: ${chunk.category} | Similarity: ${chunk.similarity.toFixed(3)}]\n${chunk.text}`
    )
    .join('\n\n');

  const recentHistory = (req.history ?? [])
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const prompt = [
    'RETRIEVED DATASET CONTEXT:',
    contextBlock,
    recentHistory
      ? `\nRECENT CONVERSATION (for pronoun reference only, never as factual source):\n${recentHistory}`
      : '',
    `\nUSER QUESTION:\n${question}`,
    '\nAnswer strictly from the RETRIEVED DATASET CONTEXT above and cite source rows like [Row X]. If the exact answer is not present in the context, reply with: I could not find this information in the provided dataset.',
  ]
    .filter(Boolean)
    .join('\n');

  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: modelUsed,
    contents: prompt,
    config: {
      systemInstruction: GROUNDING_SYSTEM_INSTRUCTION,
      thinkingConfig: {
        thinkingLevel:
          modelUsed === 'gemini-3.5-flash-lite'
            ? ThinkingLevel.MINIMAL
            : ThinkingLevel.LOW,
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  const answer = rawText || FALLBACK_RESPONSE;
  const fallbackTriggered =
    answer.toLowerCase().includes('could not find this information in the provided dataset');

  return {
    answer,
    modelUsed,
    grounded: !fallbackTriggered,
    fallbackTriggered,
    latencyMs: Date.now() - startedAt,
    topSimilarity,
    retrievedChunks,
  };
}
