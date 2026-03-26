import { create } from 'zustand';
import type {
  Meeting,
  MeetingTypeId,
  AgentLaunchMode,
  ProcessingMode,
  SpeakerProfile,
  TranscriptSegment,
  LiveSpeakerState,
  MeetingSummary,
  ActionItem,
  AgentAction,
} from '../../shared/types';
import { useAuthStore } from './auth-store';

// ---- Onboarding / Settings ----

export interface UserProfile {
  name: string;
  role: string;
  onboarded: boolean;
}

export interface GmailConnection {
  connected: boolean;
  email: string;
  accessToken: string;
  refreshToken: string;
}

// ---- Per-meeting result data (persisted to localStorage) ----

interface MeetingResults {
  summary: MeetingSummary;
  actionItems: ActionItem[];
  agentActions: AgentAction[];
  transcript: TranscriptSegment[];
}

// ---- localStorage helpers ----

function loadUserProfile(): UserProfile {
  try {
    const stored = localStorage.getItem('meetingos_user');
    if (stored) return JSON.parse(stored);
  } catch {}
  return { name: '', role: '', onboarded: false };
}

function saveUserProfile(profile: UserProfile) {
  localStorage.setItem('meetingos_user', JSON.stringify(profile));
}

function loadGmailConnection(): GmailConnection {
  try {
    const stored = localStorage.getItem('meetingos_gmail');
    if (stored) return JSON.parse(stored);
  } catch {}
  return { connected: false, email: '', accessToken: '', refreshToken: '' };
}

function saveGmailConnection(conn: GmailConnection) {
  localStorage.setItem('meetingos_gmail', JSON.stringify(conn));
}

function loadDemoMode(): boolean {
  try {
    return localStorage.getItem('meetingos_demo_mode') === 'true';
  } catch {}
  return false;
}

function saveDemoMode(enabled: boolean) {
  localStorage.setItem('meetingos_demo_mode', enabled ? 'true' : 'false');
}

function loadMeetingsFromStorage(): Meeting[] {
  try {
    const stored = localStorage.getItem('meetingos_meetings');
    if (stored) return JSON.parse(stored);
  } catch {}
  return [];
}

function saveMeetingsToStorage(meetings: Meeting[]) {
  localStorage.setItem('meetingos_meetings', JSON.stringify(meetings));
}

function loadSpeakersFromStorage(): SpeakerProfile[] {
  try {
    const stored = localStorage.getItem('meetingos_speakers');
    if (stored) return JSON.parse(stored);
  } catch {}
  return [];
}

function saveSpeakersToStorage(speakers: SpeakerProfile[]) {
  localStorage.setItem('meetingos_speakers', JSON.stringify(speakers));
}

// ---- Per-meeting result persistence ----

function saveMeetingResults(meetingId: string, results: MeetingResults) {
  try {
    localStorage.setItem(`meetingos_results_${meetingId}`, JSON.stringify(results));
  } catch (err) {
    console.error('[store] Failed to save meeting results:', err);
  }
}

function loadMeetingResults(meetingId: string): MeetingResults | null {
  try {
    const stored = localStorage.getItem(`meetingos_results_${meetingId}`);
    if (stored) return JSON.parse(stored);
  } catch {}
  return null;
}

function deleteMeetingResults(meetingId: string) {
  try {
    localStorage.removeItem(`meetingos_results_${meetingId}`);
  } catch {}
}

// ---- Notification prefs persistence ----

export interface NotificationPrefs {
  summaryReady: boolean;
  agentsCompleted: boolean;
  newSpeaker: boolean;
}

function loadNotificationPrefs(): NotificationPrefs {
  try {
    const stored = localStorage.getItem('meetingos_notifications');
    if (stored) return JSON.parse(stored);
  } catch {}
  return { summaryReady: true, agentsCompleted: true, newSpeaker: false };
}

function saveNotificationPrefs(prefs: NotificationPrefs) {
  localStorage.setItem('meetingos_notifications', JSON.stringify(prefs));
}

// ---- Store ----

interface MeetingStore {
  // Data
  meetings: Meeting[];
  speakers: SpeakerProfile[];
  currentMeeting: Meeting | null;
  liveSpeakers: LiveSpeakerState[];
  liveTranscript: TranscriptSegment[];
  activeSpeaker: string | null;
  elapsedSeconds: number;
  meetingSummary: MeetingSummary | null;
  actionItems: ActionItem[];
  agentActions: AgentAction[];
  audioBlob: Blob | null;
  processingError: string | null;

  // User / settings
  userProfile: UserProfile;
  gmailConnection: GmailConnection;
  demoMode: boolean;
  notificationPrefs: NotificationPrefs;

