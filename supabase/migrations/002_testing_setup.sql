-- ============================================================
-- MeetingOS — Testing Setup Migration
-- ============================================================
-- Run this AFTER 001_initial_schema.sql for testing purposes.
-- Removes auth.users FK constraints and sets permissive RLS
-- so the app works without Supabase Auth.
-- ============================================================

-- ---- Drop existing RLS policies (they require auth.uid()) ----
drop policy if exists "Users access own speaker profiles" on speaker_profiles;
drop policy if exists "Users access own meetings" on meetings;
drop policy if exists "Users access own meeting speakers" on meeting_speakers;
drop policy if exists "Users access own transcripts" on transcript_segments;
drop policy if exists "Users access own summaries" on meeting_summaries;
drop policy if exists "Users access own action items" on action_items;
drop policy if exists "Users access own agent actions" on agent_actions;
drop policy if exists "Users access own integrations" on connected_integrations;
drop policy if exists "Users access own token usage" on token_usage;

-- ---- Create permissive policies for testing ----
-- These allow all operations without requiring auth.uid()

create policy "Testing: allow all on speaker_profiles"
  on speaker_profiles for all using (true) with check (true);

create policy "Testing: allow all on meetings"
  on meetings for all using (true) with check (true);

create policy "Testing: allow all on meeting_speakers"
  on meeting_speakers for all using (true) with check (true);

create policy "Testing: allow all on transcript_segments"
  on transcript_segments for all using (true) with check (true);

create policy "Testing: allow all on meeting_summaries"
  on meeting_summaries for all using (true) with check (true);

create policy "Testing: allow all on action_items"
  on action_items for all using (true) with check (true);

create policy "Testing: allow all on agent_actions"
  on agent_actions for all using (true) with check (true);

create policy "Testing: allow all on connected_integrations"
  on connected_integrations for all using (true) with check (true);

create policy "Testing: allow all on token_usage"
  on token_usage for all using (true) with check (true);

-- ---- Drop auth.users FK constraints for testing ----
-- This allows inserting rows without a real Supabase Auth user.

alter table speaker_profiles drop constraint if exists speaker_profiles_user_id_fkey;
alter table meetings drop constraint if exists meetings_user_id_fkey;
alter table connected_integrations drop constraint if exists connected_integrations_user_id_fkey;
alter table token_usage drop constraint if exists token_usage_user_id_fkey;

-- ---- Allow nullable user_id for testing ----
alter table speaker_profiles alter column user_id drop not null;
alter table meetings alter column user_id drop not null;
alter table connected_integrations alter column user_id drop not null;
alter table token_usage alter column user_id drop not null;
