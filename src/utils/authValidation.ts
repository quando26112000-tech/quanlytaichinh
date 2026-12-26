// Shared strict authentication & profile validation used on both client forms
// and server/database enforcement layers (Supabase trigger + SQL constraints).
import { evaluatePasswordStrength, isValidEmail, normalizeEmail } from './security.ts';

export type IdentifierKind = 'email';

export interface ParsedIdentifier {
  valid: boolean;
  kind: IdentifierKind | null;
  normalized: string;
  errorVi?: string;
  errorEn?: string;
}

export const SUPPORTED_TIMEZONES = [
  { value: 'Asia/Ho_Chi_Minh', labelVi: 'Việt Nam (GMT+7)', labelEn: 'Vietnam (GMT+7)' },
  { value: 'Asia/Singapore', labelVi: 'Singapore (GMT+8)', labelEn: 'Singapore (GMT+8)' },
  { value: 'Asia/Tokyo', labelVi: 'Nhật Bản (GMT+9)', labelEn: 'Japan (GMT+9)' },
  { value: 'Asia/Bangkok', labelVi: 'Thái Lan (GMT+7)', labelEn: 'Thailand (GMT+7)' },
  { value: 'Europe/London', labelVi: 'Anh (GMT+0/+1)', labelEn: 'London (GMT+0/+1)' },
  { value: 'America/New_York', labelVi: 'Mỹ — Đông (GMT-5/-4)', labelEn: 'US Eastern (GMT-5/-4)' },
  { value: 'America/Los_Angeles', labelVi: 'Mỹ — Tây (GMT-8/-7)', labelEn: 'US Pacific (GMT-8/-7)' },
  { value: 'UTC', labelVi: 'UTC (GMT+0)', labelEn: 'UTC (GMT+0)' },
] as const;

export const ALLOWED_TIMEZONE_SET = new Set<string>(SUPPORTED_TIMEZONES.map((t) => t.value));
export const TERMS_VERSION = '2026-12';
export const MAX_AVATAR_BYTES = 1_024 * 1_024; // 1 MB

export function detectDefaultTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && ALLOWED_TIMEZONE_SET.has(tz)) return tz;
  } catch {
    // fallback below
  }
  return 'Asia/Ho_Chi_Minh';
}

/**
 * Validates an Email address for Sign-In / Sign-Up (SMS/phone OTP auth removed).
 */
export function parseAuthIdentifier(raw: string): ParsedIdentifier {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      kind: null,
      normalized: '',
      errorVi: 'Vui lòng nhập địa chỉ email.',
      errorEn: 'Please enter an email address.',
    };
  }
  const norm = normalizeEmail(trimmed);
  if (!isValidEmail(norm)) {
    return {
      valid: false,
      kind: 'email',
      normalized: norm,
      errorVi: 'Địa chỉ email không đúng định dạng (VD: name@gmail.com).',
      errorEn: 'Please enter a valid email address (e.g. name@gmail.com).',
    };
  }
  return { valid: true, kind: 'email', normalized: norm };
}

/**
 * Strictly validates optional avatar URLs: allows empty, safe HTTPS URLs,
 * or raster data URIs (PNG/JPEG/WebP only — blocks SVG & script schemes).
 */
