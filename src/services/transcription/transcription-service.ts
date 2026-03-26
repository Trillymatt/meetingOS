// ============================================================
// MeetingOS — Transcription Service
// ============================================================
// Batch transcription via Deepgram or OpenAI Whisper.
// Falls back to demo transcript when no API keys are configured.
// ============================================================

export interface TranscriptionResult {
  segments: TranscriptionSegment[];
  source: 'deepgram' | 'whisper' | 'demo';
}

export interface TranscriptionSegment {
  speaker_id: string;
  text: string;
  start_time: number;
  end_time: number;
  confidence: number;
}

// ---- API Key Detection ----

const DEEPGRAM_KEY = import.meta.env.VITE_DEEPGRAM_API_KEY as string | undefined;
const OPENAI_KEY = import.meta.env.VITE_OPENAI_API_KEY as string | undefined;
const BACKEND_API_URL = (import.meta.env.VITE_BACKEND_API_URL as string | undefined)?.trim();

export const BACKEND_TRANSCRIPTION_AVAILABLE = !!BACKEND_API_URL;
export const DEEPGRAM_AVAILABLE = !!DEEPGRAM_KEY || BACKEND_TRANSCRIPTION_AVAILABLE;
export const WHISPER_AVAILABLE = !!OPENAI_KEY || BACKEND_TRANSCRIPTION_AVAILABLE;

async function transcribeWithBackend(audioBlob: Blob): Promise<TranscriptionResult> {
  if (!BACKEND_API_URL) {
    throw new Error('BACKEND_API_URL is not configured');
  }

  const formData = new FormData();
  formData.append('audio', audioBlob, 'audio.webm');

  const response = await fetch(`${BACKEND_API_URL.replace(/\/$/, '')}/v1/transcribe`, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Backend transcription error (${response.status}): ${error}`);
  }

  const data = await response.json();
  return {
    segments: Array.isArray(data.segments) ? data.segments : [],
    source: data.source === 'whisper' ? 'whisper' : 'deepgram',
  };
}

// ---- Deepgram Batch API ----

async function transcribeWithDeepgram(audioBlob: Blob): Promise<TranscriptionResult> {
  const response = await fetch(
    'https://api.deepgram.com/v1/listen?diarize=true&punctuate=true&model=nova-2&smart_format=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Token ${DEEPGRAM_KEY}`,
        'Content-Type': audioBlob.type || 'audio/webm',
      },
      body: audioBlob,
    },
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Deepgram API error (${response.status}): ${error}`);
  }

  const data = await response.json();
  const channel = data.results?.channels?.[0];
  const alternatives = channel?.alternatives?.[0];

  if (!alternatives?.words) {
    return { segments: [], source: 'deepgram' };
  }

  // Group words by speaker into segments
  const segments: TranscriptionSegment[] = [];
  let currentSpeaker = -1;
  let currentWords: typeof alternatives.words = [];

  for (const word of alternatives.words) {
    const speaker = word.speaker ?? 0;
    if (speaker !== currentSpeaker && currentWords.length > 0) {
      segments.push({
        speaker_id: `SPEAKER_${currentSpeaker}`,
        text: currentWords.map((w: any) => w.punctuated_word || w.word).join(' '),
        start_time: currentWords[0].start,
        end_time: currentWords[currentWords.length - 1].end,
        confidence: currentWords.reduce((sum: number, w: any) => sum + w.confidence, 0) / currentWords.length,
      });
      currentWords = [];
    }
    currentSpeaker = speaker;
    currentWords.push(word);
  }

  // Flush last segment
  if (currentWords.length > 0) {
    segments.push({
      speaker_id: `SPEAKER_${currentSpeaker}`,
      text: currentWords.map((w: any) => w.punctuated_word || w.word).join(' '),
      start_time: currentWords[0].start,
      end_time: currentWords[currentWords.length - 1].end,
      confidence: currentWords.reduce((sum: number, w: any) => sum + w.confidence, 0) / currentWords.length,
    });
  }

  return { segments, source: 'deepgram' };
}

// ---- OpenAI Whisper API ----

async function transcribeWithWhisper(audioBlob: Blob): Promise<TranscriptionResult> {
  const formData = new FormData();
  formData.append('file', audioBlob, 'audio.webm');
  formData.append('model', 'whisper-1');
  formData.append('response_format', 'verbose_json');
  formData.append('timestamp_granularities[]', 'segment');

  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OPENAI_KEY}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Whisper API error (${response.status}): ${error}`);
  }

  const data = await response.json();

  // Whisper doesn't natively diarize, so all segments get SPEAKER_0
  const segments: TranscriptionSegment[] = (data.segments || []).map(
    (seg: any, _i: number) => ({
      speaker_id: 'SPEAKER_0',
      text: seg.text.trim(),
      start_time: seg.start,
      end_time: seg.end,
      confidence: seg.avg_logprob ? Math.exp(seg.avg_logprob) : 0.9,
    }),
  );

  return { segments, source: 'whisper' };
}

