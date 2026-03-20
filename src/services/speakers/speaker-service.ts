// ============================================================
// MeetingOS — Speaker Recognition Service
// ============================================================
// Uses pgvector similarity search for speaker identification.
// Real embeddings would come from a pyannote.audio sidecar;
// for now we generate mock 192-dimensional vectors.
// ============================================================

import type { SpeakerProfile } from '../../shared/types';
import {
  createSpeakerProfile,
  matchSpeakerEmbedding,
} from '../supabase/queries';

// ---- Constants ----

const EMBEDDING_DIMENSIONS = 192;

/**
 * 10 visually distinct colors for speaker avatar backgrounds.
 * Chosen for good contrast on both light and dark surfaces.
 */
export const SPEAKER_COLORS: string[] = [
  '#4F46E5', // indigo
  '#0891B2', // cyan
  '#059669', // emerald
  '#D97706', // amber
  '#DC2626', // red
  '#7C3AED', // violet
  '#DB2777', // pink
  '#2563EB', // blue
  '#EA580C', // orange
  '#65A30D', // lime
];

// ---- Types ----

export interface SpeakerMatch {
  id: string;
  name: string;
  similarity: number;
}

// ---- Embedding helpers ----

/**
 * Generate a random 192-dimensional embedding vector.
 * Placeholder for a real pyannote.audio sidecar that would
 * extract a voice embedding from an audio clip.
 */
export function generateMockEmbedding(): number[] {
  const embedding: number[] = new Array(EMBEDDING_DIMENSIONS);
  for (let i = 0; i < EMBEDDING_DIMENSIONS; i++) {
    embedding[i] = Math.random() * 2 - 1; // range [-1, 1]
  }

  // L2-normalise so cosine distance works correctly in pgvector
  const norm = Math.sqrt(embedding.reduce((sum, v) => sum + v * v, 0));
  if (norm > 0) {
    for (let i = 0; i < EMBEDDING_DIMENSIONS; i++) {
      embedding[i] /= norm;
    }
  }

  return embedding;
}

// ---- Color helpers ----

/**
 * Pick the next unused color from SPEAKER_COLORS.
 * Cycles back to the start if all colors have been used.
 */
export function getNextColor(existingColors: string[]): string {
  const used = new Set(existingColors.map((c) => c.toLowerCase()));
  const available = SPEAKER_COLORS.find(
    (color) => !used.has(color.toLowerCase()),
  );
  return available ?? SPEAKER_COLORS[existingColors.length % SPEAKER_COLORS.length];
}

// ---- Speaker enrolment & identification ----

/**
 * Enrol a new speaker by creating a profile with a mock voice embedding.
 * In production the embedding would be extracted from a real audio sample.
 */
export async function enrollSpeaker(
  name: string,
  userId: string,
): Promise<SpeakerProfile> {
  const embedding = generateMockEmbedding();

  const profile = await createSpeakerProfile({
    user_id: userId,
    name,
    sample_count: 1,
    // The embedding is stored via the DB trigger / RPC that
    // createSpeakerProfile feeds into. We attach it here so the
    // insert payload includes the vector column.
    ...(({ embedding } as unknown) as Partial<SpeakerProfile>),
  });

  return profile;
}

/**
 * Identify the closest matching speaker for a given voice embedding.
 * Returns the best match (if any) from the user's enrolled speakers.
 */
export async function identifySpeaker(
  embedding: number[],
  userId: string,
): Promise<SpeakerMatch | null> {
  const matches = await matchSpeakerEmbedding(embedding, userId);

  if (!matches || matches.length === 0) {
    return null;
  }

  return matches[0];
}
