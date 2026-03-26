# MeetingOS Speaker Recognition Sidecar

A lightweight FastAPI service that scaffolds the `pyannote.audio` speaker backend contract with mocked responses for local development.

Implemented interfaces:
- speaker enrollment
- speaker identification
- embedding extraction
- meeting diarization pipeline entrypoint
- server-side transcription proxy (Deepgram -> Whisper)
- server-side Claude proxy (Anthropic Messages API)

## Quick start

```bash
cd sidecar

# Create a virtual environment and install dependencies
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Start the server
uvicorn main:app --port 8321
```

The API will be available at `http://localhost:8321`. Interactive docs are served at `http://localhost:8321/docs`.

## Hosted backend mode for downloaded desktop builds

To avoid shipping provider secrets in Electron renderer code, host this sidecar and keep API keys only on the server:

```bash
export ANTHROPIC_API_KEY=...
export DEEPGRAM_API_KEY=...
export OPENAI_API_KEY=... # optional Whisper fallback
export CORS_ALLOW_ORIGINS=*
```

Then set this in desktop app `.env`:

```bash
VITE_BACKEND_API_URL=https://your-sidecar-domain
```

When `VITE_BACKEND_API_URL` is set, the app routes transcription + Claude extraction through the sidecar.

## Real pyannote mode

The sidecar boots in mock mode by default. To run real embeddings + diarization:

```bash
export PYANNOTE_ENABLED=true
export PYANNOTE_HF_TOKEN=your_huggingface_token
# Optional overrides
export PYANNOTE_EMBEDDING_MODEL=pyannote/embedding
export PYANNOTE_DIARIZATION_MODEL=pyannote/speaker-diarization-3.1
export PYANNOTE_MATCH_THRESHOLD=0.85
```

Then start:

```bash
uvicorn main:app --port 8321
```

Check mode with:

```bash
curl http://localhost:8321/v1/health
```

## API versioning

Use `/v1/*` routes for new integrations. Legacy routes (`/health`, `/enroll`, `/identify`) remain for backward compatibility.

## Endpoints

### `GET /v1/health`

Returns service status.

```json
{
  "status": "ok",
  "mode": "mock | pyannote",
  "model_loaded": false,
  "embedding_dimensions": 192,
  "enrolled_speakers": 0
}
```

### `GET /v1/speakers`

Returns currently enrolled mock speakers.

```json
{
  "speakers": [
    { "speaker_id": "uuid", "name": "Alice", "sample_count": 1 }
  ]
}
```

### `POST /v1/embedding`

Extract a mock deterministic embedding for an audio sample.

| Field   | Type          | Description                      |
| ------- | ------------- | -------------------------------- |
| `audio` | file (binary) | Audio sample (wav, webm, etc.)  |

Response:

```json
{
  "embedding": [0.012, -0.034, ...],
  "dimensions": 192
}
```

### `POST /v1/enroll`

Enrol a new speaker from an audio sample.

| Field   | Type           | Description               |
| ------- | -------------- | ------------------------- |
| `audio` | file (binary)  | Audio sample (wav, webm, etc.) |
| `name`  | string (form)  | Display name for the speaker   |

Response:

```json
{
  "speaker_id": "uuid",
  "name": "Alice",
  "sample_count": 1,
  "embedding": [0.012, -0.034, ...]
}
```

### `POST /v1/identify`

Identify the speaker in an audio clip against all enrolled speakers.

| Field   | Type          | Description          |
| ------- | ------------- | -------------------- |
| `audio` | file (binary) | Audio clip to match  |

Response (match found):

```json
{
  "match": {
    "speaker_id": "uuid",
    "name": "Alice",
    "confidence": 0.87
  }
}
```

Response (no match):

```json
{ "match": null }
```

### `POST /v1/process-meeting`

Scaffold endpoint for the future pyannote diarization pipeline. For now it returns deterministic mock diarization segments and enrolled speakers.

