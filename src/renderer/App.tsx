import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { Dashboard } from './components/screens/Dashboard';
import { NewMeeting } from './components/screens/NewMeeting';
import { LiveMeeting } from './components/screens/LiveMeeting';
import { Processing } from './components/screens/Processing';
import { MeetingSummaryScreen } from './components/screens/MeetingSummary';
import { MeetingHistory } from './components/screens/MeetingHistory';
import { Todos } from './components/screens/Todos';
import { Agents } from './components/screens/Agents';
import { Settings } from './components/screens/Settings';
import { Team } from './components/screens/Team';
import { Onboarding } from './components/screens/Onboarding';
import { useAuthStore } from './stores/auth-store';
import { Activity } from 'lucide-react';

export function App() {
  const { session, profile, initialized, initialize } = useAuthStore();

  useEffect(() => {
    initialize();
  }, []);

  // Show loading spinner while restoring session
  if (!initialized) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex items-center gap-3">
          <Activity className="h-6 w-6 animate-pulse text-accent" />
          <span className="text-sm text-text-muted">Loading...</span>
        </div>
      </div>
    );
  }

  // No session or profile not onboarded → show onboarding (auth + profile setup)
  if (!session || !profile?.onboarded) {
    return <Onboarding />;
  }

  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/new" element={<NewMeeting />} />
        <Route path="/live/:meetingId" element={<LiveMeeting />} />
        <Route path="/processing/:meetingId" element={<Processing />} />
        <Route path="/summary/:meetingId" element={<MeetingSummaryScreen />} />
        <Route path="/history" element={<MeetingHistory />} />
        <Route path="/todos" element={<Todos />} />
        <Route path="/agents" element={<Agents />} />
        <Route path="/team" element={<Team />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppLayout>
  );
}
