import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { Dashboard } from './components/screens/Dashboard';
import { NewMeeting } from './components/screens/NewMeeting';
import { LiveMeeting } from './components/screens/LiveMeeting';
import { Processing } from './components/screens/Processing';
import { MeetingSummaryScreen } from './components/screens/MeetingSummary';
import { MeetingHistory } from './components/screens/MeetingHistory';
import { Settings } from './components/screens/Settings';
import { Onboarding } from './components/screens/Onboarding';
import { useMeetingStore } from './stores/meeting-store';

export function App() {
  const { userProfile } = useMeetingStore();

  // Show onboarding if user hasn't completed it
  if (!userProfile.onboarded) {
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
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppLayout>
  );
}
