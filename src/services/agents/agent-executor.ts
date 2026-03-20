import type { AgentAction, AgentActionStatus, IntegrationId } from '../../shared/types';
import { updateAgentAction } from '../supabase/queries';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface HandlerResult {
  success: boolean;
  resultUrl?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Simulate network latency so mocked handlers feel realistic. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Random delay between 1 000 ms and 2 000 ms. */
function realisticDelay(): Promise<void> {
  return delay(1_000 + Math.random() * 1_000);
}

// ---------------------------------------------------------------------------
// Integration handlers (mocked)
// ---------------------------------------------------------------------------

async function handleGmail(action: AgentAction): Promise<HandlerResult> {
  await realisticDelay();
  return {
    success: true,
    resultUrl: `https://mail.google.com/mail/u/0/#drafts/${crypto.randomUUID()}`,
  };
}

async function handleGoogleCalendar(action: AgentAction): Promise<HandlerResult> {
  await realisticDelay();
  return {
    success: true,
    resultUrl: `https://calendar.google.com/calendar/event?eid=${crypto.randomUUID()}`,
  };
}

async function handleSlack(action: AgentAction): Promise<HandlerResult> {
  await realisticDelay();
  return {
    success: true,
    resultUrl: 'https://app.slack.com/client/T000/C000/thread/C000-1234567890',
  };
}

async function handleLinear(action: AgentAction): Promise<HandlerResult> {
  await realisticDelay();
  const ticketNum = Math.floor(100 + Math.random() * 900);
  return {
    success: true,
    resultUrl: `https://linear.app/team/LIN-${ticketNum}`,
  };
}

async function handleNotion(action: AgentAction): Promise<HandlerResult> {
  await realisticDelay();
  return {
    success: true,
    resultUrl: `https://www.notion.so/page-${crypto.randomUUID().slice(0, 8)}`,
  };
}

async function handleHubspot(action: AgentAction): Promise<HandlerResult> {
  await realisticDelay();
  return {
    success: true,
    resultUrl: `https://app.hubspot.com/contacts/123/contact/${Math.floor(1000 + Math.random() * 9000)}`,
  };
}

async function handleSalesforce(action: AgentAction): Promise<HandlerResult> {
  await realisticDelay();
  return {
    success: true,
    resultUrl: `https://login.salesforce.com/lightning/r/Activity/${crypto.randomUUID().slice(0, 15)}/view`,
  };
}

async function handleFigma(action: AgentAction): Promise<HandlerResult> {
  await realisticDelay();
  return {
    success: true,
    resultUrl: `https://www.figma.com/file/${crypto.randomUUID().slice(0, 12)}?comment=${Date.now()}`,
  };
}

// ---------------------------------------------------------------------------
// Handler registry
// ---------------------------------------------------------------------------

const handlers: Record<IntegrationId, (action: AgentAction) => Promise<HandlerResult>> = {
  'gmail': handleGmail,
  'google-calendar': handleGoogleCalendar,
  'slack': handleSlack,
  'linear': handleLinear,
  'notion': handleNotion,
  'hubspot': handleHubspot,
  'salesforce': handleSalesforce,
  'figma': handleFigma,
};

// ---------------------------------------------------------------------------
// AgentExecutor
// ---------------------------------------------------------------------------

class AgentExecutor {
  /**
   * Execute a single agent action, updating its status in the database as it
   * progresses through queued -> running -> done | failed.
   */
  async executeAction(action: AgentAction): Promise<HandlerResult> {
    // Mark as running
    await updateAgentAction(action.id, {
      status: 'running' as AgentActionStatus,
      started_at: new Date().toISOString(),
    });

    try {
      const handler = handlers[action.integration];
      if (!handler) {
        throw new Error(`No handler registered for integration "${action.integration}"`);
      }

      const result = await handler(action);

      if (result.success) {
        await updateAgentAction(action.id, {
          status: 'done' as AgentActionStatus,
          result_url: result.resultUrl ?? null,
          completed_at: new Date().toISOString(),
        });
      } else {
        await updateAgentAction(action.id, {
          status: 'failed' as AgentActionStatus,
          error_message: result.error ?? 'Unknown error',
          completed_at: new Date().toISOString(),
        });
      }

      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);

      await updateAgentAction(action.id, {
        status: 'failed' as AgentActionStatus,
        error_message: errorMessage,
        completed_at: new Date().toISOString(),
      });

      return { success: false, error: errorMessage };
    }
  }

  /**
   * Execute all enabled actions for a meeting sequentially.
   * Actions that are not enabled are skipped entirely.
   */
  async executeAll(actions: AgentAction[]): Promise<void> {
    const enabled = actions.filter((a) => a.enabled);

    // Set all enabled actions to queued
    await Promise.all(
      enabled.map((a) =>
        updateAgentAction(a.id, { status: 'queued' as AgentActionStatus }),
      ),
    );

    // Execute sequentially (swap for parallel via Inngest later)
    for (const action of enabled) {
      await this.executeAction(action);
    }
  }
}

// ---------------------------------------------------------------------------
// Singleton
// ---------------------------------------------------------------------------

export const agentExecutor = new AgentExecutor();
