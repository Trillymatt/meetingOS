import React, { useEffect, useRef, useCallback, useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Mic, Square, Clock, AlertCircle, Target, Sparkles, CheckCircle2, Circle, Radar, Battery, Radio } from 'lucide-react';
import { useMeetingStore } from '../../stores/meeting-store';
import { getMeetingType } from '../../../config/meeting-types';
import { AudioCapture, createAudioCapture } from '../../../services/audio';
import {
  DEEPGRAM_AVAILABLE,
  WHISPER_AVAILABLE,
  getDemoTranscriptData,
  transcribeAudio,
} from '../../../services/transcription/transcription-service';
import type { TranscriptSegment } from '../../../shared/types';
import { formatAppError } from '../../lib/error-utils';

const LIVE_COACHING_PROMPTS: Record<string, string[]> = {
  'sales-call': [
    'Ask directly about budget, timeline, and decision process.',
    'Confirm next step owner before ending the call.',
  ],
  'customer-discovery': [
    'Probe for current workflow pain with concrete examples.',
    'Ask for exact language users use to describe the problem.',
  ],
  'sprint-planning': [
    'Capture owners and dependencies for each committed story.',
    'Call out blockers before sprint scope is finalized.',
  ],
  '1-on-1': [
    'Ask about wins first, then blockers and support needed.',
    'Close with explicit follow-ups for both manager and report.',
  ],
  'team-standup': [
    'Get done/next/blocker updates from each speaker.',
    'Mark blockers that require cross-team help today.',
  ],
  'design-review': [
    'Separate subjective feedback from concrete revision requests.',
    'Document final decisions and unresolved design questions.',
  ],
  interview: [
    'Capture evidence-backed strengths and concerns.',
    'Note any hire/no-hire signals with rationale.',
  ],
  'board-meeting': [
    'Record decisions, executive owners, and deadlines clearly.',
    'Flag strategic priorities and unresolved board questions.',
  ],
  'incident-review': [
    'Keep timeline factual: what happened and when.',
    'Separate root cause from remediation and prevention actions.',
  ],
};

interface LiveSignalRule {
  id: string;
  label: string;
  keywords: string[];
}

