import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  maskCnic,
  matchBiometricVectors,
  normalizeCnic,
  normalizePhone,
  normalizeVector,
  validatePin,
  validateUsername,
} from '../lib/biometricMath.ts';

export type BiometricModality = 'face' | 'finger';
export type FingerSlot = 'rightFour' | 'leftFour' | 'rightThumb' | 'leftThumb' | 'fullHand';

export interface FingerTemplates {
  rightFour?: number[];
  leftFour?: number[];
  rightThumb?: number[];
  leftThumb?: number[];
  fullHand?: number[];
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  event: string;
  detail: string;
  platform: string;
  status: 'success' | 'warning' | 'blocked';
  timestamp: string;
}

export interface LinkedDevice {
  id: string;
  name: string;
  platform: 'web' | 'android' | 'windows';
  lastActiveAt: string;
}

export interface StoredUser {
  id: string;
  username: string;
  phone: string;
  email?: string;
  maskedCnic: string;
  cnicHash: string;
  pinHash: string;
  pinSalt: string;
  passwordHash?: string;
  passwordSalt?: string;
  faceEmbedding: number[];
  fingerTemplates: FingerTemplates;
  livenessScore: number;
  linkedDevices: LinkedDevice[];
  createdAt: string;
  updatedAt: string;
}

export interface SafeUser {
  id: string;
  username: string;
  phone: string;
  email?: string;
  maskedCnic: string;
  livenessScore: number;
  enrolledSlots: {
    face: boolean;
    rightFour: boolean;
    leftFour: boolean;
    rightThumb: boolean;
    leftThumb: boolean;
    fullHand: boolean;
  };
  linkedDevices: LinkedDevice[];
  createdAt: string;
  updatedAt: string;
}

interface VaultData {
  users: StoredUser[];
  auditLogs: AuditLogEntry[];
}

export interface RegisterInput {
  username: string;
  phone: string;
  cnic: string;
  email?: string;
  password?: string;
  pin: string;
  confirmPin: string;
  faceEmbedding: number[];
  fingerTemplates: FingerTemplates;
  livenessScore?: number;
  platform?: 'web' | 'android' | 'windows';
  deviceName?: string;
}

export class VaultStore {
  private filePath: string;
  private sessionSecret: string;
  private cnicSecret: string;
  private usedChallengeNonces = new Set<string>();

  constructor(filePath?: string) {
    this.filePath =
      filePath ??
      process.env.VAULT_FILE_PATH ??
      path.resolve(process.cwd(), 'data', 'biometric-vault.json');

    this.sessionSecret = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
    this.cnicSecret =
      process.env.CNIC_HMAC_SECRET?.trim() ||
      process.env.SESSION_SECRET?.trim() ||
      'biovault-local-cnic-hmac-key';

    this.ensureInitialized();
  }

