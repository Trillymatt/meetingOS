import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  CheckSquare,
  MessageSquare,
  Bot,
  Search,
  Check,
  ChevronDown,
  ExternalLink,
  Loader2,
  AlertCircle,
  Rocket,
  ToggleLeft,
  ToggleRight,
  Mail,
  RotateCcw,
  Inbox,
} from 'lucide-react';
import * as Icons from 'lucide-react';
import { useMeetingStore } from '../../stores/meeting-store';
import { getMeetingType } from '../../../config/meeting-types';
import type { Priority, AgentActionStatus } from '../../../shared/types';
import { formatAppError } from '../../lib/error-utils';

type Tab = 'summary' | 'actions' | 'transcript' | 'agents';

const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'summary', label: 'Summary', icon: FileText },
  { id: 'actions', label: 'Action Items', icon: CheckSquare },
  { id: 'transcript', label: 'Transcript', icon: MessageSquare },
  { id: 'agents', label: 'Agents', icon: Bot },
];

const PRIORITY_STYLES: Record<Priority, { bg: string; text: string; label: string }> = {
  high: { bg: 'bg-danger/10', text: 'text-danger', label: 'High' },
  medium: { bg: 'bg-warning/10', text: 'text-warning', label: 'Medium' },
  low: { bg: 'bg-success/10', text: 'text-success', label: 'Low' },
};

const STATUS_STYLES: Record<AgentActionStatus, { bg: string; text: string; icon: React.ComponentType<{ className?: string }> }> = {
  pending: { bg: 'bg-border/30', text: 'text-text-muted', icon: ChevronDown },
  queued: { bg: 'bg-accent/10', text: 'text-accent', icon: Loader2 },
  running: { bg: 'bg-accent/10', text: 'text-accent', icon: Loader2 },
  done: { bg: 'bg-success/10', text: 'text-success', icon: Check },
  failed: { bg: 'bg-danger/10', text: 'text-danger', icon: AlertCircle },
};

const SPEAKER_COLORS = [
  '#c4923a', '#EC4899', '#10B981', '#92681e', '#3B82F6',
  '#d4aa62', '#EF4444', '#06B6D4', '#D97706', '#84CC16',
];

function getSpeakerColor(_name: string, index: number): string {
  return SPEAKER_COLORS[index % SPEAKER_COLORS.length];
}

