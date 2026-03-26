import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Check, Loader2, AlertCircle, RotateCcw } from 'lucide-react';
import { useMeetingStore } from '../../stores/meeting-store';
import { getMeetingType } from '../../../config/meeting-types';
import { runProcessingPipeline, type PipelineStage } from '../../../services/processing-pipeline';
import { DEEPGRAM_AVAILABLE, WHISPER_AVAILABLE } from '../../../services/transcription/transcription-service';
import { CLAUDE_AVAILABLE } from '../../../services/claude/extraction';
import { formatAppError } from '../../lib/error-utils';

interface StepState {
  id: PipelineStage;
  label: string;
  status: 'pending' | 'running' | 'done' | 'error';
  message?: string;
}

const INITIAL_STEPS: StepState[] = [
  { id: 'transcription', label: 'Transcribing audio', status: 'pending' },
  { id: 'speakers', label: 'Identifying speakers', status: 'pending' },
  { id: 'extraction', label: 'Extracting insights with Claude', status: 'pending' },
  { id: 'agents', label: 'Preparing agent actions', status: 'pending' },
];

export function Processing() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const navigate = useNavigate();
  const {
    currentMeeting,
    audioBlob,
    demoMode,
    setMeetingSummary,
    setActionItems,
    setAgentActions,
    setLiveTranscript,
    setProcessingError,
    completeMeeting,
    updateMeetingTitle,
  } = useMeetingStore();

  const [steps, setSteps] = useState<StepState[]>(INITIAL_STEPS);
  const [error, setError] = useState<string | null>(null);
  const [transcriptionSource, setTranscriptionSource] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const hasStarted = useRef(false);

  const runPipeline = async () => {
    if (!meetingId) return;

    setError(null);
    setWarnings([]);
    setSteps(INITIAL_STEPS);

    const meetingType = currentMeeting
      ? getMeetingType(currentMeeting.meeting_type)
      : getMeetingType('sales-call');

    if (!meetingType) return;

    try {
      const result = await runProcessingPipeline(
        audioBlob,
        meetingId,
        meetingType,
        demoMode,
        (progress) => {
          setSteps((prev) =>
            prev.map((step) =>
              step.id === progress.stage
                ? { ...step, status: progress.status, message: progress.message }
                : step,
            ),
          );
        },
        !currentMeeting?.title || currentMeeting.title === 'Untitled Meeting',
        currentMeeting?.user_id,
      );

      setTranscriptionSource(result.transcriptionSource);
      setWarnings(result.warnings || []);
      setLiveTranscript(result.transcript);
      setMeetingSummary(result.summary);
      setActionItems(result.actionItems);
      setAgentActions(result.agentActions);
      if (result.generatedTitle) {
        updateMeetingTitle(meetingId, result.generatedTitle);
      }
      completeMeeting(meetingId);

      setTimeout(() => navigate(`/summary/${meetingId}`), 800);
    } catch (err) {
      const message = formatAppError(err, { action: 'process this meeting' });
      setError(message);
      setProcessingError(message);
    }
  };

  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    runPipeline();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRetry = () => {
    hasStarted.current = false;
    runPipeline();
  };

  const getTranscriptionLabel = () => {
    if (transcriptionSource === 'deepgram') return 'Deepgram Nova-2';
    if (transcriptionSource === 'whisper') return 'OpenAI Whisper';
    if (transcriptionSource === 'demo') return 'Demo Mode';
    if (DEEPGRAM_AVAILABLE) return 'Deepgram Nova-2';
    if (WHISPER_AVAILABLE) return 'OpenAI Whisper';
    return 'Demo transcript';
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-md text-center">
        {/* Animated loader */}
        <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-2xl bg-accent/10 shadow-sm">
          {error ? (
            <AlertCircle className="h-10 w-10 text-danger" />
          ) : (
            <Loader2 className="h-10 w-10 animate-spin text-accent" />
          )}
        </div>

        <h1 className="mb-2 font-display italic text-xl font-semibold text-text-primary" style={{ letterSpacing: '-0.02em' }}>
          {error ? 'Processing Error' : 'Processing Meeting'}
        </h1>
        <p className="mb-10 text-sm font-sans text-text-muted">
          {error
            ? 'Something went wrong during processing.'
            : `Analyzing with ${CLAUDE_AVAILABLE ? 'Claude AI' : 'demo mode'}...`}
        </p>

        {/* Steps */}
        <div className="space-y-4 text-left">
          {steps.map((step) => (
            <div key={step.id} className="flex items-center gap-3">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all ${
                  step.status === 'done'
                    ? 'bg-success/15'
                    : step.status === 'running'
                      ? 'bg-accent/15'
                      : step.status === 'error'
                        ? 'bg-danger/15'
                        : 'bg-surface-light border border-border'
                }`}
              >
                {step.status === 'done' ? (
                  <Check className="h-4 w-4 text-success" />
                ) : step.status === 'running' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-accent" />
                ) : step.status === 'error' ? (
                  <AlertCircle className="h-4 w-4 text-danger" />
                ) : (
                  <div className="h-1.5 w-1.5 rounded-full bg-border" />
                )}
              </div>
              <div className="flex-1">
                <span
                  className={`text-sm font-sans ${
                    step.status === 'done'
                      ? 'text-success'
                      : step.status === 'running'
                        ? 'text-text-primary'
                        : step.status === 'error'
                          ? 'text-danger'
                          : 'text-text-muted'
                  }`}
                >
                  {step.label}
                </span>
                {step.message && (
                  <p className="mt-0.5 text-xs font-sans text-text-muted">{step.message}</p>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Transcription source indicator */}
        {!error && (
          <div className="mt-6 text-xs font-sans text-text-muted">
            Transcription: {getTranscriptionLabel()}
            {!DEEPGRAM_AVAILABLE && !WHISPER_AVAILABLE && !demoMode && (
              <span className="ml-1 text-warning">
                — add VITE_DEEPGRAM_API_KEY for real transcription
              </span>
            )}
          </div>
        )}

        {/* Error state with retry */}
        {error && (
          <div className="mt-6 space-y-4">
            <div className="rounded-lg border border-danger/30 bg-danger/10 p-4 text-left text-sm font-sans text-danger">
              {error}
            </div>
            <button
              onClick={handleRetry}
              className="btn-gold mx-auto flex items-center gap-2 px-5 py-2.5 text-sm font-sans font-medium"
            >
              <RotateCcw className="h-4 w-4" />
              Retry Processing
            </button>
          </div>
        )}

        {!error && warnings.length > 0 && (
          <div className="mt-6 space-y-2">
            {warnings.map((warning) => (
              <div
                key={warning}
                className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-left text-xs text-warning"
              >
                {warning}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
