import React from 'react';

interface SpeakerAvatarProps {
  name: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  isActive?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-6 w-6 text-[10px]',
  md: 'h-8 w-8 text-xs',
  lg: 'h-12 w-12 text-lg',
} as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0]?.[0] || '?').toUpperCase();
}

export function SpeakerAvatar({
  name,
  color,
  size = 'md',
  isActive = false,
  className = '',
}: SpeakerAvatarProps) {
  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {isActive && (
        <span
          className="absolute inset-0 animate-ping rounded-full opacity-40"
          style={{ backgroundColor: color }}
        />
      )}
      <div
        className={`relative flex items-center justify-center rounded-full font-medium text-white ${SIZE_MAP[size]}`}
        style={{ backgroundColor: color }}
      >
        {getInitials(name)}
      </div>
    </div>
  );
}