// ---- Demo Transcript ----

const DEMO_TRANSCRIPT: TranscriptionSegment[] = [
  { speaker_id: 'SPEAKER_0', text: "Alright everyone, let's get started. I'm Sarah, head of product. Quick intros first.", start_time: 0, end_time: 4.5, confidence: 0.98 },
  { speaker_id: 'SPEAKER_1', text: "Hey, I'm Marcus from engineering. Good to be here.", start_time: 5, end_time: 8, confidence: 0.97 },
  { speaker_id: 'SPEAKER_2', text: "And I'm Jordan, I lead sales. Looking forward to this.", start_time: 8.5, end_time: 12, confidence: 0.96 },
  { speaker_id: 'SPEAKER_0', text: "Great. So today we're reviewing the Q3 launch timeline. Marcus, where are we on the backend?", start_time: 13, end_time: 19, confidence: 0.97 },
  { speaker_id: 'SPEAKER_1', text: "We're about 80% done. The main blocker is the payment integration — I need Jordan to confirm the Stripe pricing tiers by end of week so we can finalize the API schema.", start_time: 20, end_time: 30, confidence: 0.95 },
  { speaker_id: 'SPEAKER_2', text: "Got it. I'll send those over by Thursday. Also, we need the landing page updated before we can start outreach. That's blocking my team.", start_time: 31, end_time: 39, confidence: 0.96 },
  { speaker_id: 'SPEAKER_0', text: "Okay. Marcus, can you own the landing page update? Target next Wednesday.", start_time: 40, end_time: 45, confidence: 0.97 },
  { speaker_id: 'SPEAKER_1', text: "Sure, I'll handle it.", start_time: 46, end_time: 48, confidence: 0.98 },
  { speaker_id: 'SPEAKER_0', text: "And Jordan, can you set up the sales team onboarding doc in Notion? We need that ready before the beta.", start_time: 49, end_time: 56, confidence: 0.96 },
  { speaker_id: 'SPEAKER_2', text: "Absolutely, I'll have it done by next Friday.", start_time: 57, end_time: 60, confidence: 0.97 },
  { speaker_id: 'SPEAKER_0', text: "Perfect. Let's plan a follow-up sync on the 15th to review everything. I'll send the calendar invite.", start_time: 61, end_time: 68, confidence: 0.95 },
];

function getDemoTranscript(): TranscriptionResult {
  return { segments: DEMO_TRANSCRIPT, source: 'demo' };
}

// ---- Main Transcription Function ----

/**
 * Transcribe an audio blob using the best available API.
 * Priority: Deepgram → Whisper → Demo transcript.
 */
export async function transcribeAudio(
  audioBlob: Blob,
): Promise<TranscriptionResult> {
  const providerErrors: string[] = [];

  // Prefer hosted backend (safe for distributed builds)
  if (BACKEND_TRANSCRIPTION_AVAILABLE) {
    try {
      console.log('[transcription] Using backend API...');
      return await transcribeWithBackend(audioBlob);
    } catch (err) {
      console.error('[transcription] Backend failed, trying local keys:', err);
      providerErrors.push(
        `backend: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // Try Deepgram first
  if (DEEPGRAM_KEY) {
    try {
      console.log('[transcription] Using Deepgram...');
      return await transcribeWithDeepgram(audioBlob);
    } catch (err) {
      console.error('[transcription] Deepgram failed, trying fallback:', err);
      providerErrors.push(
        `deepgram: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // Try Whisper
  if (OPENAI_KEY) {
    try {
      console.log('[transcription] Using Whisper...');
      return await transcribeWithWhisper(audioBlob);
    } catch (err) {
      console.error('[transcription] Whisper failed, using demo:', err);
      providerErrors.push(
        `whisper: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  if (providerErrors.length > 0) {
    throw new Error(`All configured transcription providers failed. ${providerErrors.join(' | ')}`);
  }

  // Fallback to demo
  console.log('[transcription] No API keys available, using demo transcript.');
  return getDemoTranscript();
}

/**
 * Get the demo transcript directly (for Demo Mode).
 */
export function getDemoTranscriptData(): TranscriptionResult {
  return getDemoTranscript();
}
