// ============================================================
// MeetingOS — Shared Type Definitions
// ============================================================

export type MeetingTypeId =
  | 'sales-call'
  | 'customer-discovery'
  | 'sprint-planning'
  | '1-on-1'
  | 'team-standup'
  | 'design-review'
  | 'interview'
  | 'board-meeting'
  | 'incident-review';

export type IntegrationId =
  | 'gmail'
  | 'google-calendar'
  | 'slack'
  | 'linear'
  | 'notion'
  | 'hubspot'
  | 'salesforce'
  | 'figma';

export type AgentActionStatus = 'pending' | 'queued' | 'running' | 'done' | 'failed';
export type Priority = 'high' | 'medium' | 'low';
export type ActionItemType = 'todo' | 'review' | 'decision';
export type UserRoleType = 'founder' | 'manager' | 'member';
export type ProcessingMode = 'post' | 'realtime';
export type AgentLaunchMode = 'confirm' | 'auto';

// ---- Meeting Types Config ----

export interface ExtractionField {
  key: string;
  label: string;
  type: 'text' | 'list' | 'structured';
  description: string;
}

export interface AgentActionTemplate {
  id: string;
  label: string;
  description: string;
  integration: IntegrationId;
  icon: string;
}

export interface MeetingTypeConfig {
  id: MeetingTypeId;
  name: string;
  icon: string;
  color: string;
  description: string;
  extractionSchema: ExtractionField[];
  defaultAgentActions: AgentActionTemplate[];
  suggestedIntegrations: IntegrationId[];
}

// ---- Database Models ----

export interface Meeting {
  id: string;
  user_id: string;
  title: string;
  meeting_type: MeetingTypeId;
  processing_mode?: ProcessingMode;
  agent_launch_mode?: AgentLaunchMode;
  status: 'setup' | 'recording' | 'processing' | 'completed';
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  created_at: string;
}

export interface SpeakerProfile {
  id: string;
  user_id: string;
  name: string;
  sample_count: number;
  created_at: string;
  last_seen_at: string | null;
  avatar_color?: string;
  embeddings?: number[][];
}

export interface MeetingSpeaker {
  id: string;
  meeting_id: string;
  speaker_profile_id: string;
  diarization_id: string;
  talk_time_seconds: number;
  speaker_profile?: SpeakerProfile;
}

export interface TranscriptSegment {
  id: string;
  meeting_id: string;
  speaker_profile_id: string | null;
  diarization_id: string;
  text: string;
  start_time: number;
  end_time: number;
  confidence: number;
  created_at: string;
  speaker_name?: string;
}

export interface MeetingSummary {
  id: string;
  meeting_id: string;
  summary: string;
  key_decisions: string[];
  open_questions: string[];
  speaker_breakdown: Record<string, number>;
  extraction_data: Record<string, unknown>;
  created_at: string;
}

export interface ActionItem {
  id: string;
  meeting_id: string;
  task: string;
  owner_speaker_id: string | null;
  owner_name: string;
  owner_user_id: string | null;
  priority: Priority;
  type: ActionItemType;
  due_date: string | null;
  completed: boolean;
  created_at: string;
}

export interface TeamConnection {
  id: string;
  manager_id: string;
  report_id: string;
  created_at: string;
  report_name?: string;
  report_email?: string;
  report_role?: string;
  report_role_type?: UserRoleType;
}

export interface AgentAction {
  id: string;
  meeting_id: string;
  action_template_id: string;
  label: string;
  description: string;
  integration: IntegrationId;
  status: AgentActionStatus;
  enabled: boolean;
  result_url: string | null;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface Integration {
  id: IntegrationId;
  name: string;
  icon: string;
  connected: boolean;
  connected_at: string | null;
}

// ---- Live Meeting State ----

export interface LiveSpeakerState {
  diarization_id: string;
  speaker_profile_id: string | null;
  name: string;
  is_speaking: boolean;
  talk_time_seconds: number;
  avatar_color: string;
}

export interface LiveMeetingState {
  meeting_id: string;
  status: 'enrolling' | 'recording' | 'paused';
  elapsed_seconds: number;
  active_speaker: string | null;
  speakers: LiveSpeakerState[];
  transcript: TranscriptSegment[];
}
