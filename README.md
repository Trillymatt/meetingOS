# MeetingOS

Meeting intelligence app — record, transcribe, extract insights, and execute follow-up actions automatically.

Built with Electron + React + TypeScript + Supabase + Claude API.

## Prerequisites

- Node.js 18+
- Python 3.10+ (for speaker recognition sidecar)
- Supabase project (local or hosted)
- API keys for Anthropic and Deepgram (optional — mock mode works without them)

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in your API keys in `.env`. The app runs in mock mode for any missing key.

### 3. Set up Supabase

Apply the database migration:

```bash
# If using Supabase CLI with local dev:
supabase db reset

# Or apply manually:
# Copy contents of supabase/migrations/001_initial_schema.sql
# and run in Supabase SQL Editor
```

### 4. Run the Python sidecar (optional, recommended for speaker work)

The speaker recognition sidecar provides pyannote-compatible HTTP interfaces (`/v1/enroll`, `/v1/identify`, `/v1/process-meeting`) with mocked responses. See [sidecar/README.md](sidecar/README.md) for details.

```bash
cd sidecar
python -m venv venv
source venv/bin/activate  # or `venv\Scripts\activate` on Windows
pip install -r requirements.txt
uvicorn main:app --port 8321
```

To run real pyannote models, configure sidecar env vars from `sidecar/.env.example` and set `PYANNOTE_ENABLED=true`.

### 5. Start the app

```bash
npm run dev
```

This runs both the Vite dev server (renderer) and Electron concurrently.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev mode (renderer + Electron) |
| `npm run dev:renderer` | Start Vite dev server only |
| `npm run dev:electron` | Start Electron only (requires renderer running) |
| `npm run build` | Build renderer and Electron for production |
| `npm run package` | Build and package as distributable |
| `npm run typecheck` | Run TypeScript type checking |

## Architecture

```
src/
├── main/                  # Electron main process
│   ├── main.ts           # Window creation, IPC handlers
│   └── preload.ts        # Context bridge API
├── renderer/              # React frontend
│   ├── App.tsx           # Router setup
│   ├── components/
│   │   ├── layout/       # AppLayout, Sidebar
│   │   ├── screens/      # Full page views
│   │   └── ui/           # Reusable components
│   ├── stores/           # Zustand state management
│   └── styles/           # Global CSS
├── services/
│   ├── anthropic.ts      # Claude API client (streaming, retry, token logging)
│   ├── claude/           # Meeting extraction logic
│   ├── supabase/         # Database client and queries
│   ├── agents/           # Integration agent modules
│   │   ├── modules/      # Per-integration handlers
│   │   └── orchestrator.ts
│   ├── audio.ts          # Audio capture
│   ├── transcription/    # Deepgram STT + mock
│   └── speakers/         # Speaker recognition
├── config/               # Meeting types, integrations
└── shared/               # TypeScript type definitions
sidecar/                   # Python FastAPI for speaker recognition
supabase/migrations/       # Database schema
```

## Meeting Types

MeetingOS supports 9 meeting types, each with custom extraction schemas and pre-staged agent actions:

- Sales Call
- Customer Discovery
- Sprint Planning
- 1-on-1
- Team Standup
- Design Review
- Interview
- Board Meeting
- Incident Review

## Integrations

Agent actions can be dispatched to:

- Gmail (draft/send emails)
- Google Calendar (create events)
- Slack (post messages)
- Linear (create issues)
- Notion (create pages)
- HubSpot (update CRM)
- Salesforce (log activities)
- Figma (add comments)

All integrations are currently mocked. Connect via Settings to enable real OAuth flows.

## Environment Variables

See [.env.example](.env.example) for the full list. Key variables:

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_ANTHROPIC_API_KEY` | No | Claude API key for AI extraction |
| `VITE_DEEPGRAM_API_KEY` | No | Deepgram key for live transcription |
| `VITE_OPENAI_API_KEY` | No | Whisper fallback key |
| `VITE_SUPABASE_URL` | Yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Supabase anonymous key |
| `VITE_SPEAKER_SIDECAR_ENABLED` | No | Set to `true` to use sidecar speaker endpoints |
| `VITE_SPEAKER_SIDECAR_URL` | No | Sidecar base URL, defaults to `http://localhost:8321` |

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS, Zustand, React Router
- **Desktop**: Electron
- **AI**: Claude API (@anthropic-ai/sdk)
- **Database**: Supabase (PostgreSQL + pgvector)
- **Transcription**: Deepgram (with mock fallback)
- **Speaker Recognition**: pyannote.audio via Python sidecar (with mock fallback)
- **Build**: Vite, electron-builder