export function isSafeAvatarUrl(raw: string | undefined | null): boolean {
  const val = (raw || '').trim();
  if (!val) return true;
  if (val.length > 2_000_000) return false;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    return true;
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeDisplayName(raw: string): string {
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export interface RegistrationPayload {
  displayName: string;
  identifier: string;
  password: string;
  confirmPassword: string;
  avatarUrl?: string;
  language: 'vi' | 'en';
  timezone: string;
  currency?: string;
  acceptedTerms: boolean;
}

export type RegistrationFieldKey =
  | 'displayName'
  | 'identifier'
  | 'password'
  | 'confirmPassword'
  | 'avatarUrl'
  | 'language'
  | 'timezone'
  | 'acceptedTerms';

export interface RegistrationValidationResult {
  valid: boolean;
  identifierKind: IdentifierKind | null;
  normalizedIdentifier: string;
  sanitizedDisplayName: string;
  sanitizedAvatarUrl: string;
  fieldErrors: Partial<Record<RegistrationFieldKey, string>>;
  firstError?: string;
}

/**
 * Strict validation for registration covering Login credentials, strong password
 * (8+ chars, upper, lower, digit, special symbol), Profile info, and mandatory Terms.
 */
export function validateRegistrationInput(
  input: RegistrationPayload,
  isVi = true
): RegistrationValidationResult {
  const fieldErrors: Partial<Record<RegistrationFieldKey, string>> = {};

  const sanitizedDisplayName = sanitizeDisplayName(input.displayName || '');
  if (sanitizedDisplayName.length < 2) {
    fieldErrors.displayName = isVi
      ? 'Tên hiển thị cần tối thiểu 2 ký tự.'
      : 'Display name must be at least 2 characters.';
  } else if (sanitizedDisplayName.length > 80) {
    fieldErrors.displayName = isVi
      ? 'Tên hiển thị tối đa 80 ký tự.'
      : 'Display name must be 80 characters or fewer.';
  }

  const parsedId = parseAuthIdentifier(input.identifier || '');
  if (!parsedId.valid) {
    fieldErrors.identifier = isVi ? parsedId.errorVi : parsedId.errorEn;
  }

  const pwd = evaluatePasswordStrength(input.password || '');
  if (!pwd.valid) {
    if (!pwd.checks.minLength) {
      fieldErrors.password = isVi
        ? 'Mật khẩu phải có tối thiểu 8 ký tự.'
        : 'Password must be at least 8 characters.';
    } else if (!pwd.checks.hasUpper) {
      fieldErrors.password = isVi
        ? 'Mật khẩu cần ít nhất 1 chữ in hoa (A–Z).'
        : 'Password must include at least one uppercase letter.';
    } else if (!pwd.checks.hasLower) {
      fieldErrors.password = isVi
        ? 'Mật khẩu cần ít nhất 1 chữ thường (a–z).'
        : 'Password must include at least one lowercase letter.';
    } else if (!pwd.checks.hasDigit) {
      fieldErrors.password = isVi
        ? 'Mật khẩu cần ít nhất 1 chữ số (0–9).'
        : 'Password must include at least one number.';
    } else if (!pwd.checks.hasSymbol) {
      fieldErrors.password = isVi
        ? 'Mật khẩu cần ít nhất 1 ký tự đặc biệt (VD: !@#$%^&*).'
        : 'Password must include at least one special character (e.g. !@#$%).';
    } else {
      fieldErrors.password = isVi
        ? 'Mật khẩu quá phổ biến hoặc dễ đoán. Hãy chọn mật khẩu khác.'
        : 'Password is too common. Please choose a stronger password.';
    }
  }

  if (!input.confirmPassword) {
    fieldErrors.confirmPassword = isVi
      ? 'Vui lòng nhập lại mật khẩu xác nhận.'
      : 'Please confirm your password.';
  } else if (input.password !== input.confirmPassword) {
    fieldErrors.confirmPassword = isVi
      ? 'Mật khẩu xác nhận không khớp.'
      : 'Confirmation password does not match.';
  }

  const sanitizedAvatarUrl = (input.avatarUrl || '').trim();
  if (sanitizedAvatarUrl && !isSafeAvatarUrl(sanitizedAvatarUrl)) {
    fieldErrors.avatarUrl = isVi
      ? 'Ảnh đại diện phải là đường dẫn HTTPS hoặc ảnh PNG/JPEG/WebP hợp lệ (≤ 1MB).'
      : 'Avatar must be a valid HTTPS URL or PNG/JPEG/WebP image (≤ 1MB).';
  }

  if (input.language !== 'vi' && input.language !== 'en') {
    fieldErrors.language = isVi ? 'Ngôn ngữ không hợp lệ.' : 'Unsupported language.';
  }

  if (!ALLOWED_TIMEZONE_SET.has(input.timezone)) {
    fieldErrors.timezone = isVi ? 'Múi giờ không hợp lệ.' : 'Unsupported timezone.';
  }

  if (!input.acceptedTerms) {
    fieldErrors.acceptedTerms = isVi
      ? 'Bạn cần đồng ý Điều khoản dịch vụ & Chính sách bảo mật trước khi đăng ký.'
      : 'You must agree to the Terms of Service & Privacy Policy.';
  }

  const firstError = Object.values(fieldErrors).find(Boolean);
  return {
    valid: Object.keys(fieldErrors).length === 0,
    identifierKind: parsedId.kind,
    normalizedIdentifier: parsedId.normalized,
    sanitizedDisplayName,
    sanitizedAvatarUrl,
    fieldErrors,
    firstError,
  };
}

/**
 * Generates a cryptographically secure 6-digit OTP verification code.
 */
export function generateNumericOtp(digits = 6): string {
  const len = Math.max(6, Math.min(8, Math.floor(digits)));
  const max = Math.pow(10, len);
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.getRandomValues) {
    throw new Error('Secure random generator unavailable.');
  }
  const buf = new Uint32Array(1);
  // Rejection sampling avoids modulo bias
  const limit = Math.floor(0xffffffff / max) * max;
  let value = 0;
  do {
    cryptoObj.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return String(value % max).padStart(len, '0');
}
