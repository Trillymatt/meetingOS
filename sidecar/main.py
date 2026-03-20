"""
MeetingOS — Speaker Recognition Sidecar (FastAPI)

Provides speaker enrolment and identification endpoints.
Currently returns mock embeddings and matches; swap in a real
pyannote.audio model by following the TODO comments below.

Run with:
    uvicorn main:app --port 8321
"""

import uuid
from io import BytesIO
from typing import Optional

import numpy as np
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ---- App setup ----

app = FastAPI(
    title="MeetingOS Speaker Sidecar",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---- In-memory speaker store (mock) ----

EMBEDDING_DIM = 192

# {speaker_id: {"name": str, "embedding": np.ndarray}}
_speakers: dict[str, dict] = {}

# TODO: Replace with real pyannote.audio model loading
# from pyannote.audio import Model, Inference
# _model = Model.from_pretrained("pyannote/embedding", use_auth_token="YOUR_HF_TOKEN")
# _inference = Inference(_model, window="whole")
_model_loaded = False


# ---- Pydantic models ----

class HealthResponse(BaseModel):
    status: str
    model_loaded: bool


class EnrollResponse(BaseModel):
    speaker_id: str
    name: str
    embedding: list[float]


class SpeakerMatch(BaseModel):
    speaker_id: str
    name: str
    confidence: float


class IdentifyResponse(BaseModel):
    match: Optional[SpeakerMatch] = None


# ---- Helpers ----

def _extract_embedding(audio_bytes: bytes) -> np.ndarray:
    """
    Extract a voice embedding from raw audio bytes.

    Currently returns a random L2-normalised vector.
    """
    # TODO: Replace with real pyannote.audio inference
    # waveform, sample_rate = torchaudio.load(BytesIO(audio_bytes))
    # embedding = _inference({"waveform": waveform, "sample_rate": sample_rate})
    # return embedding / np.linalg.norm(embedding)

    vec = np.random.randn(EMBEDDING_DIM).astype(np.float32)
    norm = np.linalg.norm(vec)
    if norm > 0:
        vec /= norm
    return vec


def _cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    """Cosine similarity between two L2-normalised vectors (= dot product)."""
    return float(np.dot(a, b))


# ---- Endpoints ----

@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(status="ok", model_loaded=_model_loaded)


@app.post("/enroll", response_model=EnrollResponse)
async def enroll(
    audio: UploadFile = File(...),
    name: str = Form(...),
) -> EnrollResponse:
    """
    Enrol a new speaker.

    Accepts an audio sample (any common format) and a display name.
    Returns the assigned speaker_id and the extracted embedding.
    """
    audio_bytes = await audio.read()
    if len(audio_bytes) == 0:
        raise HTTPException(status_code=400, detail="Audio file is empty")

    embedding = _extract_embedding(audio_bytes)
    speaker_id = str(uuid.uuid4())

    _speakers[speaker_id] = {
        "name": name,
        "embedding": embedding,
    }

    return EnrollResponse(
        speaker_id=speaker_id,
        name=name,
        embedding=embedding.tolist(),
    )


@app.post("/identify", response_model=IdentifyResponse)
async def identify(
    audio: UploadFile = File(...),
) -> IdentifyResponse:
    """
    Identify the speaker in an audio clip.

    Compares the extracted embedding against all enrolled speakers
    and returns the closest match (if similarity exceeds the threshold).
    """
    audio_bytes = await audio.read()
    if len(audio_bytes) == 0:
        raise HTTPException(status_code=400, detail="Audio file is empty")

    if not _speakers:
        return IdentifyResponse(match=None)

    query_embedding = _extract_embedding(audio_bytes)

    best_id: str | None = None
    best_sim: float = -1.0

    for sid, info in _speakers.items():
        sim = _cosine_similarity(query_embedding, info["embedding"])
        if sim > best_sim:
            best_sim = sim
            best_id = sid

    # TODO: Replace with a tuned threshold for real embeddings
    SIMILARITY_THRESHOLD = 0.4

    if best_id is not None and best_sim >= SIMILARITY_THRESHOLD:
        return IdentifyResponse(
            match=SpeakerMatch(
                speaker_id=best_id,
                name=_speakers[best_id]["name"],
                confidence=round(best_sim, 4),
            )
        )

    return IdentifyResponse(match=None)