  // Actions
  loadMeetings: () => void;
  loadSpeakers: () => void;
  createMeeting: (
    title: string,
    type: MeetingTypeId,
    speakerIds: string[],
    processingMode?: ProcessingMode,
    agentLaunchMode?: AgentLaunchMode,
  ) => Meeting;
  startMeeting: (meetingId: string) => void;
  endMeeting: () => void;
  deleteMeeting: (meetingId: string) => void;
  setElapsedSeconds: (s: number) => void;
  addTranscriptSegment: (segment: TranscriptSegment) => void;
  setActiveSpeaker: (id: string | null) => void;
  updateLiveSpeaker: (speaker: LiveSpeakerState) => void;
  setMeetingSummary: (summary: MeetingSummary) => void;
  setActionItems: (items: ActionItem[]) => void;
  setAgentActions: (actions: AgentAction[]) => void;
  updateAgentAction: (id: string, updates: Partial<AgentAction>) => void;
  toggleActionItem: (id: string) => void;
  setCurrentMeeting: (meeting: Meeting | null) => void;
  setAudioBlob: (blob: Blob | null) => void;
  setLiveTranscript: (transcript: TranscriptSegment[]) => void;
  setProcessingError: (error: string | null) => void;
  completeMeeting: (meetingId: string) => void;
  addSpeaker: (speaker: SpeakerProfile) => void;
  removeSpeaker: (speakerId: string) => void;

  /** Load a completed meeting's results (summary, transcript, etc.) from localStorage. */
  loadMeetingResultsById: (meetingId: string) => boolean;

  // User / settings actions
  setUserProfile: (profile: UserProfile) => void;
  setGmailConnection: (conn: GmailConnection) => void;
  setDemoMode: (enabled: boolean) => void;
  setNotificationPrefs: (prefs: NotificationPrefs) => void;
  updateMeetingTitle: (meetingId: string, title: string) => void;
}

