import { create } from 'zustand';
import type { AgentAction, AgentActionStatus } from '../../shared/types';

// ---- Helpers ----

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ---- Store ----

interface AgentStore {
  // State
  stagedActions: AgentAction[];
  runningAgents: Map<string, AgentActionStatus>;
  completedAgents: AgentAction[];

  // Actions
  stageActions: (meetingId: string, actions: AgentAction[]) => void;
  launchAgents: (meetingId: string) => Promise<void>;
  updateAgentStatus: (id: string, status: AgentActionStatus, result?: Partial<AgentAction>) => void;
  toggleAction: (id: string) => void;
  retryAction: (id: string) => void;
  clearActions: () => void;
}

export const useAgentStore = create<AgentStore>((set, get) => ({
  stagedActions: [],
  runningAgents: new Map(),
  completedAgents: [],

  stageActions: (_meetingId, actions) => {
    set({ stagedActions: actions, completedAgents: [], runningAgents: new Map() });
  },

  launchAgents: async (meetingId) => {
    const { stagedActions, updateAgentStatus } = get();
    const enabled = stagedActions.filter((a) => a.enabled && a.meeting_id === meetingId);

    if (enabled.length === 0) return;

    // Move all enabled actions to queued
    for (const action of enabled) {
      updateAgentStatus(action.id, 'queued');
    }

    // Process sequentially with realistic delays
    for (const action of enabled) {
      updateAgentStatus(action.id, 'running', { started_at: new Date().toISOString() });

      // Simulate execution time (1.5 – 3.5s)
      const executionTime = 1500 + Math.random() * 2000;
      await delay(executionTime);

      // 90% success rate for mock execution
      const succeeded = Math.random() > 0.1;

      if (succeeded) {
        updateAgentStatus(action.id, 'done', {
          result_url: `https://app.example.com/${action.integration}/${action.id}`,
          completed_at: new Date().toISOString(),
        });
      } else {
        updateAgentStatus(action.id, 'failed', {
          error_message: 'Mock execution failed — integration timeout',
          completed_at: new Date().toISOString(),
        });
      }
    }
  },

  updateAgentStatus: (id, status, result) => {
    set((state) => {
      const updatedRunning = new Map(state.runningAgents);
      updatedRunning.set(id, status);

      const updatedStaged = state.stagedActions.map((a) =>
        a.id === id ? { ...a, status, ...result } : a
      );

      // Move finished actions to completedAgents
      const isTerminal = status === 'done' || status === 'failed';
      let updatedCompleted = state.completedAgents;
      if (isTerminal) {
        const finished = updatedStaged.find((a) => a.id === id);
        if (finished && !state.completedAgents.some((c) => c.id === id)) {
          updatedCompleted = [...state.completedAgents, finished];
        }
      }

      return {
        runningAgents: updatedRunning,
        stagedActions: updatedStaged,
        completedAgents: updatedCompleted,
      };
    });
  },

  toggleAction: (id) => {
    set((state) => ({
      stagedActions: state.stagedActions.map((a) =>
        a.id === id ? { ...a, enabled: !a.enabled } : a
      ),
    }));
  },

  retryAction: (id) => {
    const { stagedActions, launchAgents } = get();
    const action = stagedActions.find((a) => a.id === id);
    if (!action) return;

    // Reset action state
    set((state) => {
      const updatedRunning = new Map(state.runningAgents);
      updatedRunning.delete(id);

      return {
        stagedActions: state.stagedActions.map((a) =>
          a.id === id
            ? { ...a, status: 'pending' as const, error_message: null, result_url: null, started_at: null, completed_at: null, enabled: true }
            : a
        ),
        completedAgents: state.completedAgents.filter((a) => a.id !== id),
        runningAgents: updatedRunning,
      };
    });

    // Re-launch just this action
    launchAgents(action.meeting_id);
  },

  clearActions: () => {
    set({ stagedActions: [], runningAgents: new Map(), completedAgents: [] });
  },
}));
