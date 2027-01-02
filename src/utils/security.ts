// Security utilities: strong password validation, Web Crypto PBKDF2 hashing,
// constant-time comparison, and brute-force login cooldown tracking.

const COMMON_PASSWORDS = new Set([
  '123456',
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password123',
  'qwerty123',
  'abc12345',
  'admin123',
  '11111111',
  '00000000',
  'iloveyou',
  'letmein1',
  'welcome1',
  'Pass1234',
]);

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export interface PasswordStrengthResult {
  valid: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  reason?: 'length' | 'complexity' | 'symbol' | 'common';
  checks: {
    minLength: boolean;
    hasLower: boolean;
    hasUpper: boolean;
    hasDigit: boolean;
    hasSymbol: boolean;
    notCommon: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const minLength = password.length >= 8;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const trimmed = password.trim();
  const stripped = trimmed.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
  const notCommon =
    !COMMON_PASSWORDS.has(trimmed) &&
    !COMMON_PASSWORDS.has(trimmed.toLowerCase()) &&
    (!stripped || (!COMMON_PASSWORDS.has(stripped) && !COMMON_PASSWORDS.has(stripped.toLowerCase())));

  let scoreCount = 0;
  if (minLength) scoreCount += 1;
  if (hasLower && hasUpper) scoreCount += 1;
  if (hasDigit) scoreCount += 1;
  if (hasSymbol) scoreCount += 1;
  if (!notCommon) scoreCount = Math.min(scoreCount, 1);

  const score = Math.min(4, Math.max(0, scoreCount)) as 0 | 1 | 2 | 3 | 4;
  const valid = minLength && hasLower && hasUpper && hasDigit && hasSymbol && notCommon;

  let reason: PasswordStrengthResult['reason'];
  if (!minLength) reason = 'length';
  else if (!notCommon) reason = 'common';
  else if (!hasLower || !hasUpper || !hasDigit) reason = 'complexity';
  else if (!hasSymbol) reason = 'symbol';

  return {
    valid,
    score,
    reason,
    checks: { minLength, hasLower, hasUpper, hasDigit, hasSymbol, notCommon },
  };
}

function getWebCrypto(): Crypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  return cryptoObj;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) return new Uint8Array();
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    const parsed = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(parsed)) return new Uint8Array();
    out[i] = parsed;
  }
  return out;
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const PBKDF2_ITERATIONS = 120_000;

export async function hashPassword(password: string, existingSaltHex?: string): Promise<string> {
  const cryptoObj = getWebCrypto();
  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : cryptoObj.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);
  const enc = new TextEncoder();

  const keyMaterial = await cryptoObj.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await cryptoObj.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  const hashHex = bytesToHex(new Uint8Array(derivedBits));
  return `pbkdf2_v1$${saltHex}$${hashHex}`;
}

export async function verifyPasswordHash(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash.startsWith('pbkdf2_v1$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex) return false;
  const computed = await hashPassword(password, saltHex);
  const computedHex = computed.split('$')[2] || '';
  return timingSafeEqualString(computedHex, expectedHex);
}

// Brute-force login attempt limiter (exponential cooldown after 5 failed attempts)
export interface FailedLoginRecord {
  failures: number;
  lockUntilMs: number;
}

export type FailedLoginMap = Record<string, FailedLoginRecord>;

export const MAX_FREE_LOGIN_ATTEMPTS = 5;
const BASE_LOCK_MS = 30_000; // 30s -> 60s -> 120s -> 240s -> max 480s

export function getLoginLockRemainingMs(map: FailedLoginMap, email: string, nowMs: number = Date.now()): number {
  const key = normalizeEmail(email);
  const rec = map[key];
  if (!rec || rec.lockUntilMs <= nowMs) return 0;
  return rec.lockUntilMs - nowMs;
}

export function recordFailedLogin(
  map: FailedLoginMap,
  email: string,
  nowMs: number = Date.now()
): { nextMap: FailedLoginMap; lockMs: number; failures: number } {
  const key = normalizeEmail(email);
  const prev = map[key];
  const failures = (prev?.failures || 0) + 1;
  let lockMs = 0;
  if (failures >= MAX_FREE_LOGIN_ATTEMPTS) {
    const exponent = Math.min(4, failures - MAX_FREE_LOGIN_ATTEMPTS);
    lockMs = BASE_LOCK_MS * Math.pow(2, exponent);
  }
  const nextMap: FailedLoginMap = {
    ...map,
    [key]: {
      failures,
      lockUntilMs: lockMs > 0 ? nowMs + lockMs : 0,
    },
  };
  return { nextMap, lockMs, failures };
}

export function clearFailedLogins(map: FailedLoginMap, email: string): FailedLoginMap {
  const key = normalizeEmail(email);
  if (!(key in map)) return map;
  const next = { ...map };
  delete next[key];
  return next;
}

export function detectBrowserDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Trình duyệt Web';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad/i.test(ua)) return 'iOS Safari / Mobile';
  if (/Android/i.test(ua)) return 'Android Chrome / Mobile';
  if (/Mac OS X/i.test(ua)) return 'macOS Web';
  if (/Windows/i.test(ua)) return 'Windows Web';
  return 'Trình duyệt Web';
}