  private ensureInitialized(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.filePath)) {
      const initial: VaultData = { users: [], auditLogs: [] };
      fs.writeFileSync(this.filePath, JSON.stringify(initial, null, 2), 'utf8');
    }
  }

  private readVault(): VaultData {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<VaultData>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      };
    } catch {
      return { users: [], auditLogs: [] };
    }
  }

  private writeVault(data: VaultData): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  private hashSecret(value: string, salt?: string): { hash: string; salt: string } {
    const usedSalt = salt ?? crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(value, usedSalt, 64).toString('hex');
    return { hash: derived, salt: usedSalt };
  }

  private verifySecret(value: string, hash: string, salt: string): boolean {
    const derived = crypto.scryptSync(value, salt, 64);
    const stored = Buffer.from(hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  }

  private hashCnic(normalizedCnic: string): string {
    return crypto.createHmac('sha256', this.cnicSecret).update(normalizedCnic).digest('hex');
  }

  private toSafeUser(user: StoredUser): SafeUser {
    return {
      id: user.id,
      username: user.username,
      phone: user.phone,
      email: user.email,
      maskedCnic: user.maskedCnic,
      livenessScore: user.livenessScore,
      enrolledSlots: {
        face: user.faceEmbedding.length > 0,
        rightFour: Boolean(user.fingerTemplates.rightFour?.length),
        leftFour: Boolean(user.fingerTemplates.leftFour?.length),
        rightThumb: Boolean(user.fingerTemplates.rightThumb?.length),
        leftThumb: Boolean(user.fingerTemplates.leftThumb?.length),
        fullHand: Boolean(user.fingerTemplates.fullHand?.length),
      },
      linkedDevices: user.linkedDevices,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private appendAudit(
    data: VaultData,
    userId: string,
    event: string,
    detail: string,
    platform: string,
    status: 'success' | 'warning' | 'blocked'
  ): void {
    data.auditLogs.unshift({
      id: crypto.randomUUID(),
      userId,
      event,
      detail,
      platform,
      status,
      timestamp: new Date().toISOString(),
    });
    if (data.auditLogs.length > 500) {
      data.auditLogs = data.auditLogs.slice(0, 500);
    }
  }

  public getUserCount(): number {
    return this.readVault().users.length;
  }

  public checkAvailability(input: {
    username?: string;
    phone?: string;
    cnic?: string;
  }): { available: boolean; errors: Record<string, string> } {
    const data = this.readVault();
    const errors: Record<string, string> = {};

    if (input.username) {
      const uname = input.username.trim().toLowerCase();
      if (!validateUsername(uname)) {
        errors.username = 'Username must be 3-32 characters (letters, numbers, _, ., -).';
      } else if (data.users.some((u) => u.username.toLowerCase() === uname)) {
        errors.username = 'Username is already registered.';
      }
    }

    if (input.phone) {
      const normalizedPhone = normalizePhone(input.phone);
      if (!normalizedPhone) {
        errors.phone = 'Enter a valid mobile number (e.g. 03001234567).';
      } else if (data.users.some((u) => u.phone === normalizedPhone)) {
        errors.phone = 'Phone number is already registered.';
      }
    }

    if (input.cnic) {
      const normCnic = normalizeCnic(input.cnic);
      if (!normCnic) {
        errors.cnic = 'CNIC must be 13 digits (XXXXX-XXXXXXX-X).';
      } else {
        const cHash = this.hashCnic(normCnic);
        if (data.users.some((u) => u.cnicHash === cHash)) {
          errors.cnic = 'This CNIC is already linked to an account.';
        }
      }
    }

    return {
      available: Object.keys(errors).length === 0,
      errors,
    };
  }

  public registerUser(input: RegisterInput): { ok: true; user: SafeUser; token: string } | { ok: false; error: string; status: number } {
    const username = input.username?.trim();
    if (!username || !validateUsername(username)) {
      return { ok: false, error: 'Invalid username (3-32 alphanumeric characters).', status: 400 };
    }

    const phone = normalizePhone(input.phone || '');
    if (!phone) {
      return { ok: false, error: 'Invalid phone number format.', status: 400 };
    }

    const normCnic = normalizeCnic(input.cnic || '');
    if (!normCnic) {
      return { ok: false, error: 'Invalid 13-digit CNIC number.', status: 400 };
    }

    if (!validatePin(input.pin) || input.pin !== input.confirmPin) {
      return { ok: false, error: '6-digit PIN and confirmation PIN must match.', status: 400 };
    }

    if (!Array.isArray(input.faceEmbedding) || input.faceEmbedding.length < 16) {
      return { ok: false, error: 'Complete face verification embedding is required.', status: 400 };
    }

    const hasMobileFingers =
      Boolean(input.fingerTemplates?.rightFour?.length) &&
      Boolean(input.fingerTemplates?.leftFour?.length) &&
      Boolean(input.fingerTemplates?.rightThumb?.length) &&
      Boolean(input.fingerTemplates?.leftThumb?.length);
    const hasDesktopHand = Boolean(input.fingerTemplates?.fullHand?.length);

    if (!hasMobileFingers && !hasDesktopHand) {
      return {
        ok: false,
        error: 'Finger/hand biometric enrollment is incomplete.',
        status: 400,
      };
    }

    const data = this.readVault();
    const cnicHash = this.hashCnic(normCnic);

    if (data.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      return { ok: false, error: 'Username already exists.', status: 409 };
    }
    if (data.users.some((u) => u.phone === phone)) {
      return { ok: false, error: 'Phone number already exists.', status: 409 };
    }
    if (data.users.some((u) => u.cnicHash === cnicHash)) {
      return { ok: false, error: 'CNIC is already registered.', status: 409 };
    }

    const normalizedFace = normalizeVector(input.faceEmbedding);
    // Strict duplicate-identity face check
    for (const existing of data.users) {
      const sim = matchBiometricVectors(existing.faceEmbedding, normalizedFace, 'face');
      if (sim.score >= 0.93) {
        return {
          ok: false,
          error: 'This biometric face profile is already enrolled on an existing account.',
          status: 409,
        };
      }
    }

    const pinCred = this.hashSecret(input.pin);
    const passCred = input.password && input.password.trim().length > 0
      ? this.hashSecret(input.password.trim())
      : undefined;

    const normalizedFingers: FingerTemplates = {
      rightFour: input.fingerTemplates.rightFour ? normalizeVector(input.fingerTemplates.rightFour) : undefined,
      leftFour: input.fingerTemplates.leftFour ? normalizeVector(input.fingerTemplates.leftFour) : undefined,
      rightThumb: input.fingerTemplates.rightThumb ? normalizeVector(input.fingerTemplates.rightThumb) : undefined,
      leftThumb: input.fingerTemplates.leftThumb ? normalizeVector(input.fingerTemplates.leftThumb) : undefined,
      fullHand: input.fingerTemplates.fullHand ? normalizeVector(input.fingerTemplates.fullHand) : undefined,
    };

    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    const platform = input.platform ?? 'web';
    const user: StoredUser = {
      id: userId,
      username,
      phone,
      email: input.email?.trim() || undefined,
      maskedCnic: maskCnic(normCnic),
      cnicHash,
      pinHash: pinCred.hash,
      pinSalt: pinCred.salt,
      passwordHash: passCred?.hash,
      passwordSalt: passCred?.salt,
      faceEmbedding: normalizedFace,
      fingerTemplates: normalizedFingers,
      livenessScore: Number((input.livenessScore ?? 0.97).toFixed(2)),
      linkedDevices: [
        {
          id: crypto.randomUUID(),
          name: input.deviceName || `${platform.toUpperCase()} Primary Terminal`,
          platform,
          lastActiveAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    data.users.push(user);
    this.appendAudit(
      data,
      userId,
      'ACCOUNT_ENROLLED',
      'Created account with Face liveness and calibrated Finger biometrics.',
      platform,
      'success'
    );
    this.writeVault(data);

    const token = this.issueSessionToken(userId);
    return { ok: true, user: this.toSafeUser(user), token };
  }

  private findUserByIdentifier(data: VaultData, identifier: string): StoredUser | undefined {
    const trimmed = identifier.trim();
    if (!trimmed) return undefined;

    const byUsername = data.users.find((u) => u.username.toLowerCase() === trimmed.toLowerCase());
    if (byUsername) return byUsername;

    const normPhone = normalizePhone(trimmed);
    if (normPhone) {
      const byPhone = data.users.find((u) => u.phone === normPhone);
      if (byPhone) return byPhone;
    }

    const normCnic = normalizeCnic(trimmed);
    if (normCnic) {
      const cHash = this.hashCnic(normCnic);
      return data.users.find((u) => u.cnicHash === cHash);
    }

    return undefined;
  }

  public lookupAccount(identifier: string): { ok: true; account: SafeUser } | { ok: false; error: string } {
    const data = this.readVault();
    const user = this.findUserByIdentifier(data, identifier);
    if (!user) {
      return { ok: false, error: 'No account found matching this Username, Phone, or CNIC.' };
    }
    return { ok: true, account: this.toSafeUser(user) };
  }

  public verifyBiometric(params: {
    identifier: string;
    modality: BiometricModality;
    embedding: number[];
    slot?: FingerSlot;
    platform?: string;
  }):
    | { ok: true; score: number; threshold: number; challengeToken: string; user: SafeUser }
    | { ok: false; error: string; score?: number; threshold?: number; status: number } {
    const data = this.readVault();
    const user = this.findUserByIdentifier(data, params.identifier);
    if (!user) {
      return { ok: false, error: 'Account not found.', status: 404 };
    }

    const candidate = normalizeVector(params.embedding || []);
    const platform = params.platform || 'web';

    if (params.modality === 'face') {
      const match = matchBiometricVectors(user.faceEmbedding, candidate, 'face');
      if (!match.matched) {
        this.appendAudit(
          data,
          user.id,
          'FACE_VERIFY_REJECTED',
          `Face verification mismatch (score ${match.score} < ${match.threshold}).`,
          platform,
          'blocked'
        );
        this.writeVault(data);
        return {
          ok: false,
          error: 'Face verification failed. Biometric profile does not match this account.',
          score: match.score,
          threshold: match.threshold,
          status: 401,
        };
      }

      this.appendAudit(
        data,
        user.id,
        'FACE_VERIFY_PASSED',
        `Face matched with score ${match.score}. Awaiting 6-digit PIN.`,
        platform,
        'success'
      );
      this.writeVault(data);

      return {
        ok: true,
        score: match.score,
        threshold: match.threshold,
        challengeToken: this.issueChallengeToken(user.id, 'face'),
        user: this.toSafeUser(user),
      };
    }

    // Finger / Hand matching
    const slotsToCheck: Array<[FingerSlot, number[] | undefined]> = params.slot
      ? [[params.slot, user.fingerTemplates[params.slot]]]
      : [
          ['rightFour', user.fingerTemplates.rightFour],
          ['leftFour', user.fingerTemplates.leftFour],
          ['rightThumb', user.fingerTemplates.rightThumb],
          ['leftThumb', user.fingerTemplates.leftThumb],
          ['fullHand', user.fingerTemplates.fullHand],
        ];

    let bestScore = 0;
    let bestThreshold = 0.84;
    let matched = false;

    for (const [, template] of slotsToCheck) {
      if (!template || template.length === 0) continue;
      const res = matchBiometricVectors(template, candidate, 'finger');
      bestThreshold = res.threshold;
      if (res.score > bestScore) {
        bestScore = res.score;
      }
      if (res.matched) {
        matched = true;
      }
    }

    if (!matched) {
      this.appendAudit(
        data,
        user.id,
        'FINGER_VERIFY_REJECTED',
        `Finger/Hand biometric mismatch (best score ${bestScore} < ${bestThreshold}).`,
        platform,
        'blocked'
      );
      this.writeVault(data);
      return {
        ok: false,
        error: 'Finger verification failed. Captured print does not match enrolled records.',
        score: bestScore,
        threshold: bestThreshold,
        status: 401,
      };
    }

    this.appendAudit(
      data,
      user.id,
      'FINGER_VERIFY_PASSED',
      `Finger/Hand matched with score ${bestScore}. Awaiting 6-digit PIN.`,
      platform,
      'success'
    );
    this.writeVault(data);

    return {
      ok: true,
      score: bestScore,
      threshold: bestThreshold,
      challengeToken: this.issueChallengeToken(user.id, 'finger'),
      user: this.toSafeUser(user),
    };
  }

  public verifyPinAndLogin(params: {
    challengeToken: string;
    pin: string;
    platform?: 'web' | 'android' | 'windows';
    deviceName?: string;
  }): { ok: true; token: string; user: SafeUser } | { ok: false; error: string; status: number } {
    if (!validatePin(params.pin)) {
      return { ok: false, error: 'PIN must be exactly 6 digits.', status: 400 };
    }

    const challenge = this.verifyChallengeToken(params.challengeToken);
    if (!challenge) {
      return { ok: false, error: 'Biometric verification session expired or invalid. Please re-verify.', status: 401 };
    }

    const data = this.readVault();
    const user = data.users.find((u) => u.id === challenge.userId);
    if (!user) {
      return { ok: false, error: 'Account not found.', status: 404 };
    }

    const validPin = this.verifySecret(params.pin, user.pinHash, user.pinSalt);
    const platform = params.platform ?? 'web';

    if (!validPin) {
      this.appendAudit(
        data,
        user.id,
        'PIN_VERIFY_FAILED',
        `Incorrect 6-digit PIN entered after ${challenge.modality} check.`,
        platform,
        'warning'
      );
      this.writeVault(data);
      return { ok: false, error: 'Incorrect 6-digit PIN.', status: 401 };
    }

    this.usedChallengeNonces.add(challenge.nonce);

    const now = new Date().toISOString();
    const deviceLabel = params.deviceName || `${platform.toUpperCase()} Session`;
    const existingDevice = user.linkedDevices.find(
      (d) => d.platform === platform && d.name === deviceLabel
    );
    if (existingDevice) {
      existingDevice.lastActiveAt = now;
    } else {
      user.linkedDevices.unshift({
        id: crypto.randomUUID(),
        name: deviceLabel,
        platform,
        lastActiveAt: now,
      });
      user.linkedDevices = user.linkedDevices.slice(0, 8);
    }
    user.updatedAt = now;

    this.appendAudit(
      data,
      user.id,
      'LOGIN_SUCCESS',
      `Authenticated via ${challenge.modality} + 6-digit PIN.`,
      platform,
      'success'
    );
    this.writeVault(data);

    return {
      ok: true,
      token: this.issueSessionToken(user.id),
      user: this.toSafeUser(user),
    };
  }

  public resetPinWithCnic(params: {
    identifier: string;
    cnic: string;
    newPin: string;
    confirmNewPin: string;
    platform?: string;
  }): { ok: true; message: string } | { ok: false; error: string; status: number } {
    const normCnic = normalizeCnic(params.cnic || '');
    if (!normCnic) {
      return { ok: false, error: 'Enter a valid 13-digit CNIC number.', status: 400 };
    }
    if (!validatePin(params.newPin) || params.newPin !== params.confirmNewPin) {
      return { ok: false, error: 'New 6-digit PIN and confirmation must match.', status: 400 };
    }

    const data = this.readVault();
    const user = this.findUserByIdentifier(data, params.identifier);
    if (!user) {
      return { ok: false, error: 'Account not found.', status: 404 };
    }

    const providedCnicHash = this.hashCnic(normCnic);
    const platform = params.platform || 'web';

    if (providedCnicHash !== user.cnicHash) {
      this.appendAudit(
        data,
        user.id,
        'PIN_RESET_CNIC_MISMATCH',
        'Blocked PIN reset attempt because entered CNIC did not match account owner.',
        platform,
        'blocked'
      );
      this.writeVault(data);
      return {
        ok: false,
        error: 'Security block: CNIC number does not match this account. PIN reset denied.',
        status: 403,
      };
    }

    const nextPin = this.hashSecret(params.newPin);
    user.pinHash = nextPin.hash;
    user.pinSalt = nextPin.salt;
    user.updatedAt = new Date().toISOString();

    this.appendAudit(
      data,
      user.id,
      'PIN_RESET_SUCCESS',
      '6-digit PIN updated after verified CNIC ownership check.',
      platform,
      'success'
    );
    this.writeVault(data);

    return { ok: true, message: '6-digit PIN updated successfully.' };
  }

  public changePinAuthenticated(params: {
    userId: string;
    currentPin: string;
    cnic: string;
    newPin: string;
    confirmNewPin: string;
    platform?: string;
  }): { ok: true } | { ok: false; error: string; status: number } {
    const normCnic = normalizeCnic(params.cnic || '');
    if (!normCnic) {
      return { ok: false, error: 'Valid 13-digit CNIC required.', status: 400 };
    }
    if (!validatePin(params.newPin) || params.newPin !== params.confirmNewPin) {
      return { ok: false, error: 'New 6-digit PIN and confirmation must match.', status: 400 };
    }

    const data = this.readVault();
    const user = data.users.find((u) => u.id === params.userId);
    if (!user) {
      return { ok: false, error: 'User not found.', status: 404 };
    }

    if (!this.verifySecret(params.currentPin, user.pinHash, user.pinSalt)) {
      return { ok: false, error: 'Current 6-digit PIN is incorrect.', status: 401 };
    }

    if (this.hashCnic(normCnic) !== user.cnicHash) {
      this.appendAudit(
        data,
        user.id,
        'CHANGE_PIN_CNIC_MISMATCH',
        'Blocked authenticated PIN change due to CNIC mismatch.',
        params.platform || 'web',
        'blocked'
      );
      this.writeVault(data);
      return { ok: false, error: 'CNIC does not match registered owner.', status: 403 };
    }

    const updated = this.hashSecret(params.newPin);
    user.pinHash = updated.hash;
    user.pinSalt = updated.salt;
    user.updatedAt = new Date().toISOString();

    this.appendAudit(
      data,
      user.id,
      'PIN_CHANGED',
      'User changed 6-digit PIN from Dashboard.',
      params.platform || 'web',
      'success'
    );
    this.writeVault(data);
    return { ok: true };
  }

  public getDashboardData(userId: string): { user: SafeUser; auditLogs: AuditLogEntry[] } | null {
    const data = this.readVault();
    const user = data.users.find((u) => u.id === userId);
    if (!user) return null;
    const logs = data.auditLogs.filter((l) => l.userId === userId).slice(0, 30);
    return {
      user: this.toSafeUser(user),
      auditLogs: logs,
    };
  }

  public recordRemoteApprovalAudit(userId: string, pairingCode: string): void {
    const data = this.readVault();
    this.appendAudit(
      data,
      userId,
      'REMOTE_PC_APPROVED',
      `Mobile device approved desktop login session (${pairingCode}).`,
      'android-remote',
      'success'
    );
    this.writeVault(data);
  }

  public issueSessionTokenForUser(userId: string): string {
    return this.issueSessionToken(userId);
  }

  public verifySessionToken(token: string): { userId: string } | null {
    return this.verifySignedPayload<{ userId: string; exp: number; kind: string }>(token, 'session');
  }

  private issueChallengeToken(userId: string, modality: BiometricModality): string {
    const payload = {
      kind: 'challenge',
      userId,
      modality,
      nonce: crypto.randomUUID(),
      exp: Date.now() + 5 * 60 * 1000,
    };
    return this.signPayload(payload);
  }

  private verifyChallengeToken(
    token: string
  ): { userId: string; modality: BiometricModality; nonce: string } | null {
    const decoded = this.verifySignedPayload<{
      kind: string;
      userId: string;
      modality: BiometricModality;
      nonce: string;
      exp: number;
    }>(token, 'challenge');
    if (!decoded || this.usedChallengeNonces.has(decoded.nonce)) {
      return null;
    }
    return { userId: decoded.userId, modality: decoded.modality, nonce: decoded.nonce };
  }

  private issueSessionToken(userId: string): string {
    return this.signPayload({
      kind: 'session',
      userId,
      jti: crypto.randomUUID(),
      exp: Date.now() + 24 * 60 * 60 * 1000,
    });
  }

  private signPayload(payload: object): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.sessionSecret)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  private verifySignedPayload<T extends { exp: number; kind: string }>(
    token: string,
    expectedKind: string
  ): T | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.sessionSecret)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
      if (parsed.kind !== expectedKind || Date.now() > parsed.exp) return null;
      return parsed;
    } catch {
      return null;
    }
  }
}
