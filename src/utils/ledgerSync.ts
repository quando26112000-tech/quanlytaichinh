import type { CurrencyCode, Transaction, WorkspaceData } from '../types/finance';
import {
  convertCurrency,
  getMonthBudgets,
  isCountableExpense,
  isCountableIncome,
  isLoanFlowTransaction,
  matchesDateRange,
} from './accounting';

export type TransactionMainGroupKey = 'asset' | 'liability' | 'income' | 'expense';

export interface TransactionMainGroup {
  key: TransactionMainGroupKey;
  labelVi: string;
  labelEn: string;
}

export function savingsIdTag(depositId: string): string {
  return `savings-id:${depositId}`;
}

export function savingsEventTag(eventKey: string): string {
  return `savings-event:${eventKey}`;
}

export function loanIdTag(loanId: string): string {
  return `loan-id:${loanId}`;
}

export function investmentIdTag(accountId: string): string {
  return `investment-id:${accountId}`;
}

function findTagValue(tx: Pick<Transaction, 'tags'>, prefix: string): string | null {
  for (const tag of tx.tags || []) {
    if (tag.startsWith(prefix)) {
      const value = tag.slice(prefix.length).trim();
      if (value) return value;
    }
  }
  return null;
}

export function extractLinkedSavingsId(tx: Pick<Transaction, 'tags'>): string | null {
  return findTagValue(tx, 'savings-id:');
}

export function extractLinkedSavingsEvent(tx: Pick<Transaction, 'tags'>): string | null {
  return findTagValue(tx, 'savings-event:');
}

export function extractLinkedLoanId(tx: Pick<Transaction, 'tags'>): string | null {
  return findTagValue(tx, 'loan-id:');
}

export function extractLinkedInvestmentId(tx: Pick<Transaction, 'tags'>): string | null {
  return findTagValue(tx, 'investment-id:');
}

export function classifyTransactionMainGroup(
  tx: Pick<Transaction, 'type' | 'category' | 'tags'>
): TransactionMainGroup {
  const tags = tx.tags || [];
  const catLower = (tx.category || '').toLowerCase();

  if (isLoanFlowTransaction(tx as Transaction)) {
    const isLiability =
      tags.includes('borrow') ||
      tags.includes('repay_borrow') ||
      catLower.includes('đi vay') ||
      catLower.includes('trả nợ');
    if (isLiability) {
      return { key: 'liability', labelVi: 'Nợ phải trả', labelEn: 'Liabilities' };
    }
    return { key: 'asset', labelVi: 'Tài sản', labelEn: 'Assets' };
  }

  if (
    tx.type === 'transfer' ||
    tx.type === 'adjustment' ||
    tags.includes('linked-savings') ||
    tags.includes('investment') ||
    tags.includes('fx-exchange') ||
    tags.includes('internal-transfer-pair')
  ) {
    return { key: 'asset', labelVi: 'Tài sản', labelEn: 'Assets' };
  }

  if (tx.type === 'income' || tx.type === 'refund') {
    return { key: 'income', labelVi: 'Thu', labelEn: 'Income' };
  }

  if (tx.type === 'reversal') {
    return { key: 'asset', labelVi: 'Tài sản', labelEn: 'Assets' };
  }

  return { key: 'expense', labelVi: 'Chi', labelEn: 'Expenses' };
}

export function getSignedTransactionAmount(
  tx: Pick<Transaction, 'type' | 'amount' | 'sourceAccountId' | 'destinationAccountId' | 'tags'>,
  activeAccountId?: string
): number {
  const abs = Math.abs(Number(tx.amount) || 0);
  if (abs === 0) return 0;

  if (tx.type === 'income' || tx.type === 'refund') return abs;
  if (tx.type === 'expense') return -abs;

  if (tx.type === 'transfer' || tx.type === 'adjustment') {
    if (activeAccountId && activeAccountId !== 'all') {
      if (tx.destinationAccountId === activeAccountId && tx.sourceAccountId !== activeAccountId) return abs;
      if (tx.sourceAccountId === activeAccountId && tx.destinationAccountId !== activeAccountId) return -abs;
    }
    if (tx.sourceAccountId && !tx.destinationAccountId) return -abs;
    if (tx.destinationAccountId && !tx.sourceAccountId) return abs;
    return -abs;
  }

  if (tx.type === 'reversal') {
    if (activeAccountId && activeAccountId !== 'all') {
      if (tx.destinationAccountId === activeAccountId && tx.sourceAccountId !== activeAccountId) return abs;
      if (tx.sourceAccountId === activeAccountId && tx.destinationAccountId !== activeAccountId) return -abs;
    }
    return abs;
  }

  return -abs;
}

