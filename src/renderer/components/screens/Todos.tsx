import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckSquare, Filter, Inbox, ExternalLink, Link2, Search, Check, Users, User } from 'lucide-react';
import { useMeetingStore } from '../../stores/meeting-store';
import { useAuthStore } from '../../stores/auth-store';
import { useTeamStore } from '../../stores/team-store';
import type { ActionItem, Meeting } from '../../../shared/types';

type TodoStatusFilter = 'all' | 'open' | 'completed';
type TodoViewTab = 'mine' | 'team' | 'unassigned';

interface TodoWithMeeting {
  item: ActionItem;
  meeting: Meeting;
}

interface StoredMeetingResults {
  actionItems?: ActionItem[];
}

function getActionItemsForMeeting(meetingId: string): ActionItem[] {
  try {
    const raw = localStorage.getItem(`meetingos_results_${meetingId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredMeetingResults;
    return Array.isArray(parsed.actionItems) ? parsed.actionItems : [];
  } catch {
    return [];
  }
}

export function Todos() {
  const navigate = useNavigate();
  const { meetings, loadMeetings, currentMeeting, actionItems, setActionItems } = useMeetingStore();
  const { user, profile } = useAuthStore();
  const { loadConnections, getVisibleUserIds, loadAllMembers } = useTeamStore();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<TodoStatusFilter>('open');
  const [viewTab, setViewTab] = useState<TodoViewTab>('mine');
  const [refreshToken, setRefreshToken] = useState(0);

  const isFounder = profile?.role_type === 'founder';
  const isManager = profile?.role_type === 'manager';
  const showTeamTab = isFounder || isManager;

  useEffect(() => {
    loadMeetings();
    loadConnections();
    if (isFounder) loadAllMembers();
  }, [loadMeetings, loadConnections, loadAllMembers, isFounder]);

  const allTodos = useMemo<TodoWithMeeting[]>(() => {
    const rows: TodoWithMeeting[] = [];
    for (const meeting of meetings) {
      const items = getActionItemsForMeeting(meeting.id);
      for (const item of items) {
        rows.push({ item, meeting });
      }
    }
    return rows.sort((a, b) => {
      if (a.item.completed !== b.item.completed) {
        return a.item.completed ? 1 : -1;
      }
      return new Date(b.item.created_at).getTime() - new Date(a.item.created_at).getTime();
    });
  }, [meetings, refreshToken]);

  const filteredTodos = useMemo(() => {
    const userId = user?.id;
    const visibleIds = getVisibleUserIds();
    const query = search.trim().toLowerCase();

    return allTodos.filter(({ item, meeting }) => {
      // Status filter
      if (status === 'open' && item.completed) return false;
      if (status === 'completed' && !item.completed) return false;

      // View tab filter
      if (viewTab === 'mine') {
        // Show items assigned to me, or items where owner_name matches my name (fallback for unresolved)
        const isMyItem = item.owner_user_id === userId
          || (!item.owner_user_id && profile?.name && item.owner_name.toLowerCase().includes(profile.name.split(' ')[0].toLowerCase()));
        if (!isMyItem) return false;
      } else if (viewTab === 'team') {
        // Show items assigned to anyone in my visible scope (excluding myself)
        if (item.owner_user_id) {
          if (!visibleIds.includes(item.owner_user_id) || item.owner_user_id === userId) return false;
        } else {
          return false; // Unresolved items don't show in team view
        }
      } else if (viewTab === 'unassigned') {
        if (item.owner_user_id) return false;
      }

      // Search filter
      if (!query) return true;
      return (
        item.task.toLowerCase().includes(query) ||
        item.owner_name.toLowerCase().includes(query) ||
        meeting.title.toLowerCase().includes(query)
      );
    });
  }, [allTodos, search, status, viewTab, user?.id, profile?.name, getVisibleUserIds]);

  const toggleTodo = (meetingId: string, itemId: string) => {
    const key = `meetingos_results_${meetingId}`;
    const raw = localStorage.getItem(key);
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw) as StoredMeetingResults;
      const existing = Array.isArray(parsed.actionItems) ? parsed.actionItems : [];
      const updated = existing.map((item) =>
        item.id === itemId ? { ...item, completed: !item.completed } : item
      );
      localStorage.setItem(key, JSON.stringify({ ...parsed, actionItems: updated }));

      if (currentMeeting?.id === meetingId) {
        const localUpdated = actionItems.map((item) =>
          item.id === itemId ? { ...item, completed: !item.completed } : item
        );
        setActionItems(localUpdated);
      }

      setRefreshToken((v) => v + 1);
    } catch {
      // no-op
    }
  };

  const myTodoCount = allTodos.filter(({ item }) => {
    const isMyItem = item.owner_user_id === user?.id
      || (!item.owner_user_id && profile?.name && item.owner_name.toLowerCase().includes(profile.name.split(' ')[0].toLowerCase()));
    return isMyItem && !item.completed;
  }).length;

  const teamTodoCount = showTeamTab
    ? allTodos.filter(({ item }) => {
        const visibleIds = getVisibleUserIds();
        return item.owner_user_id
          && visibleIds.includes(item.owner_user_id)
          && item.owner_user_id !== user?.id
          && !item.completed;
      }).length
    : 0;

  const completedCount = allTodos.filter(({ item }) => {
    if (viewTab === 'mine') {
      const isMyItem = item.owner_user_id === user?.id
        || (!item.owner_user_id && profile?.name && item.owner_name.toLowerCase().includes(profile.name.split(' ')[0].toLowerCase()));
      return isMyItem && item.completed;
    }
    return item.completed;
  }).length;

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-text-primary sm:text-2xl">Todo Workspace</h1>
          <p className="mt-1 text-xs text-text-muted sm:text-sm">
            Your action items from meetings, all in one place.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-text-muted sm:text-xs">
          <Link2 className="h-3.5 w-3.5" />
          Trello/Jira one-click sync coming next
        </div>
      </div>

      {/* View tabs */}
      <div className="mb-5 flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
        <button
          onClick={() => setViewTab('mine')}
          className={`flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
            viewTab === 'mine' ? 'bg-accent text-white' : 'text-text-secondary hover:bg-surface-hover'
          }`}
        >
          <User className="h-3.5 w-3.5" />
          My Todos
          {myTodoCount > 0 && (
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${
              viewTab === 'mine' ? 'bg-white/20' : 'bg-accent/10 text-accent'
            }`}>
              {myTodoCount}
            </span>
          )}
        </button>
        {showTeamTab && (
          <button
            onClick={() => setViewTab('team')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
              viewTab === 'team' ? 'bg-accent text-white' : 'text-text-secondary hover:bg-surface-hover'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Team
            {teamTodoCount > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                viewTab === 'team' ? 'bg-white/20' : 'bg-accent/10 text-accent'
              }`}>
                {teamTodoCount}
              </span>
            )}
          </button>
        )}
        {isFounder && (
          <button
            onClick={() => setViewTab('unassigned')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
              viewTab === 'unassigned' ? 'bg-accent text-white' : 'text-text-secondary hover:bg-surface-hover'
            }`}
          >
            Unassigned
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface-light p-4">
          <p className="text-xs text-text-muted">My Open</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">{myTodoCount}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface-light p-4">
          <p className="text-xs text-text-muted">Completed</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">{completedCount}</p>
        </div>
        {showTeamTab ? (
          <div className="rounded-xl border border-border bg-surface-light p-4">
            <p className="text-xs text-text-muted">Team Open</p>
            <p className="mt-1 text-lg font-semibold text-text-primary">{teamTodoCount}</p>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-surface-light p-4">
            <p className="text-xs text-text-muted">Total</p>
            <p className="mt-1 text-lg font-semibold text-text-primary">{allTodos.length}</p>
          </div>
        )}
      </div>

      {/* Search + status filter */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:min-w-[280px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by task, owner, or meeting..."
            className="w-full rounded-lg border border-border bg-surface-light py-2.5 pl-10 pr-4 text-sm text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-accent"
          />
        </div>
        {(['open', 'completed', 'all'] as TodoStatusFilter[]).map((value) => (
          <button
            key={value}
            onClick={() => setStatus(value)}
            className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              status === value
                ? 'bg-accent text-white'
                : 'border border-border bg-surface-light text-text-secondary hover:bg-surface-hover'
            }`}
          >
            {value === 'all' ? 'All' : value[0].toUpperCase() + value.slice(1)}
          </button>
        ))}
      </div>

      <div className="mb-5 flex items-center justify-between rounded-lg border border-border bg-surface p-3 text-xs text-text-muted">
        <span className="flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5" />
          Showing {filteredTodos.length} item{filteredTodos.length === 1 ? '' : 's'}
        </span>
        <div className="flex gap-2">
          <button className="rounded-md border border-border px-2.5 py-1 hover:bg-surface-hover">
            Connect Trello
          </button>
          <button className="rounded-md border border-border px-2.5 py-1 hover:bg-surface-hover">
            Connect Jira
          </button>
        </div>
      </div>

      {filteredTodos.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface-light py-16">
          <Inbox className="mb-3 h-10 w-10 text-text-muted" />
          <p className="text-sm font-medium text-text-secondary">
            {viewTab === 'mine' ? 'No action items assigned to you' :
             viewTab === 'team' ? 'No team action items' :
             'No unassigned items'}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {viewTab === 'mine'
              ? 'Action items from your meetings will appear here.'
              : 'Try adjusting search or status.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredTodos.map(({ item, meeting }) => (
            <div
              key={item.id}
              className="flex items-start gap-3 rounded-xl border border-border bg-surface-light p-4"
            >
              <button
                onClick={() => toggleTodo(meeting.id, item.id)}
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-all ${
                  item.completed
                    ? 'border-success bg-success text-white'
                    : 'border-border-light hover:border-accent'
                }`}
              >
                {item.completed && <Check className="h-3 w-3" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-sm ${item.completed ? 'text-text-muted line-through' : 'text-text-primary'}`}>
                  {item.task}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                  <span className="rounded bg-surface-hover px-2 py-0.5">{item.owner_name}</span>
                  <span className="rounded bg-surface-hover px-2 py-0.5">{item.priority}</span>
                  <span className="rounded bg-surface-hover px-2 py-0.5">{item.type}</span>
                  {item.due_date && <span className="rounded bg-surface-hover px-2 py-0.5">Due {item.due_date}</span>}
                  <button
                    onClick={() => navigate(`/summary/${meeting.id}`)}
                    className="inline-flex items-center gap-1 rounded bg-accent/10 px-2 py-0.5 text-accent hover:bg-accent/20"
                  >
                    {meeting.title}
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <CheckSquare className="h-4 w-4 text-text-muted" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
