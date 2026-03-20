// ============================================================
// MeetingOS — Notion Agent Module
// ============================================================

import type { AgentModule, AgentCapability, AgentResult } from '../types';

/** Simulate network latency (1–2 s). */
function realisticDelay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 1_000 + Math.random() * 1_000));
}

export const notionAgent: AgentModule = {
  getCapabilities(): AgentCapability[] {
    return [
      {
        action: 'create-page',
        description: 'Create a new page in a Notion workspace',
        requiredScopes: ['pages:create', 'databases:read'],
      },
      {
        action: 'update-page',
        description: 'Update an existing Notion page',
        requiredScopes: ['pages:update'],
      },
    ];
  },

  async validateAuth(userId: string): Promise<boolean> {
    // TODO: wire real OAuth token — check token store for a valid Notion integration token
    console.log(`[notion] Validating auth for user ${userId}`);
    return true;
  },

  async execute(
    action: string,
    params: Record<string, unknown>,
    userId: string,
  ): Promise<AgentResult> {
    const isValid = await this.validateAuth(userId);
    if (!isValid) {
      return { success: false, message: 'Notion authentication is invalid or expired.' };
    }

    switch (action) {
      case 'create-page': {
        // TODO: wire real OAuth token — POST https://api.notion.com/v1/pages
        await realisticDelay();
        const pageId = crypto.randomUUID().replace(/-/g, '');
        const slug = (params.title as string)?.toLowerCase().replace(/\s+/g, '-') ?? 'meeting-notes';
        return {
          success: true,
          id: pageId,
          url: `https://www.notion.so/${slug}-${pageId.slice(0, 8)}`,
          message: `Notion page created: "${params.title ?? 'Meeting Notes'}"`,
          data: { pageId, title: params.title, parentId: params.parentId },
        };
      }

      case 'update-page': {
        // TODO: wire real OAuth token — PATCH https://api.notion.com/v1/pages/{pageId}
        await realisticDelay();
        const existingId = (params.pageId as string) ?? crypto.randomUUID().replace(/-/g, '');
        return {
          success: true,
          id: existingId,
          url: `https://www.notion.so/page-${existingId.slice(0, 8)}`,
          message: 'Notion page updated',
          data: { pageId: existingId, updates: params },
        };
      }

      default:
        return { success: false, message: `Unknown Notion action: "${action}"` };
    }
  },

  formatResult(result: AgentResult): string {
    if (!result.success) return `Notion error: ${result.message}`;
    return result.url ? `${result.message} — ${result.url}` : result.message;
  },
};
