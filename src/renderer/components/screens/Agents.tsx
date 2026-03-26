import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, ExternalLink, Filter, Inbox, Rocket, Search } from 'lucide-react';
import { useMeetingStore } from '../../stores/meeting-store';
import type { AgentAction, AgentActionStatus, Meeting } from '../../../shared/types';

type AgentStatusFilter = 'all' | 'pending' | 'running' | 'done' | 'failed';

interface AgentRow {
  action: AgentAction;
  meeting: Meeting;
}

interface StoredMeetingResults {
  agentActions?: AgentAction[];
}

function getAgentActionsForMeeting(meetingId: string): AgentAction[] {
  try {
    const raw = localStorage.getItem(`meetingos_results_${meetingId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredMeetingResults;
    return Array.isArray(parsed.agentActions) ? parsed.agentActions : [];
  } catch {
    return [];
  }
}

const STATUS_STYLES: Record<AgentActionStatus, string> = {
  pending: 'bg-border/30 text-text-muted',
  queued: 'bg-accent/10 text-accent',
  running: 'bg-accent/10 text-accent',
  done: 'bg-success/10 text-success',
  failed: 'bg-danger/10 text-danger',
};

export function Agents() {
  const navigate = useNavigate();
  const { meetings, loadMeetings } = useMeetingStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AgentStatusFilter>('all');

  useEffect(() => {
    loadMeetings();
  }, [loadMeetings]);

  const allRows = useMemo<AgentRow[]>(() => {
    const rows: AgentRow[] = [];
    for (const meeting of meetings) {
      const actions = getAgentActionsForMeeting(meeting.id);
      for (const action of actions) {
        rows.push({ action, meeting });
      }
    }
    return rows.sort(
      (a, b) => new Date(b.action.created_at).getTime() - new Date(a.action.created_at).getTime(),
    );
  }, [meetings]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allRows.filter(({ action, meeting }) => {
      if (statusFilter !== 'all' && action.status !== statusFilter) return false;
      if (!query) return true;
      return (
        action.label.toLowerCase().includes(query) ||
        action.integration.toLowerCase().includes(query) ||
        meeting.title.toLowerCase().includes(query)
      );
    });
  }, [allRows, search, statusFilter]);

  const stats = {
    pending: allRows.filter((r) => r.action.status === 'pending').length,
    running: allRows.filter((r) => r.action.status === 'running' || r.action.status === 'queued').length,
    done: allRows.filter((r) => r.action.status === 'done').length,
    failed: allRows.filter((r) => r.action.status === 'failed').length,
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-text-primary sm:text-2xl">Agents</h1>
          <p className="mt-1 text-xs text-text-muted sm:text-sm">
            Review agent actions across meetings and jump into any run.
          </p>
        </div>
        <button
          onClick={() => navigate('/new')}
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
        >
          <Rocket className="h-3.5 w-3.5" />
          New Meeting
        </button>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface-light p-4">
          <p className="text-xs text-text-muted">Pending</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">{stats.pending}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface-light p-4">
          <p className="text-xs text-text-muted">Running</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">{stats.running}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface-light p-4">
          <p className="text-xs text-text-muted">Completed</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">{stats.done}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface-light p-4">
          <p className="text-xs text-text-muted">Failed</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">{stats.failed}</p>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:min-w-[280px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by action, integration, or meeting..."
            className="w-full rounded-lg border border-border bg-surface-light py-2.5 pl-10 pr-4 text-sm text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-accent"
          />
        </div>
        {(['all', 'pending', 'running', 'done', 'failed'] as AgentStatusFilter[]).map((value) => (
          <button
            key={value}
            onClick={() => setStatusFilter(value)}
            className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              statusFilter === value
                ? 'bg-accent text-white'
                : 'border border-border bg-surface-light text-text-secondary hover:bg-surface-hover'
            }`}
          >
            {value[0].toUpperCase() + value.slice(1)}
          </button>
        ))}
      </div>

      <div className="mb-5 flex items-center gap-1.5 rounded-lg border border-border bg-surface p-3 text-xs text-text-muted">
        <Filter className="h-3.5 w-3.5" />
        Showing {filtered.length} action{filtered.length === 1 ? '' : 's'}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface-light py-16">
          <Inbox className="mb-3 h-10 w-10 text-text-muted" />
          <p className="text-sm font-medium text-text-secondary">No agent actions found</p>
          <p className="mt-1 text-xs text-text-muted">Try adjusting your search or filters.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(({ action, meeting }) => (
            <div
              key={action.id}
              className="flex items-center gap-3 rounded-xl border border-border bg-surface-light p-4"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-hover">
                <Bot className="h-4 w-4 text-text-secondary" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-text-primary">{action.label}</p>
                <p className="text-xs text-text-muted">
                  {meeting.title} · {action.integration}
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[action.status]}`}>
                {action.status}
              </span>
              <button
                onClick={() => navigate(`/summary/${meeting.id}`)}
                className="inline-flex items-center gap-1 rounded bg-accent/10 px-2 py-1 text-xs text-accent hover:bg-accent/20"
              >
                Open
                <ExternalLink className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
