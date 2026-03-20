import React from 'react';
import { Check, X, Loader2, Clock } from 'lucide-react';

type PillStatus = 'pending' | 'running' | 'success' | 'failed';

interface StatusPillProps {
  status: PillStatus;
  size?: 'sm' | 'md';
}

const STATUS_CONFIG: Record<
  PillStatus,
  {
    label: string;
    bgClass: string;
    textClass: string;
    icon: React.ComponentType<{ className?: string }>;
    spin?: boolean;
  }
> = {
  pending: {
    label: 'Pending',
    bgClass: 'bg-surface-hover',
    textClass: 'text-text-muted',
    icon: Clock,
  },
  running: {
    label: 'Running',
    bgClass: '',
    textClass: '',
    icon: Loader2,
    spin: true,
  },
  success: {
    label: 'Success',
    bgClass: 'bg-success/10',
    textClass: 'text-success',
    icon: Check,
  },
  failed: {
    label: 'Failed',
    bgClass: 'bg-danger/10',
    textClass: 'text-danger',
    icon: X,
  },
};

const SIZE_MAP = {
  sm: 'px-2 py-0.5 text-xs gap-1',
  md: 'px-3 py-1 text-sm gap-1.5',
} as const;

const ICON_SIZE_MAP = {
  sm: 'h-3 w-3',
  md: 'h-3.5 w-3.5',
} as const;

export function StatusPill({ status, size = 'sm' }: StatusPillProps) {
  const config = STATUS_CONFIG[status];
  const IconComponent = config.icon;

  // Running status uses cyan accent (not in tailwind config)
  const bgStyle = status === 'running' ? { backgroundColor: 'rgba(0, 229, 255, 0.1)' } : {};
  const textStyle = status === 'running' ? { color: '#00E5FF' } : {};

  return (
    <span
      className={`inline-flex items-center rounded-full font-medium ${config.bgClass} ${config.textClass} ${SIZE_MAP[size]}`}
      style={bgStyle}
    >
      <span style={textStyle}>
        <IconComponent
          className={`${ICON_SIZE_MAP[size]} ${config.spin ? 'animate-spin' : ''}`}
        />
      </span>
      <span style={textStyle}>{config.label}</span>
    </span>
  );
}