export function MeetingSummaryScreen() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const navigate = useNavigate();
  const {
    currentMeeting,
    meetingSummary,
    actionItems,
    agentActions,
    liveTranscript,
    processingError,
    gmailConnection,
    toggleActionItem,
    updateAgentAction,
    loadMeetingResultsById,
  } = useMeetingStore();

  const [activeTab, setActiveTab] = useState<Tab>('summary');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLaunching, setIsLaunching] = useState(false);
  const [emailSending, setEmailSending] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [autoLaunchStarted, setAutoLaunchStarted] = useState(false);

  // Load meeting results from localStorage if not already in state
  useEffect(() => {
    if (!meetingId) return;

    // If we already have the summary for this meeting, we're good
    if (meetingSummary && meetingSummary.meeting_id === meetingId) {
      setLoaded(true);
      return;
    }

    // Try to load from localStorage
    const found = loadMeetingResultsById(meetingId);
    if (found) {
      setLoaded(true);
    } else {
      // Check if the meeting exists at all (might still be processing)
      const meetings = useMeetingStore.getState().meetings.length > 0
        ? useMeetingStore.getState().meetings
        : (() => {
            useMeetingStore.getState().loadMeetings();
            return useMeetingStore.getState().meetings;
          })();

      const meeting = meetings.find((m) => m.id === meetingId);
      if (!meeting) {
        setNotFound(true);
      } else if (meeting.status === 'processing') {
        // Still processing, redirect there
        navigate(`/processing/${meetingId}`, { replace: true });
      } else {
        // Meeting exists but no results (e.g. setup/recording state or results lost)
        setNotFound(true);
      }
      setLoaded(true);
    }
  }, [meetingId]); // eslint-disable-line react-hooks/exhaustive-deps

  const meetingType = currentMeeting ? getMeetingType(currentMeeting.meeting_type) : null;

  // Build speaker color map from transcript
  const speakerNames = [...new Set(liveTranscript.map((s) => s.speaker_name || s.diarization_id))];
  const speakerColorMap: Record<string, string> = {};
  speakerNames.forEach((name, i) => {
    speakerColorMap[name] = getSpeakerColor(name, i);
  });

  const getIcon = (iconName: string) => {
    return (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[iconName] || Icons.Circle;
  };

  // Agent launch — real Gmail, mock for others
  const handleLaunchAgents = async () => {
    setIsLaunching(true);
    const enabledActions = agentActions.filter((a) => a.enabled);

    for (const action of enabledActions) {
      updateAgentAction(action.id, { status: 'queued' });
    }

    for (const action of enabledActions) {
      updateAgentAction(action.id, { status: 'running', started_at: new Date().toISOString() });

      if (action.integration === 'gmail' && gmailConnection.connected) {
        // Real Gmail send
        try {
          setEmailSending(action.id);
          const emailHtml = buildRecapEmail();

          const result = await window.electronAPI.sendGmailEmail({
            accessToken: gmailConnection.accessToken,
            to: gmailConnection.email,
            subject: `Meeting Recap: ${currentMeeting?.title || 'Meeting'}`,
            htmlBody: emailHtml,
          });

          if (result.success) {
            updateAgentAction(action.id, {
              status: 'done',
              completed_at: new Date().toISOString(),
              result_url: `Message ID: ${result.messageId}`,
            });
          } else {
            updateAgentAction(action.id, {
              status: 'failed',
              completed_at: new Date().toISOString(),
              error_message: formatAppError(result.error || 'Gmail send failed', {
                action: 'send recap email',
              }),
            });
          }
          setEmailSending(null);
        } catch (err) {
          updateAgentAction(action.id, {
            status: 'failed',
            completed_at: new Date().toISOString(),
            error_message: formatAppError(err, { action: 'send recap email' }),
          });
          setEmailSending(null);
        }
      } else if (action.integration === 'gmail' && !gmailConnection.connected) {
        updateAgentAction(action.id, {
          status: 'failed',
          completed_at: new Date().toISOString(),
          error_message: formatAppError('Gmail is not connected.', {
            fallback: 'Cannot send recap email.',
          }),
        });
      } else {
        // Other integrations — simulate
        await new Promise((r) => setTimeout(r, 1500 + Math.random() * 1000));
        updateAgentAction(action.id, {
          status: 'done',
          completed_at: new Date().toISOString(),
          result_url: null,
          error_message: null,
        });
      }
    }

    setIsLaunching(false);
  };

  const buildRecapEmail = (): string => {
    const title = currentMeeting?.title || 'Meeting';
    const date = currentMeeting?.started_at
      ? new Date(currentMeeting.started_at).toLocaleDateString('en-US', {
          weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
        })
      : 'Today';

    const summary = meetingSummary?.summary || 'No summary available.';
    const gmailAction = agentActions.find((a) => a.integration === 'gmail');
    const actionItemsHtml = actionItems.length > 0
      ? actionItems
          .map((item) => `<li><strong>${item.owner_name}:</strong> ${item.task}${item.due_date ? ` (due ${item.due_date})` : ''}</li>`)
          .join('')
      : '<li>No action items</li>';

    return `
      <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #6366F1;">${title}</h2>
        <p style="color: #666;">${date}</p>
        <hr style="border: none; border-top: 1px solid #eee;" />
        <h3>Summary</h3>
        <p>${summary}</p>
        ${gmailAction?.description ? `<p style="font-size: 12px; color: #666;"><strong>Agent focus:</strong> ${gmailAction.description}</p>` : ''}
        <h3>Action Items</h3>
        <ul>${actionItemsHtml}</ul>
        <hr style="border: none; border-top: 1px solid #eee;" />
        <p style="color: #999; font-size: 12px;">
          Sent by MeetingOS
        </p>
      </div>
    `;
  };

  const toggleAgentAction = (id: string) => {
    const action = agentActions.find((a) => a.id === id);
    if (action && action.status === 'pending') {
      updateAgentAction(id, { enabled: !action.enabled });
    }
  };

  const groupedActions = {
    high: actionItems.filter((a) => a.priority === 'high'),
    medium: actionItems.filter((a) => a.priority === 'medium'),
    low: actionItems.filter((a) => a.priority === 'low'),
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredTranscript = normalizedSearch
    ? liveTranscript.filter((s) => {
        const speaker = s.speaker_name || '';
        return (
          s.text.toLowerCase().includes(normalizedSearch) ||
          speaker.toLowerCase().includes(normalizedSearch) ||
          s.diarization_id.toLowerCase().includes(normalizedSearch)
        );
      })
    : liveTranscript;

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    if (!loaded || !meetingSummary || autoLaunchStarted) return;
    if (currentMeeting?.agent_launch_mode !== 'auto') return;
    const hasPendingEnabled = agentActions.some((a) => a.enabled && a.status === 'pending');
    if (!hasPendingEnabled) return;
    setAutoLaunchStarted(true);
    handleLaunchAgents();
  }, [loaded, meetingSummary, autoLaunchStarted, currentMeeting?.agent_launch_mode, agentActions]); // eslint-disable-line react-hooks/exhaustive-deps

  // Meeting not found
  if (notFound) {
    return (
      <div className="mx-auto max-w-2xl py-16 text-center">
        <Inbox className="mx-auto mb-4 h-12 w-12 text-text-muted" />
        <h1 className="mb-2 text-xl font-semibold text-text-primary">Meeting Not Found</h1>
        <p className="mb-6 text-sm text-text-muted">
          This meeting doesn't exist or its results are no longer available.
        </p>
        <button
          onClick={() => navigate('/')}
          className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  // Error fallback if processing failed
  if (processingError && !meetingSummary) {
    return (
      <div className="mx-auto max-w-2xl py-16 text-center">
        <AlertCircle className="mx-auto mb-4 h-12 w-12 text-danger" />
        <h1 className="mb-2 text-xl font-semibold text-text-primary">Processing Failed</h1>
        <p className="mb-6 text-sm text-text-muted">{processingError}</p>
        <div className="flex justify-center gap-3">
          <button
            onClick={() => navigate(`/processing/${meetingId}`)}
            className="flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            <RotateCcw className="h-4 w-4" />
            Retry Processing
          </button>
          <button
            onClick={() => navigate('/')}
            className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-hover"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // Loading state
  if (!loaded || !meetingSummary) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto mb-4 h-8 w-8 animate-spin text-accent" />
          <p className="text-sm text-text-muted">Loading results...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      {/* Header */}
      <div className="mb-6 flex items-center gap-4">
        <button
          onClick={() => navigate('/')}
          className="rounded-lg p-2 text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex-1">
          <h1 className="font-display italic text-2xl font-semibold text-text-primary" style={{ letterSpacing: '-0.02em' }}>
            {currentMeeting?.title || 'Meeting Summary'}
          </h1>
          <div className="mt-1 flex items-center gap-3">
            {meetingType && (
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-medium"
                style={{
                  backgroundColor: `${meetingType.color}20`,
                  color: meetingType.color,
                }}
              >
                {meetingType.name}
              </span>
            )}
            {currentMeeting?.duration_seconds && (
              <span className="text-xs text-text-muted">
                {Math.floor(currentMeeting.duration_seconds / 60)} min
              </span>
            )}
            {currentMeeting?.started_at && (
              <span className="text-xs text-text-muted">
                {new Date(currentMeeting.started_at).toLocaleDateString('en-US', {
                  month: 'short', day: 'numeric', year: 'numeric',
                })}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-1 rounded-lg border border-border bg-surface-light p-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-sans font-medium uppercase tracking-[0.06em] transition-all ${
              activeTab === id
                ? 'bg-white text-text-primary shadow-sm'
                : 'text-text-muted hover:text-text-secondary'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="min-h-[500px]">
        {/* Summary Tab */}
        {activeTab === 'summary' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-border bg-surface p-6">
              <h3 className="mb-3 text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">
                Meeting Summary
              </h3>
              <p className="font-serif leading-relaxed text-text-secondary" style={{ lineHeight: '1.85' }}>{meetingSummary.summary}</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-border bg-surface p-6">
                <h3 className="mb-3 text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">
                  Key Decisions
                </h3>
                <ul className="space-y-2">
                  {meetingSummary.key_decisions.length > 0 ? (
                    meetingSummary.key_decisions.map((d, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-text-secondary">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                        {d}
                      </li>
                    ))
                  ) : (
                    <li className="text-sm text-text-muted">No key decisions recorded.</li>
                  )}
                </ul>
              </div>

              <div className="rounded-xl border border-border bg-surface p-6">
                <h3 className="mb-3 text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">
                  Open Questions
                </h3>
                <ul className="space-y-2">
                  {meetingSummary.open_questions.length > 0 ? (
                    meetingSummary.open_questions.map((q, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-text-secondary">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                        {q}
                      </li>
                    ))
                  ) : (
                    <li className="text-sm text-text-muted">No open questions.</li>
                  )}
                </ul>
              </div>
            </div>

            {/* Speaker Breakdown */}
            <div className="rounded-xl border border-border bg-surface p-6">
              <h3 className="mb-4 text-sm font-medium uppercase tracking-wider text-text-muted">
                Speaker Breakdown
              </h3>
              <div className="space-y-3">
                {Object.entries(meetingSummary.speaker_breakdown).map(([name, pct], i) => (
                  <div key={name} className="flex items-center gap-3">
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium text-white"
                      style={{ backgroundColor: speakerColorMap[name] || getSpeakerColor(name, i) }}
                    >
                      {name[0]}
                    </div>
                    <span className="w-20 text-sm text-text-primary">{name}</span>
                    <div className="flex-1">
                      <div className="h-2 overflow-hidden rounded-full bg-surface-hover">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: speakerColorMap[name] || getSpeakerColor(name, i),
                          }}
                        />
                      </div>
                    </div>
                    <span className="w-10 text-right text-sm text-text-muted">{pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Action Items Tab */}
        {activeTab === 'actions' && (
          <div className="space-y-6">
            {actionItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface py-16">
                <CheckSquare className="mb-3 h-10 w-10 text-text-muted" />
                <p className="text-sm font-medium text-text-secondary">No action items found</p>
                <p className="mt-1 text-xs text-text-muted">
                  No action items were extracted from this meeting.
                </p>
              </div>
            ) : (
              (['high', 'medium', 'low'] as Priority[]).map((priority) => {
                const items = groupedActions[priority];
                if (items.length === 0) return null;
                const style = PRIORITY_STYLES[priority];
                return (
                  <div key={priority}>
                    <div className="mb-3 flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${style.bg} ${style.text}`}>
                        {style.label} Priority
                      </span>
                      <span className="text-xs text-text-muted">{items.length} items</span>
                    </div>
                    <div className="space-y-2">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="card flex items-start gap-3 rounded-lg border border-border bg-surface p-4"
                        >
                          <button
                            onClick={() => toggleActionItem(item.id)}
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-all ${
                              item.completed
                                ? 'border-success bg-success text-white'
                                : 'border-border-light hover:border-accent'
                            }`}
                          >
                            {item.completed && <Check className="h-3 w-3" />}
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className={`text-sm ${item.completed ? 'text-text-muted line-through' : 'text-text-primary'}`}>
                              {item.task}
                            </p>
                            <div className="mt-1 flex items-center gap-3 text-xs text-text-muted">
                              <span className="flex items-center gap-1">
                                <div
                                  className="h-3 w-3 rounded-full"
                                  style={{
                                    backgroundColor: speakerColorMap[item.owner_name] || '#c4923a',
                                  }}
                                />
                                {item.owner_name}
                              </span>
                              {item.due_date && <span>Due {item.due_date}</span>}
                              <span className="rounded bg-surface-hover px-1.5 py-0.5">{item.type}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Transcript Tab */}
        {activeTab === 'transcript' && (
          <div>
            <div className="mb-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search transcript text or speaker..."
                  className="w-full rounded-lg border border-border bg-surface-light py-2.5 pl-10 pr-4 text-sm font-sans text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                />
              </div>
              <p className="mt-2 text-xs text-text-muted">
                Showing {filteredTranscript.length} of {liveTranscript.length} transcript segments
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface">
              <div className="max-h-[600px] space-y-0 overflow-y-auto p-4">
                {filteredTranscript.map((segment) => (
                  <div key={segment.id} className="flex gap-3 border-b border-border/50 py-3 last:border-0">
                    <div
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-medium text-white"
                      style={{
                        backgroundColor: speakerColorMap[segment.speaker_name || segment.diarization_id] || '#c4923a',
                      }}
                    >
                      {(segment.speaker_name || segment.diarization_id)[0]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-medium text-text-primary">
                          {segment.speaker_name || segment.diarization_id}
                        </span>
                        {segment.speaker_name && (
                          <span className="text-xs text-text-muted">{segment.diarization_id}</span>
                        )}
                        <span className="text-xs text-text-muted">
                          {formatTime(segment.start_time)}
                        </span>
                      </div>
                      <p className="text-sm text-text-secondary">{segment.text}</p>
                    </div>
                  </div>
                ))}
                {filteredTranscript.length === 0 && (
                  <p className="py-8 text-center text-sm text-text-muted">
                    {searchQuery ? 'No matching transcript segments.' : 'No transcript available.'}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Agents Tab */}
        {activeTab === 'agents' && (
          <div>
            <div className="mb-6 rounded-xl border border-border bg-surface p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-medium text-text-primary">Agent Actions</h3>
                  <p className="mt-1 text-xs text-text-muted">
                    Pre-staged actions based on your {meetingType?.name || 'meeting'} type.
                    {currentMeeting?.agent_launch_mode === 'auto' && (
                      <span className="ml-1 text-accent">Auto-launch mode enabled</span>
                    )}
                    {gmailConnection.connected && (
                      <span className="ml-1 text-success">Gmail connected ({gmailConnection.email})</span>
                    )}
                  </p>
                </div>
                <button
                  onClick={handleLaunchAgents}
                  disabled={isLaunching || agentActions.every((a) => !a.enabled || a.status !== 'pending')}
                  className={`flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-sans font-medium transition-all ${
                    isLaunching || agentActions.every((a) => !a.enabled || a.status !== 'pending')
                      ? 'cursor-not-allowed bg-border/40 text-text-muted'
                      : 'btn-gold'
                  }`}
                >
                  {isLaunching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Rocket className="h-4 w-4" />
                  )}
                  {isLaunching ? 'Running...' : 'Launch Agents'}
                </button>
              </div>

              {agentActions.length === 0 ? (
                <p className="py-4 text-center text-sm text-text-muted">
                  No agent actions configured for this meeting type.
                </p>
              ) : (
                <div className="space-y-3">
                  {agentActions.map((action) => {
                    const statusStyle = STATUS_STYLES[action.status];
                    const StatusIcon = statusStyle.icon;
                    const IntegrationIcon = getIcon(
                      meetingType?.defaultAgentActions.find((a) => a.id === action.action_template_id)?.icon || 'Circle'
                    );

                    return (
                      <div
                        key={action.id}
                        className={`flex items-center gap-4 rounded-lg border p-4 transition-all ${
                          action.enabled
                            ? 'border-border bg-surface-light'
                            : 'border-border/50 bg-surface opacity-50'
                        }`}
                      >
                        <button
                          onClick={() => toggleAgentAction(action.id)}
                          disabled={action.status !== 'pending'}
                          className="text-text-muted transition-colors hover:text-text-primary disabled:cursor-not-allowed"
                        >
                          {action.enabled ? (
                            <ToggleRight className="h-6 w-6" style={{ color: 'var(--gold)' }} />
                          ) : (
                            <ToggleLeft className="h-6 w-6" />
                          )}
                        </button>

                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-hover">
                          <IntegrationIcon className="h-4 w-4 text-text-secondary" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-text-primary">{action.label}</p>
                          <p className="text-xs text-text-muted">
                            {action.description}
                            {action.integration === 'gmail' && !gmailConnection.connected && (
                              <span className="ml-1 text-warning">(connect Gmail in Settings)</span>
                            )}
                          </p>
                          {action.status === 'pending' && (
                            <input
                              type="text"
                              value={action.description}
                              onChange={(e) =>
                                updateAgentAction(action.id, {
                                  description: e.target.value,
                                })
                              }
                              className="mt-2 w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                              placeholder="Adjust this agent's prompt/context before launch"
                            />
                          )}
                          {action.error_message && (
                            <p className="mt-1 text-xs text-danger">{action.error_message}</p>
                          )}
                        </div>

                        <div className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 ${statusStyle.bg}`}>
                          <StatusIcon
                            className={`h-3.5 w-3.5 ${statusStyle.text} ${
                              action.status === 'running' || action.status === 'queued' ? 'animate-spin' : ''
                            }`}
                          />
                          <span className={`text-xs font-medium capitalize ${statusStyle.text}`}>
                            {action.status}
                          </span>
                        </div>

                        {action.result_url && (
                          <span className="text-xs text-success">{action.result_url}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
