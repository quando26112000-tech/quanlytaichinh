// Pure Supabase configuration & error classification helpers.
// Safe for unit testing in Node (no Vite import.meta.env dependency).

export type SupabaseConfigReason =
  | 'ok'
  | 'missing_env'
  | 'missing_url'
  | 'missing_key'
  | 'invalid_url'
  | 'invalid_key'
  | 'forbidden_secret_key';

export interface SupabaseConfigStatus {
  configured: boolean;
  mode: 'cloud' | 'local';
  url: string;
  host: string;
  key: string;
  reason: SupabaseConfigReason;
  messageVi: string;
  messageEn: string;
}

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function sanitizeSupabaseUrl(raw: string): string {
  let cleaned = stripWrappingQuotes(raw || '');
  if (!cleaned) return '';
  cleaned = cleaned.replace(/\/+$/, '');
  // Strip accidental API subpath if someone pasted https://xxx.supabase.co/rest/v1
  cleaned = cleaned.replace(/\/(rest|auth|realtime|storage)\/v\d+$/i, '');
  cleaned = cleaned.replace(/\/+$/, '');
  return cleaned;
}

export function sanitizeSupabaseKey(raw: string): string {
  return stripWrappingQuotes(raw || '');
}

function decodeBase64UrlPayload(segment: string): Record<string, unknown> | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);
    const decoded =
      typeof atob === 'function'
        ? atob(padded)
        : typeof Buffer !== 'undefined'
        ? Buffer.from(padded, 'base64').toString('utf8')
        : '';
    if (!decoded) return null;
    const parsed = JSON.parse(decoded);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Rejects private Supabase keys (sb_secret_* or JWT role === 'service_role')
 * so elevated credentials can never accidentally run in the browser.
 */
export function isSecretOrServiceRoleKey(key: string): boolean {
  const cleaned = sanitizeSupabaseKey(key);
  if (!cleaned) return false;
  if (/^sb_secret_/i.test(cleaned)) return true;
  const parts = cleaned.split('.');
  if (parts.length === 3) {
    const payload = decodeBase64UrlPayload(parts[1]);
    if (payload && payload.role === 'service_role') return true;
  }
  return false;
}

export function isValidSupabaseClientKey(key: string): boolean {
  const cleaned = sanitizeSupabaseKey(key);
  if (!cleaned || cleaned.length < 20) return false;
  if (isSecretOrServiceRoleKey(cleaned)) return false;
  if (/^sb_publishable_/i.test(cleaned)) return true;
  const parts = cleaned.split('.');
  if (parts.length === 3 && parts.every((p) => p.length > 5)) return true;
  return false;
}

