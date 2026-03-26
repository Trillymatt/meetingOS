// ============================================================
// MeetingOS — Claude Extraction Service
// ============================================================
// Uses the Anthropic REST API to extract structured insights
// from meeting transcripts and identify speakers.
// Runs in the renderer process using fetch().
// ============================================================

import type {
  MeetingTypeConfig,
  TranscriptSegment,
  Priority,
  ActionItemType,
} from '../../shared/types';

const MODEL = 'claude-sonnet-4-5';
const API_URL = 'https://api.anthropic.com/v1/messages';
const BACKEND_API_URL = (import.meta.env.VITE_BACKEND_API_URL as string | undefined)?.trim();

const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY as string | undefined;

export const CLAUDE_AVAILABLE = !!apiKey || !!BACKEND_API_URL;

// ---- Helpers ----

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatTranscript(transcript: TranscriptSegment[]): string {
  return transcript
    .map((seg) => {
      const speaker = seg.speaker_name ?? seg.diarization_id;
      const ts = formatTimestamp(seg.start_time);
      return `${speaker} [${ts}]: ${seg.text}`;
    })
    .join('\n');
}

function parseJsonResponse(raw: string): unknown {
  let cleaned = raw.trim();
  const fenceMatch = cleaned.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?\s*```$/);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  return JSON.parse(cleaned);
}

async function callClaude(
  systemPrompt: string,
  userContent: string,
  maxTokens = 4096,
): Promise<string> {
  if (BACKEND_API_URL) {
    const response = await fetch(`${BACKEND_API_URL.replace(/\/$/, '')}/v1/anthropic/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        system_prompt: systemPrompt,
        user_content: userContent,
        max_tokens: maxTokens,
        model: MODEL,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Backend Claude error (${response.status}): ${error}`);
    }

    const data = await response.json();
    const text = typeof data.text === 'string' ? data.text : '';
    if (!text) {
      throw new Error('No text content in backend Claude response');
    }
    return text;
  }

  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set');
  }

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: 'user', content: userContent }],
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Claude API error (${response.status}): ${error}`);
  }

  const data = await response.json();
  const textBlock = data.content?.find((block: any) => block.type === 'text');
  if (!textBlock) {
    throw new Error('No text content in Claude response');
  }
  return textBlock.text;
}

// ---- Types ----

export interface MeetingInsights {
  summary: string;
  key_decisions: string[];
  open_questions: string[];
  extraction_data: Record<string, unknown>;
  action_items: Array<{
    task: string;
    owner_name: string;
    priority: Priority;
    type: ActionItemType;
    due_date: string | null;
  }>;
}

export interface SpeakerIntroduction {
  speaker_id: string;
  name: string;
}

// ---- Mock data ----

function mockInsights(): MeetingInsights {
  return {
    summary: 'Demo Mode — Claude API key is not configured. Add VITE_ANTHROPIC_API_KEY to enable real extraction.',
    key_decisions: ['No decisions extracted (demo mode).'],
    open_questions: ['Configure ANTHROPIC_API_KEY for real insights.'],
    extraction_data: {},
    action_items: [
      {
        task: 'Configure VITE_ANTHROPIC_API_KEY to enable real extraction',
        owner_name: 'Team',
        priority: 'medium',
        type: 'todo',
        due_date: null,
      },
    ],
  };
}

// ---- extractMeetingInsights ----

