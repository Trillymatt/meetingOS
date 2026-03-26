import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Link2,
  Unlink,
  User,
  Trash2,
  Key,
  Bell,
  Check,
  ExternalLink,
  Mail,
  Loader2,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  PlayCircle,
  LogOut,
  Wifi,
  WifiOff,
} from 'lucide-react';
import * as Icons from 'lucide-react';
import { INTEGRATIONS } from '../../../config/integrations';
import { useMeetingStore } from '../../stores/meeting-store';
import { useAuthStore } from '../../stores/auth-store';
import type { Integration } from '../../../shared/types';
import { CLAUDE_AVAILABLE } from '../../../services/claude/extraction';
import { DEEPGRAM_AVAILABLE, WHISPER_AVAILABLE } from '../../../services/transcription/transcription-service';
import { isSpeakerSidecarEnabled, sidecarHealthcheck } from '../../../services/speakers/sidecar-client';
import { formatAppError } from '../../lib/error-utils';

export function Settings() {
  const {
    speakers,
    loadSpeakers,
    removeSpeaker,
    userProfile,
    setUserProfile,
    gmailConnection,
    setGmailConnection,
    demoMode,
    setDemoMode,
    notificationPrefs,
    setNotificationPrefs,
  } = useMeetingStore();

  const { user, profile: authProfile, signOut, error: authError, clearError } = useAuthStore();
  const [isConnectingGmail, setIsConnectingGmail] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [sidecarStatus, setSidecarStatus] = useState<'checking' | 'online' | 'offline' | 'disabled'>(
    isSpeakerSidecarEnabled() ? 'checking' : 'disabled',
  );

  useEffect(() => {
    loadSpeakers();
  }, [loadSpeakers]);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      if (!isSpeakerSidecarEnabled()) {
        setSidecarStatus('disabled');
        return;
      }
      setSidecarStatus('checking');
      const healthy = await sidecarHealthcheck();
      if (!cancelled) {
        setSidecarStatus(healthy ? 'online' : 'offline');
      }
    };

    check();
    const timer = setInterval(check, 10000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const handleConnectGmail = async () => {
    if (!window.electronAPI) return;
    setIsConnectingGmail(true);
    setSettingsError(null);
    try {
      const result = await window.electronAPI.startGoogleOAuth();
      if (result.success && result.tokens) {
        setGmailConnection({
          connected: true,
          email: result.tokens.email,
          accessToken: result.tokens.access_token,
          refreshToken: result.tokens.refresh_token,
        });
      } else {
        const oauthError =
          'error' in result && typeof result.error === 'string'
            ? result.error
            : 'OAuth window was closed before completion.';
        setSettingsError(
          formatAppError(oauthError, {
            action: 'connect Gmail',
          }),
        );
      }
    } catch (err) {
      console.error('[Settings] Gmail OAuth error:', err);
      setSettingsError(formatAppError(err, { action: 'connect Gmail' }));
    }
    setIsConnectingGmail(false);
  };

  const handleDisconnectGmail = async () => {
    setSettingsError(null);
    try {
      if (gmailConnection.accessToken && window.electronAPI) {
        await window.electronAPI.revokeGoogleToken(gmailConnection.accessToken);
      }
      setGmailConnection({
        connected: false,
        email: '',
        accessToken: '',
        refreshToken: '',
      });
    } catch (err) {
      setSettingsError(formatAppError(err, { action: 'disconnect Gmail' }));
    }
  };

  const handleSignOut = async () => {
    setSettingsError(null);
    clearError();
    await signOut();
    const signOutError = useAuthStore.getState().error;
    if (signOutError) {
      setSettingsError(signOutError);
    }
  };

  const handleDeleteSpeaker = (speakerId: string) => {
    if (confirmDeleteId === speakerId) {
      removeSpeaker(speakerId);
      setConfirmDeleteId(null);
    } else {
      setConfirmDeleteId(speakerId);
      setTimeout(() => setConfirmDeleteId(null), 3000);
    }
  };

  const getIcon = (iconName: string) => {
    return (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[iconName] || Icons.Circle;
  };

  const integrationsList: (Integration & { comingSoon?: boolean })[] = INTEGRATIONS.map((i) => ({
    ...i,
    connected: i.id === 'gmail' ? gmailConnection.connected : false,
    connected_at: i.id === 'gmail' && gmailConnection.connected ? new Date().toISOString() : null,
    comingSoon: i.id !== 'gmail',
  }));

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-8 flex items-center gap-3">
        <SettingsIcon className="h-5 w-5 text-text-muted" />
        <h1 className="font-display italic text-2xl font-semibold text-text-primary" style={{ letterSpacing: '-0.02em' }}>
          Settings
        </h1>
      </div>

      {(settingsError || authError) && (
        <div className="mb-6 flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{settingsError || authError}</span>
        </div>
      )}

      {/* User Profile */}
      <section className="mb-6 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-2">
          <User className="h-4 w-4 text-text-muted" />
          <h2 className="text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">Profile</h2>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-sans font-medium text-text-muted">Name</label>
            <input
              type="text"
              value={userProfile.name}
              onChange={(e) => setUserProfile({ ...userProfile, name: e.target.value })}
              placeholder="Your name"
              className="w-full rounded-lg border border-border bg-surface-light px-4 py-2.5 text-sm font-sans text-text-primary placeholder:text-text-muted"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-sans font-medium text-text-muted">Role</label>
            <input
              type="text"
              value={userProfile.role}
              onChange={(e) => setUserProfile({ ...userProfile, role: e.target.value })}
              placeholder="Your role"
              className="w-full rounded-lg border border-border bg-surface-light px-4 py-2.5 text-sm font-sans text-text-primary placeholder:text-text-muted"
            />
          </div>
        </div>
      </section>

      {/* Demo Mode */}
      <section className="mb-6 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <PlayCircle className="h-4 w-4 text-text-muted" />
          <h2 className="text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">Demo Mode</h2>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-sans text-text-secondary">
              Use pre-loaded audio and demo transcript instead of real recording
            </p>
            <p className="mt-1 text-xs font-sans text-text-muted">
              Bypasses real recording. Still uses real Claude extraction if API key is configured.
            </p>
          </div>
          <button
            onClick={() => setDemoMode(!demoMode)}
            className="text-text-muted transition-colors hover:text-text-primary"
          >
            {demoMode ? (
              <ToggleRight className="h-8 w-8" style={{ color: 'var(--gold)' }} />
            ) : (
              <ToggleLeft className="h-8 w-8" />
            )}
          </button>
        </div>
      </section>

      {/* API Status */}
      <section className="mb-6 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Key className="h-4 w-4 text-text-muted" />
          <h2 className="text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">API Status</h2>
        </div>
        <p className="mb-4 text-xs font-sans text-text-muted">
          For shared downloads, set VITE_BACKEND_API_URL and keep provider keys on your backend. Local VITE_* keys still work for dev.
        </p>
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-lg border border-border bg-surface-light p-3">
            <div>
              <p className="text-sm font-sans font-medium text-text-primary">Anthropic (Claude)</p>
              <p className="text-xs font-sans text-text-muted">VITE_BACKEND_API_URL or VITE_ANTHROPIC_API_KEY</p>
            </div>
            <span className={`text-xs font-sans font-medium ${CLAUDE_AVAILABLE ? 'text-success' : 'text-danger'}`}>
              {CLAUDE_AVAILABLE ? 'Configured' : 'Not set'}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border bg-surface-light p-3">
            <div>
              <p className="text-sm font-sans font-medium text-text-primary">Deepgram (Transcription)</p>
              <p className="text-xs font-sans text-text-muted">VITE_BACKEND_API_URL or VITE_DEEPGRAM_API_KEY</p>
            </div>
            <span className={`text-xs font-sans font-medium ${DEEPGRAM_AVAILABLE ? 'text-success' : 'text-text-muted'}`}>
              {DEEPGRAM_AVAILABLE ? 'Configured' : 'Optional'}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border bg-surface-light p-3">
            <div>
              <p className="text-sm font-sans font-medium text-text-primary">OpenAI (Whisper fallback)</p>
              <p className="text-xs font-sans text-text-muted">VITE_BACKEND_API_URL or VITE_OPENAI_API_KEY</p>
            </div>
            <span className={`text-xs font-sans font-medium ${WHISPER_AVAILABLE ? 'text-success' : 'text-text-muted'}`}>
              {WHISPER_AVAILABLE ? 'Configured' : 'Optional'}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border bg-surface-light p-3">
            <div>
              <p className="text-sm font-sans font-medium text-text-primary">Speaker Sidecar (pyannote)</p>
              <p className="text-xs font-sans text-text-muted">
                VITE_SPEAKER_SIDECAR_ENABLED + VITE_SPEAKER_SIDECAR_URL
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 text-xs font-sans font-medium ${
                sidecarStatus === 'online'
                  ? 'text-success'
                  : sidecarStatus === 'offline'
                    ? 'text-warning'
                    : sidecarStatus === 'checking'
                      ? 'text-text-muted'
                      : 'text-text-muted'
              }`}
            >
              {sidecarStatus === 'online' && <Wifi className="h-3.5 w-3.5" />}
              {sidecarStatus === 'offline' && <WifiOff className="h-3.5 w-3.5" />}
              {sidecarStatus === 'checking' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {sidecarStatus === 'online'
                ? 'Online'
                : sidecarStatus === 'offline'
                  ? 'Unavailable (fallback active)'
                  : sidecarStatus === 'checking'
                    ? 'Checking...'
                    : 'Disabled'}
            </span>
          </div>
        </div>
      </section>

      {/* Connected Integrations */}
      <section className="mb-6 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Link2 className="h-4 w-4 text-text-muted" />
          <h2 className="text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">Integrations</h2>
        </div>
        <div className="space-y-3">
          {integrationsList.map((integration) => {
            const Icon = getIcon(integration.icon);
            const isGmail = integration.id === 'gmail';
            return (
              <div
                key={integration.id}
                className="flex items-center gap-4 rounded-lg border border-border bg-surface-light p-4"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface">
                  <Icon className="h-5 w-5 text-text-muted" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-sans font-medium text-text-primary">{integration.name}</p>
                  <p className="text-xs font-sans text-text-muted">
                    {isGmail && gmailConnection.connected
                      ? `Connected as ${gmailConnection.email}`
                      : isGmail
                        ? 'Send meeting recap emails'
                        : 'Coming Soon'}
                  </p>
                </div>
                {isGmail ? (
                  gmailConnection.connected ? (
                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1 text-xs font-sans text-success">
                        <Check className="h-3.5 w-3.5" />
                        Connected
                      </span>
                      <button
                        onClick={handleDisconnectGmail}
                        className="flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-sans text-text-muted transition-colors hover:border-danger hover:text-danger"
                      >
                        <Unlink className="h-3 w-3" />
                        Disconnect
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={handleConnectGmail}
                      disabled={isConnectingGmail}
                      className="btn-gold flex items-center gap-1 px-3 py-1.5 text-xs font-sans font-medium disabled:opacity-50"
                    >
                      {isConnectingGmail ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <ExternalLink className="h-3 w-3" />
                      )}
                      {isConnectingGmail ? 'Connecting...' : 'Connect'}
                    </button>
                  )
                ) : (
                  <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-sans text-text-muted">
                    Coming Soon
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Speaker Profiles */}
      <section className="mb-6 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <User className="h-4 w-4 text-text-muted" />
          <h2 className="text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">Speaker Profiles</h2>
        </div>
        <div className="space-y-2">
          {speakers.map((speaker) => (
            <div
              key={speaker.id}
              className="flex items-center gap-3 rounded-lg border border-border bg-surface-light p-3"
            >
              <div
                className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-medium text-white"
                style={{ backgroundColor: speaker.avatar_color || '#c4923a' }}
              >
                {speaker.name[0]}
              </div>
              <div className="flex-1">
                <p className="text-sm font-sans font-medium text-text-primary">{speaker.name}</p>
                <p className="text-xs font-sans text-text-muted">
                  {speaker.sample_count} voice samples
                </p>
              </div>
              <button
                onClick={() => handleDeleteSpeaker(speaker.id)}
                className={`rounded-lg p-2 text-text-muted transition-colors hover:bg-surface-hover ${
                  confirmDeleteId === speaker.id ? 'text-danger' : 'hover:text-danger'
                }`}
                title={confirmDeleteId === speaker.id ? 'Click again to confirm' : 'Delete speaker'}
              >
                {confirmDeleteId === speaker.id ? (
                  <span className="text-xs font-sans font-medium text-danger">Confirm?</span>
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </button>
            </div>
          ))}
          {speakers.length === 0 && (
            <p className="py-4 text-center text-sm font-sans text-text-muted">
              No voice profiles yet. Speakers will be identified when you record meetings.
            </p>
          )}
        </div>
      </section>

      {/* Notifications */}
      <section className="mb-6 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Bell className="h-4 w-4 text-text-muted" />
          <h2 className="text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">Notifications</h2>
        </div>
        <div className="space-y-3">
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-surface-light p-4">
            <div>
              <p className="text-sm font-sans font-medium text-text-primary">Meeting summary ready</p>
              <p className="text-xs font-sans text-text-muted">Get notified when AI processing is complete</p>
            </div>
            <input
              type="checkbox"
              checked={notificationPrefs.summaryReady}
              onChange={(e) => setNotificationPrefs({ ...notificationPrefs, summaryReady: e.target.checked })}
              className="h-4 w-4 rounded border-border"
              style={{ accentColor: 'var(--gold)' }}
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-surface-light p-4">
            <div>
              <p className="text-sm font-sans font-medium text-text-primary">Agent actions completed</p>
              <p className="text-xs font-sans text-text-muted">Get notified when agents finish executing</p>
            </div>
            <input
              type="checkbox"
              checked={notificationPrefs.agentsCompleted}
              onChange={(e) => setNotificationPrefs({ ...notificationPrefs, agentsCompleted: e.target.checked })}
              className="h-4 w-4 rounded border-border"
              style={{ accentColor: 'var(--gold)' }}
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-surface-light p-4">
            <div>
              <p className="text-sm font-sans font-medium text-text-primary">New speaker detected</p>
              <p className="text-xs font-sans text-text-muted">Alert when an unknown speaker joins a meeting</p>
            </div>
            <input
              type="checkbox"
              checked={notificationPrefs.newSpeaker}
              onChange={(e) => setNotificationPrefs({ ...notificationPrefs, newSpeaker: e.target.checked })}
              className="h-4 w-4 rounded border-border"
              style={{ accentColor: 'var(--gold)' }}
            />
          </label>
        </div>
      </section>

      {/* Account */}
      <section className="rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <LogOut className="h-4 w-4 text-text-muted" />
          <h2 className="text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">Account</h2>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-border bg-surface-light p-4">
            <div>
              <p className="text-sm font-sans font-medium text-text-primary">Signed in as</p>
              <p className="text-xs font-sans text-text-muted">{user?.email ?? 'Unknown'}</p>
            </div>
            <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-sans font-medium capitalize text-accent">
              {authProfile?.role_type || 'member'}
            </span>
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleSignOut}
              className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-xs font-sans font-medium text-text-muted transition-colors hover:border-danger hover:text-danger"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