/**
 * Returns the exact app URL (origin + pathname) without query/hash.
 * Preserves GitCode Pages / subpath deployments so password-reset links never 404.
 */
export function getAuthRedirectUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

export interface RecoveryUrlParams {
  isRecovery: boolean;
  code: string | null;
  tokenHash: string | null;
  type: string | null;
  errorDescription: string | null;
}

/**
 * Parses Supabase password recovery URL formats:
 * - Implicit hash: #access_token=...&type=recovery
 * - PKCE query:    ?code=... (optionally with ?type=recovery)
 * - Token hash:    ?token_hash=...&type=recovery
 */
export function parseRecoveryUrlParams(href: string): RecoveryUrlParams {
  try {
    const url = new URL(href);
    const searchParams = url.searchParams;
    const rawHash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
    const hashParams = new URLSearchParams(rawHash);

    const type = searchParams.get('type') || hashParams.get('type') || null;
    const code = searchParams.get('code') || null;
    const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash') || null;
    const errorDescription =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error') ||
      null;

    const isRecovery = type === 'recovery' || Boolean(tokenHash && type === 'recovery');
    return {
      isRecovery,
      code,
      tokenHash,
      type,
      errorDescription: errorDescription ? decodeURIComponent(errorDescription.replace(/\+/g, ' ')) : null,
    };
  } catch {
    return {
      isRecovery: false,
      code: null,
      tokenHash: null,
      type: null,
      errorDescription: null,
    };
  }
}

