-- Append a new speaker embedding and bump profile counters.
-- Uses pgvector(192) to align with existing speaker_profiles.embeddings column.

create or replace function append_speaker_embedding(
  profile_id uuid,
  new_embedding vector(192)
)
returns speaker_profiles
language plpgsql
security definer
as $$
declare
  updated_profile speaker_profiles;
begin
  update speaker_profiles
  set
    embeddings = coalesce(embeddings, '{}'::vector(192)[]) || array[new_embedding],
    sample_count = coalesce(sample_count, 0) + 1,
    last_seen_at = now()
  where id = profile_id
  returning * into updated_profile;

  return updated_profile;
end;
$$;
