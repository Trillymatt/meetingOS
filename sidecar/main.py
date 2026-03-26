"""
MeetingOS — Speaker Recognition Sidecar (FastAPI)

Real-mode capable pyannote.audio sidecar with automatic mock fallback.

Run with:
    uvicorn main:app --port 8321
"""

import hashlib
import json
import os
import tempfile
import urllib.error
import urllib.request
import uuid
from typing import Optional

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# ---- App setup ----

app = FastAPI(title="MeetingOS Speaker Sidecar", version="0.3.0")

_cors_allow_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ALLOW_ORIGINS", "*").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_allow_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---- In-memory speaker store (mock) ----

EMBEDDING_DIM = int(os.getenv("PYANNOTE_EMBEDDING_DIM", "192"))
SIMILARITY_THRESHOLD = float(os.getenv("PYANNOTE_MATCH_THRESHOLD", "0.85"))

# {speaker_id: {"name": str, "embedding": np.ndarray}}
_speakers: dict[str, dict] = {}

_mode = "mock"
_model_loaded = False
_model_error: str | None = None
_embedding_inference = None
_diarization_pipeline = None


def _init_pyannote_models() -> None:
    """Attempt to initialize pyannote models, falling back to mock mode on failure."""
    global _mode, _model_loaded, _model_error, _embedding_inference, _diarization_pipeline

    enabled = os.getenv("PYANNOTE_ENABLED", "false").lower() == "true"
    hf_token = os.getenv("PYANNOTE_HF_TOKEN")
    embedding_model = os.getenv("PYANNOTE_EMBEDDING_MODEL", "pyannote/embedding")
    diarization_model = os.getenv("PYANNOTE_DIARIZATION_MODEL", "pyannote/speaker-diarization-3.1")
    if not enabled:
        _mode = "mock"
        _model_loaded = False
        return

    if not hf_token:
        _mode = "mock"
        _model_loaded = False
        _model_error = "PYANNOTE_ENABLED=true but PYANNOTE_HF_TOKEN is not set"
        return

    try:
        from pyannote.audio import Inference, Model, Pipeline
        import torch

        model = Model.from_pretrained(embedding_model, use_auth_token=hf_token)
        _embedding_inference = Inference(model, window="whole")
        _diarization_pipeline = Pipeline.from_pretrained(diarization_model, use_auth_token=hf_token)

        if torch.cuda.is_available():
            _embedding_inference.to(torch.device("cuda"))
            _diarization_pipeline.to(torch.device("cuda"))

        _mode = "pyannote"
        _model_loaded = True
        _model_error = None
    except Exception as err:
        _mode = "mock"
        _model_loaded = False
        _model_error = str(err)


_init_pyannote_models()


# ---- Pydantic models ----

class HealthResponse(BaseModel):
    status: str
    mode: str
    model_loaded: bool
    model_error: Optional[str] = None
    embedding_dimensions: int
    enrolled_speakers: int


class EnrollResponse(BaseModel):
    speaker_id: str
    name: str
    sample_count: int
    embedding: list[float]


class SpeakerMatch(BaseModel):
    speaker_id: str
    name: str
    confidence: float


class IdentifyResponse(BaseModel):
    match: Optional[SpeakerMatch] = None


class EmbeddingResponse(BaseModel):
    embedding: list[float]
    dimensions: int


class SpeakerRecord(BaseModel):
    speaker_id: str
    name: str
    sample_count: int = 1


class SpeakerListResponse(BaseModel):
    speakers: list[SpeakerRecord]


class DiarizationSegment(BaseModel):
    speaker_id: str
    start: float
    end: float
    text: Optional[str] = None
    confidence: Optional[float] = None


class ProcessMeetingResponse(BaseModel):
    meeting_id: Optional[str] = None
    mode: str = "mock"
    speakers: list[SpeakerRecord]
    speaker_embeddings: dict[str, list[float]] = Field(default_factory=dict)
    segments: list[DiarizationSegment]
    notes: str


class ClaudeProxyRequest(BaseModel):
    system_prompt: str
    user_content: str
    max_tokens: int = 4096
    model: str = "claude-sonnet-4-5"


class ClaudeProxyResponse(BaseModel):
    text: str
    model: str


class TranscriptionSegmentResponse(BaseModel):
    speaker_id: str
    text: str
    start_time: float
    end_time: float
    confidence: float


