// ============================================================
// MeetingOS — Post-Meeting Processing Pipeline
// ============================================================
// Orchestrates: Transcription → Speaker Enrollment →
// Claude Extraction → Agent Staging
// ============================================================

import type {
  TranscriptSegment,
  MeetingSummary,
  ActionItem,
  AgentAction,
  MeetingTypeConfig,
} from '../shared/types';
import {
  transcribeAudio,
  getDemoTranscriptData,
  type TranscriptionResult,
} from './transcription/transcription-service';
import {
  extractMeetingInsights,
  extractSpeakerIntroductions,
  generateMeetingTitle,
  type SpeakerIntroduction,
} from './claude/extraction';
import {
  isSpeakerSidecarEnabled,
  sidecarHealthcheck,
  sidecarProcessMeetingAudio,
} from './speakers/sidecar-client';
import {
  createSpeakerProfile,
  listSpeakerProfiles,
  updateSpeakerProfile,
  upsertMeetingSpeaker,
  appendSpeakerEmbedding,
} from './supabase/queries';
import { createClient } from '@supabase/supabase-js';

function getErrorMessage(error: unknown, fallback: string): string {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message || fallback;
  if (typeof error === 'object') {
    const record = error as Record<string, unknown>;
    const message =
      (typeof record.message === 'string' && record.message) ||
      (typeof record.error === 'string' && record.error) ||
      fallback;
    const code = typeof record.code === 'string' ? record.code : null;
    const status = typeof record.status === 'number' ? record.status : null;
    if (code || status) {
      return `${message}${code ? ` [code=${code}]` : ''}${status ? ` [status=${status}]` : ''}`;
    }
    return message;
  }
  return fallback;
}

// Supabase client for owner resolution (pipeline runs in renderer context)
const supabaseUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || '';
const supabaseKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) || '';

interface TeamProfile {
  id: string;
  name: string;
}

/**
 * Match action item owner_name strings to real user profiles.
 * Tries exact match (case-insensitive), then first-name match.
 */
function resolveActionItemOwners(
  actionItems: ActionItem[],
  profiles: TeamProfile[],
): ActionItem[] {
  return actionItems.map((item) => {
    const ownerLower = item.owner_name.toLowerCase().trim();
    if (!ownerLower || ownerLower === 'unassigned') return item;

    // Exact match
    const exact = profiles.find((p) => p.name.toLowerCase() === ownerLower);
    if (exact) return { ...item, owner_user_id: exact.id };

    // First name match
    const partial = profiles.find((p) => {
      const firstName = p.name.split(' ')[0].toLowerCase();
      return firstName === ownerLower || ownerLower.includes(firstName);
    });
    if (partial) return { ...item, owner_user_id: partial.id };

    return item;
  });
}

// ---- Types ----

export type PipelineStage = 'transcription' | 'speakers' | 'extraction' | 'agents';

export interface PipelineProgress {
  stage: PipelineStage;
  status: 'running' | 'done' | 'error';
  message?: string;
}

export interface PipelineResult {
  transcript: TranscriptSegment[];
  transcriptionSource: 'deepgram' | 'whisper' | 'demo';
  speakerMap: SpeakerIntroduction[];
  summary: MeetingSummary;
  generatedTitle: string | null;
  actionItems: ActionItem[];
  agentActions: AgentAction[];
  warnings: string[];
}

export type OnProgressCallback = (progress: PipelineProgress) => void;

// ---- Speaker Colors ----

const SPEAKER_COLORS = [
  '#6366F1', '#EC4899', '#10B981', '#F59E0B', '#3B82F6',
  '#8B5CF6', '#EF4444', '#06B6D4', '#D97706', '#84CC16',
];