const LIVE_SIGNAL_RULES: Record<string, LiveSignalRule[]> = {
  'sales-call': [
    { id: 'budget', label: 'Budget discussed', keywords: ['budget', 'price', 'cost', 'pricing'] },
    { id: 'timeline', label: 'Timeline defined', keywords: ['timeline', 'deadline', 'this quarter', 'next month'] },
    { id: 'decision', label: 'Decision process captured', keywords: ['decision maker', 'approval', 'procurement', 'sign off'] },
    { id: 'next-step', label: 'Concrete next step', keywords: ['next step', 'follow up', 'action item', 'by friday'] },
  ],
  'customer-discovery': [
    { id: 'pain', label: 'Pain points identified', keywords: ['pain', 'frustrating', 'hard', 'manual', 'problem'] },
    { id: 'workflow', label: 'Current workflow captured', keywords: ['currently', 'today we', 'workflow', 'process'] },
    { id: 'feature', label: 'Feature requests surfaced', keywords: ['feature', 'would love', 'wish', 'need'] },
    { id: 'quote', label: 'Memorable user language', keywords: ['i hate', 'i love', 'it takes', 'every time'] },
  ],
  'sprint-planning': [
    { id: 'scope', label: 'Stories committed', keywords: ['story', 'ticket', 'scope', 'commit'] },
    { id: 'owner', label: 'Owners assigned', keywords: ['i can take', 'assigned to', 'owner', 'i will do'] },
    { id: 'dependency', label: 'Dependencies identified', keywords: ['dependency', 'blocked by', 'waiting on'] },
    { id: 'goal', label: 'Sprint goal stated', keywords: ['sprint goal', 'goal is', 'outcome'] },
  ],
  '1-on-1': [
    { id: 'wins', label: 'Wins captured', keywords: ['win', 'proud', 'went well', 'success'] },
    { id: 'blockers', label: 'Blockers captured', keywords: ['blocked', 'stuck', 'challenge', 'issue'] },
    { id: 'growth', label: 'Growth/career discussed', keywords: ['career', 'growth', 'development', 'next level'] },
    { id: 'followup', label: 'Follow-up committed', keywords: ['follow up', 'next time', 'check in', 'action item'] },
  ],
  'team-standup': [
    { id: 'done', label: 'Work completed updates', keywords: ['yesterday', 'finished', 'completed', 'done'] },
    { id: 'next', label: 'Next work updates', keywords: ['today', 'next', 'working on'] },
    { id: 'blockers', label: 'Blockers flagged', keywords: ['blocked', 'waiting on', 'issue'] },
    { id: 'help', label: 'Cross-team help requested', keywords: ['need help', 'support from', 'dependency'] },
  ],
  'design-review': [
    { id: 'feedback', label: 'Feedback logged', keywords: ['feedback', 'concern', 'suggestion'] },
    { id: 'decision', label: 'Design decisions made', keywords: ['decide', 'ship this', 'go with', 'final'] },
    { id: 'revision', label: 'Revision requests listed', keywords: ['change', 'update', 'revise', 'adjust'] },
    { id: 'question', label: 'Open questions tracked', keywords: ['question', 'unclear', 'not sure'] },
  ],
  interview: [
    { id: 'strength', label: 'Candidate strengths noted', keywords: ['strong', 'good at', 'impressed', 'excellent'] },
    { id: 'concern', label: 'Concerns surfaced', keywords: ['concern', 'gap', 'weak', 'risk'] },
    { id: 'evidence', label: 'Evidence from examples', keywords: ['example', 'project', 'experience', 'shipped'] },
    { id: 'recommend', label: 'Recommendation signal', keywords: ['hire', 'no hire', 'recommend', 'leaning'] },
  ],
  'board-meeting': [
    { id: 'decision', label: 'Board decisions captured', keywords: ['approved', 'decision', 'resolved'] },
    { id: 'owner', label: 'Executive owner assigned', keywords: ['ceo', 'cfo', 'cto', 'owner'] },
    { id: 'priority', label: 'Strategic priorities stated', keywords: ['priority', 'strategy', 'focus'] },
    { id: 'followup', label: 'Follow-up items captured', keywords: ['follow up', 'by next board', 'action item'] },
  ],
  'incident-review': [
    { id: 'timeline', label: 'Timeline events captured', keywords: ['at', 'timeline', 'first', 'then'] },
    { id: 'root', label: 'Root cause identified', keywords: ['root cause', 'because', 'caused by'] },
    { id: 'fix', label: 'Remediation discussed', keywords: ['fix', 'mitigation', 'rollback', 'patch'] },
    { id: 'prevention', label: 'Prevention actions defined', keywords: ['prevent', 'guardrail', 'monitoring', 'runbook'] },
  ],
};

const LIVE_TRANSCRIPTION_INTERVAL_MS = 12000;
const MIN_AUDIO_BYTES_FOR_LIVE_TRANSCRIPTION = 40000;

