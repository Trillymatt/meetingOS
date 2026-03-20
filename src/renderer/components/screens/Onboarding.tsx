import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Mail, ArrowRight, User, Briefcase } from 'lucide-react';
import { useMeetingStore } from '../../stores/meeting-store';

export function Onboarding() {
  const navigate = useNavigate();
  const { setUserProfile, setGmailConnection } = useMeetingStore();
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [isConnectingGmail, setIsConnectingGmail] = useState(false);
  const [gmailConnected, setGmailConnected] = useState(false);
  const [gmailEmail, setGmailEmail] = useState('');

  const handleConnectGmail = async () => {
    if (!window.electronAPI) return;
    setIsConnectingGmail(true);
    try {
      const result = await window.electronAPI.startGoogleOAuth();
      if (result.success && result.tokens) {
        setGmailConnection({
          connected: true,
          email: result.tokens.email,
          accessToken: result.tokens.access_token,
          refreshToken: result.tokens.refresh_token,
        });
        setGmailConnected(true);
        setGmailEmail(result.tokens.email);
      }
    } catch (err) {
      console.error('[Onboarding] Gmail OAuth error:', err);
    }
    setIsConnectingGmail(false);
  };

  const handleStart = () => {
    setUserProfile({
      name: name || 'User',
      role: role || 'Team Member',
      onboarded: true,
    });
    navigate('/');
  };

  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="w-full max-w-md px-8">
        {/* Logo */}
        <div className="mb-10 flex items-center justify-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent">
            <Activity className="h-6 w-6 text-white" />
          </div>
          <span className="text-2xl font-bold text-text-primary">MeetingOS</span>
        </div>

        <h1 className="mb-2 text-center text-xl font-semibold text-text-primary">
          Welcome to MeetingOS
        </h1>
        <p className="mb-8 text-center text-sm text-text-muted">
          AI-powered meeting intelligence. Record, transcribe, extract insights, and take action — automatically.
        </p>

        {/* Name input */}
        <div className="mb-4">
          <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-text-secondary">
            <User className="h-4 w-4" />
            Your Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Matthew"
            className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            autoFocus
          />
        </div>

        {/* Role input */}
        <div className="mb-6">
          <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-text-secondary">
            <Briefcase className="h-4 w-4" />
            Your Role
          </label>
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="e.g., Head of Product"
            className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>

        {/* Gmail connection (optional) */}
        <div className="mb-8 rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-hover">
                <Mail className="h-5 w-5 text-text-secondary" />
              </div>
              <div>
                <p className="text-sm font-medium text-text-primary">Connect Gmail</p>
                <p className="text-xs text-text-muted">
                  {gmailConnected ? gmailEmail : 'Optional — send recap emails after meetings'}
                </p>
              </div>
            </div>
            {gmailConnected ? (
              <span className="text-xs font-medium text-success">Connected</span>
            ) : (
              <button
                onClick={handleConnectGmail}
                disabled={isConnectingGmail}
                className="rounded-lg bg-surface-hover px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-border"
              >
                {isConnectingGmail ? 'Connecting...' : 'Connect'}
              </button>
            )}
          </div>
        </div>

        {/* Start button */}
        <button
          onClick={handleStart}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Start your first meeting
          <ArrowRight className="h-4 w-4" />
        </button>

        <p className="mt-4 text-center text-xs text-text-muted">
          No account required — all data stays on your device.
        </p>
      </div>
    </div>
  );
}
