# RAG-Based Dataset Chatbot (Python + Streamlit Implementation)

A Retrieval-Augmented Generation (RAG) chatbot that answers user questions strictly from a supplied CSV or JSON dataset (`college_faq.csv` by default) and refuses to answer unsupported questions.

## Features
- **CSV & JSON Ingestion**: Loads datasets via Pandas, trims whitespace, drops empty/incomplete rows, and removes duplicates.
- **Semantic Embeddings & Vector Index**: Encodes cleaned records with `all-MiniLM-L6-v2` (Sentence Transformers) and stores normalized vectors in a `FAISS` `IndexFlatIP` index.
- **Threshold-Gated Retrieval**: Retrieves top-k records and filters out weak matches below a configurable similarity threshold.
- **Strictly Grounded LLM Answering**: Sends only retrieved records to Groq (`llama-3.3-70b-versatile` or `llama-3.1-8b-instant`) with zero-hallucination instructions. Returns `"I could not find this information in the provided dataset."` when unsupported.
- **Streamlit Chat UI**: Displays conversation history, similarity scores, retrieved source rows, and custom CSV/JSON file uploads.

## Tech Stack
- Python 3.10+
- Pandas
- Sentence Transformers (`all-MiniLM-L6-v2`)
- FAISS (`faiss-cpu`)
- Groq API (`llama-3.3-70b-versatile`, `llama-3.1-8b-instant`)
- Streamlit

## Setup & Installation
1. Navigate to the `python_assignment` directory and create a virtual environment:
   ```bash
   python -m venv .venv
   source .venv/bin/activate  # On Windows: .venv\Scripts\activate
   ```
2. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Configure your Groq API key in `.env`:
   ```bash
   cp .env.example .env
   # Edit .env and set GROQ_API_KEY=your_actual_key
   ```
4. Run the Streamlit app:
   ```bash
   streamlit run app.py
   ```

## Sample Questions
- **Factual**: *"What is the admission eligibility for Computer Science?"*
- **Paraphrased**: *"Which academic programs can students study?"*
- **Out-of-Dataset (Refusal)**: *"What is the weather near the college today?"*
- **Grounding Trap (Refusal)**: *"What is the hostel fee for international students?"*
