import React, { useEffect, useRef, useCallback, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Mic, MicOff, Square, Clock, Users, AlertCircle } from 'lucide-react';
import { useMeetingStore } from '../../stores/meeting-store';
import { getMeetingType } from '../../../config/meeting-types';
import { AudioCapture, createAudioCapture } from '../../../services/audio';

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
    meetings,
  } = useMeetingStore();

  const timerRef = useRef<ReturnType<typeof setInterval>>(undefined);
  const captureRef = useRef<AudioCapture | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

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
      setAudioError(
        err instanceof Error
          ? err.message.includes('Permission')
            ? 'Microphone permission denied. Please allow microphone access in System Settings.'
            : err.message
          : 'Failed to start audio capture',
      );
    });

    return () => {
      clearInterval(timerRef.current);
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

  const handleEndMeeting = useCallback(async () => {
    clearInterval(timerRef.current);
    cancelAnimationFrame(animFrameRef.current);

    const capture = captureRef.current;
    if (capture) {
      // Get audio blob before stopping
      const blob = capture.getRawBlob();
      setAudioBlob(blob);
      await capture.stop();
    }

    endMeeting();
    navigate(`/processing/${meetingId}`);
  }, [meetingId, endMeeting, navigate, setAudioBlob]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const meetingType = currentMeeting ? getMeetingType(currentMeeting.meeting_type) : null;

  return (
    <div className="flex h-[calc(100vh-6rem)] flex-col">
      {/* Top bar */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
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
          {demoMode && (
            <span className="rounded-full bg-warning/20 px-3 py-1 text-xs font-medium text-warning">
              Demo Mode
            </span>
          )}
        </div>
        <div className="flex items-center gap-4">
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

      <div className="flex flex-1 flex-col items-center justify-center gap-8">
        {/* Audio error */}
        {audioError && (
          <div className="flex items-center gap-3 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{audioError}</span>
          </div>
        )}

        {/* Central waveform visualization */}
        <div className="flex flex-col items-center gap-6">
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
            className="rounded-lg"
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

        {/* Tips */}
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
