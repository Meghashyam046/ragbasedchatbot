"""Convert cleaned dataset rows into searchable text documents and chunks."""

from dataclasses import dataclass
import pandas as pd


@dataclass
class DocumentChunk:
    chunk_id: str
    row_index: int
    category: str
    title: str
    text: str


def _split_text(text: str, max_chars: int = 700, overlap: int = 80) -> list[str]:
    if len(text) <= max_chars:
        return [text]
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(start + max_chars, len(text))
        if end < len(text):
            split_at = text.rfind(". ", start, end)
            if split_at > start + max_chars // 2:
                end = split_at + 1
        chunks.append(text[start:end].strip())
        if end >= len(text):
            break
        start = max(0, end - overlap)
    return chunks


def build_documents(df: pd.DataFrame) -> list[DocumentChunk]:
    """Transform each DataFrame record into one or more searchable DocumentChunk units."""
    lower_cols = {c.lower(): c for c in df.columns}
    q_col = lower_cols.get("question")
    a_col = lower_cols.get("answer")
    cat_col = lower_cols.get("category")

    documents: list[DocumentChunk] = []
    for idx, row in df.iterrows():
        row_num = int(idx) + 1
        category = row[cat_col] if cat_col and row[cat_col] else "General"

        if q_col and a_col:
            title = row[q_col]
            extra = [
                f"{col}: {row[col]}"
                for col in df.columns
                if col not in {q_col, a_col, cat_col} and row[col]
            ]
            suffix = f" ({'; '.join(extra)})" if extra else ""
            full_text = f"Question: {row[q_col]} Answer: {row[a_col]}{suffix}"
        else:
            parts = [f"{col}: {row[col]}" for col in df.columns if row[col]]
            full_text = " | ".join(parts)
            title = row[df.columns[0]] if len(df.columns) > 0 else f"Row {row_num}"

        for part_idx, chunk_text in enumerate(_split_text(full_text), start=1):
            documents.append(
                DocumentChunk(
                    chunk_id=f"row_{row_num}_chunk_{part_idx}",
                    row_index=row_num,
                    category=category,
                    title=title,
                    text=chunk_text,
                )
            )

    return documents