class TranscriptionProxyResponse(BaseModel):
    source: str
    segments: list[TranscriptionSegmentResponse]


# ---- Helpers ----

def _validate_audio_bytes(audio_bytes: bytes) -> None:
    if len(audio_bytes) == 0:
        raise HTTPException(status_code=400, detail="Audio file is empty")


def _extract_embedding(audio_bytes: bytes) -> np.ndarray:
    """
    Extract a voice embedding from raw audio bytes.

    Real behavior (if pyannote loaded):
    - run pyannote embedding inference on uploaded audio

    Mock fallback:
    - deterministic vector from audio hash
    """
    if _mode == "pyannote" and _embedding_inference is not None:
        tmp_path = None
        try:
            import torchaudio

            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
                tmp.write(audio_bytes)
                tmp_path = tmp.name

            waveform, sample_rate = torchaudio.load(tmp_path)
            embedding = _embedding_inference(
                {"waveform": waveform, "sample_rate": sample_rate}
            )
            vec = np.asarray(embedding).astype(np.float32).squeeze()
            norm = np.linalg.norm(vec)
            if norm > 0:
                vec /= norm
            return vec
        finally:
            if tmp_path and os.path.exists(tmp_path):
                os.remove(tmp_path)
    digest = hashlib.sha256(audio_bytes).digest()
    seed = int.from_bytes(digest[:8], "big", signed=False)
    rng = np.random.default_rng(seed)
    vec = rng.standard_normal(EMBEDDING_DIM).astype(np.float32)
    norm = np.linalg.norm(vec)
    if norm > 0:
        vec /= norm
    return vec


def _cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    """Cosine similarity between two L2-normalised vectors (= dot product)."""
    return float(np.dot(a, b))


def _speaker_records() -> list[SpeakerRecord]:
    return [
        SpeakerRecord(speaker_id=sid, name=info["name"], sample_count=1)
        for sid, info in _speakers.items()
    ]


def _mock_diarization_segments(audio_bytes: bytes) -> list[DiarizationSegment]:
    """
    Generate stable mock diarization segments from audio bytes.
    This keeps response shapes close to production without requiring models.
    """
    digest = hashlib.sha256(audio_bytes).digest()
    speaker_count = 1 + (digest[0] % 3)
    segment_count = 4 + (digest[1] % 5)

    segments: list[DiarizationSegment] = []
    current = 0.0
    for i in range(segment_count):
        duration = 2.5 + (digest[(2 + i) % len(digest)] % 15) / 10.0
        end = current + duration
        speaker_idx = i % speaker_count
        segments.append(
            DiarizationSegment(
                speaker_id=f"SPEAKER_{speaker_idx}",
                start=round(current, 2),
                end=round(end, 2),
                text=f"[mock] Segment {i + 1} utterance",
                confidence=0.85 + (speaker_idx * 0.03),
            )
        )
        current = end
    return segments


def _mock_speaker_embeddings(
    audio_bytes: bytes, segments: list[DiarizationSegment]
) -> dict[str, list[float]]:
    speaker_ids = sorted({segment.speaker_id for segment in segments})
    embeddings: dict[str, list[float]] = {}
    for speaker_id in speaker_ids:
        vec = _extract_embedding(audio_bytes + speaker_id.encode("utf-8"))
        embeddings[speaker_id] = vec.tolist()
    return embeddings


