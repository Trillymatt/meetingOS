import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  getAudioSources: () => ipcRenderer.invoke('get-audio-sources'),
  startAudioCapture: (sourceId: string) => ipcRenderer.invoke('start-audio-capture', sourceId),
  stopAudioCapture: () => ipcRenderer.invoke('stop-audio-capture'),
  saveAudioFile: (buffer: ArrayBuffer, filename: string) =>
    ipcRenderer.invoke('save-audio-file', buffer, filename),
  getAppPath: () => ipcRenderer.invoke('get-app-path'),
  openExternal: (url: string) => ipcRenderer.invoke('open-external', url),
  startGoogleOAuth: () => ipcRenderer.invoke('start-google-oauth'),
  revokeGoogleToken: (token: string) => ipcRenderer.invoke('revoke-google-token', token),
  sendGmailEmail: (params: {
    accessToken: string;
    to: string;
    subject: string;
    htmlBody: string;
  }) => ipcRenderer.invoke('send-gmail-email', params),
  platform: process.platform,
});
