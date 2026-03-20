// ============================================================
// MeetingOS — Slack Agent Module
// ============================================================

import type { AgentModule, AgentCapability, AgentResult } from '../types';

/** Simulate network latency (1–2 s). */
function realisticDelay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 1_000 + Math.random() * 1_000));
}

export const slackAgent: AgentModule = {
  getCapabilities(): AgentCapability[] {
    return [
      {
        action: 'post-message',
        description: 'Post a message to a Slack channel',
        requiredScopes: ['chat:write', 'channels:read'],
      },
      {
        action: 'create-channel',
        description: 'Create a new Slack channel',
        requiredScopes: ['channels:manage', 'channels:read'],
      },
    ];
  },

  async validateAuth(userId: string): Promise<boolean> {
    // TODO: wire real OAuth token — check token store for a valid Slack bot/user token
    console.log(`[slack] Validating auth for user ${userId}`);
    return true;
  },

  async execute(
    action: string,
    params: Record<string, unknown>,
    userId: string,
  ): Promise<AgentResult> {
    const isValid = await this.validateAuth(userId);
    if (!isValid) {
      return { success: false, message: 'Slack authentication is invalid or expired.' };
    }

    switch (action) {
      case 'post-message': {
        // TODO: wire real OAuth token — POST https://slack.com/api/chat.postMessage
        await realisticDelay();
        const ts = `${Date.now()}.${Math.floor(Math.random() * 1_000_000)}`;
        const channel = (params.channel as string) ?? 'C000GENERAL';
        return {
          success: true,
          id: ts,
          url: `https://app.slack.com/client/T000/${channel}/thread/${channel}-${ts}`,
          message: `Message posted to #${params.channelName ?? 'general'}`,
          data: { ts, channel, text: params.text },
        };
      }

      case 'create-channel': {
        // TODO: wire real OAuth token — POST https://slack.com/api/conversations.create
        await realisticDelay();
        const channelId = `C${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
        const channelName = (params.name as string) ?? 'new-channel';
        return {
          success: true,
          id: channelId,
          url: `https://app.slack.com/client/T000/${channelId}`,
          message: `Channel #${channelName} created`,
          data: { channelId, name: channelName },
        };
      }

      default:
        return { success: false, message: `Unknown Slack action: "${action}"` };
    }
  },

  formatResult(result: AgentResult): string {
    if (!result.success) return `Slack error: ${result.message}`;
    return result.url ? `${result.message} — ${result.url}` : result.message;
  },
};
