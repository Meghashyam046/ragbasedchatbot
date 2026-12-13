"""Top-K retrieval with similarity threshold filtering."""

from dataclasses import dataclass
from src.embeddings import EmbeddingGenerator
from src.vector_store import FaissVectorStore, SearchHit


@dataclass
class RetrievalResult:
    qualified_hits: list[SearchHit]
    all_hits: list[SearchHit]
    top_similarity: float


class RagRetriever:
    """Embeds incoming user queries and retrieves top-k records passing a similarity threshold."""

    def __init__(
        self,
        embedder: EmbeddingGenerator,
        vector_store: FaissVectorStore,
        top_k: int = 3,
        similarity_threshold: float = 0.40,
    ) -> None:
        self.embedder = embedder
        self.vector_store = vector_store
        self.top_k = top_k
        self.similarity_threshold = similarity_threshold

    def retrieve(self, question: str) -> RetrievalResult:
        query_vec = self.embedder.embed_query(question)
        all_hits = self.vector_store.search(query_vec, top_k=self.top_k)
        qualified_hits = [
            hit for hit in all_hits if hit.similarity >= self.similarity_threshold
        ]
        top_similarity = all_hits[0].similarity if all_hits else 0.0
        return RetrievalResult(
            qualified_hits=qualified_hits,
            all_hits=all_hits,
            top_similarity=top_similarity,
        )
