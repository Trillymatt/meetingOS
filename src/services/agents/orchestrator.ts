// ============================================================
// MeetingOS — Agent Orchestrator
// ============================================================
//
// Central registry that maps IntegrationId -> AgentModule and
// processes pending agent action runs by reading from the
// `agent_actions` table, dispatching to the correct module,
// and updating status in real time.
// ============================================================

import type { IntegrationId, AgentAction, AgentActionStatus } from '../../shared/types';
import type { AgentModule, AgentResult } from './types';
import { supabase } from '../supabase/client';
import { updateAgentAction } from '../supabase/queries';

// ---- Module imports ----
import { gmailAgent } from './modules/gmail';
import { googleCalendarAgent } from './modules/google-calendar';
import { slackAgent } from './modules/slack';
import { linearAgent } from './modules/linear';
import { notionAgent } from './modules/notion';

// ---------------------------------------------------------------------------
// Module registry
// ---------------------------------------------------------------------------

const moduleRegistry: Partial<Record<IntegrationId, AgentModule>> = {
  'gmail': gmailAgent,
  'google-calendar': googleCalendarAgent,
  'slack': slackAgent,
  'linear': linearAgent,
  'notion': notionAgent,
};

/**
 * Register (or override) an agent module for a given integration at runtime.
 */
export function registerModule(integrationId: IntegrationId, module: AgentModule): void {
  moduleRegistry[integrationId] = module;
}

/**
 * Retrieve the agent module for a given integration, if one is registered.
 */
export function getModule(integrationId: IntegrationId): AgentModule | undefined {
  return moduleRegistry[integrationId];
}

// ---------------------------------------------------------------------------
// Single-run processor
// ---------------------------------------------------------------------------

/**
 * Process a single agent action run.
 *
 * 1. Reads the `agent_actions` row by `runId`.
 * 2. Looks up the correct module in the registry.
 * 3. Transitions status: pending -> running -> done | failed.
 * 4. Writes result_url and timestamps back to the database.
 */
export async function processAgentRun(runId: string): Promise<AgentResult> {
  // Fetch the action row
  const { data: action, error: fetchError } = await supabase
    .from('agent_actions')
    .select('*')
    .eq('id', runId)
    .single();

  if (fetchError || !action) {
    const message = fetchError?.message ?? `Agent action ${runId} not found`;
    console.error(`[orchestrator] ${message}`);
    return { success: false, message };
  }

  const agentAction = action as AgentAction;

  // Mark as running
  await updateAgentAction(runId, {
    status: 'running' as AgentActionStatus,
    started_at: new Date().toISOString(),
  });

  // Look up module
  const agentModule = moduleRegistry[agentAction.integration];
  if (!agentModule) {
    const message = `No agent module registered for integration "${agentAction.integration}"`;
    await updateAgentAction(runId, {
      status: 'failed' as AgentActionStatus,
      error_message: message,
      completed_at: new Date().toISOString(),
    });
    return { success: false, message };
  }

  try {
    // Derive the action name from the action_template_id
    // Template IDs follow the pattern "integration-action" (e.g. "gmail-draft-email")
    const actionName = agentAction.action_template_id.replace(
      `${agentAction.integration}-`,
      '',
    );

    const result = await agentModule.execute(
      actionName,
      {
        label: agentAction.label,
        description: agentAction.description,
        meetingId: agentAction.meeting_id,
      },
      // userId is not stored on the action row, so we pass the meeting_id
      // and let the module resolve it. For now the mock modules ignore it.
      agentAction.meeting_id,
    );

    if (result.success) {
      await updateAgentAction(runId, {
        status: 'done' as AgentActionStatus,
        result_url: result.url ?? null,
        completed_at: new Date().toISOString(),
      });
    } else {
      await updateAgentAction(runId, {
        status: 'failed' as AgentActionStatus,
        error_message: result.message,
        completed_at: new Date().toISOString(),
      });
    }

    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await updateAgentAction(runId, {
      status: 'failed' as AgentActionStatus,
      error_message: message,
      completed_at: new Date().toISOString(),
    });
    return { success: false, message };
  }
}

// ---------------------------------------------------------------------------
// Batch processor
// ---------------------------------------------------------------------------

/**
 * Process all pending (enabled) agent action runs for a given meeting.
 *
 * 1. Reads all rows from `agent_actions` where meeting_id matches and
 *    status is "pending".
 * 2. Queues them all, then processes sequentially.
 * 3. Returns an array of results.
 */
export async function processAllRuns(
  meetingId: string,
): Promise<{ actionId: string; result: AgentResult }[]> {
  // Fetch pending, enabled actions for this meeting
  const { data: actions, error } = await supabase
    .from('agent_actions')
    .select('*')
    .eq('meeting_id', meetingId)
    .eq('status', 'pending')
    .eq('enabled', true)
    .order('created_at', { ascending: true });

  if (error) {
    console.error(`[orchestrator] Failed to fetch actions for meeting ${meetingId}:`, error.message);
    return [];
  }

  if (!actions || actions.length === 0) {
    console.log(`[orchestrator] No pending actions for meeting ${meetingId}`);
    return [];
  }

  const agentActions = actions as AgentAction[];

  // Mark all as queued first
  await Promise.all(
    agentActions.map((a) =>
      updateAgentAction(a.id, { status: 'queued' as AgentActionStatus }),
    ),
  );

  // Process sequentially
  const results: { actionId: string; result: AgentResult }[] = [];
  for (const action of agentActions) {
    const result = await processAgentRun(action.id);
    results.push({ actionId: action.id, result });
  }

  console.log(
    `[orchestrator] Processed ${results.length} action(s) for meeting ${meetingId}`,
  );

  return results;
}
