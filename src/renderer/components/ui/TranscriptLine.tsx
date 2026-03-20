import React from 'react';
import { SpeakerAvatar } from './SpeakerAvatar';
import type { TranscriptSegment } from '../../../shared/types';

interface TranscriptLineProps {
  segment: TranscriptSegment;
  speakerColor: string;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function TranscriptLine({ segment, speakerColor }: TranscriptLineProps) {
  const displayName = segment.speaker_name || segment.diarization_id;

  return (
    <div className="flex gap-3 border-b border-border/50 py-3 last:border-0">
      <SpeakerAvatar
        name={displayName}
        color={speakerColor}
        size="md"
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-medium text-text-primary">
            {displayName}
          </span>
          <span className="text-xs text-text-muted">
            {formatTime(segment.start_time)}
          </span>
        </div>
        <p className="font-mono text-sm text-text-secondary">{segment.text}</p>
      </div>
    </div>
  );
}
