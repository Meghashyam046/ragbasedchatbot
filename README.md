# DatasetRAG — RAG-Based Dataset Chatbot

A Retrieval-Augmented Generation (RAG) chatbot that answers user questions strictly from a supplied CSV or JSON dataset (`data/college_faq.csv` by default) and refuses unsupported queries with `"I could not find this information in the provided dataset."`

## Project Contents
1. **Interactive Full-Stack Web App** (`server.ts`, `src/`): Live React + Express RAG workbench with CSV/JSON upload, missing/duplicate record cleaning, vector embeddings (`gemini-embedding-2`), cosine similarity search with configurable Top-K and threshold, multiple LLM model choices (`gemini-4-hydrogen`, `gemini-3.5-flash-lite`), inline source citations, and a live 10-case Evaluation Suite.
2. **Python / Streamlit Submission Package** (`python_assignment/`): Complete modular Python codebase (`data_loader.py`, `preprocessing.py`, `embeddings.py`, `vector_store.py`, `retriever.py`, `llm.py`, `chatbot.py`, `app.py`), `requirements.txt`, `README.md`, and `test_report.md` using Pandas, Sentence Transformers, FAISS, Groq, and Streamlit.
3. **Source Dataset** (`data/college_faq.csv`): Cleaned College FAQ dataset covering courses, admissions, fees, hostels, placements, facilities, scholarships, and policies.

## Running the Web App
```bash
npm install
npm run dev
```

## Running the Python Streamlit Version
See [`python_assignment/README.md`](python_assignment/README.md) for Python virtual environment setup and Streamlit launch instructions.
