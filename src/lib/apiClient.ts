import type { BiometricModality, FingerSlot, FingerTemplates, SafeUser, AuditLogEntry } from '../server/vaultStore.ts';

const SERVER_URL_PREF_KEY = 'biovault_server_url_pref';

export function getSavedServerBaseUrl(): string {
  try {
    const val = localStorage.getItem(SERVER_URL_PREF_KEY);
    return val ? val.replace(/\/+$/, '') : '';
  } catch {
    return '';
  }
}

export function saveServerBaseUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, '');
  try {
    if (!cleaned) {
      localStorage.removeItem(SERVER_URL_PREF_KEY);
    } else {
      localStorage.setItem(SERVER_URL_PREF_KEY, cleaned);
    }
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

function getDefaultDesktopBase(): string {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return 'http://localhost:3000';
  }
  return '';
}

export function buildApiUrl(path: string, overrideBase?: string): string {
  const raw = overrideBase !== undefined ? overrideBase.trim().replace(/\/+$/, '') : getSavedServerBaseUrl();
  const base = raw || getDefaultDesktopBase();
  if (!base) return path;
  return `${base}${path}`;
}

export function buildWsUrl(overrideBase?: string): string {
  const raw = overrideBase !== undefined ? overrideBase.trim().replace(/\/+$/, '') : getSavedServerBaseUrl();
  const base = raw || getDefaultDesktopBase();
  if (!base) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }
  const url = new URL(base);
  const wsProto = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${url.host}/ws`;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
  overrideBase?: string
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(buildApiUrl(path, overrideBase), {
    ...options,
    headers,
  });
  const data = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  mode: string;
  port: number;
  lanUrls: string[];
  wsPath: string;
  usersCount: number;
  timestamp: string;
}

export const apiClient = {
  health: (overrideBase?: string) => requestJson<HealthResponse>('/api/health', {}, null, overrideBase),

  checkAvailability: (payload: { username?: string; phone?: string; cnic?: string }) =>
    requestJson<{ ok: boolean; errors: Record<string, string> }>('/api/auth/check-availability', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    username: string;
    phone: string;
    cnic: string;
    email?: string;
    password?: string;
    pin: string;
    confirmPin: string;
    faceEmbedding: number[];
    fingerTemplates: FingerTemplates;
    livenessScore: number;
    platform: 'web' | 'android' | 'windows';
    deviceName: string;
  }) =>
    requestJson<{ ok: boolean; user: SafeUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  lookupAccount: (identifier: string) =>
    requestJson<{ ok: boolean; account: SafeUser }>('/api/auth/lookup', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    }),

  verifyBiometric: (payload: {
    identifier: string;
    modality: BiometricModality;
    embedding: number[];
    slot?: FingerSlot;
    platform?: string;
  }) =>
    requestJson<{
      ok: boolean;
      score: number;
      threshold: number;
      challengeToken: string;
      user: SafeUser;
    }>('/api/auth/verify-biometric', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyPin: (payload: {
    challengeToken: string;
    pin: string;
    platform?: 'web' | 'android' | 'windows';
    deviceName?: string;
  }) =>
    requestJson<{ ok: boolean; token: string; user: SafeUser }>('/api/auth/verify-pin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resetPinWithCnic: (payload: {
    identifier: string;
    cnic: string;
    newPin: string;
    confirmNewPin: string;
    platform?: string;
  }) =>
    requestJson<{ ok: boolean; message: string }>('/api/auth/reset-pin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDashboard: (token: string) =>
    requestJson<{ ok: boolean; user: SafeUser; auditLogs: AuditLogEntry[] }>('/api/user/dashboard', {}, token),

  changePinAuthenticated: (
    token: string,
    payload: { currentPin: string; cnic: string; newPin: string; confirmNewPin: string }
  ) =>
    requestJson<{ ok: boolean; message: string }>(
      '/api/user/change-pin',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  createRemoteSession: (deviceLabel: string) =>
    requestJson<{
      ok: boolean;
      pairingCode: string;
      sessionId: string;
      expiresAt: number;
      deviceLabel: string;
    }>('/api/remote/create-session', {
      method: 'POST',
      body: JSON.stringify({ deviceLabel }),
    }),

  getRemoteSession: (code: string) =>
    requestJson<{
      ok: boolean;
      pairingCode: string;
      deviceLabel: string;
      status: string;
      expiresAt: number;
    }>(`/api/remote/session/${encodeURIComponent(code)}`),

  completeRemoteVerification: (payload: {
    pairingCode: string;
    identifier: string;
    modality: BiometricModality;
    embedding: number[];
    pin: string;
  }) =>
    requestJson<{ ok: boolean; message: string; username: string }>('/api/remote/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  exchangeRemoteToken: (payload: { pairingCode: string; exchangeToken: string }) =>
    requestJson<{ ok: boolean; token: string; user: SafeUser }>('/api/remote/exchange', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
