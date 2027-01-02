import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import schemaSqlRaw from '../../supabase/schema.sql?raw';
import { verifyAndConsumeRecoveryCode } from '../utils/security';
import {
  evaluateSupabaseConfig,
  getFriendlyDatabaseErrorVi,
  isMissingSchemaError,
  normalizeIsoDateOnly,
  type SupabaseConfigStatus,
} from '../utils/supabaseConfig';

export const RAW_SCHEMA_SQL: string = schemaSqlRaw;

const rawUrl = import.meta.env.VITE_SUPABASE_URL || '';
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabaseConfigStatus: SupabaseConfigStatus = evaluateSupabaseConfig(rawUrl, rawAnonKey);

export const isSupabaseConfigured: boolean = supabaseConfigStatus.configured;

// Safe storage adapter for iOS Safari private mode / restricted webviews
const memoryFallbackStorage = new Map<string, string>();
const safeAuthStorage = {
  getItem: (key: string): string | null => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memoryFallbackStorage.get(key) ?? null;
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      memoryFallbackStorage.set(key, value);
    }
  },
  removeItem: (key: string): void => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      memoryFallbackStorage.delete(key);
    }
  },
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseConfigStatus.url, supabaseConfigStatus.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        storage: typeof window !== 'undefined' ? safeAuthStorage : undefined,
      },
    })
  : null;

