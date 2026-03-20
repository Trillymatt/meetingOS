-- ============================================================
-- MeetingOS — Initial Database Migration
-- ============================================================

-- Enable pgvector extension for speaker embeddings
create extension if not exists vector;

-- ---- Speaker Profiles ----
create table speaker_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  name text not null,
  avatar_color text default '#6366F1',
  embeddings vector(192)[] default '{}',
  sample_count integer default 0,
  created_at timestamptz default now(),
  last_seen_at timestamptz
);

create index idx_speaker_profiles_user on speaker_profiles(user_id);

-- ---- Meetings ----
create table meetings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  title text not null default 'Untitled Meeting',
  meeting_type text not null,
  status text not null default 'setup' check (status in ('setup', 'recording', 'processing', 'completed')),
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer,
  created_at timestamptz default now()
);

create index idx_meetings_user on meetings(user_id);
create index idx_meetings_status on meetings(status);
create index idx_meetings_created on meetings(created_at desc);

-- ---- Meeting Speakers (junction) ----
create table meeting_speakers (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid references meetings on delete cascade,
  speaker_profile_id uuid references speaker_profiles on delete set null,
  diarization_id text not null,
  talk_time_seconds integer default 0,
  unique(meeting_id, diarization_id)
);

create index idx_meeting_speakers_meeting on meeting_speakers(meeting_id);

-- ---- Transcript Segments ----
create table transcript_segments (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid references meetings on delete cascade,
  speaker_profile_id uuid references speaker_profiles on delete set null,
  diarization_id text not null,
  text text not null,
  start_time real not null,
  end_time real not null,
  confidence real default 1.0,
  created_at timestamptz default now()
);

create index idx_transcript_meeting on transcript_segments(meeting_id);
create index idx_transcript_time on transcript_segments(meeting_id, start_time);

-- ---- Meeting Summaries ----
create table meeting_summaries (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid references meetings on delete cascade unique,
  summary text not null,
  key_decisions jsonb default '[]',
  open_questions jsonb default '[]',
  speaker_breakdown jsonb default '{}',
  extraction_data jsonb default '{}',
  created_at timestamptz default now()
);

-- ---- Action Items ----
create table action_items (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid references meetings on delete cascade,
  task text not null,
  owner_speaker_id uuid references speaker_profiles on delete set null,
  owner_name text not null default 'Unassigned',
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  type text not null default 'todo' check (type in ('todo', 'review', 'decision')),
  due_date date,
  completed boolean default false,
  created_at timestamptz default now()
);

create index idx_action_items_meeting on action_items(meeting_id);

-- ---- Agent Actions ----
create table agent_actions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid references meetings on delete cascade,
  action_template_id text not null,
  label text not null,
  description text not null,
  integration text not null,
  status text not null default 'pending' check (status in ('pending', 'queued', 'running', 'done', 'failed')),
  enabled boolean default true,
  result_url text,
  error_message text,
  created_at timestamptz default now(),
  started_at timestamptz,
  completed_at timestamptz
);

create index idx_agent_actions_meeting on agent_actions(meeting_id);

-- ---- Connected Integrations ----
create table connected_integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  integration_id text not null,
  access_token text,
  refresh_token text,
  connected_at timestamptz default now(),
  unique(user_id, integration_id)
);

-- ---- Token Usage ----
create table token_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  meeting_id uuid references meetings on delete set null,
  model text not null,
  input_tokens integer not null,
  output_tokens integer not null,
  total_tokens integer generated always as (input_tokens + output_tokens) stored,
  cost_usd numeric(10,6),
  operation text not null, -- 'extraction' | 'speaker_name' | 'title_generation' | 'custom'
  created_at timestamptz default now()
);

create index idx_token_usage_user on token_usage(user_id);
create index idx_token_usage_meeting on token_usage(meeting_id);

-- ============================================================
-- Row Level Security
-- ============================================================

alter table speaker_profiles enable row level security;
alter table meetings enable row level security;
alter table meeting_speakers enable row level security;
alter table transcript_segments enable row level security;
alter table meeting_summaries enable row level security;
alter table action_items enable row level security;
alter table agent_actions enable row level security;
alter table connected_integrations enable row level security;
alter table token_usage enable row level security;

-- All tables: users can only access their own data

create policy "Users access own speaker profiles"
  on speaker_profiles for all using (auth.uid() = user_id);

create policy "Users access own meetings"
  on meetings for all using (auth.uid() = user_id);

create policy "Users access own meeting speakers"
  on meeting_speakers for all using (
    meeting_id in (select id from meetings where user_id = auth.uid())
  );

create policy "Users access own transcripts"
  on transcript_segments for all using (
    meeting_id in (select id from meetings where user_id = auth.uid())
  );

create policy "Users access own summaries"
  on meeting_summaries for all using (
    meeting_id in (select id from meetings where user_id = auth.uid())
  );

create policy "Users access own action items"
  on action_items for all using (
    meeting_id in (select id from meetings where user_id = auth.uid())
  );

create policy "Users access own agent actions"
  on agent_actions for all using (
    meeting_id in (select id from meetings where user_id = auth.uid())
  );

create policy "Users access own integrations"
  on connected_integrations for all using (auth.uid() = user_id);

create policy "Users access own token usage"
  on token_usage for all using (auth.uid() = user_id);

-- ---- pgvector similarity function ----
create or replace function match_speaker_embedding(
  query_embedding vector(192),
  match_threshold float default 0.85,
  match_count int default 5,
  filter_user_id uuid default null
)
returns table (
  id uuid,
  name text,
  similarity float
)
language plpgsql
as $$
begin
  return query
  select
    sp.id,
    sp.name,
    1 - (sp.embeddings[1] <=> query_embedding) as similarity
  from speaker_profiles sp
  where
    (filter_user_id is null or sp.user_id = filter_user_id)
    and array_length(sp.embeddings, 1) > 0
    and 1 - (sp.embeddings[1] <=> query_embedding) > match_threshold
  order by sp.embeddings[1] <=> query_embedding
  limit match_count;
end;
$$;
