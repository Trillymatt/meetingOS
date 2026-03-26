import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity, Mail, ArrowRight, ArrowLeft, User, Lock, AtSign, UserPlus, LogIn,
  Brain, ListChecks, Zap, Mic, MicOff, Crown, Users, UserCheck, Briefcase,
} from 'lucide-react';
import { useMeetingStore } from '../../stores/meeting-store';
import { useAuthStore } from '../../stores/auth-store';
import type { UserRoleType } from '../../../shared/types';
import { enrollSpeaker } from '../../../services/speakers/speaker-service';
import { formatAppError } from '../../lib/error-utils';

type Step = 'pick' | 'signup' | 'signin' | 'profile' | 'voice';

const ROLE_OPTIONS: { value: UserRoleType; label: string; description: string; icon: React.ReactNode }[] = [
  { value: 'founder', label: 'Founder', description: 'See everything across your whole team', icon: <Crown className="h-5 w-5" /> },
  { value: 'manager', label: 'Manager', description: 'See your work and your direct reports', icon: <Users className="h-5 w-5" /> },
  { value: 'member', label: 'Member', description: 'See your own work and action items', icon: <UserCheck className="h-5 w-5" /> },
];

const VOICE_PROMPT = 'The quick brown fox jumps over the lazy dog near the riverbank on a sunny afternoon.';

