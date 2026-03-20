interface ElectronAPI {
  getAudioSources: () => Promise<{ id: string; name: string; thumbnail: string }[]>;
  startAudioCapture: (sourceId: string) => Promise<{ success: boolean; sourceId: string }>;
  stopAudioCapture: () => Promise<{ success: boolean }>;
  saveAudioFile: (buffer: ArrayBuffer, filename: string) => Promise<{ success: boolean; filePath: string }>;
  getAppPath: () => Promise<string>;
  openExternal: (url: string) => Promise<void>;
  startGoogleOAuth: () => Promise<{ success: boolean; tokens?: { access_token: string; refresh_token: string; email: string } }>;
  revokeGoogleToken: (token: string) => Promise<{ success: boolean }>;
  sendGmailEmail: (params: {
    accessToken: string;
    to: string;
    subject: string;
    htmlBody: string;
  }) => Promise<{ success: boolean; messageId?: string; error?: string }>;
  platform: string;
}

interface Window {
  electronAPI: ElectronAPI;
}
