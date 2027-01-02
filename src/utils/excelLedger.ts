import type { FinancialAccount, Transaction, TransactionType } from '../types/finance';
import { isLoanFlowTransaction } from './accounting';

export type ExcelColumnKey = 'date' | 'group' | 'category' | 'amount' | 'account' | 'note';
export type ExcelSortDir = 'asc' | 'desc';

export interface ExcelSortState {
  column: ExcelColumnKey;
  direction: ExcelSortDir;
}

/**
 * Undefined key means no filter is applied on that column.
 * An empty array means zero values are selected (shows no rows).
 */
export type ExcelColumnFilters = Partial<Record<ExcelColumnKey, string[]>>;

export interface DistinctColumnOption {
  value: string;
  count: number;
}

export const EXCEL_BLANK_LABEL = '(Trống)';
export const EXCEL_BLANK_LABEL_EN = '(Blank)';

export function isAssetGroupTransaction(tx: Transaction): boolean {
  if (tx.type === 'transfer' || tx.type === 'adjustment') return true;
  if (isLoanFlowTransaction(tx)) return true;
  if (tx.tags?.some((t) => t.startsWith('savings-id:') || t.startsWith('investment-id:'))) {
    return true;
  }
  return false;
}

export function getTransactionGroupKey(tx: Transaction): 'income' | 'expense' | 'asset' {
  if (isAssetGroupTransaction(tx)) return 'asset';
  if (tx.type === 'income' || tx.type === 'refund') return 'income';
  return 'expense';
}

export function getTransactionGroupLabel(tx: Transaction, isVi = true): string {
  const key = getTransactionGroupKey(tx);
  if (key === 'asset') return isVi ? 'Tài sản' : 'Asset';
  if (key === 'income') return isVi ? 'Thu' : 'Income';
  return isVi ? 'Chi' : 'Expense';
}

export function getTransactionAccountDisplay(
  tx: Transaction,
  accountNameById: (id?: string) => string
): string {
  if (tx.type === 'transfer') {
    const src = accountNameById(tx.sourceAccountId);
    const dst = accountNameById(tx.destinationAccountId);
    return `${src} → ${dst}`;
  }
  if (tx.type === 'income' || tx.type === 'refund') {
    return accountNameById(tx.destinationAccountId || tx.sourceAccountId);
  }
  return accountNameById(tx.sourceAccountId || tx.destinationAccountId);
}

export function getColumnDisplayValue(
  tx: Transaction,
  col: ExcelColumnKey,
  accountNameById: (id?: string) => string,
  isVi = true
): string {
  switch (col) {
    case 'date':
      return (tx.date || '').trim();
    case 'group':
      return getTransactionGroupLabel(tx, isVi);
    case 'category':
      return (tx.category || '').trim() || (isVi ? EXCEL_BLANK_LABEL : EXCEL_BLANK_LABEL_EN);
    case 'amount':
      return String(Math.round(tx.amount));
    case 'account':
      return getTransactionAccountDisplay(tx, accountNameById) || (isVi ? EXCEL_BLANK_LABEL : EXCEL_BLANK_LABEL_EN);
    case 'note': {
      const desc = (tx.description || '').trim();
      return desc || (isVi ? EXCEL_BLANK_LABEL : EXCEL_BLANK_LABEL_EN);
    }
  }
}

export function getDistinctColumnValues(
  txs: Transaction[],
  col: ExcelColumnKey,
  accountNameById: (id?: string) => string,
  isVi = true
): DistinctColumnOption[] {
  const counts = new Map<string, number>();
  for (const tx of txs) {
    const val = getColumnDisplayValue(tx, col, accountNameById, isVi);
    counts.set(val, (counts.get(val) ?? 0) + 1);
  }
  const items = Array.from(counts.entries()).map(([value, count]) => ({ value, count }));
  if (col === 'amount') {
    items.sort((a, b) => Number(b.value) - Number(a.value));
  } else if (col === 'date') {
    items.sort((a, b) => b.value.localeCompare(a.value));
  } else {
    items.sort((a, b) => a.value.localeCompare(b.value, isVi ? 'vi' : 'en'));
  }
  return items;
}

export function applyExcelColumnFilters(
  txs: Transaction[],
  columnFilters: ExcelColumnFilters,
  accountNameById: (id?: string) => string,
  isVi = true
): Transaction[] {
  const entries = (Object.entries(columnFilters) as [ExcelColumnKey, string[] | undefined][]).filter(
    ([, values]) => Array.isArray(values)
  );
  if (entries.length === 0) return txs;

  const sets = entries.map(([col, values]) => ({
    col,
    allowed: new Set(values as string[]),
  }));

  return txs.filter((tx) => {
    for (const { col, allowed } of sets) {
      const val = getColumnDisplayValue(tx, col, accountNameById, isVi);
      if (!allowed.has(val)) return false;
    }
    return true;
  });
}

