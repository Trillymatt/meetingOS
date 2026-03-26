import { supabase } from './client';
import type {
  Meeting,
  SpeakerProfile,
  MeetingSpeaker,
  TranscriptSegment,
  MeetingSummary,
  ActionItem,
  AgentAction,
} from '../../shared/types';

// ---- Meetings ----

export async function createMeeting(data: Partial<Meeting>) {
  const { data: meeting, error } = await supabase
    .from('meetings')
    .insert(data)
    .select()
    .single();
  if (error) throw error;
  return meeting as Meeting;
}

export async function updateMeeting(id: string, data: Partial<Meeting>) {
  const { data: meeting, error } = await supabase
    .from('meetings')
    .update(data)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return meeting as Meeting;
}

export async function getMeeting(id: string) {
  const { data, error } = await supabase
    .from('meetings')
    .select('*')
    .eq('id', id)
    .single();
  if (error) throw error;
  return data as Meeting;
}

export async function listMeetings(limit = 50, offset = 0) {
  const { data, error } = await supabase
    .from('meetings')
    .select('*')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return data as Meeting[];
}

// ---- Speaker Profiles ----

export async function listSpeakerProfiles() {
  const { data, error } = await supabase
    .from('speaker_profiles')
    .select('*')
    .order('last_seen_at', { ascending: false });
  if (error) throw error;
  return data as SpeakerProfile[];
}

export async function createSpeakerProfile(data: Partial<SpeakerProfile>) {
  const { data: profile, error } = await supabase
    .from('speaker_profiles')
    .insert(data)
    .select()
    .single();
  if (error) throw error;
  return profile as SpeakerProfile;
}

export async function updateSpeakerProfile(id: string, data: Partial<SpeakerProfile>) {
  const { data: profile, error } = await supabase
    .from('speaker_profiles')
    .update(data)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return profile as SpeakerProfile;
}

export async function appendSpeakerEmbedding(profileId: string, embedding: number[]) {
  const { data, error } = await supabase.rpc('append_speaker_embedding', {
    profile_id: profileId,
    new_embedding: embedding,
  });
  if (error) throw error;
  return data as SpeakerProfile;
}

export async function deleteSpeakerProfile(id: string) {
  const { error } = await supabase
    .from('speaker_profiles')
    .delete()
    .eq('id', id);
  if (error) throw error;
}

export async function matchSpeakerEmbedding(embedding: number[], userId?: string) {
  const { data, error } = await supabase.rpc('match_speaker_embedding', {
    query_embedding: embedding,
    match_threshold: 0.85,
    match_count: 1,
    filter_user_id: userId ?? null,
  });
  if (error) throw error;
  return data as { id: string; name: string; similarity: number }[];
}

// ---- Meeting Speakers ----

export async function getMeetingSpeakers(meetingId: string) {
  const { data, error } = await supabase
    .from('meeting_speakers')
    .select('*, speaker_profile:speaker_profiles(*)')
    .eq('meeting_id', meetingId);
  if (error) throw error;
  return data as (MeetingSpeaker & { speaker_profile: SpeakerProfile })[];
}

export async function upsertMeetingSpeaker(data: Partial<MeetingSpeaker>) {
  const { data: speaker, error } = await supabase
    .from('meeting_speakers')
    .upsert(data, { onConflict: 'meeting_id,diarization_id' })
    .select()
    .single();
  if (error) throw error;
  return speaker as MeetingSpeaker;
}

// ---- Transcript Segments ----

export async function getTranscript(meetingId: string) {
  const { data, error } = await supabase
    .from('transcript_segments')
    .select('*')
    .eq('meeting_id', meetingId)
    .order('start_time', { ascending: true });
  if (error) throw error;
  return data as TranscriptSegment[];
}

export async function insertTranscriptSegment(data: Partial<TranscriptSegment>) {
  const { data: segment, error } = await supabase
    .from('transcript_segments')
    .insert(data)
    .select()
    .single();
  if (error) throw error;
  return segment as TranscriptSegment;
}

// ---- Meeting Summaries ----

export async function getMeetingSummary(meetingId: string) {
  const { data, error } = await supabase
    .from('meeting_summaries')
    .select('*')
    .eq('meeting_id', meetingId)
    .single();
  if (error) throw error;
  return data as MeetingSummary;
}

export async function upsertMeetingSummary(data: Partial<MeetingSummary>) {
  const { data: summary, error } = await supabase
    .from('meeting_summaries')
    .upsert(data, { onConflict: 'meeting_id' })
    .select()
    .single();
  if (error) throw error;
  return summary as MeetingSummary;
}

// ---- Action Items ----

export async function getActionItems(meetingId: string) {
  const { data, error } = await supabase
    .from('action_items')
    .select('*')
    .eq('meeting_id', meetingId)
    .order('priority', { ascending: true });
  if (error) throw error;
  return data as ActionItem[];
}

export async function updateActionItem(id: string, data: Partial<ActionItem>) {
  const { data: item, error } = await supabase
    .from('action_items')
    .update(data)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return item as ActionItem;
}

export async function insertActionItems(items: Partial<ActionItem>[]) {
  const { data, error } = await supabase
    .from('action_items')
    .insert(items)
    .select();
  if (error) throw error;
  return data as ActionItem[];
}

// ---- Agent Actions ----

export async function getAgentActions(meetingId: string) {
  const { data, error } = await supabase
    .from('agent_actions')
    .select('*')
    .eq('meeting_id', meetingId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data as AgentAction[];
}

export async function updateAgentAction(id: string, data: Partial<AgentAction>) {
  const { data: action, error } = await supabase
    .from('agent_actions')
    .update(data)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return action as AgentAction;
}

export async function insertAgentActions(actions: Partial<AgentAction>[]) {
  const { data, error } = await supabase
    .from('agent_actions')
    .insert(actions)
    .select();
  if (error) throw error;
  return data as AgentAction[];
}
