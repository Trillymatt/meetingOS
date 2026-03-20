// ============================================================
// MeetingOS — Gmail Agent Module
// ============================================================
// Sends real emails via the Gmail API through Electron IPC.
// Falls back to mock when running outside Electron.
// ============================================================

import type { AgentModule, AgentCapability, AgentResult } from '../types';

export const gmailAgent: AgentModule = {
  getCapabilities(): AgentCapability[] {
    return [
      {
        action: 'draft-email',
        description: 'Create a draft email in the user\'s Gmail account',
        requiredScopes: ['https://www.googleapis.com/auth/gmail.compose'],
      },
      {
        action: 'send-email',
        description: 'Send an email directly from the user\'s Gmail account',
        requiredScopes: [
          'https://www.googleapis.com/auth/gmail.compose',
          'https://www.googleapis.com/auth/gmail.send',
        ],
      },
    ];
  },

  async validateAuth(_userId: string): Promise<boolean> {
    // Check if Gmail is connected via localStorage
    try {
      const stored = localStorage.getItem('meetingos_gmail');
      if (stored) {
        const conn = JSON.parse(stored);
        return !!conn.connected && !!conn.accessToken;
      }
    } catch {}
    return false;
  },

  async execute(
    action: string,
    params: Record<string, unknown>,
    _userId: string,
  ): Promise<AgentResult> {
    const isValid = await this.validateAuth(_userId);
    if (!isValid) {
      return {
        success: false,
        message: 'Gmail not connected. Please connect Gmail in Settings.',
      };
    }

    // Get stored tokens
    let accessToken = '';
    let email = '';
    try {
      const stored = localStorage.getItem('meetingos_gmail');
      if (stored) {
        const conn = JSON.parse(stored);
        accessToken = conn.accessToken;
        email = conn.email;
      }
    } catch {}

    if (!accessToken) {
      return { success: false, message: 'No Gmail access token found.' };
    }

    switch (action) {
      case 'send-email':
      case 'draft-followup-email':
      case 'send-recap-email':
      case 'send-board-recap': {
        if (!window.electronAPI) {
          return { success: false, message: 'Not running in Electron — cannot send email.' };
        }

        const subject = (params.subject as string) || `Meeting Recap: ${params.label || 'Meeting'}`;
        const to = (params.to as string) || email;
        const htmlBody = (params.htmlBody as string) || buildDefaultHtml(params);

        try {
          const result = await window.electronAPI.sendGmailEmail({
            accessToken,
            to,
            subject,
            htmlBody,
          });

          if (result.success) {
            return {
              success: true,
              id: result.messageId,
              message: `Email sent to ${to}`,
              data: { messageId: result.messageId },
            };
          } else {
            return {
              success: false,
              message: result.error || 'Failed to send email via Gmail API.',
            };
          }
        } catch (err) {
          return {
            success: false,
            message: err instanceof Error ? err.message : 'Email send failed.',
          };
        }
      }

      default:
        return { success: false, message: `Unknown Gmail action: "${action}"` };
    }
  },

  formatResult(result: AgentResult): string {
    if (!result.success) return `Gmail error: ${result.message}`;
    return result.message;
  },
};

function buildDefaultHtml(params: Record<string, unknown>): string {
  return `
    <div style="font-family: system-ui, sans-serif;">
      <h2>${params.label || 'Meeting Recap'}</h2>
      <p>${params.description || 'Meeting recap from MeetingOS.'}</p>
      <hr />
      <p style="color: #999; font-size: 12px;">Sent by MeetingOS</p>
    </div>
  `;
}
