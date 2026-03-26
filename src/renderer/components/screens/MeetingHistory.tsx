import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Inbox } from 'lucide-react';
import { format, isThisWeek } from 'date-fns';
import { useMeetingStore } from '../../stores/meeting-store';
import { getMeetingType, MEETING_TYPES } from '../../../config/meeting-types';
import type { MeetingTypeId } from '../../../shared/types';

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes} min`;
}

function formatMeetingDate(dateStr: string): string {
  return format(new Date(dateStr), "MMM d, yyyy '\u00B7' h:mm a");
}

export function MeetingHistory() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { meetings, loadMeetings } = useMeetingStore();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<MeetingTypeId | 'all'>('all');
  const scope = searchParams.get('scope');
  const statusFilter = searchParams.get('status');

  useEffect(() => {
    loadMeetings();
  }, [loadMeetings]);

  const filteredMeetings = useMemo(() => {
    const query = search.toLowerCase().trim();
    return [...meetings]
      .filter((m) => {
        if (scope === 'week' && (!m.started_at || !isThisWeek(new Date(m.started_at)))) return false;
        if (statusFilter === 'completed' && m.status !== 'completed') return false;
        if (typeFilter !== 'all' && m.meeting_type !== typeFilter) return false;
        if (query && !m.title.toLowerCase().includes(query)) return false;
        return true;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [meetings, search, typeFilter, scope, statusFilter]);

  const availableTypes = useMemo(() => {
    const typeIds = new Set(meetings.map((m) => m.meeting_type));
    return MEETING_TYPES.filter((t) => typeIds.has(t.id));
  }, [meetings]);

  return (
    <div className="flex-1 overflow-y-auto p-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="font-display italic text-2xl font-semibold text-text-primary" style={{ letterSpacing: '-0.02em' }}>
          Meeting History
        </h1>
      </div>

      {/* Search bar */}
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
        <input
          type="text"
          placeholder="Search meetings..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border border-border bg-surface-light py-2.5 pl-10 pr-4 text-sm font-sans text-text-primary placeholder:text-text-muted"
        />
      </div>

      {/* Filter row */}
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          onClick={() => setTypeFilter('all')}
          className={`rounded-lg px-3 py-1.5 text-xs font-sans font-medium transition-all ${
            typeFilter === 'all'
              ? 'btn-gold'
              : 'border border-border bg-surface text-text-secondary hover:bg-surface-light hover:text-text-primary'
          }`}
        >
          All Types
        </button>
        {availableTypes.map((mt) => (
          <button
            key={mt.id}
            onClick={() => setTypeFilter(mt.id)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-sans font-medium transition-all ${
              typeFilter === mt.id
                ? 'text-white shadow-sm'
                : 'border border-border bg-surface text-text-secondary hover:bg-surface-light hover:text-text-primary'
            }`}
            style={typeFilter === mt.id ? { backgroundColor: mt.color } : undefined}
          >
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: mt.color }}
            />
            {mt.name}
          </button>
        ))}
      </div>

      {/* Meeting list */}
      {filteredMeetings.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface py-16">
          <Inbox className="mb-3 h-10 w-10 text-text-muted" />
          <p className="text-sm font-sans font-medium text-text-secondary">No meetings found</p>
          <p className="mt-1 text-xs font-sans text-text-muted">
            {search || typeFilter !== 'all'
              ? 'Try adjusting your search or filters.'
              : 'Start a new meeting to see it here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredMeetings.map((meeting) => {
            const meetingType = getMeetingType(meeting.meeting_type);
            return (
              <button
                key={meeting.id}
                onClick={() => navigate(`/summary/${meeting.id}`)}
                className="item card flex w-full items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4 text-left shadow-sm"
              >
                {/* Meeting type badge */}
                <div className="flex items-center gap-2 min-w-[140px]">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: meetingType?.color ?? '#a8a29e' }}
                  />
                  <span className="text-xs font-sans font-medium tracking-wide text-text-muted">
                    {meetingType?.name ?? 'Unknown'}
                  </span>
                </div>

                {/* Title */}
                <span className="flex-1 truncate text-sm font-sans font-medium text-text-primary">
                  {meeting.title}
                </span>

                {/* Date */}
                <span className="text-xs font-sans text-text-muted whitespace-nowrap">
                  {meeting.started_at ? formatMeetingDate(meeting.started_at) : 'Not started'}
                </span>

                {/* Duration */}
                {meeting.duration_seconds != null && (
                  <span className="min-w-[60px] text-right text-xs font-sans text-text-muted">
                    {formatDuration(meeting.duration_seconds)}
                  </span>
                )}

                {/* Status */}
                {meeting.status === 'completed' && (
                  <span className="rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-sans font-medium text-success">
                    Completed
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