export async function extractMeetingInsights(
  transcript: TranscriptSegment[],
  meetingType: MeetingTypeConfig,
): Promise<MeetingInsights> {
  if (!CLAUDE_AVAILABLE) {
    return mockInsights();
  }

  const formattedTranscript = formatTranscript(transcript);

  const extractionFields = meetingType.extractionSchema
    .map((field) => `- "${field.key}" (${field.type}): ${field.description}`)
    .join('\n');

  const systemPrompt = `You are an expert meeting analyst. Your task is to analyze the following meeting transcript and extract structured insights with concrete, attributable detail.

Meeting type: ${meetingType.name}
Description: ${meetingType.description}

You must return a single JSON object (no other text) with exactly these top-level keys:

1. "summary" (string): A high-signal summary with enough depth for long meetings:
   - 5-8 sentences total
   - Include major themes, what changed, and meaningful context
   - Mention owners or teams when explicitly stated in the transcript
   - Avoid vague wording like "they discussed various topics"
2. "key_decisions" (string[]): Important decisions made during the meeting.
   - Each decision should be specific and include relevant context or owner when available
3. "open_questions" (string[]): Unresolved questions or items needing follow-up.
   - Include who asked or who owns follow-up when the transcript makes it clear
4. "extraction_data" (object): An object containing the following meeting-type-specific fields:
${extractionFields}
5. "action_items" (array): Each item must have:
   - "task" (string): A clear and specific action item with expected outcome.
   - "owner_name" (string): The person responsible (use the speaker name from the transcript).
   - "priority" ("high" | "medium" | "low"): Based on urgency and importance.
   - "type" ("todo" | "review" | "decision"): The nature of the action item.
   - "due_date" (string | null): An ISO date string if a deadline was mentioned, otherwise null.

Quality bar:
- Be faithful to the transcript. Do not invent facts.
- Prefer concrete details over generic phrasing.
- If details are missing, be explicit about uncertainty.

Return ONLY valid JSON. Do not wrap it in markdown code fences.`;

  try {
    const text = await callClaude(systemPrompt, `Here is the meeting transcript:\n\n${formattedTranscript}`);
    const parsed = parseJsonResponse(text) as MeetingInsights;

    return {
      summary: parsed.summary ?? '',
      key_decisions: Array.isArray(parsed.key_decisions) ? parsed.key_decisions : [],
      open_questions: Array.isArray(parsed.open_questions) ? parsed.open_questions : [],
      extraction_data:
        typeof parsed.extraction_data === 'object' && parsed.extraction_data !== null
          ? parsed.extraction_data
          : {},
      action_items: Array.isArray(parsed.action_items)
        ? parsed.action_items.map((item) => ({
            task: item.task ?? '',
            owner_name: item.owner_name ?? 'Unknown',
            priority: (['high', 'medium', 'low'].includes(item.priority)
              ? item.priority
              : 'medium') as Priority,
            type: (['todo', 'review', 'decision'].includes(item.type)
              ? item.type
              : 'todo') as ActionItemType,
            due_date: item.due_date ?? null,
          }))
        : [],
    };
  } catch (error) {
    console.error('[extraction] Failed to extract meeting insights:', error);
    throw error;
  }
}

// ---- extractSpeakerIntroductions ----

/**
 * Extract speaker introductions from the first ~3 minutes of transcript.
 * Returns an array mapping speaker IDs to names.
 */
export async function extractSpeakerIntroductions(
  transcript: TranscriptSegment[],
): Promise<SpeakerIntroduction[]> {
  if (!CLAUDE_AVAILABLE) {
    return [];
  }

  // Use the first 3 minutes
  const earlySegments = transcript.filter((seg) => seg.start_time <= 180);
  const formattedTranscript = formatTranscript(
    earlySegments.length > 0 ? earlySegments : transcript.slice(0, 10),
  );

  const systemPrompt = `Extract all name introductions from this transcript. Return a JSON array: [{"speaker_id": "SPEAKER_0", "name": "Matthew"}]. Look for patterns like "hi my name is", "I'm X", "this is X", "hey everyone I'm X". If no introductions found return [].

Return ONLY valid JSON. Do not wrap it in markdown code fences.`;

  try {
    const text = await callClaude(systemPrompt, formattedTranscript, 512);
    const parsed = parseJsonResponse(text) as SpeakerIntroduction[];
    return Array.isArray(parsed) ? parsed.filter((p) => p.speaker_id && p.name) : [];
  } catch (error) {
    console.error('[extraction] Failed to extract speaker introductions:', error);
    return [];
  }
}

// ---- generateMeetingTitle ----

export async function generateMeetingTitle(
  transcript: TranscriptSegment[],
  meetingType: MeetingTypeConfig,
): Promise<string> {
  if (!CLAUDE_AVAILABLE) {
    return `${meetingType.name} Meeting`;
  }

  const earlySegments = transcript.filter((seg) => seg.start_time <= 300);
  const formattedTranscript = formatTranscript(
    earlySegments.length > 0 ? earlySegments : transcript.slice(0, 20),
  );

  const systemPrompt = `You generate concise, descriptive meeting titles. Given the opening of a meeting transcript, produce a short title (max 8 words) that captures the primary topic or purpose.

Meeting type: ${meetingType.name}

Rules:
- Prefer concrete nouns and outcomes over generic labels.
- Do not use "Meeting", "Sync", or "Discussion" unless necessary for clarity.
- Use title case.

Return ONLY the title as plain text — no quotes, no JSON, no additional commentary.`;

  try {
    const text = await callClaude(systemPrompt, formattedTranscript, 64);
    const title = text.trim().replace(/^["']|["']$/g, '');
    return title || `${meetingType.name} Meeting`;
  } catch (error) {
    console.error('[extraction] Failed to generate meeting title:', error);
    return `${meetingType.name} Meeting`;
  }
}