export interface CloudProfileRow {
  user_id: string;
  email: string;
  full_name: string;
  primary_currency: string;
  role: 'user' | 'admin';
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CloudLedgerRow {
  user_id: string;
  full_name: string;
  email: string;
  state: unknown;
  version: number;
  updated_at: string;
}

export interface CloudTransactionRow {
  id: string;
  user_id: string;
  workspace_id: string;
  tx_date: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: number;
  currency: string;
  category: string;
  description: string;
  counterparty: string;
  status: 'DRAFT' | 'POSTED' | 'VOID';
  updated_at?: string;
}

export interface CloudAuditRow {
  id: string;
  user_id?: string;
  action: string;
  details: string;
  user_agent: string;
  created_at: string;
}

export interface CloudAnnouncementRow {
  id: string;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warning';
  created_by: string | null;
  created_at: string;
}

export interface TableHealthStatus {
  name: string;
  exists: boolean;
  count: number;
  error?: string;
  code?: string;
}

export interface CloudSaveLedgerResult {
  ok: boolean;
  version?: number;
  updatedAt?: string;
  error?: string;
  code?: string;
}

export const REQUIRED_TABLES = [
  'profiles',
  'user_ledgers',
  'transactions',
  'user_recovery_codes',
  'security_audit_logs',
  'admin_announcements',
] as const;

export async function fetchCloudProfile(
  userId: string
): Promise<{ ok: boolean; data: CloudProfileRow | null; error?: string; code?: string }> {
  if (!supabase) return { ok: false, data: null, error: 'Supabase not configured' };
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('user_id, email, full_name, primary_currency, role, is_active, created_at, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) return { ok: false, data: null, error: error.message, code: error.code };
    return { ok: true, data: (data as CloudProfileRow | null) ?? null };
  } catch (err) {
    return {
      ok: false,
      data: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function ensureCloudProfile(
  userId: string,
  email: string,
  fullName: string
): Promise<{ ok: boolean; data: CloudProfileRow | null; error?: string; code?: string }> {
  if (!supabase) return { ok: false, data: null, error: 'Supabase not configured' };
  const existing = await fetchCloudProfile(userId);
  if (!existing.ok) return existing;
  if (existing.data) return existing;

  try {
    // Insert with default role='user' (DB trigger promotes first user automatically on auth signup)
    const { error: upsertErr } = await supabase.from('profiles').upsert(
      {
        user_id: userId,
        email: email.toLowerCase().trim().slice(0, 254),
        full_name: fullName.trim().slice(0, 120) || email.split('@')[0] || 'User',
      },
      { onConflict: 'user_id', ignoreDuplicates: true }
    );
    if (upsertErr) {
      return { ok: false, data: null, error: upsertErr.message, code: upsertErr.code };
    }
    return await fetchCloudProfile(userId);
  } catch (err) {
    return {
      ok: false,
      data: null,
      error: err instanceof Error ? err.message : 'Could not ensure profile',
    };
  }
}

export async function fetchCloudLedger(
  userId: string
): Promise<{ ok: boolean; data: CloudLedgerRow | null; error?: string; code?: string }> {
  if (!supabase) return { ok: false, data: null, error: 'Supabase not configured' };
  try {
    const { data, error } = await supabase
      .from('user_ledgers')
      .select('user_id, full_name, email, state, version, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return { ok: false, data: null, error: error.message, code: error.code };
    }
    return { ok: true, data: (data as CloudLedgerRow | null) ?? null };
  } catch (err) {
    return {
      ok: false,
      data: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function saveCloudLedger(
  userId: string,
  fullName: string,
  email: string,
  state: unknown
): Promise<CloudSaveLedgerResult> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const { data, error } = await supabase
      .from('user_ledgers')
      .upsert(
        {
          user_id: userId,
          full_name: (fullName || '').slice(0, 120),
          email: (email || '').slice(0, 254),
          state,
        },
        { onConflict: 'user_id' }
      )
      .select('version, updated_at')
      .maybeSingle();

    if (error) {
      return { ok: false, error: error.message, code: error.code };
    }
    const row = data as { version?: number; updated_at?: string } | null;
    return {
      ok: true,
      version: typeof row?.version === 'number' ? row.version : undefined,
      updatedAt: row?.updated_at,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error while saving ledger',
    };
  }
}

export async function fetchRelationalTransactions(
  userId: string
): Promise<{ ok: boolean; data: CloudTransactionRow[]; error?: string; code?: string }> {
  if (!supabase) return { ok: false, data: [], error: 'Supabase not configured' };
  try {
    const { data, error } = await supabase
      .from('transactions')
      .select(
        'id, user_id, workspace_id, tx_date, type, amount, currency, category, description, counterparty, status, updated_at'
      )
      .eq('user_id', userId)
      .order('tx_date', { ascending: false })
      .limit(2000);

    if (error) return { ok: false, data: [], error: error.message, code: error.code };
    return { ok: true, data: (data || []) as CloudTransactionRow[] };
  } catch (err) {
    return {
      ok: false,
      data: [],
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function syncRelationalTransactions(
  userId: string,
  rows: Omit<CloudTransactionRow, 'user_id' | 'updated_at'>[]
): Promise<{ ok: boolean; error?: string; code?: string; syncedCount?: number }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const payload: CloudTransactionRow[] = rows.map((r) => ({
      id: String(r.id).slice(0, 120),
      user_id: userId,
      workspace_id: (r.workspace_id || 'default').slice(0, 120),
      tx_date: normalizeIsoDateOnly(r.tx_date),
      type: r.type,
      amount: Math.max(0, Number(r.amount) || 0),
      currency: (r.currency || 'VND').slice(0, 10),
      category: (r.category || 'Khác').slice(0, 80),
      description: (r.description || '').slice(0, 400),
      counterparty: (r.counterparty || '').slice(0, 160),
      status: r.status || 'POSTED',
      updated_at: new Date().toISOString(),
    }));

    const CHUNK_SIZE = 200;
    for (let i = 0; i < payload.length; i += CHUNK_SIZE) {
      const chunk = payload.slice(i, i + CHUNK_SIZE);
      const { error } = await supabase
        .from('transactions')
        .upsert(chunk, { onConflict: 'user_id,id' });
      if (error) return { ok: false, error: error.message, code: error.code };
    }
    return { ok: true, syncedCount: payload.length };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Sync failed' };
  }
}

export async function deleteRelationalTransactions(
  userId: string,
  txIds: string[]
): Promise<{ ok: boolean; error?: string; code?: string; deletedCount: number }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured', deletedCount: 0 };
  const cleanIds = Array.from(new Set(txIds.map((id) => String(id).trim()).filter(Boolean)));
  if (cleanIds.length === 0) return { ok: true, deletedCount: 0 };

  try {
    const CHUNK_SIZE = 200;
    for (let i = 0; i < cleanIds.length; i += CHUNK_SIZE) {
      const chunk = cleanIds.slice(i, i + CHUNK_SIZE);
      const { error } = await supabase
        .from('transactions')
        .delete()
        .eq('user_id', userId)
        .in('id', chunk);
      if (error) {
        return { ok: false, error: error.message, code: error.code, deletedCount: i };
      }
    }
    return { ok: true, deletedCount: cleanIds.length };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Delete failed',
      deletedCount: 0,
    };
  }
}

export async function deleteAllRelationalTransactions(
  userId: string
): Promise<{ ok: boolean; error?: string; code?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('user_id', userId);
    if (error) {
      return { ok: false, error: error.message, code: error.code };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Delete all failed' };
  }
}

export async function insertCloudAuditLog(
  userId: string,
  action: string,
  details: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const userAgent =
      typeof navigator !== 'undefined' ? (navigator.userAgent || '').slice(0, 280) : 'web';
    const { error } = await supabase.from('security_audit_logs').insert({
      user_id: userId,
      action: action.slice(0, 80),
      details: details.slice(0, 480),
      user_agent: userAgent,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Audit insert failed' };
  }
}

export async function fetchCloudAuditLogs(userId: string, limit = 25): Promise<CloudAuditRow[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('security_audit_logs')
      .select('id, user_id, action, details, user_agent, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error || !data) return [];
    return data as CloudAuditRow[];
  } catch {
    return [];
  }
}

export async function saveCloudRecoveryCodes(
  userId: string,
  codeHashes: string[]
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const del = await supabase.from('user_recovery_codes').delete().eq('user_id', userId);
    if (del.error) return { ok: false, error: del.error.message };
    if (codeHashes.length === 0) return { ok: true };

    const ins = await supabase.from('user_recovery_codes').insert(
      codeHashes.map((code_hash) => ({
        user_id: userId,
        code_hash,
      }))
    );
    if (ins.error) return { ok: false, error: ins.error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Recovery code save failed' };
  }
}

export async function fetchCloudRecoveryCodeCount(userId: string): Promise<number> {
  if (!supabase) return 0;
  try {
    const { count, error } = await supabase
      .from('user_recovery_codes')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('used_at', null);

    if (error || typeof count !== 'number') return 0;
    return count;
  } catch {
    return 0;
  }
}

export async function consumeCloudRecoveryCode(
  userId: string,
  inputCode: string
): Promise<{ ok: boolean; remaining: number; error?: string }> {
  if (!supabase) return { ok: false, remaining: 0, error: 'Supabase not configured' };
  try {
    const { data, error } = await supabase
      .from('user_recovery_codes')
      .select('id, code_hash')
      .eq('user_id', userId)
      .is('used_at', null);

    if (error) return { ok: false, remaining: 0, error: error.message };
    const rows = (data || []) as { id: string; code_hash: string }[];
    const hashes = rows.map((r) => r.code_hash);
    const res = await verifyAndConsumeRecoveryCode(inputCode, hashes);
    if (!res.matched) {
      return { ok: false, remaining: rows.length, error: 'Invalid recovery code' };
    }

    const remainingSet = new Set(res.remainingHashes);
    const matchedRow = rows.find((r) => !remainingSet.has(r.code_hash));
    if (matchedRow) {
      await supabase
        .from('user_recovery_codes')
        .update({ used_at: new Date().toISOString() })
        .eq('id', matchedRow.id);
    }
    return { ok: true, remaining: res.remainingHashes.length };
  } catch (err) {
    return {
      ok: false,
      remaining: 0,
      error: err instanceof Error ? err.message : 'Recovery code verify failed',
    };
  }
}

export async function verifyRecoveryOtp(
  email: string,
  token: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: token.replace(/\s+/g, ''),
      type: 'recovery',
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'OTP verification failed' };
  }
}

export async function verifyRecoveryTokenHash(
  tokenHash: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'recovery',
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Token verification failed' };
  }
}

export async function exchangeRecoveryCode(
  code: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Code exchange failed' };
  }
}

export async function fetchCloudAnnouncements(limit = 20): Promise<CloudAnnouncementRow[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('admin_announcements')
      .select('id, title, message, tone, created_by, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error || !data) return [];
    return data as CloudAnnouncementRow[];
  } catch {
    return [];
  }
}

export async function createCloudAnnouncement(
  title: string,
  message: string,
  tone: 'info' | 'success' | 'warning',
  createdBy: string
): Promise<{ ok: boolean; data?: CloudAnnouncementRow; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const { data, error } = await supabase
      .from('admin_announcements')
      .insert({
        title: title.trim().slice(0, 140),
        message: message.trim().slice(0, 600),
        tone,
        created_by: createdBy,
      })
      .select('id, title, message, tone, created_by, created_at')
      .single();

    if (error) return { ok: false, error: error.message };
    return { ok: true, data: data as CloudAnnouncementRow };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Insert failed' };
  }
}