export function LiveMeeting() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const navigate = useNavigate();
  const {
    currentMeeting,
    elapsedSeconds,
    demoMode,
    startMeeting,
    endMeeting,
    setElapsedSeconds,
    setAudioBlob,
    setCurrentMeeting,
    setLiveTranscript,
    meetings,
    liveTranscript,
  } = useMeetingStore();

  const timerRef = useRef<ReturnType<typeof setInterval>>(undefined);
  const captureRef = useRef<AudioCapture | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>(0);
  const liveTranscriptionTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const liveTranscriptionBusyRef = useRef(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [liveTranscriptionStatus, setLiveTranscriptionStatus] = useState('Initializing live transcript...');
  const [liveTranscriptionSource, setLiveTranscriptionSource] = useState<'demo' | 'deepgram' | 'whisper' | null>(null);

  // Initialize meeting
  useEffect(() => {
    if (meetingId && !currentMeeting) {
      const meeting = meetings.find((m) => m.id === meetingId);
      if (meeting) {
        setCurrentMeeting(meeting);
      }
    }
  }, [meetingId, currentMeeting, meetings, setCurrentMeeting]);

  // Start meeting, audio capture, and timer
  useEffect(() => {
    if (!meetingId) return;
    startMeeting(meetingId);

    // Timer
    timerRef.current = setInterval(() => {
      setElapsedSeconds(useMeetingStore.getState().elapsedSeconds + 1);
    }, 1000);

    // Audio capture
    const capture = createAudioCapture(demoMode);
    captureRef.current = capture;

    capture.start().catch((err) => {
      console.error('[LiveMeeting] Audio capture error:', err);
      setAudioError(formatAppError(err, { action: 'start audio capture' }));
    });

    return () => {
      clearInterval(timerRef.current);
      if (liveTranscriptionTimerRef.current) {
        clearInterval(liveTranscriptionTimerRef.current);
      }
      capture.stop();
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [meetingId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Waveform visualization loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const capture = captureRef.current;
      const width = canvas.width;
      const height = canvas.height;

      ctx.clearRect(0, 0, width, height);

      if (capture && capture.getState() === 'recording') {
        const timeDomainData = capture.getTimeDomainData();
        const level = capture.getAudioLevel();
        setAudioLevel(level);

        if (timeDomainData.length > 0) {
          // Draw waveform
          ctx.lineWidth = 2;
          ctx.strokeStyle = `rgba(196, 146, 58, ${0.4 + level * 0.6})`;
          ctx.beginPath();

          const sliceWidth = width / timeDomainData.length;
          let x = 0;

          for (let i = 0; i < timeDomainData.length; i++) {
            const v = timeDomainData[i] / 128.0;
            const y = (v * height) / 2;

            if (i === 0) {
              ctx.moveTo(x, y);
            } else {
              ctx.lineTo(x, y);
            }
            x += sliceWidth;
          }

          ctx.lineTo(width, height / 2);
          ctx.stroke();

          // Draw glow effect when speaking
          if (level > 0.05) {
            ctx.shadowBlur = 10 + level * 30;
            ctx.shadowColor = 'rgba(196, 146, 58, 0.5)';
            ctx.strokeStyle = `rgba(196, 146, 58, ${0.6 + level * 0.4})`;
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.shadowBlur = 0;
          }
        } else {
          // Flat line
          ctx.strokeStyle = 'rgba(196, 146, 58, 0.3)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, height / 2);
          ctx.lineTo(width, height / 2);
          ctx.stroke();
        }
      } else {
        // Idle / no capture — flat line
        ctx.strokeStyle = 'rgba(196, 146, 58, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
      }

      animFrameRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => cancelAnimationFrame(animFrameRef.current);
  }, []);

  const mergeLiveTranscript = useCallback((incoming: TranscriptSegment[]) => {
    const byKey = new Map<string, TranscriptSegment>();
    for (const segment of liveTranscript) {
      const key = `${segment.diarization_id}|${Math.round(segment.start_time * 10)}|${segment.text.toLowerCase()}`;
      byKey.set(key, segment);
    }
    for (const segment of incoming) {
      const key = `${segment.diarization_id}|${Math.round(segment.start_time * 10)}|${segment.text.toLowerCase()}`;
      byKey.set(key, segment);
    }
    const merged = [...byKey.values()].sort((a, b) => a.start_time - b.start_time);
    setLiveTranscript(merged);
  }, [liveTranscript, setLiveTranscript]);

  const runLiveTranscriptionTick = useCallback(async () => {
    if (!meetingId || !captureRef.current || liveTranscriptionBusyRef.current) return;
    const processingMode = useMeetingStore.getState().currentMeeting?.processing_mode || 'post';
    if (processingMode !== 'realtime') {
      setLiveTranscriptionSource(null);
      setLiveTranscriptionStatus('Real-time transcript disabled. Full processing runs when meeting ends.');
      return;
    }

    liveTranscriptionBusyRef.current = true;
    try {
      if (demoMode) {
        const demo = getDemoTranscriptData();
        const visibleSegments = demo.segments.filter((seg) => seg.end_time <= elapsedSeconds + 1);
        const mapped: TranscriptSegment[] = visibleSegments.map((seg, i) => ({
          id: `live-demo-${meetingId}-${i}`,
          meeting_id: meetingId,
          speaker_profile_id: null,
          diarization_id: seg.speaker_id,
          text: seg.text,
          start_time: seg.start_time,
          end_time: seg.end_time,
          confidence: seg.confidence,
          created_at: new Date().toISOString(),
          speaker_name: seg.speaker_id,
        }));
        mergeLiveTranscript(mapped);
        setLiveTranscriptionSource('demo');
        setLiveTranscriptionStatus(
          mapped.length > 0
            ? `Live transcript: ${mapped.length} segment${mapped.length === 1 ? '' : 's'} detected`
            : 'Listening for first transcript segment...'
        );
        return;
      }

      const capture = captureRef.current;
      const audioBlob = capture.getRawBlob();
      if (!audioBlob || audioBlob.size < MIN_AUDIO_BYTES_FOR_LIVE_TRANSCRIPTION) {
        setLiveTranscriptionStatus('Listening... collecting enough audio for live transcript');
        return;
      }

      if (!DEEPGRAM_AVAILABLE && !WHISPER_AVAILABLE) {
        setLiveTranscriptionStatus('Add Deepgram or OpenAI key for real-time transcript updates');
        return;
      }

      setLiveTranscriptionStatus('Refreshing live transcript...');
      const result = await transcribeAudio(audioBlob);
      const mapped: TranscriptSegment[] = result.segments.map((seg, i) => ({
        id: `live-${meetingId}-${result.source}-${i}-${Math.round(seg.start_time * 10)}`,
        meeting_id: meetingId,
        speaker_profile_id: null,
        diarization_id: seg.speaker_id,
        text: seg.text,
        start_time: seg.start_time,
        end_time: seg.end_time,
        confidence: seg.confidence,
        created_at: new Date().toISOString(),
        speaker_name: seg.speaker_id,
      }));
      mergeLiveTranscript(mapped);
      setLiveTranscriptionSource(result.source);
      setLiveTranscriptionStatus(
        mapped.length > 0
          ? `Live transcript updated (${mapped.length} segment${mapped.length === 1 ? '' : 's'})`
          : 'No speech segments detected yet'
      );
    } catch (err) {
      const message = formatAppError(err, { action: 'refresh live transcription' });
      setLiveTranscriptionStatus(`Live transcript unavailable. ${message}`);
    } finally {
      liveTranscriptionBusyRef.current = false;
    }
  }, [meetingId, demoMode, elapsedSeconds, mergeLiveTranscript]);

  useEffect(() => {
    if (!meetingId) return;

    runLiveTranscriptionTick();
    const isRealtime = (currentMeeting?.processing_mode || 'post') === 'realtime';
    if (isRealtime) {
      liveTranscriptionTimerRef.current = setInterval(() => {
        runLiveTranscriptionTick();
      }, LIVE_TRANSCRIPTION_INTERVAL_MS);
    }

    return () => {
      if (liveTranscriptionTimerRef.current) {
        clearInterval(liveTranscriptionTimerRef.current);
      }
    };
  }, [meetingId, runLiveTranscriptionTick, currentMeeting?.processing_mode]);

  const handleEndMeeting = useCallback(async () => {
    clearInterval(timerRef.current);
    cancelAnimationFrame(animFrameRef.current);

    const capture = captureRef.current;
    try {
      if (capture) {
        // Get audio blob before stopping
        const blob = capture.getRawBlob();
        setAudioBlob(blob);
        await capture.stop();
      }
      endMeeting();
      navigate(`/processing/${meetingId}`);
    } catch (err) {
      setAudioError(formatAppError(err, { action: 'finalize meeting recording' }));
    }
  }, [meetingId, endMeeting, navigate, setAudioBlob]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const meetingType = currentMeeting ? getMeetingType(currentMeeting.meeting_type) : null;
  const isRealtimeProcessing = (currentMeeting?.processing_mode || 'post') === 'realtime';
  const livePrompts = meetingType ? LIVE_COACHING_PROMPTS[meetingType.id] ?? [] : [];
  const liveRules = meetingType ? LIVE_SIGNAL_RULES[meetingType.id] ?? [] : [];
  const [manuallyCovered, setManuallyCovered] = useState<string[]>([]);

  useEffect(() => {
    setManuallyCovered([]);
  }, [meetingType?.id, meetingId]);

  const liveSignals = useMemo(() => {
    return liveRules.map((rule) => {
      const detectedMentions = liveTranscript.reduce((count, segment) => {
        const text = segment.text.toLowerCase();
        return rule.keywords.some((keyword) => text.includes(keyword)) ? count + 1 : count;
      }, 0);

      const manuallyChecked = manuallyCovered.includes(rule.id);
      return {
        ...rule,
        detectedMentions,
        covered: manuallyChecked || detectedMentions > 0,
      };
    });
  }, [liveRules, liveTranscript, manuallyCovered]);

  const coveredCount = liveSignals.filter((s) => s.covered).length;

  return (
    <div className="flex min-h-full flex-col pb-4">
      {/* Top bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-4">
          <div className="recording-pulse flex items-center gap-2 rounded-full border border-danger/30 bg-danger/10 px-3 py-1.5">
            <div className="h-2 w-2 rounded-full bg-danger" />
            <span className="text-xs font-sans font-medium text-danger">Recording</span>
          </div>
          {meetingType && (
            <span
              className="rounded-full px-3 py-1 text-xs font-medium"
              style={{
                backgroundColor: `${meetingType.color}20`,
                color: meetingType.color,
              }}
            >
              {meetingType.name}
            </span>
          )}
          <span className="rounded-full border border-border bg-surface-light px-3 py-1 text-xs text-text-secondary">
            {isRealtimeProcessing ? (
              <span className="inline-flex items-center gap-1">
                <Radio className="h-3.5 w-3.5" />
                Real-Time
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Battery className="h-3.5 w-3.5" />
                Post-Meeting
              </span>
            )}
          </span>
          {demoMode && (
            <span className="rounded-full bg-warning/20 px-3 py-1 text-xs font-medium text-warning">
              Demo Mode
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2 text-text-secondary">
            <Clock className="h-4 w-4" />
            <span className="font-mono text-sm tabular-nums">{formatTime(elapsedSeconds)}</span>
          </div>
          <button
            onClick={handleEndMeeting}
            className="flex items-center gap-2 rounded-lg bg-danger px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-danger/90"
          >
            <Square className="h-4 w-4" />
            End Meeting
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center gap-6 lg:justify-center">
        {/* Audio error */}
        {audioError && (
          <div className="flex items-center gap-3 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{audioError}</span>
          </div>
        )}

        {/* Central waveform visualization */}
        <div className="flex w-full flex-col items-center gap-6">
          {/* Mic icon with level indicator */}
          <div
            className="flex h-24 w-24 items-center justify-center rounded-full transition-all duration-150"
            style={{
              backgroundColor: `rgba(196, 146, 58, ${0.1 + audioLevel * 0.3})`,
              boxShadow: audioLevel > 0.05
                ? `0 0 ${20 + audioLevel * 60}px rgba(196, 146, 58, ${0.2 + audioLevel * 0.4})`
                : 'none',
            }}
          >
            <Mic
              className="h-10 w-10 transition-colors"
              style={{ color: `rgba(196, 146, 58, ${0.5 + audioLevel * 0.5})` }}
            />
          </div>

          {/* Waveform canvas */}
          <canvas
            ref={canvasRef}
            width={600}
            height={100}
            className="w-full max-w-[600px] rounded-lg"
          />

          {/* Level bars */}
          <div className="flex items-end gap-1">
            {Array.from({ length: 32 }).map((_, i) => {
              const capture = captureRef.current;
              const freqData = capture?.getFrequencyData();
              const value = freqData && freqData.length > 0
                ? freqData[Math.floor((i / 32) * freqData.length)] / 255
                : 0;
              return (
                <div
                  key={i}
                  className="w-1.5 rounded-full bg-accent transition-all duration-75"
                  style={{
                    height: `${Math.max(2, value * 40)}px`,
                    opacity: 0.3 + value * 0.7,
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Meeting title */}
        <div className="text-center">
          <h2 className="font-display italic text-xl font-semibold text-text-primary" style={{ letterSpacing: '-0.02em' }}>
            {currentMeeting?.title || 'Meeting in Progress'}
          </h2>
          <p className="mt-2 text-sm font-sans text-text-muted">
            {demoMode
              ? 'Demo Mode — using pre-loaded audio sample'
              : 'Recording in progress — analysis begins when you end the meeting'}
          </p>
        </div>

        <div className="w-full max-w-2xl rounded-xl border border-border bg-surface p-3 text-xs text-text-muted">
          <span className="font-medium text-text-secondary">Live transcript:</span> {liveTranscriptionStatus}
          {liveTranscriptionSource && (
            <span className="ml-2 rounded bg-surface-hover px-2 py-0.5 text-[11px] uppercase tracking-wide text-text-secondary">
              {liveTranscriptionSource}
            </span>
          )}
        </div>

        {/* Live intelligence */}
        <div className="w-full max-w-2xl rounded-xl border border-border bg-surface p-4 text-left">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Radar className="h-4 w-4 text-accent" />
              <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Live Intelligence
              </p>
            </div>
            <span className="rounded-full bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent">
              {coveredCount}/{liveSignals.length || 0} signals covered
            </span>
          </div>

          {liveSignals.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {liveSignals.map((signal) => (
                <button
                  key={signal.id}
                  onClick={() =>
                    setManuallyCovered((prev) =>
                      prev.includes(signal.id)
                        ? prev.filter((id) => id !== signal.id)
                        : [...prev, signal.id]
                    )
                  }
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                    signal.covered
                      ? 'border-success/40 bg-success/10'
                      : 'border-border bg-surface-light hover:bg-surface-hover'
                  }`}
                >
                  <div>
                    <p className="text-xs font-medium text-text-primary">{signal.label}</p>
                    <p className="mt-0.5 text-[11px] text-text-muted">
                      {signal.detectedMentions > 0
                        ? `${signal.detectedMentions} mention${signal.detectedMentions === 1 ? '' : 's'} detected`
                        : 'No mentions detected yet'}
                    </p>
                  </div>
                  {signal.covered ? (
                    <CheckCircle2 className="h-4 w-4 text-success" />
                  ) : (
                    <Circle className="h-4 w-4 text-text-muted" />
                  )}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted">
              Live signal rules are not configured for this meeting type yet.
            </p>
          )}
        </div>

        {/* Tips */}
        <div className="max-w-2xl rounded-xl border border-border bg-surface p-4 text-left">
          <div className="mb-3 flex items-center gap-2">
            <Target className="h-4 w-4 text-accent" />
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Live Focus for {meetingType?.name ?? 'This Meeting'}
            </p>
          </div>
          {meetingType ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <p className="mb-2 text-xs text-text-muted">What will be extracted after recording</p>
                <ul className="space-y-1.5">
                  {meetingType.extractionSchema.slice(0, 5).map((field) => (
                    <li key={field.key} className="text-xs text-text-secondary">
                      - {field.label}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs text-text-muted">
                  <Sparkles className="h-3.5 w-3.5" />
                  Coaching prompts
                </div>
                <ul className="space-y-1.5">
                  {livePrompts.length > 0 ? (
                    livePrompts.map((prompt) => (
                      <li key={prompt} className="text-xs text-text-secondary">
                        - {prompt}
                      </li>
                    ))
                  ) : (
                    <li className="text-xs text-text-secondary">
                      - Keep decisions, owners, and next steps explicit so the summary is high-quality.
                    </li>
                  )}
                </ul>
              </div>
            </div>
          ) : null}
        </div>

        <div className="max-w-md rounded-xl border border-border bg-surface p-4 text-center">
          <p className="text-xs text-text-muted">
            <span className="font-medium text-text-secondary">Tip:</span>{' '}
            Say your name at the start ("Hi, I'm Matthew") so MeetingOS can identify speakers in the transcript.
          </p>
        </div>
      </div>
    </div>
  );
}
