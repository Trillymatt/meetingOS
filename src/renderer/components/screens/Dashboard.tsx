import React, { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, CheckSquare, Bot, ChevronRight, Mic, Activity, ArrowRight, Users } from 'lucide-react';
import { format, isThisWeek } from 'date-fns';
import { useMeetingStore } from '../../stores/meeting-store';
import { useAuthStore } from '../../stores/auth-store';
import { useTeamStore } from '../../stores/team-store';
import { getMeetingType } from '../../../config/meeting-types';
import type { ActionItem } from '../../../shared/types';

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes} min`;
}

function formatMeetingDate(dateStr: string): string {
  return format(new Date(dateStr), "MMM d, yyyy '\u00B7' h:mm a");
}

function getAllActionItems(meetings: { id: string }[]): ActionItem[] {
  const items: ActionItem[] = [];
  for (const m of meetings) {
    try {
      const raw = localStorage.getItem(`meetingos_results_${m.id}`);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.actionItems)) items.push(...parsed.actionItems);
    } catch { /* skip */ }
  }
  return items;
}

export function Dashboard() {
  const navigate = useNavigate();
  const { meetings, loadMeetings, userProfile } = useMeetingStore();
  const { user, profile } = useAuthStore();
  const { loadConnections, getVisibleUserIds, loadAllMembers } = useTeamStore();

  const isFounder = profile?.role_type === 'founder';
  const isManager = profile?.role_type === 'manager';
  const showTeamStat = isFounder || isManager;

  useEffect(() => {
    loadMeetings();
    loadConnections();
    if (isFounder) loadAllMembers();
  }, [loadMeetings, loadConnections, loadAllMembers, isFounder]);

  const meetingsThisWeek = useMemo(
    () => meetings.filter((m) => m.started_at && isThisWeek(new Date(m.started_at))),
    [meetings],
  );

  const recentMeetings = useMemo(
    () =>
      [...meetings]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 5),
    [meetings],
  );

  const allActions = useMemo(() => getAllActionItems(meetings), [meetings]);
  const myPendingActions = allActions.filter((a) => {
    if (a.completed) return false;
    return a.owner_user_id === user?.id
      || (!a.owner_user_id && profile?.name && a.owner_name.toLowerCase().includes(profile.name.split(' ')[0].toLowerCase()));
  }).length;

  const teamPendingActions = useMemo(() => {
    if (!showTeamStat) return 0;
    const visibleIds = getVisibleUserIds();
    return allActions.filter((a) => {
      if (a.completed) return false;
      return a.owner_user_id && visibleIds.includes(a.owner_user_id) && a.owner_user_id !== user?.id;
    }).length;
  }, [allActions, showTeamStat, getVisibleUserIds, user?.id]);

  const stats = [
    {
      label: 'Meetings This Week',
      value: meetingsThisWeek.length,
      helper: meetingsThisWeek.length > 0 ? 'View this week timeline' : 'No meetings yet this week',
      icon: Calendar,
      accent: 'text-accent',
      bg: 'bg-accent/10',
      onClick: () => navigate('/history?scope=week'),
    },
    {
      label: 'My Action Items',
      value: `${myPendingActions} pending`,
      helper: 'Open your todo workspace',
      icon: CheckSquare,
      accent: 'text-warning',
      bg: 'bg-warning/10',
      onClick: () => navigate('/todos'),
    },
    showTeamStat
      ? {
          label: 'Team Items',
          value: `${teamPendingActions} pending`,
          helper: 'See your team\'s action items',
          icon: Users,
          accent: 'text-success',
          bg: 'bg-success/10',
          onClick: () => navigate('/todos'),
        }
      : {
          label: 'Completed Meetings',
          value: `${meetings.filter((m) => m.status === 'completed').length} completed`,
          helper: 'Inspect full summaries and outcomes',
          icon: Bot,
          accent: 'text-success',
          bg: 'bg-success/10',
          onClick: () => navigate('/history?status=completed'),
        },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="font-display italic text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl" style={{ letterSpacing: '-0.02em' }}>
          Welcome back{userProfile.name ? `, ${userProfile.name}` : ''}
        </h1>
        <p className="mt-1.5 text-xs font-sans tracking-wide text-text-muted sm:text-sm">
          {format(new Date(), 'EEEE, MMMM d, yyyy')}
        </p>
        <p className="mt-3 max-w-2xl text-xs text-text-muted sm:text-sm">
          You have {myPendingActions} open action item{myPendingActions === 1 ? '' : 's'}
          {showTeamStat && teamPendingActions > 0 ? ` and ${teamPendingActions} team item${teamPendingActions === 1 ? '' : 's'}` : ''}{' '}
          this week. Pick up where you left off.
        </p>
      </div>

      {/* Stats row */}
      <div className="mb-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map(({ label, value, helper, icon: Icon, accent, bg, onClick }) => (
          <button
            key={label}
            onClick={onClick}
            className="item rounded-xl border border-border bg-surface p-4 text-left shadow-sm transition-all hover:shadow-md sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-sans uppercase tracking-[0.08em] text-text-muted">{label}</p>
                <p className="mt-2 text-lg font-display font-semibold text-text-primary sm:text-xl">{value}</p>
                <div className="mt-2 flex items-center gap-1 text-xs text-text-muted">
                  <span className="break-words">{helper}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-10 sm:w-10 ${bg}`}>
                <Icon className={`h-5 w-5 ${accent}`} />
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Recent Meetings */}
      <div>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-display italic text-xl font-semibold text-text-primary" style={{ letterSpacing: '-0.02em' }}>
            Recent Meetings
          </h2>
          {meetings.length > 0 && (
            <button
              onClick={() => navigate('/history')}
              className="flex items-center gap-1 text-xs font-sans uppercase tracking-[0.08em] text-text-muted transition-colors hover:text-accent"
            >
              View all
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {recentMeetings.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface py-16">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/10">
              <Mic className="h-8 w-8 text-accent" />
            </div>
            <p className="text-sm font-sans font-medium text-text-secondary">No meetings yet</p>
            <p className="mt-1 mb-6 text-xs font-sans text-text-muted">
              Record your first meeting to see it here.
            </p>
            <button
              onClick={() => navigate('/new')}
              className="btn-gold flex items-center gap-2 px-5 py-2.5 text-sm font-sans font-medium"
            >
              <Activity className="h-4 w-4" />
              Record your first meeting
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {recentMeetings.map((meeting) => {
              const meetingType = getMeetingType(meeting.meeting_type);
              return (
                <button
                  key={meeting.id}
                  onClick={() => navigate(`/summary/${meeting.id}`)}
                  className="item card flex w-full items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4 text-left shadow-sm"
                >
                  <div className="flex items-center gap-2 min-w-[140px]">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: meetingType?.color ?? '#a8a29e' }}
                    />
                    <span className="text-xs font-sans font-medium tracking-wide text-text-muted">
                      {meetingType?.name ?? 'Unknown'}
                    </span>
                  </div>
                  <span className="flex-1 truncate text-sm font-sans font-medium text-text-primary">
                    {meeting.title}
                  </span>
                  <span className="text-xs font-sans text-text-muted whitespace-nowrap">
                    {meeting.started_at ? formatMeetingDate(meeting.started_at) : 'Not started'}
                  </span>
                  {meeting.duration_seconds != null && (
                    <span className="min-w-[60px] text-right text-xs font-sans text-text-muted">
                      {formatDuration(meeting.duration_seconds)}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-sans font-medium ${
                      meeting.status === 'completed'
                        ? 'bg-success/10 text-success'
                        : meeting.status === 'processing'
                          ? 'bg-warning/10 text-warning'
                          : 'bg-border/40 text-text-muted'
                    }`}
                  >
                    {meeting.status === 'completed'
                      ? 'Completed'
                      : meeting.status === 'processing'
                        ? 'Processing'
                        : meeting.status}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
