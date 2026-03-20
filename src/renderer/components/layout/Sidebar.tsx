import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Home,
  Plus,
  Clock,
  Settings,
  Mic,
  Activity,
} from 'lucide-react';
import { useMeetingStore } from '../../stores/meeting-store';

const NAV_ITEMS = [
  { to: '/', icon: Home, label: 'Dashboard' },
  { to: '/history', icon: Clock, label: 'History' },
  { to: '/settings', icon: Settings, label: 'Settings' },
];

export function Sidebar() {
  const navigate = useNavigate();
  const { currentMeeting } = useMeetingStore();
  const isRecording = currentMeeting?.status === 'recording';

  return (
    <aside className="no-drag flex w-[220px] flex-col border-r border-border bg-surface pt-12 pb-4">
      {/* Logo */}
      <div className="mb-8 flex items-center gap-2.5 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent">
          <Activity className="h-4 w-4 text-white" />
        </div>
        <span className="text-lg font-semibold text-text-primary">MeetingOS</span>
      </div>

      {/* New Meeting button */}
      <div className="mb-6 px-4">
        <button
          onClick={() => navigate('/new')}
          className="flex w-full items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          <Plus className="h-4 w-4" />
          New Meeting
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3">
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                isActive
                  ? 'bg-surface-hover text-text-primary'
                  : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
              }`
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Recording indicator */}
      <div className="mt-auto px-4">
        <div className={`rounded-lg border p-3 ${isRecording ? 'border-danger/30 bg-danger/10' : 'border-border bg-surface-light'}`}>
          <div className={`flex items-center gap-2 text-xs ${isRecording ? 'text-danger' : 'text-text-muted'}`}>
            <Mic className={`h-3.5 w-3.5 ${isRecording ? 'animate-pulse' : ''}`} />
            <span>
              {isRecording
                ? `Recording: ${currentMeeting?.title || 'Meeting'}`
                : 'No active meeting'}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
