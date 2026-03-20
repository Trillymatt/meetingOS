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
    <aside className="no-drag flex w-[220px] flex-col border-r border-border/20 bg-ink pt-12 pb-4">
      {/* Logo */}
      <div className="mb-8 flex items-center gap-2.5 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent">
          <Activity className="h-4 w-4 text-ink" />
        </div>
        <span className="font-display italic text-lg font-semibold text-white tracking-tight">
          MeetingOS
        </span>
      </div>

      {/* New Meeting button */}
      <div className="mb-6 px-4">
        <button
          onClick={() => navigate('/new')}
          className="btn-gold flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium font-sans"
        >
          <Plus className="h-4 w-4" />
          New Meeting
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 px-3">
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-sans font-[400] transition-all ${
                isActive
                  ? 'nav-item-active text-white'
                  : 'text-white/50 hover:text-white/80 hover:translate-x-[1px]'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Recording indicator */}
      <div className="mt-auto px-4">
        <div
          className={`rounded-lg border p-3 ${
            isRecording
              ? 'border-danger/30 bg-danger/10'
              : 'border-white/10 bg-white/5'
          }`}
        >
          <div className={`flex items-center gap-2 text-xs font-sans ${isRecording ? 'text-danger' : 'text-white/40'}`}>
            {isRecording ? (
              <div className="status-dot" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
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
