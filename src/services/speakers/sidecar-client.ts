import type { TranscriptSegment } from '../../shared/types';

const SIDECAR_URL = (import.meta.env.VITE_SPEAKER_SIDECAR_URL as string | undefined) || 'http://localhost:8321';

interface SidecarSpeakerRecord {
  speaker_id: string;
  name: string;
  sample_count: number;
}

interface SidecarMatch {
  speaker_id: string;
  name: string;
  confidence: number;
}

interface SidecarIdentifyResponse {
  match: SidecarMatch | null;
}

interface SidecarEnrollResponse {
  speaker_id: string;
  name: string;
  sample_count: number;
  embedding: number[];
}

interface SidecarProcessMeetingResponse {
  speaker_embeddings?: Record<string, number[]>;
  segments: Array<{
    speaker_id: string;
    start: number;
    end: number;
    text: string;
    confidence: number;
  }>;
}

export interface SidecarMeetingDiarizationResult {
  segments: TranscriptSegment[];
  speakerEmbeddings: Record<string, number[]>;
}

async function postMultipart<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(`${SIDECAR_URL}${path}`, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Speaker sidecar error (${response.status}) at ${path}: ${text}`);
  }
  return (await response.json()) as T;
}

export function isSpeakerSidecarEnabled(): boolean {
  return import.meta.env.VITE_SPEAKER_SIDECAR_ENABLED === 'true';
}

export async function sidecarHealthcheck(): Promise<boolean> {
  try {
    const response = await fetch(`${SIDECAR_URL}/v1/health`);
    return response.ok;
  } catch {
    return false;
  }
}

export async function sidecarEnrollSpeaker(audioBlob: Blob, name: string): Promise<SidecarEnrollResponse> {
  const formData = new FormData();
  formData.append('audio', audioBlob, 'enrollment.webm');
  formData.append('name', name);
  return postMultipart<SidecarEnrollResponse>('/v1/enroll', formData);
}

export async function sidecarIdentifySpeaker(audioBlob: Blob): Promise<SidecarIdentifyResponse> {
  const formData = new FormData();
  formData.append('audio', audioBlob, 'speaker.webm');
  return postMultipart<SidecarIdentifyResponse>('/v1/identify', formData);
}

export async function sidecarListSpeakers(): Promise<SidecarSpeakerRecord[]> {
  const response = await fetch(`${SIDECAR_URL}/v1/speakers`);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Speaker sidecar error (${response.status}) at /v1/speakers: ${text}`);
  }
  const data = (await response.json()) as { speakers: SidecarSpeakerRecord[] };
  return data.speakers || [];
}

export async function sidecarProcessMeetingAudio(
  audioBlob: Blob,
  meetingId?: string,
): Promise<SidecarMeetingDiarizationResult> {
  const formData = new FormData();
  formData.append('audio', audioBlob, 'meeting.webm');
  if (meetingId) {
    formData.append('meeting_id', meetingId);
  }

  const response = await postMultipart<SidecarProcessMeetingResponse>('/v1/process-meeting', formData);
  const segments = response.segments.map((segment, index) => ({
    id: `sidecar-${meetingId || 'meeting'}-${index}`,
    meeting_id: meetingId || 'unknown',
    speaker_profile_id: null,
    diarization_id: segment.speaker_id,
    text: segment.text,
    start_time: segment.start,
    end_time: segment.end,
    confidence: segment.confidence,
    created_at: new Date().toISOString(),
    speaker_name: segment.speaker_id,
  }));
  return {
    segments,
    speakerEmbeddings: response.speaker_embeddings || {},
  };
}
