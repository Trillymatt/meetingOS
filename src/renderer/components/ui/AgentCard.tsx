import React from 'react';
import {
  ExternalLink,
  ToggleLeft,
  ToggleRight,
  RefreshCw,
} from 'lucide-react';
import * as Icons from 'lucide-react';
import { StatusPill } from './StatusPill';
import type { AgentAction } from '../../../shared/types';

interface AgentCardProps {
  action: AgentAction;
  integrationIcon: string;
  onToggle: (id: string) => void;
  onRetry?: (id: string) => void;
}

export function AgentCard({ action, integrationIcon, onToggle, onRetry }: AgentCardProps) {
  const IntegrationIcon =
    (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[integrationIcon] ||
    Icons.Circle;

  const isPending = action.status === 'pending';

  // Map AgentActionStatus to StatusPill's status type
  const pillStatus = action.status === 'done'
    ? 'success'
    : action.status === 'queued'
    ? 'running'
    : (action.status as 'pending' | 'running' | 'failed');

  return (
    <div
      className={`flex items-center gap-4 rounded-lg border p-4 transition-all ${
        action.enabled
          ? 'border-border bg-surface-light'
          : 'border-border/50 bg-surface opacity-50'
      }`}
    >
      {/* Toggle (only interactive when pending) */}
      {isPending && (
        <button
          onClick={() => onToggle(action.id)}
          className="text-text-muted transition-colors hover:text-text-primary"
        >
          {action.enabled ? (
            <ToggleRight className="h-6 w-6 text-accent" />
          ) : (
            <ToggleLeft className="h-6 w-6" />
          )}
        </button>
      )}

      {/* Integration icon */}
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-hover">
        <IntegrationIcon className="h-4 w-4 text-text-secondary" />
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-text-primary">{action.label}</p>
        <p className="text-xs text-text-muted">{action.description}</p>
        {action.error_message && (
          <p className="mt-1 text-xs text-danger">{action.error_message}</p>
        )}
      </div>

      {/* Status pill */}
      <StatusPill status={pillStatus} size="sm" />

      {/* Retry button for failed actions */}
      {action.status === 'failed' && onRetry && (
        <button
          onClick={() => onRetry(action.id)}
          className="text-text-muted transition-colors hover:text-text-primary"
          title="Retry"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      )}

      {/* External link when result_url exists */}
      {action.result_url && (
        <a
          href={action.result_url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent hover:text-accent-hover"
          title="Open result"
        >
          <ExternalLink className="h-4 w-4" />
        </a>
      )}
    </div>
  );
}