| Field | Type | Description |
|---|---|---|
| `audio` | file (binary) | Meeting audio |
| `meeting_id` | string (form) | Optional meeting id |
| `enrollment_window_seconds` | integer (form) | Optional, defaults to 60 |

Response:

```json
{
  "meeting_id": "m-123",
  "mode": "mock",
  "speakers": [{ "speaker_id": "uuid", "name": "Alice", "sample_count": 1 }],
  "segments": [
    { "speaker_id": "SPEAKER_0", "start": 0.0, "end": 3.2, "text": "[mock] Segment 1 utterance", "confidence": 0.85 }
  ],
  "notes": "Mock response. enrollment_window_seconds=60"
}
```

### `POST /v1/transcribe`

Server-side transcription endpoint for packaged clients.
Priority is Deepgram first, then Whisper fallback.

| Field | Type | Description |
|---|---|---|
| `audio` | file (binary) | Meeting audio |

Response:

```json
{
  "source": "deepgram",
  "segments": [
    { "speaker_id": "SPEAKER_0", "text": "Hello team", "start_time": 0.0, "end_time": 1.9, "confidence": 0.94 }
  ]
}
```

### `POST /v1/anthropic/messages`

Server-side Claude proxy endpoint.

Request body:

```json
{
  "system_prompt": "...",
  "user_content": "...",
  "max_tokens": 4096,
  "model": "claude-sonnet-4-5"
}
```

Response:

```json
{
  "text": "...",
  "model": "claude-sonnet-4-5"
}
```

## Swapping in a real pyannote.audio model

Real-mode loading is already implemented in `main.py`. You only need to set:
- `PYANNOTE_ENABLED=true`
- `PYANNOTE_HF_TOKEN`

If loading fails, sidecar auto-falls back to `mode=mock` and exposes the reason in `model_error` from `/v1/health`.

## Deploy on AWS App Runner

This is the closest flow to "set env vars in AWS console" and share one backend with all desktop downloads.

### 1) Build and push container (ECR)

```bash
cd sidecar

aws ecr create-repository --repository-name meetingos-sidecar

aws ecr get-login-password --region <aws-region> \
  | docker login --username AWS --password-stdin <account-id>.dkr.ecr.<aws-region>.amazonaws.com

docker build -t meetingos-sidecar .
docker tag meetingos-sidecar:latest <account-id>.dkr.ecr.<aws-region>.amazonaws.com/meetingos-sidecar:latest
docker push <account-id>.dkr.ecr.<aws-region>.amazonaws.com/meetingos-sidecar:latest
```

### 2) Create App Runner service

- Source: **Container registry**
- Provider: **Amazon ECR**
- Image URI: your `meetingos-sidecar:latest`
- Port: `8000`
- Health check path: `/v1/health`

### 3) Set App Runner environment variables

Required:

- `ANTHROPIC_API_KEY`
- `DEEPGRAM_API_KEY`
- `CORS_ALLOW_ORIGINS` (for desktop app, `*` is easiest to start)

Optional:

- `OPENAI_API_KEY`
- `PYANNOTE_ENABLED` (`true` to enable real pyannote)
- `PYANNOTE_HF_TOKEN`
- `PYANNOTE_EMBEDDING_MODEL`
- `PYANNOTE_DIARIZATION_MODEL`
- `PYANNOTE_MATCH_THRESHOLD`
- `PYANNOTE_EMBEDDING_DIM`

### 4) Point desktop app to App Runner URL

In the app `.env` used for the distributed build:

```bash
VITE_BACKEND_API_URL=https://<your-apprunner-url>
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

Do not ship Anthropic/Deepgram/OpenAI secrets in desktop `VITE_*` vars for production downloads.

### 5) Smoke tests

```bash
curl https://<your-apprunner-url>/v1/health
curl -X POST https://<your-apprunner-url>/v1/anthropic/messages \
  -H "Content-Type: application/json" \
  -d '{"system_prompt":"Reply with OK","user_content":"OK","max_tokens":32,"model":"claude-sonnet-4-5"}'
```