export interface AccountDiscrepancy {
  accountId: string;
  accountName: string;
  currency: CurrencyCode;
  openingBalance: number;
  ledgerDelta: number;
  expectedBalance: number;
  actualBalance: number;
  diff: number; // actualBalance - expectedBalance
  legacySavingsDelta: number; // unlinked legacy savings cash movement explaining part/all of diff
  explainedByLegacySavings: boolean;
}

/**
 * Compares every active account's currentBalance against openingBalance + sum(posted/approved tx deltas).
 * Uses the exact same FX conversion logic as applyTransactionToAccounts to prevent false positives.
 */
export function computeAccountLedgerDiscrepancies(workspace: WorkspaceData): AccountDiscrepancy[] {
  const activeAccounts = (workspace.accounts || []).filter((a) => a.status === 'active');
  if (activeAccounts.length === 0) return [];

  const accountById = new Map(activeAccounts.map((a) => [a.id, a]));
  const ledgerDeltaById = new Map<string, number>();
  const linkedSavingsTxIds = new Set<string>();

  for (const tx of workspace.transactions || []) {
    const savId = extractLinkedSavingsId(tx);
    if (savId) linkedSavingsTxIds.add(savId);
    if (tx.status !== 'posted' && tx.status !== 'approved') continue;

    const txCurr: CurrencyCode = tx.currency || 'VND';
    const deltaForSource = (accCurrency: CurrencyCode) => {
      if (tx.originalCurrency && tx.originalAmount !== undefined && tx.originalCurrency === accCurrency) {
        return tx.originalAmount;
      }
      return convertCurrency(tx.amount, txCurr, accCurrency);
    };
    const deltaForDestination = (accCurrency: CurrencyCode) => {
      if (tx.targetCurrency && tx.convertedAmount !== undefined && tx.targetCurrency === accCurrency) {
        return tx.convertedAmount;
      }
      if (tx.originalCurrency && tx.originalAmount !== undefined && tx.originalCurrency === accCurrency) {
        return tx.originalAmount;
      }
      return convertCurrency(tx.amount, txCurr, accCurrency);
    };

    if (tx.type === 'income' || tx.type === 'refund') {
      const dst = tx.destinationAccountId ? accountById.get(tx.destinationAccountId) : undefined;
      if (dst) {
        ledgerDeltaById.set(dst.id, (ledgerDeltaById.get(dst.id) ?? 0) + deltaForDestination(dst.currency));
      }
    } else if (tx.type === 'expense') {
      const src = tx.sourceAccountId ? accountById.get(tx.sourceAccountId) : undefined;
      if (src) {
        ledgerDeltaById.set(src.id, (ledgerDeltaById.get(src.id) ?? 0) - deltaForSource(src.currency));
      }
    } else if (tx.type === 'transfer' || tx.type === 'adjustment') {
      if (tx.sourceAccountId && tx.sourceAccountId === tx.destinationAccountId) continue;
      const src = tx.sourceAccountId ? accountById.get(tx.sourceAccountId) : undefined;
      const dst = tx.destinationAccountId ? accountById.get(tx.destinationAccountId) : undefined;
      if (src) {
        ledgerDeltaById.set(src.id, (ledgerDeltaById.get(src.id) ?? 0) - deltaForSource(src.currency));
      }
      if (dst) {
        ledgerDeltaById.set(dst.id, (ledgerDeltaById.get(dst.id) ?? 0) + deltaForDestination(dst.currency));
      }
    }
  }

  // Track legacy savings cash movements that lack linked ledger transactions
  const legacySavingsDeltaById = new Map<string, number>();
  for (const dep of workspace.savingsDeposits || []) {
    if (linkedSavingsTxIds.has(dep.id)) continue;
    if (dep.history && dep.history.length > 0) {
      for (const evt of dep.history) {
        if (!evt.accountId || evt.linkedTxId) continue;
        const acc = accountById.get(evt.accountId);
        if (!acc) continue;
        const amt =
          dep.currency === acc.currency ? evt.amount : convertCurrency(evt.amount, dep.currency, acc.currency);
        const signed = evt.type === 'settle' ? amt : -amt;
        legacySavingsDeltaById.set(acc.id, (legacySavingsDeltaById.get(acc.id) ?? 0) + signed);
      }
    } else if (dep.deductedFromBank === true && dep.bankAccountId) {
      const acc = accountById.get(dep.bankAccountId);
      if (!acc) continue;
      const amt =
        dep.currency === acc.currency ? dep.principal : convertCurrency(dep.principal, dep.currency, acc.currency);
      legacySavingsDeltaById.set(acc.id, (legacySavingsDeltaById.get(acc.id) ?? 0) - amt);
    }
  }

  const results: AccountDiscrepancy[] = [];
  for (const acc of activeAccounts) {
    const ledgerDelta = ledgerDeltaById.get(acc.id) ?? 0;
    const expectedBalance = acc.openingBalance + ledgerDelta;
    const diff = acc.currentBalance - expectedBalance;
    if (Math.abs(diff) < 1) continue;
    const legacySavingsDelta = legacySavingsDeltaById.get(acc.id) ?? 0;
    const explainedByLegacySavings =
      Math.abs(legacySavingsDelta) >= 1 && Math.abs(diff - legacySavingsDelta) < 1;

    results.push({
      accountId: acc.id,
      accountName: acc.name,
      currency: acc.currency,
      openingBalance: acc.openingBalance,
      ledgerDelta,
      expectedBalance,
      actualBalance: acc.currentBalance,
      diff,
      legacySavingsDelta,
      explainedByLegacySavings,
    });
  }

  return results;
}

