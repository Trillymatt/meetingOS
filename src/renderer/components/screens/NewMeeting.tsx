import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, User, Check } from 'lucide-react';
import * as Icons from 'lucide-react';
import { MEETING_TYPES } from '../../../config/meeting-types';
import { useMeetingStore } from '../../stores/meeting-store';
import type { MeetingTypeId } from '../../../shared/types';

export function NewMeeting() {
  const navigate = useNavigate();
  const { speakers, loadSpeakers, createMeeting } = useMeetingStore();
  const [selectedType, setSelectedType] = useState<MeetingTypeId | null>(null);
  const [title, setTitle] = useState('');
  const [selectedSpeakers, setSelectedSpeakers] = useState<string[]>([]);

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
    const meeting = createMeeting(title, selectedType, selectedSpeakers);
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
          className="rounded-lg p-2 text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-2xl font-semibold text-text-primary">New Meeting</h1>
      </div>

      {/* Meeting Type Selector */}
      <section className="mb-8">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-text-muted">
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
                className={`group relative flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                  isSelected
                    ? 'border-accent bg-accent/10'
                    : 'border-border bg-surface hover:border-border-light hover:bg-surface-hover'
                }`}
              >
                {isSelected && (
                  <div className="absolute top-3 right-3">
                    <Check className="h-4 w-4 text-accent" />
                  </div>
                )}
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-lg"
                  style={{ backgroundColor: `${type.color}20`, color: type.color }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-medium text-text-primary">{type.name}</p>
                  <p className="mt-0.5 text-xs text-text-muted line-clamp-2">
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
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-text-muted">
          Meeting Title
        </h2>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Auto-generated if left blank..."
          className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
        />
      </section>

      {/* Participants */}
      <section className="mb-10">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-text-muted">
          Participants
        </h2>
        <div className="flex flex-wrap gap-3">
          {speakers.map((speaker) => {
            const isSelected = selectedSpeakers.includes(speaker.id);
            return (
              <button
                key={speaker.id}
                onClick={() => toggleSpeaker(speaker.id)}
                className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-all ${
                  isSelected
                    ? 'border-accent bg-accent/10 text-text-primary'
                    : 'border-border bg-surface text-text-secondary hover:border-border-light'
                }`}
              >
                <div
                  className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium text-white"
                  style={{ backgroundColor: speaker.avatar_color || '#6366F1' }}
                >
                  {speaker.name[0]}
                </div>
                {speaker.name}
                {isSelected && <Check className="h-3.5 w-3.5 text-accent" />}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-text-muted">
          Participants can introduce themselves during the meeting and will be automatically identified.
        </p>
      </section>

      {/* Start Button */}
      <div className="flex justify-end">
        <button
          onClick={handleStart}
          disabled={!selectedType}
          className={`rounded-lg px-8 py-3 text-sm font-medium text-white transition-all ${
            selectedType
              ? 'bg-accent hover:bg-accent-hover'
              : 'cursor-not-allowed bg-surface-hover text-text-muted'
          }`}
        >
          Start Meeting
        </button>
      </div>
    </div>
  );
}