export async function deleteCloudAnnouncement(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const { error } = await supabase.from('admin_announcements').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Delete failed' };
  }
}

export async function checkDatabaseHealth(): Promise<TableHealthStatus[]> {
  if (!supabase) {
    return REQUIRED_TABLES.map((name) => ({
      name,
      exists: false,
      count: 0,
      error: supabaseConfigStatus.messageVi,
      code: supabaseConfigStatus.reason,
    }));
  }

  const results = await Promise.all(
    REQUIRED_TABLES.map(async (name): Promise<TableHealthStatus> => {
      try {
        const { count, error } = await supabase
          .from(name)
          .select('*', { count: 'exact', head: true });
        if (error) {
          return {
            name,
            exists: false,
            count: 0,
            error: getFriendlyDatabaseErrorVi(error.message, error.code),
            code: error.code,
          };
        }
        return {
          name,
          exists: true,
          count: typeof count === 'number' ? count : 0,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi kết nối';
        return {
          name,
          exists: false,
          count: 0,
          error: getFriendlyDatabaseErrorVi(msg),
        };
      }
    })
  );

  return results;
}

export async function fetchAdminOverviewData(): Promise<{
  profiles: CloudProfileRow[];
  auditLogs: CloudAuditRow[];
  announcements: CloudAnnouncementRow[];
  transactionCount: number;
  error?: string;
  needsSchemaSetup?: boolean;
}> {
  if (!supabase) {
    return { profiles: [], auditLogs: [], announcements: [], transactionCount: 0 };
  }

  try {
    const [profilesRes, auditRes, announcementsRes, txCountRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('user_id, email, full_name, primary_currency, role, is_active, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('security_audit_logs')
        .select('id, user_id, action, details, user_agent, created_at')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('admin_announcements')
        .select('id, title, message, tone, created_by, created_at')
        .order('created_at', { ascending: false })
        .limit(30),
      supabase.from('transactions').select('id', { count: 'exact', head: true }),
    ]);

    const firstErr = profilesRes.error || auditRes.error || announcementsRes.error || txCountRes.error;

    return {
      profiles: (profilesRes.data || []) as CloudProfileRow[],
      auditLogs: (auditRes.data || []) as CloudAuditRow[],
      announcements: (announcementsRes.data || []) as CloudAnnouncementRow[],
      transactionCount: typeof txCountRes.count === 'number' ? txCountRes.count : 0,
      error: firstErr ? getFriendlyDatabaseErrorVi(firstErr.message, firstErr.code) : undefined,
      needsSchemaSetup: firstErr ? isMissingSchemaError(firstErr.message, firstErr.code) : false,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi kết nối';
    return {
      profiles: [],
      auditLogs: [],
      announcements: [],
      transactionCount: 0,
      error: getFriendlyDatabaseErrorVi(msg),
    };
  }
}

export async function updateProfileByAdmin(
  userId: string,
  patch: Partial<Pick<CloudProfileRow, 'role' | 'is_active'>>
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  try {
    const { error } = await supabase.from('profiles').update(patch).eq('user_id', userId);
    if (error) return { ok: false, error: getFriendlyDatabaseErrorVi(error.message, error.code) };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Update failed' };
  }
}

export function subscribeToUserCloudChanges(
  userId: string,
  callbacks: {
    onLedgerChange?: (payload?: { version?: number; updated_at?: string }) => void;
    onTransactionChange?: () => void;
    onAnnouncementChange?: () => void;
  }
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel: RealtimeChannel = client
    .channel(`qltc-sync-${userId.slice(0, 8)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_ledgers',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const rec = (payload?.new || {}) as { version?: number; updated_at?: string };
        callbacks.onLedgerChange?.(rec);
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'transactions',
        filter: `user_id=eq.${userId}`,
      },
      () => callbacks.onTransactionChange?.()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'admin_announcements',
      },
      () => callbacks.onAnnouncementChange?.()
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
