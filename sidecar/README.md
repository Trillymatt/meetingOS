# MeetingOS Speaker Recognition Sidecar

A lightweight FastAPI service that handles speaker enrolment and identification. Ships with mock embeddings so the full MeetingOS pipeline can be developed end-to-end without a GPU or model weights.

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

## Endpoints

### `GET /health`

Returns service status.

```json
{ "status": "ok", "model_loaded": false }
```

### `POST /enroll`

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
  "embedding": [0.012, -0.034, ...]
}
```

### `POST /identify`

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

## Swapping in a real pyannote.audio model

1. Install additional dependencies:

   ```bash
   pip install pyannote.audio torch torchaudio
   ```

2. In `main.py`, uncomment the model-loading block near the top:

   ```python
   from pyannote.audio import Model, Inference
   _model = Model.from_pretrained("pyannote/embedding", use_auth_token="YOUR_HF_TOKEN")
   _inference = Inference(_model, window="whole")
   _model_loaded = True
   ```

3. In `_extract_embedding()`, uncomment the real inference lines and remove the random-vector fallback:

   ```python
   waveform, sample_rate = torchaudio.load(BytesIO(audio_bytes))
   embedding = _inference({"waveform": waveform, "sample_rate": sample_rate})
   return embedding / np.linalg.norm(embedding)
   ```

4. Tune `SIMILARITY_THRESHOLD` in the `/identify` endpoint (real embeddings typically need a threshold around 0.7-0.85).
