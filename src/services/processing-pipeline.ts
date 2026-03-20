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
  type SpeakerIntroduction,
} from './claude/extraction';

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
  actionItems: ActionItem[];
  agentActions: AgentAction[];
}

export type OnProgressCallback = (progress: PipelineProgress) => void;

// ---- Speaker Colors ----

const SPEAKER_COLORS = [
  '#6366F1', '#EC4899', '#10B981', '#F59E0B', '#3B82F6',
  '#8B5CF6', '#EF4444', '#06B6D4', '#D97706', '#84CC16',
];

// ---- Pipeline ----

export async function runProcessingPipeline(
  audioBlob: Blob | null,
  meetingId: string,
  meetingType: MeetingTypeConfig,
  isDemoMode: boolean,
  onProgress: OnProgressCallback,
): Promise<PipelineResult> {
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
    onProgress({
      stage: 'transcription',
      status: 'error',
      message: err instanceof Error ? err.message : 'Transcription failed',
    });
    // Fall back to demo
    transcriptionResult = getDemoTranscriptData();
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
    onProgress({
      stage: 'speakers',
      status: 'done',
      message: 'Speaker identification skipped',
    });
  }

  // ---- Stage 3: Claude Extraction ----
  onProgress({ stage: 'extraction', status: 'running' });

  let insights;
  try {
    insights = await extractMeetingInsights(transcript, meetingType);
    onProgress({ stage: 'extraction', status: 'done' });
  } catch (err) {
    onProgress({
      stage: 'extraction',
      status: 'error',
      message: err instanceof Error ? err.message : 'Extraction failed',
    });
    throw err;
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
    priority: item.priority,
    type: item.type,
    due_date: item.due_date,
    completed: false,
    created_at: new Date().toISOString(),
  }));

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
    actionItems,
    agentActions,
  };
}
