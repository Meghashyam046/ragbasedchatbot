"""Groq LLM client enforcing strict context-grounded answer generation."""

import os
from groq import Groq

FALLBACK_ANSWER = "I could not find this information in the provided dataset."
SUPPORTED_GROQ_MODELS = [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
]

SYSTEM_PROMPT = f"""You are a strictly grounded dataset question-answering assistant.
Answer using ONLY the retrieved context provided in the user prompt.
Do NOT use general knowledge, assumptions, or external facts.
If the retrieved context does not contain the exact answer to the user's question, respond with EXACTLY:
"{FALLBACK_ANSWER}"
"""


class GroqGroundedLLM:
    """Generates answers via Groq chat completions strictly bounded to retrieved context."""

    def __init__(self, model: str = SUPPORTED_GROQ_MODELS[0]) -> None:
        api_key = os.getenv("GROQ_API_KEY")
        if not api_key:
            raise EnvironmentError(
                "GROQ_API_KEY environment variable is missing. Set it in .env before running."
            )
        self.client = Groq(api_key=api_key)
        self.model = model

    def generate_answer(self, question: str, context_blocks: list[str]) -> str:
        if not context_blocks:
            return FALLBACK_ANSWER

        joined_context = "\n\n".join(context_blocks)
        user_prompt = (
            f"RETRIEVED DATASET CONTEXT:\n{joined_context}\n\n"
            f"USER QUESTION:\n{question}\n\n"
            f'Answer using only the retrieved context above. If the context does not contain the answer, reply with exactly: "{FALLBACK_ANSWER}"'
        )

        completion = self.client.chat.completions.create(
            model=self.model,
            temperature=0.0,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
        )

        text = (completion.choices[0].message.content or "").strip()
        return text if text else FALLBACK_ANSWER
