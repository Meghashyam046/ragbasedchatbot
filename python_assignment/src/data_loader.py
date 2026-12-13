"""Dataset loader for CSV and JSON files using Pandas."""

from pathlib import Path
import json
import pandas as pd


def load_dataset(file_path: str | Path) -> pd.DataFrame:
    """Load a CSV or JSON dataset into a cleaned Pandas DataFrame."""
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"Dataset file not found: {path}")

    suffix = path.suffix.lower()
    if suffix == ".csv":
        df = pd.read_csv(path, dtype=str, keep_default_na=False)
    elif suffix == ".json":
        with path.open("r", encoding="utf-8") as f:
            raw = json.load(f)
        if isinstance(raw, list):
            df = pd.DataFrame(raw)
        elif isinstance(raw, dict):
            list_val = next((v for v in raw.values() if isinstance(v, list)), None)
            if list_val is not None:
                df = pd.DataFrame(list_val)
            else:
                df = pd.DataFrame(
                    [{"Question": k, "Answer": str(v)} for k, v in raw.items()]
                )
        else:
            raise ValueError("Unsupported JSON dataset structure.")
        df = df.fillna("").astype(str)
    else:
        raise ValueError("Unsupported file format. Please supply a .csv or .json file.")

    return df


def clean_dataset(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """Strip whitespace, remove empty/incomplete rows, and drop duplicates."""
    raw_count = len(df)
    cleaned = df.copy()
    for col in cleaned.columns:
        cleaned[col] = cleaned[col].astype(str).str.strip()

    # Remove rows where all columns are empty or Question/Answer (if present) are blank
    non_empty_mask = cleaned.apply(lambda row: any(val != "" for val in row), axis=1)
    lower_cols = {c.lower(): c for c in cleaned.columns}
    if "question" in lower_cols and "answer" in lower_cols:
        q_col = lower_cols["question"]
        a_col = lower_cols["answer"]
        non_empty_mask = non_empty_mask & (cleaned[q_col] != "") & (cleaned[a_col] != "")

    after_empty = cleaned[non_empty_mask].reset_index(drop=True)
    removed_empty = raw_count - len(after_empty)

    deduped = after_empty.drop_duplicates().reset_index(drop=True)
    removed_duplicates = len(after_empty) - len(deduped)

    stats = {
        "raw_count": raw_count,
        "removed_empty": removed_empty,
        "removed_duplicates": removed_duplicates,
        "clean_count": len(deduped),
        "columns": list(deduped.columns),
    }
    return deduped, stats