export function getMonthDateBounds(monthPrefix: string): {
  monthKey: string;
  startDate: string;
  endDate: string;
  prevMonthKey: string;
} {
  const safe = /^\d{4}-\d{2}/.test(monthPrefix) ? monthPrefix.slice(0, 7) : '2026-01';
  const [yStr, mStr] = safe.split('-');
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;
  const lastDay = new Date(year, month, 0).getDate();
  const prevDate = new Date(year, month - 2, 1);
  const prevMonthKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  return {
    monthKey: safe,
    startDate: `${safe}-01`,
    endDate: `${safe}-${String(lastDay).padStart(2, '0')}`,
    prevMonthKey,
  };
}

export interface MonthlyIncomeItem {
  category: string;
  amount: number;
}

export interface MonthlyCategorySpreadsheetRow {
  category: string;
  name: string;
  actual: number;
  budget: number;
  variance: number; // actual - budget (positive = over budget, negative = under budget)
  lastMonthActual: number;
  completedDate: string | null;
}

export interface MonthlySpreadsheetSummary {
  monthKey: string;
  prevMonthKey: string;
  startDate: string;
  endDate: string;
  totalIncome: number;
  totalExpenses: number;
  balance: number;
  expensePct: number;
  balancePct: number;
  incomeItems: MonthlyIncomeItem[];
  categoryRows: MonthlyCategorySpreadsheetRow[];
  totalActual: number;
  totalBudget: number;
  totalVariance: number;
}

