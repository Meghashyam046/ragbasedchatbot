"""FAISS vector database wrapper using Inner Product (cosine similarity on normalized vectors)."""

from dataclasses import dataclass
import faiss
import numpy as np
from src.preprocessing import DocumentChunk


@dataclass
class SearchHit:
    chunk: DocumentChunk
    similarity: float


class FaissVectorStore:
    """In-memory FAISS IndexFlatIP store mapping vector positions back to DocumentChunk records."""

    def __init__(self, dimension: int) -> None:
        self.dimension = dimension
        self.index = faiss.IndexFlatIP(dimension)
        self.documents: list[DocumentChunk] = []

    def add_documents(self, chunks: list[DocumentChunk], embeddings: np.ndarray) -> None:
        if len(chunks) != len(embeddings):
            raise ValueError("Document chunk count must match embedding vector count.")
        if embeddings.shape[1] != self.dimension:
            raise ValueError(
                f"Embedding dimension mismatch: expected {self.dimension}, got {embeddings.shape[1]}"
            )
        self.index.add(embeddings)
        self.documents.extend(chunks)

    def search(self, query_embedding: np.ndarray, top_k: int = 3) -> list[SearchHit]:
        if len(self.documents) == 0:
            return []
        k = min(top_k, len(self.documents))
        scores, indices = self.index.search(query_embedding, k)
        hits: list[SearchHit] = []
        for score, idx in zip(scores[0], indices[0]):
            if idx < 0 or idx >= len(self.documents):
                continue
            hits.append(SearchHit(chunk=self.documents[idx], similarity=float(score)))
        return hits