def _run_diarization(
    audio_bytes: bytes,
) -> tuple[list[DiarizationSegment], dict[str, list[float]]]:
    """Run real pyannote diarization when available; otherwise use mock segments+embeddings."""
    if _mode != "pyannote" or _diarization_pipeline is None:
        segments = _mock_diarization_segments(audio_bytes)
        return segments, _mock_speaker_embeddings(audio_bytes, segments)

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        diarization = _diarization_pipeline(tmp_path)
        label_to_id: dict[str, str] = {}
        next_index = 0
        segments: list[DiarizationSegment] = []

        for turn, _, label in diarization.itertracks(yield_label=True):
            if label not in label_to_id:
                label_to_id[label] = f"SPEAKER_{next_index}"
                next_index += 1
            segments.append(
                DiarizationSegment(
                    speaker_id=label_to_id[label],
                    start=round(float(turn.start), 2),
                    end=round(float(turn.end), 2),
                    text=None,
                    confidence=None,
                )
            )
        # Real per-speaker embeddings:
        # We use the first available segment for each speaker and extract an embedding from that audio slice.
        speaker_embeddings: dict[str, list[float]] = {}
        try:
            import torchaudio

            waveform, sample_rate = torchaudio.load(tmp_path)
            duration_seconds = waveform.shape[1] / float(sample_rate)
            segment_by_speaker: dict[str, tuple[float, float]] = {}
            for segment in segments:
                if segment.speaker_id not in segment_by_speaker:
                    segment_by_speaker[segment.speaker_id] = (segment.start, segment.end)

            for speaker_id, (start, end) in segment_by_speaker.items():
                start_i = max(0, int(start * sample_rate))
                end_i = min(waveform.shape[1], int(end * sample_rate))
                if end_i <= start_i:
                    end_i = min(waveform.shape[1], start_i + int(min(1.5, duration_seconds) * sample_rate))
                if end_i <= start_i:
                    continue
                speaker_waveform = waveform[:, start_i:end_i]
                embedding = _embedding_inference(
                    {"waveform": speaker_waveform, "sample_rate": sample_rate}
                )
                vec = np.asarray(embedding).astype(np.float32).squeeze()
                norm = np.linalg.norm(vec)
                if norm > 0:
                    vec /= norm
                speaker_embeddings[speaker_id] = vec.tolist()
        except Exception:
            speaker_embeddings = _mock_speaker_embeddings(audio_bytes, segments)

        return segments, speaker_embeddings
    except Exception:
        segments = _mock_diarization_segments(audio_bytes)
        return segments, _mock_speaker_embeddings(audio_bytes, segments)
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)


def _env_first(*keys: str) -> str | None:
    for key in keys:
        value = os.getenv(key)
        if value:
            return value
    return None


