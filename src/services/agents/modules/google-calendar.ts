// ============================================================
// MeetingOS — Google Calendar Agent Module
// ============================================================

import type { AgentModule, AgentCapability, AgentResult } from '../types';

/** Simulate network latency (1–2 s). */
function realisticDelay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 1_000 + Math.random() * 1_000));
}

export const googleCalendarAgent: AgentModule = {
  getCapabilities(): AgentCapability[] {
    return [
      {
        action: 'create-event',
        description: 'Create a new event on the user\'s Google Calendar',
        requiredScopes: ['https://www.googleapis.com/auth/calendar.events'],
      },
      {
        action: 'update-event',
        description: 'Update an existing event on the user\'s Google Calendar',
        requiredScopes: ['https://www.googleapis.com/auth/calendar.events'],
      },
    ];
  },

  async validateAuth(userId: string): Promise<boolean> {
    // TODO: wire real OAuth token — check token store for a valid Google Calendar token
    console.log(`[google-calendar] Validating auth for user ${userId}`);
    return true;
  },

  async execute(
    action: string,
    params: Record<string, unknown>,
    userId: string,
  ): Promise<AgentResult> {
    const isValid = await this.validateAuth(userId);
    if (!isValid) {
      return { success: false, message: 'Google Calendar authentication is invalid or expired.' };
    }

    switch (action) {
      case 'create-event': {
        // TODO: wire real OAuth token — POST https://www.googleapis.com/calendar/v3/calendars/primary/events
        await realisticDelay();
        const eventId = crypto.randomUUID();
        return {
          success: true,
          id: eventId,
          url: `https://calendar.google.com/calendar/event?eid=${eventId}`,
          message: `Calendar event created: "${params.summary ?? 'Follow-up meeting'}"`,
          data: { eventId, summary: params.summary, start: params.start, end: params.end },
        };
      }

      case 'update-event': {
        // TODO: wire real OAuth token — PATCH https://www.googleapis.com/calendar/v3/calendars/primary/events/{eventId}
        await realisticDelay();
        const existingId = (params.eventId as string) ?? crypto.randomUUID();
        return {
          success: true,
          id: existingId,
          url: `https://calendar.google.com/calendar/event?eid=${existingId}`,
          message: `Calendar event updated: "${params.summary ?? 'Updated meeting'}"`,
          data: { eventId: existingId, summary: params.summary },
        };
      }

      default:
        return { success: false, message: `Unknown Google Calendar action: "${action}"` };
    }
  },

  formatResult(result: AgentResult): string {
    if (!result.success) return `Calendar error: ${result.message}`;
    return result.url ? `${result.message} — ${result.url}` : result.message;
  },
};
