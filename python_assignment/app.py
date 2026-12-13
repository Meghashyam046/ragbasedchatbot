"""Streamlit interface for the RAG-Based Dataset Chatbot."""

from pathlib import Path
import tempfile
from dotenv import load_dotenv
import streamlit as st
from src.chatbot import DatasetRagChatbot
from src.llm import SUPPORTED_GROQ_MODELS

load_dotenv()

DEFAULT_DATASET = Path(__file__).resolve().parent.parent / "data" / "college_faq.csv"
if not DEFAULT_DATASET.exists():
    DEFAULT_DATASET = Path(__file__).resolve().parent / "data" / "college_faq.csv"

st.set_page_config(page_title="RAG Dataset Chatbot", layout="wide")
st.title("RAG-Based Dataset Chatbot")
st.caption(
    "Answers user questions strictly from the supplied CSV/JSON dataset using Sentence Transformers, FAISS, and Groq."
)


@st.cache_resource(show_spinner="Indexing dataset embeddings in FAISS...")
def load_chatbot(
    dataset_path_str: str,
    model_name: str,
    top_k: int,
    threshold: float,
) -> DatasetRagChatbot:
    return DatasetRagChatbot(
        dataset_path=dataset_path_str,
        llm_model=model_name,
        top_k=top_k,
        similarity_threshold=threshold,
    )


with st.sidebar:
    st.header("Configuration")
    selected_model = st.selectbox("Groq LLM Model", SUPPORTED_GROQ_MODELS, index=0)
    top_k = st.slider("Top-K Retrieved Records", min_value=1, max_value=6, value=3)
    threshold = st.slider(
        "Similarity Threshold", min_value=0.10, max_value=0.80, value=0.40, step=0.05
    )

    uploaded_file = st.file_uploader(
        "Upload custom CSV or JSON dataset", type=["csv", "json"]
    )

    if uploaded_file is not None:
        suffix = Path(uploaded_file.name).suffix
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(uploaded_file.getvalue())
            active_dataset_path = tmp.name
    else:
        active_dataset_path = str(DEFAULT_DATASET)

    if st.button("Clear Chat History"):
        st.session_state["messages"] = []
        st.rerun()

try:
    bot = load_chatbot(active_dataset_path, selected_model, top_k, threshold)
    st.sidebar.success(
        f"Indexed {bot.stats['clean_count']} clean records "
        f"({bot.stats['removed_empty']} empty, {bot.stats['removed_duplicates']} duplicates removed)."
    )
except Exception as exc:
    st.error(f"Initialization error: {exc}")
    st.stop()

if "messages" not in st.session_state:
    st.session_state["messages"] = []

for msg in st.session_state["messages"]:
    with st.chat_message(msg["role"]):
        st.markdown(msg["content"])
        if msg["role"] == "assistant" and msg.get("sources"):
            with st.expander(f"Retrieved Sources (Top Score: {msg['top_similarity']:.3f})"):
                for src in msg["sources"]:
                    status = "Accepted" if src["similarity"] >= threshold else "Below Threshold"
                    st.markdown(
                        f"**Row {src['row_index']} · {src['category']} · Similarity {src['similarity']:.3f} ({status})**\n\n{src['text']}"
                    )

question = st.chat_input("Ask a question about the dataset...")
if question:
    st.session_state["messages"].append({"role": "user", "content": question})
    with st.chat_message("user"):
        st.markdown(question)

    with st.chat_message("assistant"):
        with st.spinner("Retrieving relevant records and generating grounded answer..."):
            try:
                reply = bot.ask(question)
                st.markdown(reply.answer)
                serialized_sources = [
                    {
                        "row_index": hit.chunk.row_index,
                        "category": hit.chunk.category,
                        "similarity": hit.similarity,
                        "text": hit.chunk.text,
                    }
                    for hit in reply.sources
                ]
                if serialized_sources:
                    with st.expander(
                        f"Retrieved Sources (Top Score: {reply.top_similarity:.3f})"
                    ):
                        for src in serialized_sources:
                            status = (
                                "Accepted"
                                if src["similarity"] >= threshold
                                else "Below Threshold"
                            )
                            st.markdown(
                                f"**Row {src['row_index']} · {src['category']} · Similarity {src['similarity']:.3f} ({status})**\n\n{src['text']}"
                            )
                st.session_state["messages"].append(
                    {
                        "role": "assistant",
                        "content": reply.answer,
                        "top_similarity": reply.top_similarity,
                        "sources": serialized_sources,
                    }
                )
            except Exception as exc:
                st.error(f"Failed to generate response: {exc}")