def _http_post_json(url: str, payload: dict, headers: dict[str, str]) -> dict:
    req = urllib.request.Request(
        url=url,
        data=json.dumps(payload).encode("utf-8"),
        headers={**headers, "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            body = resp.read().decode("utf-8")
            return json.loads(body)
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8")
        raise HTTPException(status_code=502, detail=f"Upstream error ({err.code}): {detail}")
    except urllib.error.URLError as err:
        raise HTTPException(status_code=502, detail=f"Upstream unavailable: {err.reason}")


def _multipart_form_data(fields: dict[str, str], file_field: str, filename: str, file_bytes: bytes, mime_type: str) -> tuple[bytes, str]:
    boundary = f"----meetingos-{uuid.uuid4().hex}"
    body = bytearray()

    for key, value in fields.items():
        body.extend(f"--{boundary}\r\n".encode("utf-8"))
        body.extend(f'Content-Disposition: form-data; name="{key}"\r\n\r\n'.encode("utf-8"))
        body.extend(str(value).encode("utf-8"))
        body.extend(b"\r\n")

    body.extend(f"--{boundary}\r\n".encode("utf-8"))
    body.extend(
        (
            f'Content-Disposition: form-data; name="{file_field}"; '
            f'filename="{filename}"\r\n'
        ).encode("utf-8")
    )
    body.extend(f"Content-Type: {mime_type}\r\n\r\n".encode("utf-8"))
    body.extend(file_bytes)
    body.extend(b"\r\n")
    body.extend(f"--{boundary}--\r\n".encode("utf-8"))

    return bytes(body), boundary


def _deepgram_transcribe(audio_bytes: bytes, mime_type: str) -> TranscriptionProxyResponse:
    deepgram_key = _env_first("DEEPGRAM_API_KEY", "VITE_DEEPGRAM_API_KEY")
    if not deepgram_key:
        raise HTTPException(status_code=400, detail="DEEPGRAM_API_KEY is not configured on sidecar")

    url = "https://api.deepgram.com/v1/listen?diarize=true&punctuate=true&model=nova-2&smart_format=true"
    req = urllib.request.Request(
        url=url,
        data=audio_bytes,
        headers={
            "Authorization": f"Token {deepgram_key}",
            "Content-Type": mime_type or "audio/webm",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8")
        raise HTTPException(status_code=502, detail=f"Deepgram error ({err.code}): {detail}")
    except urllib.error.URLError as err:
        raise HTTPException(status_code=502, detail=f"Deepgram unavailable: {err.reason}")

    words = (
        payload.get("results", {})
        .get("channels", [{}])[0]
        .get("alternatives", [{}])[0]
        .get("words", [])
    )
    if not words:
        return TranscriptionProxyResponse(source="deepgram", segments=[])

    segments: list[TranscriptionSegmentResponse] = []
    current_speaker = None
    current_words: list[dict] = []
    for word in words:
        speaker = word.get("speaker", 0)
        if current_speaker is not None and speaker != current_speaker and current_words:
            text = " ".join([w.get("punctuated_word") or w.get("word", "") for w in current_words]).strip()
            conf = [float(w.get("confidence", 0.9)) for w in current_words]
            segments.append(
                TranscriptionSegmentResponse(
                    speaker_id=f"SPEAKER_{current_speaker}",
                    text=text,
                    start_time=float(current_words[0].get("start", 0)),
                    end_time=float(current_words[-1].get("end", 0)),
                    confidence=sum(conf) / max(1, len(conf)),
                )
            )
            current_words = []

        current_speaker = speaker
        current_words.append(word)

    if current_words:
        text = " ".join([w.get("punctuated_word") or w.get("word", "") for w in current_words]).strip()
        conf = [float(w.get("confidence", 0.9)) for w in current_words]
        segments.append(
            TranscriptionSegmentResponse(
                speaker_id=f"SPEAKER_{current_speaker}",
                text=text,
                start_time=float(current_words[0].get("start", 0)),
                end_time=float(current_words[-1].get("end", 0)),
                confidence=sum(conf) / max(1, len(conf)),
            )
        )

    return TranscriptionProxyResponse(source="deepgram", segments=segments)


def _whisper_transcribe(audio_bytes: bytes, mime_type: str) -> TranscriptionProxyResponse:
    openai_key = _env_first("OPENAI_API_KEY", "VITE_OPENAI_API_KEY")
    if not openai_key:
        raise HTTPException(status_code=400, detail="OPENAI_API_KEY is not configured on sidecar")

    body, boundary = _multipart_form_data(
        fields={
            "model": "whisper-1",
            "response_format": "verbose_json",
            "timestamp_granularities[]": "segment",
        },
        file_field="file",
        filename="audio.webm",
        file_bytes=audio_bytes,
        mime_type=mime_type or "audio/webm",
    )
    req = urllib.request.Request(
        url="https://api.openai.com/v1/audio/transcriptions",
        data=body,
        headers={
            "Authorization": f"Bearer {openai_key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8")
        raise HTTPException(status_code=502, detail=f"Whisper error ({err.code}): {detail}")
    except urllib.error.URLError as err:
        raise HTTPException(status_code=502, detail=f"Whisper unavailable: {err.reason}")

    segments = [
        TranscriptionSegmentResponse(
            speaker_id="SPEAKER_0",
            text=(seg.get("text", "") or "").strip(),
            start_time=float(seg.get("start", 0)),
            end_time=float(seg.get("end", 0)),
            confidence=float(np.exp(seg.get("avg_logprob", -0.1))) if seg.get("avg_logprob") is not None else 0.9,
        )
        for seg in payload.get("segments", [])
    ]
    return TranscriptionProxyResponse(source="whisper", segments=segments)


# ---- Endpoints (v1) ----

@app.get("/v1/health", response_model=HealthResponse)
async def health_v1() -> HealthResponse:
    return HealthResponse(
        status="ok",
        mode=_mode,
        model_loaded=_model_loaded,
        model_error=_model_error,
        embedding_dimensions=EMBEDDING_DIM,
        enrolled_speakers=len(_speakers),
    )


@app.get("/v1/speakers", response_model=SpeakerListResponse)
async def list_speakers() -> SpeakerListResponse:
    return SpeakerListResponse(speakers=_speaker_records())


@app.post("/v1/embedding", response_model=EmbeddingResponse)
async def embedding(audio: UploadFile = File(...)) -> EmbeddingResponse:
    audio_bytes = await audio.read()
    _validate_audio_bytes(audio_bytes)
    vec = _extract_embedding(audio_bytes)
    return EmbeddingResponse(embedding=vec.tolist(), dimensions=EMBEDDING_DIM)


@app.post("/v1/enroll", response_model=EnrollResponse)
async def enroll_v1(
    audio: UploadFile = File(...),
    name: str = Form(...),
) -> EnrollResponse:
    audio_bytes = await audio.read()
    _validate_audio_bytes(audio_bytes)

    embedding = _extract_embedding(audio_bytes)
    speaker_id = str(uuid.uuid4())
    _speakers[speaker_id] = {"name": name, "embedding": embedding}

    return EnrollResponse(
        speaker_id=speaker_id,
        name=name,
        sample_count=1,
        embedding=embedding.tolist(),
    )


@app.post("/v1/identify", response_model=IdentifyResponse)
async def identify_v1(audio: UploadFile = File(...)) -> IdentifyResponse:
    audio_bytes = await audio.read()
    _validate_audio_bytes(audio_bytes)

    if not _speakers:
        return IdentifyResponse(match=None)

    query_embedding = _extract_embedding(audio_bytes)
    best_id: str | None = None
    best_sim = -1.0

    for speaker_id, info in _speakers.items():
        sim = _cosine_similarity(query_embedding, info["embedding"])
        if sim > best_sim:
            best_sim = sim
            best_id = speaker_id

    if best_id is not None and best_sim >= SIMILARITY_THRESHOLD:
        return IdentifyResponse(
            match=SpeakerMatch(
                speaker_id=best_id,
                name=_speakers[best_id]["name"],
                confidence=round(best_sim, 4),
            )
        )
    return IdentifyResponse(match=None)


@app.post("/v1/process-meeting", response_model=ProcessMeetingResponse)
async def process_meeting(
    audio: UploadFile = File(...),
    meeting_id: str = Form(default=None),
    enrollment_window_seconds: int = Form(default=60, ge=10, le=300),
) -> ProcessMeetingResponse:
    """
    Scaffold endpoint that mirrors the planned pyannote sidecar contract.
    Returns mock diarization segments and currently enrolled speakers.
    """
    audio_bytes = await audio.read()
    _validate_audio_bytes(audio_bytes)
    segments, speaker_embeddings = _run_diarization(audio_bytes)
    return ProcessMeetingResponse(
        meeting_id=meeting_id,
        mode=_mode,
        speakers=_speaker_records(),
        speaker_embeddings=speaker_embeddings,
        segments=segments,
        notes=f"enrollment_window_seconds={enrollment_window_seconds}",
    )


@app.post("/v1/transcribe", response_model=TranscriptionProxyResponse)
async def transcribe_proxy(audio: UploadFile = File(...)) -> TranscriptionProxyResponse:
    """
    Server-side transcription proxy for packaged clients.
    Priority: Deepgram -> Whisper.
    """
    audio_bytes = await audio.read()
    _validate_audio_bytes(audio_bytes)
    mime_type = audio.content_type or "audio/webm"

    try:
        return _deepgram_transcribe(audio_bytes, mime_type)
    except HTTPException:
        pass

    return _whisper_transcribe(audio_bytes, mime_type)


@app.post("/v1/anthropic/messages", response_model=ClaudeProxyResponse)
async def anthropic_messages_proxy(payload: ClaudeProxyRequest) -> ClaudeProxyResponse:
    """
    Server-side Claude proxy so desktop clients don't embed API keys.
    """
    anthropic_key = _env_first("ANTHROPIC_API_KEY", "VITE_ANTHROPIC_API_KEY")
    if not anthropic_key:
        raise HTTPException(status_code=400, detail="ANTHROPIC_API_KEY is not configured on sidecar")

    upstream = _http_post_json(
        url="https://api.anthropic.com/v1/messages",
        payload={
            "model": payload.model,
            "max_tokens": payload.max_tokens,
            "system": payload.system_prompt,
            "messages": [{"role": "user", "content": payload.user_content}],
        },
        headers={
            "x-api-key": anthropic_key,
            "anthropic-version": "2023-06-01",
        },
    )
    blocks = upstream.get("content", [])
    text = ""
    for block in blocks:
        if block.get("type") == "text":
            text = block.get("text", "")
            break
    if not text:
        raise HTTPException(status_code=502, detail="Anthropic response had no text block")
    return ClaudeProxyResponse(text=text, model=payload.model)


# ---- Backward-compatible routes ----
# Keep these until all app callers switch to /v1/*

@app.get("/health", response_model=HealthResponse)
async def health_legacy() -> HealthResponse:
    return await health_v1()


@app.post("/enroll", response_model=EnrollResponse)
async def enroll_legacy(
    audio: UploadFile = File(...),
    name: str = Form(...),
) -> EnrollResponse:
    return await enroll_v1(audio=audio, name=name)


@app.post("/identify", response_model=IdentifyResponse)
async def identify_legacy(audio: UploadFile = File(...)) -> IdentifyResponse:
    return await identify_v1(audio=audio)