export function computeMonthlySpreadsheetSummary(
  workspace: WorkspaceData,
  monthPrefix: string
): MonthlySpreadsheetSummary {
  const { monthKey, startDate, endDate, prevMonthKey } = getMonthDateBounds(monthPrefix);

  const incomeByCategory = new Map<string, number>();
  const actualByCatLower = new Map<string, { label: string; amount: number }>();
  const prevByCatLower = new Map<string, { label: string; amount: number }>();

  let totalIncome = 0;
  let totalExpenses = 0;

  for (const tx of workspace.transactions || []) {
    if (tx.status !== 'posted' && tx.status !== 'approved') continue;
    const inThisMonth = matchesDateRange(tx.date, monthKey);
    const inPrevMonth = matchesDateRange(tx.date, prevMonthKey);
    if (!inThisMonth && !inPrevMonth) continue;

    if (inThisMonth && isCountableIncome(tx)) {
      const cat = (tx.category || 'Khác').trim() || 'Khác';
      incomeByCategory.set(cat, (incomeByCategory.get(cat) ?? 0) + tx.amount);
      totalIncome += tx.amount;
    } else if (isCountableExpense(tx)) {
      const cat = (tx.category || 'Khác').trim() || 'Khác';
      const key = cat.toLowerCase();
      if (inThisMonth) {
        const cur = actualByCatLower.get(key) ?? { label: cat, amount: 0 };
        cur.amount += tx.amount;
        actualByCatLower.set(key, cur);
        totalExpenses += tx.amount;
      } else if (inPrevMonth) {
        const cur = prevByCatLower.get(key) ?? { label: cat, amount: 0 };
        cur.amount += tx.amount;
        prevByCatLower.set(key, cur);
      }
    }
  }

  const incomeItems: MonthlyIncomeItem[] =
    incomeByCategory.size > 0
      ? Array.from(incomeByCategory.entries())
          .map(([category, amount]) => ({ category, amount }))
          .sort((a, b) => b.amount - a.amount)
      : [
          { category: 'Lương chính thức', amount: 0 },
          { category: 'Thu khác', amount: 0 },
        ];

  const monthBudgets = getMonthBudgets(workspace, monthKey);
  const completedMap = workspace.completedBudgetCategoriesByMonth?.[monthKey] || {};

  const seenKeys = new Set<string>();
  const categoryRows: MonthlyCategorySpreadsheetRow[] = [];

  for (const b of monthBudgets) {
    const key = b.category.trim().toLowerCase();
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    const actual = actualByCatLower.get(key)?.amount ?? 0;
    const lastMonthActual = prevByCatLower.get(key)?.amount ?? 0;
    const budget = Math.max(0, Number(b.allocatedAmount) || 0);
    categoryRows.push({
      category: b.category,
      name: b.name || b.category,
      actual,
      budget,
      variance: actual - budget,
      lastMonthActual,
      completedDate: completedMap[key] || null,
    });
  }

  for (const [key, entry] of actualByCatLower.entries()) {
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const lastMonthActual = prevByCatLower.get(key)?.amount ?? 0;
    categoryRows.push({
      category: entry.label,
      name: entry.label,
      actual: entry.amount,
      budget: 0,
      variance: entry.amount,
      lastMonthActual,
      completedDate: completedMap[key] || null,
    });
  }

  for (const [key, entry] of prevByCatLower.entries()) {
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    categoryRows.push({
      category: entry.label,
      name: entry.label,
      actual: 0,
      budget: 0,
      variance: 0,
      lastMonthActual: entry.amount,
      completedDate: completedMap[key] || null,
    });
  }

  const totalActual = categoryRows.reduce((s, r) => s + r.actual, 0);
  const totalBudget = categoryRows.reduce((s, r) => s + r.budget, 0);
  const totalVariance = totalActual - totalBudget;

  const balance = totalIncome - totalExpenses;
  const expensePct = totalIncome > 0 ? Math.round((totalExpenses / totalIncome) * 1000) / 10 : 0;
  const balancePct = totalIncome > 0 ? Math.round((balance / totalIncome) * 1000) / 10 : 0;

  return {
    monthKey,
    prevMonthKey,
    startDate,
    endDate,
    totalIncome,
    totalExpenses,
    balance,
    expensePct,
    balancePct,
    incomeItems,
    categoryRows,
    totalActual,
    totalBudget,
    totalVariance,
  };
}