export function Onboarding() {
  const navigate = useNavigate();
  const { setUserProfile, setGmailConnection } = useMeetingStore();
  const { signUp, signIn, resendConfirmation, error: authError, clearError, updateProfile, user } = useAuthStore();

  const [step, setStep] = useState<Step>('pick');

  // Auth fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Profile fields
  const [name, setName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [roleType, setRoleType] = useState<UserRoleType>('member');
  const [isConnectingGmail, setIsConnectingGmail] = useState(false);
  const [gmailConnected, setGmailConnected] = useState(false);
  const [gmailEmail, setGmailEmail] = useState('');

  // Voice registration fields
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceRegistering, setVoiceRegistering] = useState(false);
  const [voiceRegistered, setVoiceRegistered] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const [waveformBars, setWaveformBars] = useState<number[]>(Array(24).fill(0));
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  const goBack = () => {
    clearError();
    setLocalError(null);
    setAuthNotice(null);
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setStep('pick');
  };

  // ── Auth handlers ──

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError(null);
    setAuthNotice(null);

    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    setAuthLoading(true);
    const result = await signUp(email, password);
    setAuthLoading(false);

    if (!result.error) {
      if (result.requiresEmailConfirmation) {
        setAuthNotice('Check your email to confirm your account, then sign in to continue onboarding.');
        setStep('signin');
        return;
      }
      setStep('profile');
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError(null);
    setAuthNotice(null);
    setAuthLoading(true);

    const result = await signIn(email, password);
    setAuthLoading(false);

    if (!result.error) {
      const profile = useAuthStore.getState().profile;
      if (profile?.onboarded) {
        setUserProfile({ name: profile.name, role: profile.role, onboarded: true });
        navigate('/');
      } else {
        setStep('profile');
      }
    }
  };

  // ── Profile handlers ──

  const handleConnectGmail = async () => {
    if (!window.electronAPI) return;
    setIsConnectingGmail(true);
    setLocalError(null);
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
      } else {
        const oauthError =
          'error' in result && typeof result.error === 'string'
            ? result.error
            : 'OAuth window was closed before completion.';
        setLocalError(
          formatAppError(oauthError, {
            action: 'connect Gmail',
          }),
        );
      }
    } catch (err) {
      console.error('[Onboarding] Gmail OAuth error:', err);
      setLocalError(formatAppError(err, { action: 'connect Gmail' }));
    }
    setIsConnectingGmail(false);
  };

  const handleContinueToVoice = () => {
    setStep('voice');
  };

  // ── Voice registration handlers ──

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        if (audioContextRef.current) {
          audioContextRef.current.close().catch(() => {});
          audioContextRef.current = null;
          analyserRef.current = null;
        }
        setWaveformBars(Array(24).fill(0));
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      setAudioBlob(null);
      setLocalError(null);

      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.85;
      source.connect(analyser);
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      const updateWave = () => {
        const node = analyserRef.current;
        if (!node) return;
        const data = new Uint8Array(node.frequencyBinCount);
        node.getByteFrequencyData(data);
        const bars = Array.from({ length: 24 }).map((_, i) => {
          const idx = Math.floor((i / 24) * data.length);
          const v = data[idx] / 255;
          return Math.max(0.08, v);
        });
        setWaveformBars(bars);
        rafRef.current = requestAnimationFrame(updateWave);
      };
      rafRef.current = requestAnimationFrame(updateWave);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => {
          if (s >= 7) {
            recorder.stop();
            setIsRecording(false);
            return 8;
          }
          return s + 1;
        });
      }, 1000);
    } catch (err) {
      console.error('[Onboarding] Mic access error:', err);
      setLocalError(formatAppError(err, { action: 'access your microphone' }));
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleRegisterVoice = async () => {
    if (!audioBlob || !user) return;
    setVoiceRegistering(true);
    setLocalError(null);

    try {
      await enrollSpeaker(name || 'User', user.id, audioBlob);
      await updateProfile({ voice_registered: true });
      setVoiceRegistered(true);
    } catch (err) {
      console.error('[Onboarding] Voice registration error:', err);
      setLocalError(formatAppError(err, { action: 'register your voice profile' }));
    }
    setVoiceRegistering(false);
  };

  const handleFinish = async () => {
    const finalName = name || 'User';
    const finalRole = jobTitle || 'Team Member';

    try {
      await updateProfile({
        name: finalName,
        role: finalRole,
        role_type: roleType,
        onboarded: true,
        gmail_email: gmailEmail || null,
      });
      const updateError = useAuthStore.getState().error;
      if (updateError) {
        setLocalError(updateError);
        return;
      }
      setUserProfile({ name: finalName, role: finalRole, onboarded: true });
      navigate('/');
    } catch (err) {
      setLocalError(formatAppError(err, { action: 'save your profile details' }));
    }
  };

  const displayError = localError || authError;
  const isEmailNotConfirmed = (displayError || '').toLowerCase().includes('email not confirmed');
  const isRateLimitError = (displayError || '').toLowerCase().includes('rate limit');

  const handleResendConfirmation = async () => {
    if (!email) {
      setLocalError('Enter your email first, then resend confirmation.');
      return;
    }
    setResendLoading(true);
    const result = await resendConfirmation(email);
    setResendLoading(false);
    if (result.error) {
      setLocalError(result.error);
      return;
    }
    setAuthNotice('Confirmation email sent. Check your inbox (and spam), then sign in.');
  };

  return (
    <div className="flex h-screen items-center justify-center bg-background overflow-y-auto">
      <div className="w-full max-w-md px-8 py-12">
        {/* Logo */}
        <div className="mb-10 flex items-center justify-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent">
            <Activity className="h-6 w-6 text-white" />
          </div>
          <span className="text-2xl font-bold text-text-primary">MeetingOS</span>
        </div>

        {/* ── Step: Pick ── */}
        {step === 'pick' && (
          <>
            <h1 className="mb-2 text-center text-xl font-semibold text-text-primary">
              Welcome to MeetingOS
            </h1>
            <p className="mb-8 text-center text-sm text-text-muted">
              Capture what people said, what matters, and what needs to happen next.
            </p>

            <div className="mb-6 space-y-3">
              <div className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10">
                  <Brain className="h-4 w-4 text-accent" />
                </div>
                <div>
                  <p className="text-sm font-medium text-text-primary">Summaries that actually make sense</p>
                  <p className="mt-0.5 text-xs text-text-muted">Full context and nuance, not a wall of bullet points nobody reads.</p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10">
                  <ListChecks className="h-4 w-4 text-accent" />
                </div>
                <div>
                  <p className="text-sm font-medium text-text-primary">Todos that follow you everywhere</p>
                  <p className="mt-0.5 text-xs text-text-muted">Action items pulled from every meeting, tracked in one place so nothing slips.</p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10">
                  <Zap className="h-4 w-4 text-accent" />
                </div>
                <div>
                  <p className="text-sm font-medium text-text-primary">Agents that do the busywork</p>
                  <p className="mt-0.5 text-xs text-text-muted">Draft follow-ups, send recaps, update tickets — review before they fire.</p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <button
                onClick={() => setStep('signup')}
                className="flex w-full items-center justify-center gap-3 rounded-lg bg-accent px-6 py-3.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
              >
                <UserPlus className="h-4 w-4" />
                Create an Account
              </button>

              <button
                onClick={() => setStep('signin')}
                className="flex w-full items-center justify-center gap-3 rounded-lg border border-border bg-surface px-6 py-3.5 text-sm font-medium text-text-primary transition-colors hover:bg-surface-hover"
              >
                <LogIn className="h-4 w-4" />
                I Already Have an Account
              </button>
            </div>
          </>
        )}

        {/* ── Step: Sign Up ── */}
        {step === 'signup' && (
          <>
            <button
              onClick={goBack}
              className="mb-6 flex items-center gap-1.5 text-xs font-medium text-text-muted transition-colors hover:text-text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>

            <h1 className="mb-2 text-center text-xl font-semibold text-text-primary">
              Create your account
            </h1>
            <p className="mb-8 text-center text-sm text-text-muted">
              Sign up to sync your meetings across devices.
            </p>

            <form onSubmit={handleSignUp} className="space-y-4">
              <div>
                <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-text-secondary">
                  <AtSign className="h-4 w-4" />
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                  className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-text-secondary">
                  <Lock className="h-4 w-4" />
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  required
                  minLength={6}
                  className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-text-secondary">
                  <Lock className="h-4 w-4" />
                  Confirm Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  required
                  minLength={6}
                  className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                />
              </div>

              {displayError && (
                <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                  {displayError}
                </p>
              )}
              {authNotice && (
                <p className="rounded-lg bg-accent/10 px-3 py-2 text-xs text-accent">
                  {authNotice}
                </p>
              )}
              {isRateLimitError && (
                <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
                  You hit Supabase email limits. Wait a few minutes, then either sign in (if account was created) or resend confirmation.
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {authLoading ? 'Creating account...' : 'Create Account'}
                {!authLoading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          </>
        )}

        {/* ── Step: Sign In ── */}
        {step === 'signin' && (
          <>
            <button
              onClick={goBack}
              className="mb-6 flex items-center gap-1.5 text-xs font-medium text-text-muted transition-colors hover:text-text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>

            <h1 className="mb-2 text-center text-xl font-semibold text-text-primary">
              Welcome back
            </h1>
            <p className="mb-8 text-center text-sm text-text-muted">
              Sign in to pick up where you left off.
            </p>

            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-text-secondary">
                  <AtSign className="h-4 w-4" />
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                  className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-text-secondary">
                  <Lock className="h-4 w-4" />
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  required
                  minLength={6}
                  className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                />
              </div>

              {displayError && (
                <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                  {displayError}
                </p>
              )}
              {authNotice && (
                <p className="rounded-lg bg-accent/10 px-3 py-2 text-xs text-accent">
                  {authNotice}
                </p>
              )}
              {isEmailNotConfirmed && (
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={resendLoading}
                  className="w-full rounded-lg border border-border bg-surface px-4 py-2.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
                >
                  {resendLoading ? 'Resending confirmation...' : 'Resend confirmation email'}
                </button>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {authLoading ? 'Signing in...' : 'Sign In'}
                {!authLoading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          </>
        )}

        {/* ── Step: Profile Setup ── */}
        {step === 'profile' && (
          <>
            <h1 className="mb-2 text-center text-xl font-semibold text-text-primary">
              Set up your profile
            </h1>
            <p className="mb-8 text-center text-sm text-text-muted">
              Tell us a bit about yourself so MeetingOS can tailor the experience.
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

            {/* Job title input */}
            <div className="mb-6">
              <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-text-secondary">
                <Briefcase className="h-4 w-4" />
                Job Title
                <span className="text-text-muted">(optional)</span>
              </label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g., Head of Product"
                className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              />
            </div>

            {/* Role type selector */}
            <div className="mb-6">
              <p className="mb-3 text-sm font-medium text-text-secondary">What best describes you?</p>
              <div className="space-y-2">
                {ROLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setRoleType(opt.value)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-all ${
                      roleType === opt.value
                        ? 'border-accent bg-accent/5'
                        : 'border-border bg-surface hover:bg-surface-hover'
                    }`}
                  >
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                      roleType === opt.value ? 'bg-accent/10 text-accent' : 'bg-surface-hover text-text-muted'
                    }`}>
                      {opt.icon}
                    </div>
                    <div>
                      <p className={`text-sm font-medium ${roleType === opt.value ? 'text-text-primary' : 'text-text-secondary'}`}>
                        {opt.label}
                      </p>
                      <p className="text-xs text-text-muted">{opt.description}</p>
                    </div>
                  </button>
                ))}
              </div>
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

            {/* Continue to voice registration */}
            <button
              onClick={handleContinueToVoice}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </button>
          </>
        )}

        {/* ── Step: Voice Registration ── */}
        {step === 'voice' && (
          <>
            <button
              onClick={() => { setStep('profile'); setLocalError(null); }}
              className="mb-6 flex items-center gap-1.5 text-xs font-medium text-text-muted transition-colors hover:text-text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>

            <h1 className="mb-2 text-center text-xl font-semibold text-text-primary">
              Register your voice
            </h1>
            <p className="mb-8 text-center text-sm text-text-muted">
              This helps MeetingOS identify you in meetings and assign your action items automatically.
            </p>

            {/* Prompt card */}
            <div className="mb-6 rounded-xl border border-border bg-surface p-5">
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-text-muted">Read this aloud</p>
              <p className="text-sm leading-relaxed text-text-primary italic">
                &ldquo;{VOICE_PROMPT}&rdquo;
              </p>
            </div>

            {/* Recording UI */}
            <div className="mb-6 flex flex-col items-center gap-4">
              {!audioBlob && !isRecording && (
                <button
                  onClick={startRecording}
                  className="flex h-20 w-20 items-center justify-center rounded-full bg-accent text-white transition-all hover:bg-accent-hover hover:scale-105"
                >
                  <Mic className="h-8 w-8" />
                </button>
              )}

              {isRecording && (
                <>
                  <button
                    onClick={stopRecording}
                    className="flex h-20 w-20 items-center justify-center rounded-full bg-red-500 text-white animate-pulse"
                  >
                    <MicOff className="h-8 w-8" />
                  </button>
                  <div className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
                    Recording started - capturing your voice sample now
                  </div>
                  <div className="flex h-10 items-end gap-1">
                    {waveformBars.map((v, i) => (
                      <div
                        key={i}
                        className="w-1.5 rounded-full bg-accent transition-all duration-75"
                        style={{ height: `${Math.round(10 + v * 26)}px`, opacity: 0.4 + v * 0.6 }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-sm text-text-secondary">Recording... {recordingSeconds}s</span>
                  </div>
                </>
              )}

              {audioBlob && !voiceRegistered && (
                <div className="flex flex-col items-center gap-3">
                  <div className="flex items-center gap-2 text-sm text-success">
                    <Mic className="h-4 w-4" />
                    Audio captured ({recordingSeconds}s)
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setAudioBlob(null); setRecordingSeconds(0); }}
                      className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-text-muted transition-colors hover:bg-surface-hover"
                    >
                      Re-record
                    </button>
                    <button
                      onClick={handleRegisterVoice}
                      disabled={voiceRegistering}
                      className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                    >
                      {voiceRegistering ? 'Registering...' : 'Register Voice'}
                    </button>
                  </div>
                </div>
              )}

              {voiceRegistered && (
                <div className="flex items-center gap-2 rounded-lg bg-green-500/10 px-4 py-2 text-sm text-success">
                  <UserCheck className="h-4 w-4" />
                  Voice registered successfully
                </div>
              )}

              {!isRecording && !audioBlob && (
                <p className="text-xs text-text-muted">Tap the mic and read the sentence above</p>
              )}
            </div>

            {displayError && (
              <p className="mb-4 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {displayError}
              </p>
            )}

            {/* Finish / Skip */}
            <div className="space-y-3">
              <button
                onClick={handleFinish}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
              >
                {voiceRegistered ? 'Start your first meeting' : 'Skip for now'}
                <ArrowRight className="h-4 w-4" />
              </button>
              {!voiceRegistered && (
                <p className="text-center text-xs text-text-muted">
                  You can register your voice later in Settings.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
