import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { VaultStore } from './src/server/vaultStore.ts';
import type { BiometricModality, FingerSlot } from './src/server/vaultStore.ts';

interface RemotePairingSession {
  id: string;
  pairingCode: string;
  deviceLabel: string;
  status: 'waiting' | 'verified' | 'expired';
  createdAt: number;
  expiresAt: number;
  verifiedUserId?: string;
  exchangeToken?: string;
}

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const vault = new VaultStore();
const remoteSessions = new Map<string, RemotePairingSession>();
const wsRooms = new Map<string, Set<WebSocket>>();

function getLanUrls(port: number): string[] {
  const urls: string[] = [`http://localhost:${port}`];
  const nets = os.networkInterfaces();
  for (const iface of Object.values(nets)) {
    if (!iface) continue;
    for (const addr of iface) {
      if (addr.family === 'IPv4' && !addr.internal) {
        urls.push(`http://${addr.address}:${port}`);
      }
    }
  }
  return Array.from(new Set(urls));
}

function broadcastToRoom(pairingCode: string, payload: unknown): void {
  const clients = wsRooms.get(pairingCode);
  if (!clients) return;
  const serialized = JSON.stringify(payload);
  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function generatePairingCode(): string {
  let code = '';
  do {
    code = String(crypto.randomInt(100000, 999999));
  } while (remoteSessions.has(code));
  return code;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Allow cross-origin calls from Capacitor/Android/Electron/Termux LAN clients cleanly
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = vault.verifySessionToken(token);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Unauthorized. Valid Bearer token required.' });
      return;
    }
    (req as express.Request & { userId?: string }).userId = verified.userId;
    next();
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'BioVault Core Server',
      mode: isProduction ? 'production' : 'development',
      port: PORT,
      lanUrls: getLanUrls(PORT),
      wsPath: '/ws',
      usersCount: vault.getUserCount(),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/auth/check-availability', (req, res) => {
    const { username, phone, cnic } = req.body ?? {};
    const result = vault.checkAvailability({ username, phone, cnic });
    res.json({ ok: result.available, errors: result.errors });
  });

  app.post('/api/auth/register', (req, res) => {
    const result = vault.registerUser(req.body ?? {});
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(201).json({ ok: true, user: result.user, token: result.token });
  });

  app.post('/api/auth/lookup', (req, res) => {
    const { identifier } = req.body ?? {};
    if (!identifier || typeof identifier !== 'string') {
      res.status(400).json({ ok: false, error: 'Enter Username, Phone Number, or CNIC.' });
      return;
    }
    const found = vault.lookupAccount(identifier);
    if (!found.ok) {
      res.status(404).json({ ok: false, error: found.error });
      return;
    }
    res.json({ ok: true, account: found.account });
  });

  app.post('/api/auth/verify-biometric', (req, res) => {
    const { identifier, modality, embedding, slot, platform } = req.body ?? {};
    if (!identifier || (modality !== 'face' && modality !== 'finger') || !Array.isArray(embedding)) {
      res.status(400).json({ ok: false, error: 'Identifier, modality (face|finger), and embedding vector are required.' });
      return;
    }
    const result = vault.verifyBiometric({
      identifier,
      modality: modality as BiometricModality,
      embedding,
      slot: slot as FingerSlot | undefined,
      platform: typeof platform === 'string' ? platform : 'web',
    });
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        error: result.error,
        score: result.score,
        threshold: result.threshold,
      });
      return;
    }
    res.json({
      ok: true,
      score: result.score,
      threshold: result.threshold,
      challengeToken: result.challengeToken,
      user: result.user,
    });
  });

  app.post('/api/auth/verify-pin', (req, res) => {
    const { challengeToken, pin, platform, deviceName } = req.body ?? {};
    const result = vault.verifyPinAndLogin({ challengeToken, pin, platform, deviceName });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, token: result.token, user: result.user });
  });

  app.post('/api/auth/reset-pin', (req, res) => {
    const { identifier, cnic, newPin, confirmNewPin, platform } = req.body ?? {};
    const result = vault.resetPinWithCnic({ identifier, cnic, newPin, confirmNewPin, platform });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, message: result.message });
  });

  app.get('/api/user/dashboard', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId?: string }).userId!;
    const dash = vault.getDashboardData(userId);
    if (!dash) {
      res.status(404).json({ ok: false, error: 'User not found.' });
      return;
    }
    res.json({ ok: true, ...dash });
  });

  app.post('/api/user/change-pin', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId?: string }).userId!;
    const { currentPin, cnic, newPin, confirmNewPin, platform } = req.body ?? {};
    const result = vault.changePinAuthenticated({
      userId,
      currentPin,
      cnic,
      newPin,
      confirmNewPin,
      platform,
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, message: 'PIN updated successfully.' });
  });

  // Remote PC-to-Mobile Biometric Pairing
  app.post('/api/remote/create-session', (req, res) => {
    const now = Date.now();
    // Clean expired sessions
    for (const [k, v] of remoteSessions.entries()) {
      if (now > v.expiresAt) remoteSessions.delete(k);
    }

    const pairingCode = generatePairingCode();
    const session: RemotePairingSession = {
      id: crypto.randomUUID(),
      pairingCode,
      deviceLabel: typeof req.body?.deviceLabel === 'string' ? req.body.deviceLabel : 'Windows / Chrome Desktop',
      status: 'waiting',
      createdAt: now,
      expiresAt: now + 5 * 60 * 1000,
    };
    remoteSessions.set(pairingCode, session);
    res.status(201).json({
      ok: true,
      pairingCode: session.pairingCode,
      sessionId: session.id,
      expiresAt: session.expiresAt,
      deviceLabel: session.deviceLabel,
    });
  });

  app.get('/api/remote/session/:code', (req, res) => {
    const code = req.params.code.trim();
    const session = remoteSessions.get(code);
    if (!session) {
      res.status(404).json({ ok: false, error: 'Pairing code not found or expired.' });
      return;
    }
    if (Date.now() > session.expiresAt) {
      session.status = 'expired';
      res.status(410).json({ ok: false, error: 'Pairing session expired.' });
      return;
    }
    res.json({
      ok: true,
      pairingCode: session.pairingCode,
      deviceLabel: session.deviceLabel,
      status: session.status,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/remote/complete', (req, res) => {
    const { pairingCode, identifier, modality, embedding, pin } = req.body ?? {};
    const session = remoteSessions.get(String(pairingCode || '').trim());
    if (!session || Date.now() > session.expiresAt) {
      res.status(404).json({ ok: false, error: 'Remote pairing code not found or expired.' });
      return;
    }
    if (session.status !== 'waiting') {
      res.status(409).json({ ok: false, error: 'Remote pairing session already completed.' });
      return;
    }

    const bio = vault.verifyBiometric({
      identifier,
      modality: modality === 'finger' ? 'finger' : 'face',
      embedding,
      platform: 'android-remote',
    });
    if (!bio.ok) {
      res.status(bio.status).json({ ok: false, error: bio.error });
      return;
    }

    const pinRes = vault.verifyPinAndLogin({
      challengeToken: bio.challengeToken,
      pin,
      platform: 'android',
      deviceName: 'Mobile Remote Verifier',
    });
    if (!pinRes.ok) {
      res.status(pinRes.status).json({ ok: false, error: pinRes.error });
      return;
    }

    const exchangeToken = crypto.randomBytes(24).toString('hex');
    session.status = 'verified';
    session.verifiedUserId = pinRes.user.id;
    session.exchangeToken = exchangeToken;

    vault.recordRemoteApprovalAudit(pinRes.user.id, session.pairingCode);

    broadcastToRoom(session.pairingCode, {
      type: 'remote:verified',
      pairingCode: session.pairingCode,
      exchangeToken,
      username: pinRes.user.username,
    });

    res.json({
      ok: true,
      message: 'Remote biometric verification complete. Desktop unlocked.',
      username: pinRes.user.username,
    });
  });

  app.post('/api/remote/exchange', (req, res) => {
    const { pairingCode, exchangeToken } = req.body ?? {};
    const session = remoteSessions.get(String(pairingCode || '').trim());
    if (
      !session ||
      session.status !== 'verified' ||
      !session.exchangeToken ||
      session.exchangeToken !== exchangeToken ||
      !session.verifiedUserId
    ) {
      res.status(401).json({ ok: false, error: 'Invalid or expired remote exchange token.' });
      return;
    }

    const dash = vault.getDashboardData(session.verifiedUserId);
    if (!dash) {
      res.status(404).json({ ok: false, error: 'Verified account not found.' });
      return;
    }

    const token = vault.issueSessionTokenForUser(session.verifiedUserId);
    remoteSessions.delete(session.pairingCode);

    res.json({ ok: true, token, user: dash.user });
  });

  const server = http.createServer(app);

  // Real WebSocket Server on /ws for Desktop <-> Mobile Remote Pairing
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    let joinedCode: string | null = null;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; pairingCode?: string };
        if (msg.type === 'remote:join' && typeof msg.pairingCode === 'string') {
          const code = msg.pairingCode.trim();
          joinedCode = code;
          if (!wsRooms.has(code)) {
            wsRooms.set(code, new Set());
          }
          wsRooms.get(code)!.add(ws);
          const session = remoteSessions.get(code);
          ws.send(
            JSON.stringify({
              type: 'remote:joined',
              pairingCode: code,
              status: session?.status ?? 'unknown',
            })
          );
          if (session?.status === 'verified' && session.exchangeToken) {
            ws.send(
              JSON.stringify({
                type: 'remote:verified',
                pairingCode: code,
                exchangeToken: session.exchangeToken,
              })
            );
          }
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', () => {
      if (joinedCode && wsRooms.has(joinedCode)) {
        wsRooms.get(joinedCode)!.delete(ws);
        if (wsRooms.get(joinedCode)!.size === 0) {
          wsRooms.delete(joinedCode);
        }
      }
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = process.env.BIOVAULT_DIST_DIR
      ? path.resolve(process.env.BIOVAULT_DIST_DIR)
      : path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BioVault Core Server listening on http://0.0.0.0:${PORT}`);
    for (const url of getLanUrls(PORT)) {
      console.log(`  Active Link: ${url}`);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start BioVault server:', err);
  process.exit(1);
});
