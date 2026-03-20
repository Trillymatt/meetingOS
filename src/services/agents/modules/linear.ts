// ============================================================
// MeetingOS — Linear Agent Module
// ============================================================

import type { AgentModule, AgentCapability, AgentResult } from '../types';

/** Simulate network latency (1–2 s). */
function realisticDelay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 1_000 + Math.random() * 1_000));
}

export const linearAgent: AgentModule = {
  getCapabilities(): AgentCapability[] {
    return [
      {
        action: 'create-issue',
        description: 'Create a new issue in Linear',
        requiredScopes: ['issues:create', 'teams:read'],
      },
      {
        action: 'update-issue',
        description: 'Update an existing Linear issue',
        requiredScopes: ['issues:update', 'teams:read'],
      },
    ];
  },

  async validateAuth(userId: string): Promise<boolean> {
    // TODO: wire real OAuth token — check token store for a valid Linear API key / OAuth token
    console.log(`[linear] Validating auth for user ${userId}`);
    return true;
  },

  async execute(
    action: string,
    params: Record<string, unknown>,
    userId: string,
  ): Promise<AgentResult> {
    const isValid = await this.validateAuth(userId);
    if (!isValid) {
      return { success: false, message: 'Linear authentication is invalid or expired.' };
    }

    switch (action) {
      case 'create-issue': {
        // TODO: wire real OAuth token — POST https://api.linear.app/graphql (IssueCreate mutation)
        await realisticDelay();
        const issueId = crypto.randomUUID();
        const ticketNum = Math.floor(100 + Math.random() * 900);
        const identifier = `LIN-${ticketNum}`;
        return {
          success: true,
          id: issueId,
          url: `https://linear.app/team/${identifier}`,
          message: `Issue ${identifier} created: "${params.title ?? 'New issue'}"`,
          data: { issueId, identifier, title: params.title, priority: params.priority },
        };
      }

      case 'update-issue': {
        // TODO: wire real OAuth token — POST https://api.linear.app/graphql (IssueUpdate mutation)
        await realisticDelay();
        const existingId = (params.issueId as string) ?? crypto.randomUUID();
        const existingIdentifier = (params.identifier as string) ?? 'LIN-001';
        return {
          success: true,
          id: existingId,
          url: `https://linear.app/team/${existingIdentifier}`,
          message: `Issue ${existingIdentifier} updated`,
          data: { issueId: existingId, identifier: existingIdentifier, updates: params },
        };
      }

      default:
        return { success: false, message: `Unknown Linear action: "${action}"` };
    }
  },

  formatResult(result: AgentResult): string {
    if (!result.success) return `Linear error: ${result.message}`;
    return result.url ? `${result.message} — ${result.url}` : result.message;
  },
};
