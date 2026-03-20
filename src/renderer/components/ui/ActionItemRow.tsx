import React from 'react';
import { Check } from 'lucide-react';
import { SpeakerAvatar } from './SpeakerAvatar';
import type { ActionItem } from '../../../shared/types';

interface ActionItemRowProps {
  item: ActionItem;
  onToggle: (id: string) => void;
  onEdit?: (id: string) => void;
}

const PRIORITY_DOT_COLOR: Record<string, string> = {
  high: '#EF4444',
  medium: '#F59E0B',
  low: '#22C55E',
};

export function ActionItemRow({ item, onToggle, onEdit }: ActionItemRowProps) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:bg-surface-hover">
      {/* Checkbox */}
      <button
        onClick={() => onToggle(item.id)}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-all ${
          item.completed
            ? 'border-success bg-success text-white'
            : 'border-border-light hover:border-accent'
        }`}
      >
        {item.completed && <Check className="h-3 w-3" />}
      </button>

      {/* Task text */}
      <div
        className="min-w-0 flex-1 cursor-pointer"
        onClick={() => onEdit?.(item.id)}
      >
        <p
          className={`text-sm ${
            item.completed ? 'text-text-muted line-through' : 'text-text-primary'
          }`}
        >
          {item.task}
        </p>

        <div className="mt-1.5 flex items-center gap-3">
          {/* Owner avatar */}
          <div className="flex items-center gap-1.5 text-xs text-text-muted">
            <SpeakerAvatar name={item.owner_name} color="#6366F1" size="sm" />
            <span>{item.owner_name}</span>
          </div>

          {/* Due date */}
          {item.due_date && (
            <span className="text-xs text-text-muted">Due {item.due_date}</span>
          )}

          {/* Priority dot */}
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: PRIORITY_DOT_COLOR[item.priority] }}
            title={`${item.priority} priority`}
          />
        </div>
      </div>
    </div>
  );
}