export function evaluateSupabaseConfig(
  rawUrl: string,
  rawKey: string
): SupabaseConfigStatus {
  const url = sanitizeSupabaseUrl(rawUrl);
  const key = sanitizeSupabaseKey(rawKey);

  if (!url && !key) {
    return {
      configured: false,
      mode: 'local',
      url: '',
      host: '',
      key: '',
      reason: 'missing_env',
      messageVi:
        'Chưa có biến môi trường VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY khi build. Ứng dụng đang lưu cục bộ trên trình duyệt này nên không đồng bộ được sang thiết bị khác.',
      messageEn:
        'Missing VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY at build time. Running in browser-only mode.',
    };
  }

  if (!url) {
    return {
      configured: false,
      mode: 'local',
      url: '',
      host: '',
      key: '',
      reason: 'missing_url',
      messageVi:
        'Thiếu VITE_SUPABASE_URL. Vui lòng kiểm tra lại cấu hình biến môi trường Supabase.',
      messageEn: 'Missing VITE_SUPABASE_URL environment variable.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return {
      configured: false,
      mode: 'local',
      url: '',
      host: '',
      key: '',
      reason: 'invalid_url',
      messageVi:
        'VITE_SUPABASE_URL không đúng định dạng (cần dạng https://xxxxx.supabase.co).',
      messageEn: 'Invalid VITE_SUPABASE_URL format (expected https://xxxxx.supabase.co).',
    };
  }

  const allowedProtocol =
    parsed.protocol === 'https:' ||
    (parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'));

  if (!allowedProtocol) {
    return {
      configured: false,
      mode: 'local',
      url: '',
      host: '',
      key: '',
      reason: 'invalid_url',
      messageVi: 'URL Supabase phải dùng HTTPS (hoặc localhost khi thử nghiệm).',
      messageEn: 'Supabase URL must use HTTPS.',
    };
  }

  if (!key) {
    return {
      configured: false,
      mode: 'local',
      url,
      host: parsed.host,
      key: '',
      reason: 'missing_key',
      messageVi:
        'Thiếu VITE_SUPABASE_ANON_KEY (khóa anon hoặc sb_publishable_* từ Supabase Settings → API).',
      messageEn: 'Missing VITE_SUPABASE_ANON_KEY.',
    };
  }

  if (isSecretOrServiceRoleKey(key)) {
    return {
      configured: false,
      mode: 'local',
      url,
      host: parsed.host,
      key: '',
      reason: 'forbidden_secret_key',
      messageVi:
        'Phát hiện bạn đang dùng khóa bí mật (service_role / sb_secret_). Vì lý do an toàn, trình duyệt chỉ chấp nhận khóa công khai anon hoặc sb_publishable_*.',
      messageEn:
        'Secret/service_role key rejected in browser. Use only anon or sb_publishable_* key.',
    };
  }

  if (!isValidSupabaseClientKey(key)) {
    return {
      configured: false,
      mode: 'local',
      url,
      host: parsed.host,
      key: '',
      reason: 'invalid_key',
      messageVi:
        'VITE_SUPABASE_ANON_KEY không hợp lệ. Hãy sao chép đúng khóa anon (JWT) hoặc sb_publishable_* từ Supabase.',
      messageEn: 'Invalid VITE_SUPABASE_ANON_KEY format.',
    };
  }

  return {
    configured: true,
    mode: 'cloud',
    url,
    host: parsed.host,
    key,
    reason: 'ok',
    messageVi: `Đã kết nối máy chủ Supabase (${parsed.host}).`,
    messageEn: `Connected to Supabase (${parsed.host}).`,
  };
}

export function isNetworkErrorMessage(message: string): boolean {
  const m = (message || '').toLowerCase();
  return (
    m.includes('failed to fetch') ||
    m.includes('fetch failed') ||
    m.includes('networkerror') ||
    m.includes('network request failed') ||
    m.includes('load failed') ||
    m.includes('timeout') ||
    m.includes('timed out') ||
    m.includes('err_name_not_resolved') ||
    m.includes('err_connection') ||
    m.includes('econnrefused') ||
    m.includes('offline')
  );
}

export function isMissingSchemaError(message: string, code?: string): boolean {
  const m = (message || '').toLowerCase();
  const c = (code || '').toUpperCase();
  return (
    c === '42P01' ||
    c === '42703' ||
    c === 'PGRST205' ||
    c === 'PGRST204' ||
    m.includes('does not exist') ||
    m.includes('schema cache') ||
    m.includes('could not find the table') ||
    m.includes('could not find the') && m.includes('column')
  );
}

export function isPermissionOrRlsError(message: string, code?: string): boolean {
  const m = (message || '').toLowerCase();
  const c = (code || '').toUpperCase();
  return (
    c === '42501' ||
    m.includes('row-level security') ||
    m.includes('permission denied') ||
    m.includes('not authorized') ||
    m.includes('jwt expired')
  );
}

export type AuthErrorKind =
  | 'credentials'
  | 'unconfirmed'
  | 'rate_limit'
  | 'network'
  | 'already_exists'
  | 'schema'
  | 'config'
  | 'unknown';

export function classifyAndTranslateAuthError(
  message: string,
  isVi: boolean
): { text: string; kind: AuthErrorKind; shouldCountFailure: boolean } {
  const raw = (message || '').trim();
  const m = raw.toLowerCase();

  if (m.includes('email not confirmed')) {
    return {
      kind: 'unconfirmed',
      shouldCountFailure: false,
      text: isVi
        ? 'Email chưa được xác nhận. Hãy mở hộp thư Gmail để bấm liên kết xác nhận.'
        : 'Email not confirmed yet. Check your inbox.',
    };
  }

  if (m.includes('invalid api key') || m.includes('apikey') || m.includes('no api key')) {
    return {
      kind: 'config',
      shouldCountFailure: false,
      text: isVi
        ? 'Khóa kết nối Supabase (VITE_SUPABASE_ANON_KEY) không hợp lệ hoặc bị từ chối. Hãy kiểm tra biến môi trường khi build.'
        : 'Invalid Supabase API key. Check your VITE_SUPABASE_ANON_KEY build variable.',
    };
  }

  if (isNetworkErrorMessage(m)) {
    return {
      kind: 'network',
      shouldCountFailure: false,
      text: isVi
        ? 'Không kết nối được tới máy chủ Supabase (lỗi mạng hoặc sai URL). Kiểm tra Wi-Fi/4G và biến VITE_SUPABASE_URL.'
        : 'Unable to reach Supabase server. Check internet connection and VITE_SUPABASE_URL.',
    };
  }

  if (m.includes('database error saving new user') || m.includes('database error')) {
    return {
      kind: 'schema',
      shouldCountFailure: false,
      text: isVi
        ? 'Lỗi cấu trúc bảng trên Supabase khi lưu tài khoản. Hãy chạy lại toàn bộ file supabase/schema.sql trong SQL Editor.'
        : 'Supabase database schema error. Re-run supabase/schema.sql in SQL Editor.',
    };
  }

  if (m.includes('rate limit') || m.includes('too many') || m.includes('email rate limit')) {
    return {
      kind: 'rate_limit',
      shouldCountFailure: false,
      text: isVi
        ? 'Hệ thống đang giới hạn tần suất yêu cầu để bảo vệ tài khoản. Vui lòng đợi ít phút rồi thử lại.'
        : 'Rate limit exceeded. Please wait a few minutes and retry.',
    };
  }

  if (m.includes('already registered') || m.includes('user already exists')) {
    return {
      kind: 'already_exists',
      shouldCountFailure: false,
      text: isVi
        ? 'Email này đã có tài khoản trên Supabase. Vui lòng chuyển sang tab Đăng nhập.'
        : 'This email is already registered. Please sign in instead.',
    };
  }

  if (m.includes('signup is disabled') || m.includes('signups not allowed')) {
    return {
      kind: 'config',
      shouldCountFailure: false,
      text: isVi
        ? 'Tính năng đăng ký đang bị tắt trong Supabase Authentication → Providers → Email.'
        : 'Signups are disabled in Supabase Authentication settings.',
    };
  }

  if (m.includes('invalid login credentials') || m.includes('invalid email or password')) {
    return {
      kind: 'credentials',
      shouldCountFailure: true,
      text: isVi
        ? 'Email hoặc mật khẩu chưa chính xác. Bạn vẫn đang ở màn hình Đăng nhập — nếu quên mật khẩu hãy bấm "Quên mật khẩu?".'
        : 'Incorrect email or password. Use "Forgot password?" if you need to reset it.',
    };
  }

  return {
    kind: 'unknown',
    shouldCountFailure: false,
    text: raw || (isVi ? 'Không thể xác thực lúc này. Vui lòng thử lại.' : 'Authentication failed. Please retry.'),
  };
}

export function normalizeIsoDateOnly(value: string | undefined | null): string {
  const raw = (value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) return raw.slice(0, 10);
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getFriendlyDatabaseErrorVi(message: string, code?: string): string {
  const m = (message || '').toLowerCase();
  const c = (code || '').toUpperCase();
  if (isNetworkErrorMessage(message)) {
    return 'Không kết nối được máy chủ Supabase. Kiểm tra mạng và VITE_SUPABASE_URL.';
  }
  if (isMissingSchemaError(message, code)) {
    return `Thiếu bảng hoặc cột trên Supabase (${message}). Hãy sao chép và chạy lại supabase/schema.sql mới nhất trong SQL Editor.`;
  }
  if (c === '22P02' || m.includes('invalid input syntax for type uuid')) {
    return 'Cột id của bảng transactions cũ trên Supabase đang là kiểu UUID thay vì TEXT. Hãy chạy lại supabase/schema.sql v2.2 (hoặc đổi tên/xóa bảng cũ rỗng rồi chạy lại).';
  }
  if (c === '23502' || m.includes('violates not-null constraint')) {
    return `Bảng transactions cũ còn cột bắt buộc không được để trống (${message}). Hãy chạy lại supabase/schema.sql v2.2 để tự động gỡ ràng buộc NOT NULL cũ.`;
  }
  if (c === '23514' || m.includes('violates check constraint')) {
    return `Dữ liệu bị chặn bởi ràng buộc CHECK cũ trên Supabase (${message}). Hãy chạy lại supabase/schema.sql v2.2 trong SQL Editor.`;
  }
  if (c === '42P10' || m.includes('no unique or exclusion constraint matching the on conflict')) {
    return 'Thiếu khóa duy nhất (user_id, id) trên bảng transactions. Hãy chạy lại supabase/schema.sql v2.2 trong SQL Editor.';
  }
  if (isPermissionOrRlsError(message, code)) {
    return `Bị từ chối quyền truy cập dữ liệu (RLS/Phân quyền): ${message}. Hãy chạy lại supabase/schema.sql và đăng nhập lại.`;
  }
  return message || 'Lỗi kết nối cơ sở dữ liệu Supabase.';
}
