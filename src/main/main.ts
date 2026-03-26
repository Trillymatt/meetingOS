import { app, BrowserWindow, ipcMain, desktopCapturer, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import https from 'https';
import http from 'http';
import { URL } from 'url';
import dotenv from 'dotenv';

// Load .env — try multiple locations for dev vs packaged builds
const envPaths = [
  path.join(__dirname, '../../.env'),            // Dev: project root
  path.join(process.resourcesPath || '', '.env'), // Packaged: extraResources
  path.join(app.getPath('userData'), '.env'),     // User config override
];
for (const envPath of envPaths) {
  if (require('fs').existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

let mainWindow: BrowserWindow | null = null;

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 780,
    minHeight: 560,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 16 },
    backgroundColor: '#09090B',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---- IPC Handlers ----

// Get available audio sources for system audio capture
ipcMain.handle('get-audio-sources', async () => {
  const sources = await desktopCapturer.getSources({
    types: ['window', 'screen'],
  });
  return sources.map((s) => ({
    id: s.id,
    name: s.name,
    thumbnail: s.thumbnail.toDataURL(),
  }));
});

// Placeholder: start audio capture
ipcMain.handle('start-audio-capture', async (_event, sourceId: string) => {
  console.log('[MeetingOS] Starting audio capture for source:', sourceId);
  return { success: true, sourceId };
});

// Placeholder: stop audio capture
ipcMain.handle('stop-audio-capture', async () => {
  console.log('[MeetingOS] Stopping audio capture');
  return { success: true };
});

// Save audio file to app's userData directory
ipcMain.handle('save-audio-file', async (_event, buffer: ArrayBuffer, filename: string) => {
  try {
    const userDataPath = app.getPath('userData');
    const audioDir = path.join(userDataPath, 'recordings');
    if (!fs.existsSync(audioDir)) {
      fs.mkdirSync(audioDir, { recursive: true });
    }
    const filePath = path.join(audioDir, filename);
    fs.writeFileSync(filePath, Buffer.from(buffer));
    console.log('[MeetingOS] Audio saved to:', filePath);
    return { success: true, filePath };
  } catch (err) {
    console.error('[MeetingOS] Failed to save audio:', err);
    return { success: false, filePath: '' };
  }
});

// Get app userData path
ipcMain.handle('get-app-path', async () => {
  return app.getPath('userData');
});

// Open external URL in default browser
ipcMain.handle('open-external', async (_event, url: string) => {
  await shell.openExternal(url);
});

// ---- Google OAuth ----

function httpsRequest(
  url: string,
  options: https.RequestOptions,
  postData?: string,
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const reqOptions: https.RequestOptions = {
      ...options,
      hostname: parsedUrl.hostname,
      path: parsedUrl.pathname + parsedUrl.search,
      port: parsedUrl.port || 443,
    };
    const req = https.request(reqOptions, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ statusCode: res.statusCode || 0, body }));
    });
    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

ipcMain.handle('start-google-oauth', async () => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return { success: false, error: 'GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET not set' };
  }

  return new Promise<{
    success: boolean;
    tokens?: { access_token: string; refresh_token: string; email: string };
    error?: string;
  }>((resolve) => {
    // Start a local HTTP server to receive the OAuth callback
    const server = http.createServer(async (req, res) => {
      const reqUrl = new URL(req.url || '', `http://localhost`);
      const code = reqUrl.searchParams.get('code');

      if (!code) {
        res.writeHead(400, { 'Content-Type': 'text/html' });
        res.end('<h1>Error: No authorization code received</h1>');
        server.close();
        resolve({ success: false, error: 'No authorization code' });
        return;
      }

      try {
        // Exchange code for tokens
        const tokenData = new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: `http://localhost:${(server.address() as any).port}`,
          grant_type: 'authorization_code',
        }).toString();

        const tokenResponse = await httpsRequest(
          'https://oauth2.googleapis.com/token',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'Content-Length': Buffer.byteLength(tokenData),
            },
          },
          tokenData,
        );

        const tokens = JSON.parse(tokenResponse.body);

        if (!tokens.access_token) {
          throw new Error(tokens.error_description || 'Failed to get access token');
        }

        // Get user email
        const profileResponse = await httpsRequest(
          'https://www.googleapis.com/oauth2/v2/userinfo',
          {
            method: 'GET',
            headers: { Authorization: `Bearer ${tokens.access_token}` },
          },
        );
        const profile = JSON.parse(profileResponse.body);

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <html><body style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:system-ui;background:#09090B;color:white;">
            <div style="text-align:center">
              <h1>Gmail Connected!</h1>
              <p>You can close this window and return to MeetingOS.</p>
            </div>
          </body></html>
        `);

        server.close();
        resolve({
          success: true,
          tokens: {
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token || '',
            email: profile.email || '',
          },
        });
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/html' });
        res.end('<h1>Authentication failed</h1>');
        server.close();
        resolve({ success: false, error: String(err) });
      }
    });

    // Listen on random port
    server.listen(0, () => {
      const port = (server.address() as any).port;
      const redirectUri = `http://localhost:${port}`;
      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&response_type=code` +
        `&scope=${encodeURIComponent('https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/userinfo.email')}` +
        `&access_type=offline` +
        `&prompt=consent`;

      shell.openExternal(authUrl);
    });

    // Timeout after 5 minutes
    setTimeout(() => {
      server.close();
      resolve({ success: false, error: 'OAuth timed out' });
    }, 5 * 60 * 1000);
  });
});

// Revoke Google token
ipcMain.handle('revoke-google-token', async (_event, token: string) => {
  try {
    await httpsRequest(
      `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
    );
    return { success: true };
  } catch {
    return { success: true }; // Best-effort revocation
  }
});

// Send email via Gmail API
ipcMain.handle(
  'send-gmail-email',
  async (
    _event,
    params: { accessToken: string; to: string; subject: string; htmlBody: string },
  ) => {
    try {
      // Build RFC 2822 MIME message
      const mimeMessage = [
        `To: ${params.to}`,
        `Subject: ${params.subject}`,
        `MIME-Version: 1.0`,
        `Content-Type: text/html; charset=utf-8`,
        '',
        params.htmlBody,
      ].join('\r\n');

      // Base64url encode
      const encoded = Buffer.from(mimeMessage)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      const body = JSON.stringify({ raw: encoded });

      const response = await httpsRequest(
        'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${params.accessToken}`,
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
          },
        },
        body,
      );

      const result = JSON.parse(response.body);

      if (response.statusCode === 200 || response.statusCode === 202) {
        return { success: true, messageId: result.id };
      } else {
        return {
          success: false,
          error: result.error?.message || `Gmail API error (${response.statusCode})`,
        };
      }
    } catch (err) {
      return { success: false, error: String(err) };
    }
  },
);

// ---- App Lifecycle ----

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