export const useMeetingStore = create<MeetingStore>((set, get) => ({
  meetings: [],
  speakers: [],
  currentMeeting: null,
  liveSpeakers: [],
  liveTranscript: [],
  activeSpeaker: null,
  elapsedSeconds: 0,
  meetingSummary: null,
  actionItems: [],
  agentActions: [],
  audioBlob: null,
  processingError: null,
  userProfile: loadUserProfile(),
  gmailConnection: loadGmailConnection(),
  demoMode: loadDemoMode(),
  notificationPrefs: loadNotificationPrefs(),

  loadMeetings: () => {
    set({ meetings: loadMeetingsFromStorage() });
  },

  loadSpeakers: () => {
    set({ speakers: loadSpeakersFromStorage() });
  },

  createMeeting: (
    title,
    type,
    _speakerIds,
    processingMode = 'post',
    agentLaunchMode = 'confirm',
  ) => {
    const meeting: Meeting = {
      id: `m-${Date.now()}`,
      user_id: useAuthStore.getState().user?.id ?? 'local',
      title: title || 'Untitled Meeting',
      meeting_type: type,
      processing_mode: processingMode,
      agent_launch_mode: agentLaunchMode,
      status: 'setup',
      started_at: null,
      ended_at: null,
      duration_seconds: null,
      created_at: new Date().toISOString(),
    };
    set((state) => {
      const meetings = [meeting, ...state.meetings];
      saveMeetingsToStorage(meetings);
      return { meetings, currentMeeting: meeting };
    });
    return meeting;
  },

  startMeeting: (meetingId) => {
    set((state) => {
      const meeting = state.meetings.find((m) => m.id === meetingId);
      if (!meeting) return state;
      const updated = { ...meeting, status: 'recording' as const, started_at: new Date().toISOString() };
      const meetings = state.meetings.map((m) => (m.id === meetingId ? updated : m));
      saveMeetingsToStorage(meetings);
      return {
        currentMeeting: updated,
        meetings,
        liveTranscript: [],
        liveSpeakers: [],
        elapsedSeconds: 0,
        activeSpeaker: null,
        audioBlob: null,
        processingError: null,
        meetingSummary: null,
        actionItems: [],
        agentActions: [],
      };
    });
  },

  endMeeting: () => {
    set((state) => {
      if (!state.currentMeeting) return state;
      const updated = {
        ...state.currentMeeting,
        status: 'processing' as const,
        ended_at: new Date().toISOString(),
        duration_seconds: state.elapsedSeconds,
      };
      const meetings = state.meetings.map((m) => (m.id === updated.id ? updated : m));
      saveMeetingsToStorage(meetings);
      return { currentMeeting: updated, meetings };
    });
  },

  deleteMeeting: (meetingId) => {
    set((state) => {
      const meetings = state.meetings.filter((m) => m.id !== meetingId);
      saveMeetingsToStorage(meetings);
      deleteMeetingResults(meetingId);
      const isCurrent = state.currentMeeting?.id === meetingId;
      return {
        meetings,
        ...(isCurrent
          ? {
              currentMeeting: null,
              meetingSummary: null,
              actionItems: [],
              agentActions: [],
              liveTranscript: [],
            }
          : {}),
      };
    });
  },

  setElapsedSeconds: (s) => set({ elapsedSeconds: s }),

  addTranscriptSegment: (segment) => {
    set((state) => ({
      liveTranscript: [...state.liveTranscript, segment],
    }));
  },

  setActiveSpeaker: (id) => set({ activeSpeaker: id }),

  updateLiveSpeaker: (speaker) => {
    set((state) => {
      const exists = state.liveSpeakers.find((s) => s.diarization_id === speaker.diarization_id);
      if (exists) {
        return {
          liveSpeakers: state.liveSpeakers.map((s) =>
            s.diarization_id === speaker.diarization_id ? { ...s, ...speaker } : s
          ),
        };
      }
      return { liveSpeakers: [...state.liveSpeakers, speaker] };
    });
  },

  setMeetingSummary: (summary) => {
    set({ meetingSummary: summary });
    // Auto-persist when summary is set
    const state = get();
    if (summary.meeting_id) {
      saveMeetingResults(summary.meeting_id, {
        summary,
        actionItems: state.actionItems,
        agentActions: state.agentActions,
        transcript: state.liveTranscript,
      });
    }
  },

  setActionItems: (items) => set({ actionItems: items }),
  setAgentActions: (actions) => set({ agentActions: actions }),

  updateAgentAction: (id, updates) => {
    set((state) => {
      const agentActions = state.agentActions.map((a) => (a.id === id ? { ...a, ...updates } : a));
      // Persist updated agent actions
      if (state.currentMeeting && state.meetingSummary) {
        saveMeetingResults(state.currentMeeting.id, {
          summary: state.meetingSummary,
          actionItems: state.actionItems,
          agentActions,
          transcript: state.liveTranscript,
        });
      }
      return { agentActions };
    });
  },

  toggleActionItem: (id) => {
    set((state) => {
      const actionItems = state.actionItems.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      );
      // Persist updated action items
      if (state.currentMeeting && state.meetingSummary) {
        saveMeetingResults(state.currentMeeting.id, {
          summary: state.meetingSummary,
          actionItems,
          agentActions: state.agentActions,
          transcript: state.liveTranscript,
        });
      }
      return { actionItems };
    });
  },

  setCurrentMeeting: (meeting) => set({ currentMeeting: meeting }),

  setAudioBlob: (blob) => set({ audioBlob: blob }),

  setLiveTranscript: (transcript) => set({ liveTranscript: transcript }),

  setProcessingError: (error) => set({ processingError: error }),

  completeMeeting: (meetingId) => {
    set((state) => {
      const meeting = state.meetings.find((m) => m.id === meetingId);
      if (!meeting) return state;
      const updated = { ...meeting, status: 'completed' as const };
      const meetings = state.meetings.map((m) => (m.id === meetingId ? updated : m));
      saveMeetingsToStorage(meetings);

      // Persist all results for this meeting
      if (state.meetingSummary) {
        saveMeetingResults(meetingId, {
          summary: state.meetingSummary,
          actionItems: state.actionItems,
          agentActions: state.agentActions,
          transcript: state.liveTranscript,
        });
      }

      return {
        currentMeeting: updated,
        meetings,
      };
    });
  },

  addSpeaker: (speaker) => {
    set((state) => {
      const speakers = [...state.speakers, speaker];
      saveSpeakersToStorage(speakers);
      return { speakers };
    });
  },

  removeSpeaker: (speakerId) => {
    set((state) => {
      const speakers = state.speakers.filter((s) => s.id !== speakerId);
      saveSpeakersToStorage(speakers);
      return { speakers };
    });
  },

  loadMeetingResultsById: (meetingId) => {
    const results = loadMeetingResults(meetingId);
    if (!results) return false;

    // Also load the meeting metadata
    const meetings = loadMeetingsFromStorage();
    const meeting = meetings.find((m) => m.id === meetingId);

    set({
      meetingSummary: results.summary,
      actionItems: results.actionItems,
      agentActions: results.agentActions,
      liveTranscript: results.transcript,
      currentMeeting: meeting || null,
      processingError: null,
    });
    return true;
  },

  setUserProfile: (profile) => {
    saveUserProfile(profile);
    set({ userProfile: profile });
  },

  setGmailConnection: (conn) => {
    saveGmailConnection(conn);
    set({ gmailConnection: conn });
  },

  setDemoMode: (enabled) => {
    saveDemoMode(enabled);
    set({ demoMode: enabled });
  },

  setNotificationPrefs: (prefs) => {
    saveNotificationPrefs(prefs);
    set({ notificationPrefs: prefs });
  },

  updateMeetingTitle: (meetingId, title) => {
    const trimmed = title.trim();
    if (!trimmed) return;

    set((state) => {
      const meetings = state.meetings.map((m) =>
        m.id === meetingId ? { ...m, title: trimmed } : m
      );
      saveMeetingsToStorage(meetings);

      return {
        meetings,
        currentMeeting:
          state.currentMeeting?.id === meetingId
            ? { ...state.currentMeeting, title: trimmed }
            : state.currentMeeting,
      };
    });
  },
}));
