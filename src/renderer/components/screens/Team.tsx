import React, { useEffect, useState } from 'react';
import { Users, UserPlus, Trash2, Crown, UserCheck, AtSign, Search } from 'lucide-react';
import { useTeamStore } from '../../stores/team-store';
import { useAuthStore } from '../../stores/auth-store';
import type { UserRoleType } from '../../../shared/types';

const ROLE_LABELS: Record<UserRoleType, string> = {
  founder: 'Founder',
  manager: 'Manager',
  member: 'Member',
};

const ROLE_ICONS: Record<UserRoleType, React.ReactNode> = {
  founder: <Crown className="h-3.5 w-3.5" />,
  manager: <Users className="h-3.5 w-3.5" />,
  member: <UserCheck className="h-3.5 w-3.5" />,
};

export function Team() {
  const { profile } = useAuthStore();
  const {
    connections,
    allMembers,
    loading,
    error,
    loadConnections,
    loadAllMembers,
    addConnectionByEmail,
    removeConnection,
    clearError,
  } = useTeamStore();

  const [email, setEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const isFounder = profile?.role_type === 'founder';

  useEffect(() => {
    loadConnections();
    if (isFounder) loadAllMembers();
  }, [loadConnections, loadAllMembers, isFounder]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setAdding(true);
    clearError();
    await addConnectionByEmail(email.trim());
    setAdding(false);
    setEmail('');
  };

  const handleRemove = (id: string) => {
    if (confirmDeleteId === id) {
      removeConnection(id);
      setConfirmDeleteId(null);
    } else {
      setConfirmDeleteId(id);
      setTimeout(() => setConfirmDeleteId(null), 3000);
    }
  };

  // For founders, show all members; for managers, show connections
  const displayList = isFounder ? allMembers : connections;

  const filteredList = search.trim()
    ? displayList.filter((item) => {
        const name = isFounder
          ? (item as (typeof allMembers)[0]).name
          : (item as (typeof connections)[0]).report_name || '';
        return name.toLowerCase().includes(search.toLowerCase());
      })
    : displayList;

  return (
    <div className="mx-auto max-w-3xl p-8">
      <div className="mb-8 flex items-center gap-3">
        <Users className="h-5 w-5 text-text-muted" />
        <h1 className="font-display italic text-2xl font-semibold text-text-primary" style={{ letterSpacing: '-0.02em' }}>
          {isFounder ? 'All Team Members' : 'Your Team'}
        </h1>
      </div>

      <p className="mb-6 text-sm text-text-muted">
        {isFounder
          ? 'As a founder, you can see all team members and their work.'
          : 'Add your direct reports so you can see their action items from meetings.'}
      </p>

      {/* Add member form */}
      <form onSubmit={handleAddMember} className="mb-6">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <AtSign className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Add team member by email..."
              className="w-full rounded-lg border border-border bg-surface-light py-2.5 pl-10 pr-4 text-sm text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-accent"
            />
          </div>
          <button
            type="submit"
            disabled={adding || !email.trim()}
            className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {adding ? 'Adding...' : 'Add'}
          </button>
        </div>
        {error && (
          <p className="mt-2 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
            {error}
          </p>
        )}
      </form>

      {/* Search */}
      {displayList.length > 3 && (
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team members..."
            className="w-full rounded-lg border border-border bg-surface-light py-2.5 pl-10 pr-4 text-sm text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-accent"
          />
        </div>
      )}

      {/* Stats */}
      <div className="mb-5 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-border bg-surface-light p-4">
          <p className="text-xs text-text-muted">{isFounder ? 'Total Members' : 'Direct Reports'}</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">{displayList.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface-light p-4">
          <p className="text-xs text-text-muted">Your Role</p>
          <p className="mt-1 text-lg font-semibold text-text-primary capitalize">{profile?.role_type || 'Member'}</p>
        </div>
      </div>

      {/* Member list */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-text-muted">
          Loading team...
        </div>
      ) : filteredList.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface-light py-16">
          <Users className="mb-3 h-10 w-10 text-text-muted" />
          <p className="text-sm font-medium text-text-secondary">No team members yet</p>
          <p className="mt-1 text-xs text-text-muted">
            Add people by email above to see their work alongside yours.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredList.map((item) => {
            const isAllMember = isFounder && 'name' in item && !('report_id' in item);
            const memberId = isAllMember ? (item as (typeof allMembers)[0]).id : (item as (typeof connections)[0]).report_id;
            const memberName = isAllMember ? (item as (typeof allMembers)[0]).name : (item as (typeof connections)[0]).report_name || 'Unknown';
            const memberRole = isAllMember ? (item as (typeof allMembers)[0]).role : (item as (typeof connections)[0]).report_role || '';
            const memberRoleType = isAllMember
              ? (item as (typeof allMembers)[0]).role_type
              : (item as (typeof connections)[0]).report_role_type || 'member';
            const connectionId = !isAllMember ? (item as (typeof connections)[0]).id : null;

            return (
              <div
                key={memberId}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface-light p-4"
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-sm font-medium text-accent"
                >
                  {memberName?.[0]?.toUpperCase() || '?'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-text-primary">{memberName}</p>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-text-muted">
                    {memberRole && <span>{memberRole}</span>}
                    <span className="flex items-center gap-1 rounded bg-surface-hover px-1.5 py-0.5">
                      {ROLE_ICONS[memberRoleType]}
                      {ROLE_LABELS[memberRoleType]}
                    </span>
                  </div>
                </div>
                {connectionId && (
                  <button
                    onClick={() => handleRemove(connectionId)}
                    className={`rounded-lg p-2 text-text-muted transition-colors hover:bg-surface-hover ${
                      confirmDeleteId === connectionId ? 'text-danger' : 'hover:text-danger'
                    }`}
                    title={confirmDeleteId === connectionId ? 'Click again to confirm' : 'Remove from team'}
                  >
                    {confirmDeleteId === connectionId ? (
                      <span className="text-xs font-medium text-danger">Confirm?</span>
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