// One-time backup recovery codes (8 readable chars, excluding ambiguous 0/O/1/I/L)
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function generateRecoveryCodes(count = 8): string[] {
  const cryptoObj = getWebCrypto();
  const safeCount = Math.max(1, Math.min(16, Math.floor(count)));
  const codes = new Set<string>();

  while (codes.size < safeCount) {
    const bytes = cryptoObj.getRandomValues(new Uint8Array(8));
    let raw = '';
    for (let i = 0; i < 8; i += 1) {
      raw += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
    }
    codes.add(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }

  return Array.from(codes);
}

export async function hashRecoveryCode(code: string): Promise<string> {
  const normalized = normalizeRecoveryCode(code);
  return hashPassword(`rc:${normalized}`);
}

export async function hashRecoveryCodes(codes: string[]): Promise<string[]> {
  return Promise.all(codes.map((c) => hashRecoveryCode(c)));
}

export async function verifyAndConsumeRecoveryCode(
  inputCode: string,
  storedHashes: string[]
): Promise<{ matched: boolean; remainingHashes: string[] }> {
  const normalized = normalizeRecoveryCode(inputCode);
  if (normalized.length < 6 || storedHashes.length === 0) {
    return { matched: false, remainingHashes: storedHashes };
  }

  for (let i = 0; i < storedHashes.length; i += 1) {
    const ok = await verifyPasswordHash(`rc:${normalized}`, storedHashes[i]);
    if (ok) {
      const remainingHashes = storedHashes.filter((_, idx) => idx !== i);
      return { matched: true, remainingHashes };
    }
  }

  return { matched: false, remainingHashes: storedHashes };
}

// Platform biometric (Face ID / Touch ID / Windows Hello) helpers using WebAuthn
const BIOMETRIC_STORAGE_PREFIX = 'qltc_bio_cred_v1:';

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(base64url: string): Uint8Array {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((base64url.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function isBiometricSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return Boolean(
    window.isSecureContext &&
      'PublicKeyCredential' in window &&
      navigator.credentials &&
      typeof navigator.credentials.create === 'function' &&
      typeof navigator.credentials.get === 'function'
  );
}

export function getBiometricCredentialId(email: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(`${BIOMETRIC_STORAGE_PREFIX}${normalizeEmail(email)}`);
  } catch {
    return null;
  }
}

export function clearBiometricCredential(email: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(`${BIOMETRIC_STORAGE_PREFIX}${normalizeEmail(email)}`);
  } catch {
    // ignore storage errors
  }
}

export interface BiometricActionResult {
  status: 'ok' | 'cancelled' | 'unsupported' | 'not_registered' | 'error';
  message?: string;
}

export async function registerBiometricCredential(
  userId: string,
  email: string,
  displayName: string
): Promise<BiometricActionResult> {
  if (!isBiometricSupported()) {
    return { status: 'unsupported', message: 'Trình duyệt hoặc khung nhúng hiện tại chưa hỗ trợ Face ID / WebAuthn.' };
  }
  try {
    const challenge = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const userBytes = new TextEncoder().encode(userId || normalizeEmail(email));
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'Quản lý tài chính',
        },
        user: {
          id: userBytes.slice(0, 64),
          name: normalizeEmail(email),
          displayName: displayName || email,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) {
      return { status: 'cancelled', message: 'Đã hủy thiết lập sinh trắc học.' };
    }
    const idB64 = bufferToBase64Url(cred.rawId);
    localStorage.setItem(`${BIOMETRIC_STORAGE_PREFIX}${normalizeEmail(email)}`, idB64);
    return { status: 'ok' };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return { status: 'cancelled', message: 'Đã hủy hoặc trình duyệt chặn xác thực sinh trắc học.' };
    }
    if (name === 'SecurityError' || name === 'NotSupportedError') {
      return { status: 'unsupported', message: 'Thiết bị hoặc môi trường nhúng không cho phép Face ID / WebAuthn.' };
    }
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Không thể đăng ký sinh trắc học.',
    };
  }
}

export async function verifyBiometricUnlock(email: string): Promise<BiometricActionResult> {
  if (!isBiometricSupported()) {
    return { status: 'unsupported', message: 'Thiết bị hoặc khung nhúng không hỗ trợ Face ID / WebAuthn.' };
  }
  const storedId = getBiometricCredentialId(email);
  if (!storedId) {
    return {
      status: 'not_registered',
      message: 'Thiết bị này chưa đăng ký khóa Face ID / Vân tay. Mở khóa bằng mật khẩu rồi tắt/bật lại mục Sinh trắc học trong Bảo mật.',
    };
  }
  try {
    const challenge = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const credIdBytes = base64UrlToUint8Array(storedId);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            type: 'public-key',
            id: credIdBytes.buffer as ArrayBuffer,
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    if (!assertion) {
      return { status: 'cancelled', message: 'Chưa xác nhận Face ID / Vân tay.' };
    }
    return { status: 'ok' };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return { status: 'cancelled', message: 'Đã hủy hoặc không khớp Face ID / Vân tay.' };
    }
    if (name === 'SecurityError' || name === 'NotSupportedError') {
      return { status: 'unsupported', message: 'Môi trường nhúng chặn Face ID / WebAuthn. Hãy mở khóa bằng mật khẩu.' };
    }
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Xác thực sinh trắc học thất bại.',
    };
  }
}


