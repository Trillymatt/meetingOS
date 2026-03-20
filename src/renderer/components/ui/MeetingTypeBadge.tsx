import React from 'react';
import * as Icons from 'lucide-react';
import type { MeetingTypeConfig } from '../../../shared/types';

interface MeetingTypeBadgeProps {
  meetingType: MeetingTypeConfig;
  size?: 'sm' | 'md';
}

const SIZE_MAP = {
  sm: 'px-2 py-0.5 text-xs gap-1',
  md: 'px-3 py-1 text-sm gap-1.5',
} as const;

const ICON_SIZE_MAP = {
  sm: 'h-3 w-3',
  md: 'h-4 w-4',
} as const;

export function MeetingTypeBadge({ meetingType, size = 'sm' }: MeetingTypeBadgeProps) {
  const IconComponent =
    (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[meetingType.icon] ||
    Icons.Circle;

  return (
    <span
      className={`inline-flex items-center rounded-full font-medium ${SIZE_MAP[size]}`}
      style={{
        backgroundColor: `${meetingType.color}1A`,
        color: meetingType.color,
      }}
    >
      <IconComponent className={ICON_SIZE_MAP[size]} />
      {meetingType.name}
    </span>
  );
}
