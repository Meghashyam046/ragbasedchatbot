"""End-to-end RAG chatbot orchestrator connecting loader, embeddings, FAISS, retriever, and Groq LLM."""

from dataclasses import dataclass
from pathlib import Path
from src.data_loader import clean_dataset, load_dataset
from src.embeddings import EmbeddingGenerator
from src.llm import FALLBACK_ANSWER, GroqGroundedLLM
from src.preprocessing import DocumentChunk, build_documents
from src.retriever import RagRetriever
from src.vector_store import FaissVectorStore, SearchHit


@dataclass
class ChatbotReply:
    answer: str
    grounded: bool
    fallback_triggered: bool
    top_similarity: float
    sources: list[SearchHit]


class DatasetRagChatbot:
    """Manages dataset indexing and strictly grounded question answering."""

    def __init__(
        self,
        dataset_path: str | Path,
        embedding_model: str = "all-MiniLM-L6-v2",
        llm_model: str = "llama-3.3-70b-versatile",
        top_k: int = 3,
        similarity_threshold: float = 0.40,
    ) -> None:
        raw_df = load_dataset(dataset_path)
        clean_df, self.stats = clean_dataset(raw_df)
        self.chunks: list[DocumentChunk] = build_documents(clean_df)

        self.embedder = EmbeddingGenerator(model_name=embedding_model)
        embeddings = self.embedder.embed_documents([c.text for c in self.chunks])

        self.vector_store = FaissVectorStore(dimension=embeddings.shape[1])
        self.vector_store.add_documents(self.chunks, embeddings)

        self.retriever = RagRetriever(
            embedder=self.embedder,
            vector_store=self.vector_store,
            top_k=top_k,
            similarity_threshold=similarity_threshold,
        )
        self.llm = GroqGroundedLLM(model=llm_model)

    def ask(self, question: str) -> ChatbotReply:
        retrieval = self.retriever.retrieve(question)
        if not retrieval.qualified_hits:
            return ChatbotReply(
                answer=FALLBACK_ANSWER,
                grounded=False,
                fallback_triggered=True,
                top_similarity=retrieval.top_similarity,
                sources=retrieval.all_hits,
            )

        context_blocks = [
            f"[Row {hit.chunk.row_index} | {hit.chunk.category} | Score {hit.similarity:.3f}]\n{hit.chunk.text}"
            for hit in retrieval.qualified_hits
        ]
        answer = self.llm.generate_answer(question, context_blocks)
        fallback_triggered = FALLBACK_ANSWER.lower() in answer.lower()

        return ChatbotReply(
            answer=answer,
            grounded=not fallback_triggered,
            fallback_triggered=fallback_triggered,
            top_similarity=retrieval.top_similarity,
            sources=retrieval.all_hits,
        )