export function countActiveExcelFilters(columnFilters: ExcelColumnFilters): number {
  return Object.values(columnFilters).filter((vals) => Array.isArray(vals)).length;
}

export function sortTransactionsByColumn(
  txs: Transaction[],
  sortState: ExcelSortState | null,
  accountNameById: (id?: string) => string,
  isVi = true
): Transaction[] {
  if (!sortState) return txs;
  const { column, direction } = sortState;
  const dir = direction === 'asc' ? 1 : -1;
  const locale = isVi ? 'vi' : 'en';

  return [...txs].sort((a, b) => {
    if (column === 'amount') {
      if (a.amount !== b.amount) return (a.amount - b.amount) * dir;
      return b.date.localeCompare(a.date);
    }
    if (column === 'date') {
      const cmp = (a.date || '').localeCompare(b.date || '');
      if (cmp !== 0) return cmp * dir;
      return (b.id || '').localeCompare(a.id || '');
    }
    const av = getColumnDisplayValue(a, column, accountNameById, isVi);
    const bv = getColumnDisplayValue(b, column, accountNameById, isVi);
    const cmp = av.localeCompare(bv, locale);
    if (cmp !== 0) return cmp * dir;
    return b.date.localeCompare(a.date);
  });
}

/**
 * Parses a Vietnamese or international numeric currency string entered directly
 * in an Excel-style cell (e.g. "156.000", "156,000 ₫", "+22000000").
 * Returns a positive finite number or null when invalid.
 */
export function parseExcelAmountInput(raw: string): number | null {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^\d.,-]/g, '');
  if (!cleaned) return null;

  // Strip leading sign — transaction flow determines debit/credit sign
  const unsigned = cleaned.replace(/^-+/, '');
  if (!unsigned) return null;

  // If both . and , exist, treat the last one as decimal separator
  const lastDot = unsigned.lastIndexOf('.');
  const lastComma = unsigned.lastIndexOf(',');
  let normalized = unsigned;

  if (lastDot !== -1 && lastComma !== -1) {
    if (lastComma > lastDot) {
      normalized = unsigned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = unsigned.replace(/,/g, '');
    }
  } else if (lastDot !== -1) {
    // If groups of 3 digits (Vietnamese thousands like 156.000 or 1.250.000), strip dots
    const parts = unsigned.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = unsigned.replace(/\./g, '');
    }
  } else if (lastComma !== -1) {
    const parts = unsigned.split(',');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = unsigned.replace(/,/g, '');
    } else {
      normalized = unsigned.replace(',', '.');
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

export function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value || '').trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export type InlinePatchResult =
  | { ok: true; nextTx: Transaction; changed: boolean }
  | { ok: false; error: string };

