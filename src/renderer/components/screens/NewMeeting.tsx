import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Battery, Radio, Bot, ShieldCheck } from 'lucide-react';
import * as Icons from 'lucide-react';
import { MEETING_TYPES } from '../../../config/meeting-types';
import { useMeetingStore } from '../../stores/meeting-store';
import type { AgentLaunchMode, MeetingTypeId, ProcessingMode } from '../../../shared/types';

export function NewMeeting() {
  const navigate = useNavigate();
  const { speakers, loadSpeakers, createMeeting } = useMeetingStore();
  const [selectedType, setSelectedType] = useState<MeetingTypeId | null>(null);
  const [title, setTitle] = useState('');
  const [selectedSpeakers, setSelectedSpeakers] = useState<string[]>([]);
  const [processingMode, setProcessingMode] = useState<ProcessingMode>('post');
  const [agentLaunchMode, setAgentLaunchMode] = useState<AgentLaunchMode>('confirm');

  useEffect(() => {
    loadSpeakers();
  }, [loadSpeakers]);

  const toggleSpeaker = (id: string) => {
    setSelectedSpeakers((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleStart = () => {
    if (!selectedType) return;
    const meeting = createMeeting(title, selectedType, selectedSpeakers, processingMode, agentLaunchMode);
    navigate(`/live/${meeting.id}`);
  };

  const getIcon = (iconName: string) => {
    const Icon = (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[iconName];
    return Icon || Icons.Circle;
  };

  return (
    <div className="mx-auto max-w-4xl">
      {/* Header */}
      <div className="mb-8 flex items-center gap-4">
        <button
          onClick={() => navigate('/')}
          className="rounded-lg p-2 text-text-muted transition-all hover:bg-surface-light hover:text-text-primary"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="font-display italic text-2xl font-semibold text-text-primary" style={{ letterSpacing: '-0.02em' }}>
          New Meeting
        </h1>
      </div>

      {/* Meeting Type Selector */}
      <section className="mb-8">
        <h2 className="mb-4 text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">
          Meeting Type
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {MEETING_TYPES.map((type) => {
            const Icon = getIcon(type.icon);
            const isSelected = selectedType === type.id;
            return (
              <button
                key={type.id}
                onClick={() => setSelectedType(type.id)}
                className={`group relative flex flex-col items-start gap-2.5 rounded-xl border p-3.5 text-left transition-all ${
                  isSelected
                    ? 'border-accent bg-accent/10 shadow-gold'
                    : 'border-border bg-surface shadow-sm hover:border-accent/40 hover:bg-surface-light hover:shadow-md'
                }`}
              >
                {isSelected && (
                  <div className="absolute top-3 right-3">
                    <Check className="h-4 w-4 text-accent" />
                  </div>
                )}
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-lg"
                  style={{ backgroundColor: `${type.color}18`, color: type.color }}
                >
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div>
                  <p className="text-[13px] font-sans font-medium text-text-primary">{type.name}</p>
                  <p className="mt-0.5 text-xs font-sans text-text-muted line-clamp-2">
                    {type.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Meeting Title */}
      <section className="mb-8">
        <h2 className="mb-4 text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">
          Meeting Title
        </h2>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Auto-generated if left blank..."
          className="w-full rounded-lg border border-border bg-surface-light px-4 py-3 text-sm font-sans text-text-primary placeholder:text-text-muted"
        />
      </section>

      {/* Processing Mode */}
      <section className="mb-8">
        <h2 className="mb-4 text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">
          Processing Mode
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => setProcessingMode('post')}
            className={`rounded-xl border p-4 text-left transition-all ${
              processingMode === 'post'
                ? 'border-accent bg-accent/10 shadow-gold'
                : 'border-border bg-surface-light hover:border-accent/30'
            }`}
          >
            <div className="mb-2 flex items-center gap-2">
              <Battery className="h-4 w-4 text-text-secondary" />
              <p className="text-sm font-medium text-text-primary">Post-Meeting (Battery Saver)</p>
            </div>
            <p className="text-xs text-text-muted">
              Records now and does full processing when you end the meeting. Best for battery life.
            </p>
          </button>
          <button
            onClick={() => setProcessingMode('realtime')}
            className={`rounded-xl border p-4 text-left transition-all ${
              processingMode === 'realtime'
                ? 'border-accent bg-accent/10 shadow-gold'
                : 'border-border bg-surface-light hover:border-accent/30'
            }`}
          >
            <div className="mb-2 flex items-center gap-2">
              <Radio className="h-4 w-4 text-text-secondary" />
              <p className="text-sm font-medium text-text-primary">Real-Time Insights</p>
            </div>
            <p className="text-xs text-text-muted">
              Continuously refreshes transcript and live signals while recording. Higher battery usage.
            </p>
          </button>
        </div>
      </section>

      {/* Participants */}
      <section className="mb-8">
        <h2 className="mb-4 text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">
          Participants
        </h2>
        <div className="flex flex-wrap gap-3">
          {speakers.map((speaker) => {
            const isSelected = selectedSpeakers.includes(speaker.id);
            return (
              <button
                key={speaker.id}
                onClick={() => toggleSpeaker(speaker.id)}
                className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-sans transition-all ${
                  isSelected
                    ? 'border-accent/50 bg-accent/10 text-text-primary shadow-sm'
                    : 'border-border bg-surface text-text-secondary hover:border-accent/30'
                }`}
              >
                <div
                  className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium text-white"
                  style={{ backgroundColor: speaker.avatar_color || '#c4923a' }}
                >
                  {speaker.name[0]}
                </div>
                {speaker.name}
                {isSelected && <Check className="h-3.5 w-3.5 text-accent" />}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs font-sans text-text-muted">
          Participants can introduce themselves during the meeting and will be automatically identified.
        </p>
      </section>

      {/* Agent launch mode */}
      <section className="mb-10">
        <h2 className="mb-4 text-xs font-sans font-medium uppercase tracking-[0.1em] text-text-muted">
          Agent Launch
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => setAgentLaunchMode('confirm')}
            className={`rounded-xl border p-4 text-left transition-all ${
              agentLaunchMode === 'confirm'
                ? 'border-accent bg-accent/10 shadow-gold'
                : 'border-border bg-surface-light hover:border-accent/30'
            }`}
          >
            <div className="mb-2 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-text-secondary" />
              <p className="text-sm font-medium text-text-primary">Confirm Before Launch</p>
            </div>
            <p className="text-xs text-text-muted">
              Review and toggle agent actions in the summary screen before deployment.
            </p>
          </button>
          <button
            onClick={() => setAgentLaunchMode('auto')}
            className={`rounded-xl border p-4 text-left transition-all ${
              agentLaunchMode === 'auto'
                ? 'border-accent bg-accent/10 shadow-gold'
                : 'border-border bg-surface-light hover:border-accent/30'
            }`}
          >
            <div className="mb-2 flex items-center gap-2">
              <Bot className="h-4 w-4 text-text-secondary" />
              <p className="text-sm font-medium text-text-primary">Auto Launch Agents</p>
            </div>
            <p className="text-xs text-text-muted">
              Launch enabled agent actions automatically after processing completes.
            </p>
          </button>
        </div>
      </section>

      {/* Start Button */}
      <div className="flex justify-end">
        <button
          onClick={handleStart}
          disabled={!selectedType}
          className={`rounded-lg px-8 py-3 text-sm font-sans font-medium transition-all ${
            selectedType
              ? 'btn-gold'
              : 'cursor-not-allowed bg-border/40 text-text-muted'
          }`}
        >
          Start Meeting
        </button>
      </div>
    </div>
  );
}