function overlapSeconds(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

async function syncSpeakersToSupabase(
  transcript: TranscriptSegment[],
  meetingId: string,
  userId?: string,
  speakerEmbeddings?: Record<string, number[]>,
): Promise<void> {
  if (!userId || userId === 'local') return;

  const existingProfiles = await listSpeakerProfiles();
  const byName = new Map(
    existingProfiles.map((profile) => [profile.name.toLowerCase(), profile]),
  );

  const talkTimeBySpeaker = new Map<string, number>();
  const canonicalSpeakerByDiarization = new Map<string, string>();
  for (const segment of transcript) {
    const canonical = (segment.speaker_name || segment.diarization_id).trim();
    const diarization = segment.diarization_id.trim();
    if (diarization && !canonicalSpeakerByDiarization.has(diarization)) {
      canonicalSpeakerByDiarization.set(diarization, canonical);
    }
    talkTimeBySpeaker.set(
      canonical,
      (talkTimeBySpeaker.get(canonical) || 0) + Math.max(0, segment.end_time - segment.start_time),
    );
  }

  const embeddingBySpeakerName = new Map<string, number[]>();
  if (speakerEmbeddings) {
    for (const [diarizationId, embedding] of Object.entries(speakerEmbeddings)) {
      const canonical = canonicalSpeakerByDiarization.get(diarizationId) || diarizationId;
      if (embedding.length > 0 && !embeddingBySpeakerName.has(canonical.toLowerCase())) {
        embeddingBySpeakerName.set(canonical.toLowerCase(), embedding);
      }
    }
  }

  for (const [speakerName, talkTime] of talkTimeBySpeaker.entries()) {
    const key = speakerName.toLowerCase();
    const existing = byName.get(key);
    const now = new Date().toISOString();
    const embedding = embeddingBySpeakerName.get(key);

    let profile = existing;
    if (!profile) {
      profile = await createSpeakerProfile({
        user_id: userId,
        name: speakerName,
        sample_count: embedding ? 0 : 1,
        last_seen_at: now,
      });
    } else if (!embedding) {
      profile = await updateSpeakerProfile(profile.id, {
        sample_count: (profile.sample_count || 0) + 1,
        last_seen_at: now,
      });
    }

    if (embedding && profile) {
      try {
        profile = await appendSpeakerEmbedding(profile.id, embedding);
      } catch (err) {
        console.warn('[pipeline] appendSpeakerEmbedding failed, updating counters only:', err);
        profile = await updateSpeakerProfile(profile.id, {
          sample_count: (profile.sample_count || 0) + 1,
          last_seen_at: now,
        });
      }
    }

    byName.set(key, profile);

    await upsertMeetingSpeaker({
      meeting_id: meetingId,
      speaker_profile_id: profile.id,
      diarization_id: speakerName,
      talk_time_seconds: Math.round(talkTime),
    });
  }
}

// ---- Pipeline ----

export async function runProcessingPipeline(
  audioBlob: Blob | null,
  meetingId: string,
  meetingType: MeetingTypeConfig,
  isDemoMode: boolean,
  onProgress: OnProgressCallback,
  shouldGenerateTitle = false,
  userId?: string,
): Promise<PipelineResult> {
  const warnings: string[] = [];
  // ---- Stage 1: Transcription ----
  onProgress({ stage: 'transcription', status: 'running' });

  let transcriptionResult: TranscriptionResult;

  try {
    if (isDemoMode || !audioBlob) {
      transcriptionResult = getDemoTranscriptData();
    } else {
      transcriptionResult = await transcribeAudio(audioBlob);
    }
    onProgress({ stage: 'transcription', status: 'done' });
  } catch (err) {
    const transcriptionError = getErrorMessage(err, 'Transcription failed');
    onProgress({
      stage: 'transcription',
      status: 'error',
      message: transcriptionError,
    });
    // Fall back to demo
    transcriptionResult = getDemoTranscriptData();
    warnings.push(
      `Transcription failed (${transcriptionError}). Falling back to demo transcript.`,
    );
    onProgress({ stage: 'transcription', status: 'done', message: 'Using demo transcript' });
  }

  // Convert to TranscriptSegment format
  const transcript: TranscriptSegment[] = transcriptionResult.segments.map((seg, i) => ({
    id: `seg-${meetingId}-${i}`,
    meeting_id: meetingId,
    speaker_profile_id: null,
    diarization_id: seg.speaker_id,
    text: seg.text,
    start_time: seg.start_time,
    end_time: seg.end_time,
    confidence: seg.confidence,
    created_at: new Date().toISOString(),
    speaker_name: seg.speaker_id, // Will be updated after speaker enrollment
  }));

  // Optional pyannote sidecar pass: remap diarization IDs from sidecar segments
  // while preserving the transcript text from STT.
  let speakerEmbeddings: Record<string, number[]> = {};
  if (audioBlob && isSpeakerSidecarEnabled() && (await sidecarHealthcheck())) {
    try {
      const sidecar = await sidecarProcessMeetingAudio(audioBlob, meetingId);
      speakerEmbeddings = sidecar.speakerEmbeddings;
      if (sidecar.segments.length > 0) {
        for (const segment of transcript) {
          let bestSpeakerId: string | null = null;
          let bestOverlap = 0;

          for (const diarized of sidecar.segments) {
            const overlap = overlapSeconds(
              segment.start_time,
              segment.end_time,
              diarized.start_time,
              diarized.end_time,
            );
            if (overlap > bestOverlap) {
              bestOverlap = overlap;
              bestSpeakerId = diarized.diarization_id;
            }
          }

          if (bestSpeakerId && bestOverlap > 0) {
            segment.diarization_id = bestSpeakerId;
            segment.speaker_name = bestSpeakerId;
          }
        }
      }
    } catch (err) {
      const sidecarError = getErrorMessage(err, 'unknown sidecar error');
      const warning = `Speaker sidecar unavailable during diarization (${sidecarError}). Falling back to transcription diarization.`;
      warnings.push(warning);
      console.warn('[pipeline] Sidecar diarization pass failed, continuing with STT diarization:', err);
    }
  } else if (isSpeakerSidecarEnabled()) {
    warnings.push('Speaker sidecar is enabled but not reachable. Using transcription diarization.');
  }

  // ---- Stage 2: Speaker Enrollment ----
  onProgress({ stage: 'speakers', status: 'running' });

  let speakerMap: SpeakerIntroduction[] = [];

  try {
    speakerMap = await extractSpeakerIntroductions(transcript);

    // Update transcript with speaker names
    for (const seg of transcript) {
      const match = speakerMap.find((s) => s.speaker_id === seg.diarization_id);
      if (match) {
        seg.speaker_name = match.name;
      }
    }

    onProgress({ stage: 'speakers', status: 'done' });
  } catch (err) {
    console.error('[pipeline] Speaker enrollment failed:', err);
    warnings.push(
      `Speaker enrollment fallback used: ${getErrorMessage(err, 'speaker extraction issue')}.`,
    );
    onProgress({
      stage: 'speakers',
      status: 'done',
      message: 'Speaker identification skipped',
    });
  }

  try {
    await syncSpeakersToSupabase(transcript, meetingId, userId, speakerEmbeddings);
  } catch (err) {
    warnings.push(
      `Could not sync speaker profiles to Supabase: ${getErrorMessage(err, 'unknown database error')}.`,
    );
    console.warn('[pipeline] Speaker profile sync failed:', err);
  }

  // ---- Stage 3: Claude Extraction ----
  onProgress({ stage: 'extraction', status: 'running' });

  let insights;
  let generatedTitle: string | null = null;
  try {
    insights = await extractMeetingInsights(transcript, meetingType);
    if (shouldGenerateTitle) {
      generatedTitle = await generateMeetingTitle(transcript, meetingType);
    }
    onProgress({ stage: 'extraction', status: 'done' });
  } catch (err) {
    const extractionError = getErrorMessage(err, 'Extraction failed');
    onProgress({
      stage: 'extraction',
      status: 'error',
      message: extractionError,
    });
    throw new Error(`Insight extraction failed: ${extractionError}`);
  }

  // Build speaker breakdown from transcript
  const speakerTalkTime: Record<string, number> = {};
  for (const seg of transcript) {
    const name = seg.speaker_name || seg.diarization_id;
    speakerTalkTime[name] = (speakerTalkTime[name] || 0) + (seg.end_time - seg.start_time);
  }
  const totalTime = Object.values(speakerTalkTime).reduce((a, b) => a + b, 0) || 1;
  const speakerBreakdown: Record<string, number> = {};
  for (const [name, time] of Object.entries(speakerTalkTime)) {
    speakerBreakdown[name] = Math.round((time / totalTime) * 100);
  }

  const summary: MeetingSummary = {
    id: `sum-${Date.now()}`,
    meeting_id: meetingId,
    summary: insights.summary,
    key_decisions: insights.key_decisions,
    open_questions: insights.open_questions,
    speaker_breakdown: speakerBreakdown,
    extraction_data: insights.extraction_data,
    created_at: new Date().toISOString(),
  };

  // Build action items
  const uniqueSpeakers = [...new Set(transcript.map((s) => s.speaker_name || s.diarization_id))];
  const actionItems: ActionItem[] = insights.action_items.map((item, i) => ({
    id: `ai-${meetingId}-${i}`,
    meeting_id: meetingId,
    task: item.task,
    owner_speaker_id: null,
    owner_name: item.owner_name,
    owner_user_id: null,
    priority: item.priority,
    type: item.type,
    due_date: item.due_date,
    completed: false,
    created_at: new Date().toISOString(),
  }));

  // ---- Owner Resolution ----
  // Match owner_name from Claude to actual user profiles
  let resolvedItems = actionItems;
  if (supabaseUrl && supabaseKey) {
    try {
      const sb = createClient(supabaseUrl, supabaseKey);
      const { data: profiles } = await sb
        .from('profiles')
        .select('id, name')
        .eq('onboarded', true);
      if (profiles && profiles.length > 0) {
        resolvedItems = resolveActionItemOwners(actionItems, profiles);
      }
    } catch (err) {
      console.warn('[pipeline] Owner resolution failed, skipping:', err);
    }
  }

  // ---- Stage 4: Agent Staging ----
  onProgress({ stage: 'agents', status: 'running' });

  const agentActions: AgentAction[] = (meetingType.defaultAgentActions || []).map(
    (template, i) => ({
      id: `agent-${meetingId}-${i}`,
      meeting_id: meetingId,
      action_template_id: template.id,
      label: template.label,
      description: template.description,
      integration: template.integration,
      status: 'pending' as const,
      enabled: true,
      result_url: null,
      error_message: null,
      created_at: new Date().toISOString(),
      started_at: null,
      completed_at: null,
    }),
  );

  onProgress({ stage: 'agents', status: 'done' });

  return {
    transcript,
    transcriptionSource: transcriptionResult.source,
    speakerMap,
    summary,
    generatedTitle,
    actionItems: resolvedItems,
    agentActions,
    warnings,
  };
}