export function buildInlinePatchedTransaction(
  tx: Transaction,
  field: ExcelColumnKey,
  rawValue: string,
  accounts: FinancialAccount[],
  isVi = true
): InlinePatchResult {
  const activeAccounts = accounts.filter((a) => a.status === 'active');
  const fallbackAccountId = activeAccounts[0]?.id || accounts[0]?.id;

  if (field === 'date') {
    const nextDate = rawValue.trim();
    if (!isValidIsoDate(nextDate)) {
      return { ok: false, error: isVi ? 'Ngày không hợp lệ (YYYY-MM-DD).' : 'Invalid date (YYYY-MM-DD).' };
    }
    if (nextDate === tx.date) return { ok: true, nextTx: tx, changed: false };
    return { ok: true, nextTx: { ...tx, date: nextDate }, changed: true };
  }

  if (field === 'category') {
    const nextCategory = rawValue.trim();
    if (!nextCategory) {
      return { ok: false, error: isVi ? 'Danh mục không được để trống.' : 'Category is required.' };
    }
    if (nextCategory === tx.category) return { ok: true, nextTx: tx, changed: false };
    return { ok: true, nextTx: { ...tx, category: nextCategory }, changed: true };
  }

  if (field === 'amount') {
    const nextAmount = parseExcelAmountInput(rawValue);
    if (nextAmount === null) {
      return { ok: false, error: isVi ? 'Số tiền phải lớn hơn 0.' : 'Amount must be greater than 0.' };
    }
    if (Math.abs(nextAmount - tx.amount) < 1e-6) {
      return { ok: true, nextTx: tx, changed: false };
    }
    return { ok: true, nextTx: { ...tx, amount: nextAmount }, changed: true };
  }

  if (field === 'note') {
    const nextDesc = rawValue.trim();
    if (nextDesc === (tx.description || '').trim()) {
      return { ok: true, nextTx: tx, changed: false };
    }
    return { ok: true, nextTx: { ...tx, description: nextDesc }, changed: true };
  }

  if (field === 'group') {
    const normalized = rawValue.trim().toLowerCase();
    let targetType: TransactionType | null = null;
    if (normalized === 'expense' || normalized === 'chi') targetType = 'expense';
    else if (normalized === 'income' || normalized === 'thu') targetType = 'income';
    else if (normalized === 'transfer' || normalized === 'asset' || normalized === 'tài sản' || normalized === 'nội bộ') {
      targetType = 'transfer';
    }
    if (!targetType) {
      return { ok: false, error: isVi ? 'Nhóm giao dịch không hợp lệ.' : 'Invalid transaction group.' };
    }
    if (targetType === tx.type) {
      return { ok: true, nextTx: tx, changed: false };
    }

    const currentAccountId = tx.sourceAccountId || tx.destinationAccountId || fallbackAccountId;
    if (targetType === 'expense') {
      return {
        ok: true,
        changed: true,
        nextTx: {
          ...tx,
          type: 'expense',
          sourceAccountId: currentAccountId,
          destinationAccountId: undefined,
        },
      };
    }
    if (targetType === 'income') {
      return {
        ok: true,
        changed: true,
        nextTx: {
          ...tx,
          type: 'income',
          sourceAccountId: undefined,
          destinationAccountId: currentAccountId,
        },
      };
    }
    // transfer: keep existing source and pick a distinct destination if available
    const srcId = tx.sourceAccountId || tx.destinationAccountId || fallbackAccountId;
    const dstId =
      (tx.destinationAccountId && tx.destinationAccountId !== srcId ? tx.destinationAccountId : undefined) ||
      activeAccounts.find((a) => a.id !== srcId)?.id ||
      accounts.find((a) => a.id !== srcId)?.id;
    if (!srcId || !dstId || srcId === dstId) {
      return {
        ok: false,
        error: isVi
          ? 'Cần ít nhất 2 tài khoản khác nhau để chuyển nội bộ.'
          : 'Need at least 2 distinct accounts for a transfer.',
      };
    }
    return {
      ok: true,
      changed: true,
      nextTx: {
        ...tx,
        type: 'transfer',
        sourceAccountId: srcId,
        destinationAccountId: dstId,
      },
    };
  }

  // field === 'account'
  if (tx.type === 'transfer') {
    const [rawSrc, rawDst] = rawValue.split('->').map((s) => s.trim());
    if (rawSrc && rawDst) {
      if (rawSrc === rawDst) {
        return {
          ok: false,
          error: isVi ? 'Tài khoản nguồn và đích phải khác nhau.' : 'Source and destination accounts must differ.',
        };
      }
      if (rawSrc === tx.sourceAccountId && rawDst === tx.destinationAccountId) {
        return { ok: true, nextTx: tx, changed: false };
      }
      return {
        ok: true,
        changed: true,
        nextTx: { ...tx, sourceAccountId: rawSrc, destinationAccountId: rawDst },
      };
    }
    // Single account selected on a transfer updates source if distinct from destination
    const nextId = rawValue.trim();
    if (!nextId) return { ok: false, error: isVi ? 'Chưa chọn tài khoản.' : 'Account required.' };
    if (nextId === tx.sourceAccountId) return { ok: true, nextTx: tx, changed: false };
    if (nextId === tx.destinationAccountId) {
      return {
        ok: false,
        error: isVi ? 'Tài khoản nguồn phải khác tài khoản đích.' : 'Source must differ from destination.',
      };
    }
    return { ok: true, changed: true, nextTx: { ...tx, sourceAccountId: nextId } };
  }

  const nextAccountId = rawValue.trim();
  if (!nextAccountId) {
    return { ok: false, error: isVi ? 'Chưa chọn tài khoản.' : 'Account required.' };
  }
  if (tx.type === 'income' || tx.type === 'refund') {
    if (nextAccountId === tx.destinationAccountId) return { ok: true, nextTx: tx, changed: false };
    return {
      ok: true,
      changed: true,
      nextTx: { ...tx, destinationAccountId: nextAccountId, sourceAccountId: undefined },
    };
  }
  if (nextAccountId === tx.sourceAccountId) return { ok: true, nextTx: tx, changed: false };
  return {
    ok: true,
    changed: true,
    nextTx: { ...tx, sourceAccountId: nextAccountId, destinationAccountId: undefined },
  };
}
