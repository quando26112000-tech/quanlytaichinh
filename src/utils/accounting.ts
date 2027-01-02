import type {
  AccountType,
  AccountingPeriod,
  BudgetItem,
  ChartOfAccount,
  CurrencyCode,
  ExpenseGroup,
  FinancialAccount,
  InvoiceItem,
  JournalEntry,
  JournalLine,
  LoanItem,
  Transaction,
  TransactionStatus,
  TransactionType,
  WorkspaceData,
} from '../types/finance';

export const SUPPORTED_CURRENCIES: { code: CurrencyCode; symbol: string; label: string }[] = [
  { code: 'VND', symbol: '₫', label: 'VND (₫)' },
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'SGD', symbol: 'S$', label: 'SGD (S$)' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥)' },
];

export const DEFAULT_FX_RATES_TO_VND: Record<CurrencyCode, number> = {
  VND: 1,
  USD: 25_400,
  EUR: 27_100,
  SGD: 18_900,
  JPY: 168,
};

export function getExchangeRate(from: CurrencyCode, to: CurrencyCode): number {
  if (from === to) return 1;
  const fromInVnd = DEFAULT_FX_RATES_TO_VND[from] ?? 1;
  const toInVnd = DEFAULT_FX_RATES_TO_VND[to] ?? 1;
  const raw = fromInVnd / toInVnd;
  if (raw >= 1) {
    return Math.round(raw * 100) / 100;
  }
  return Number(raw.toPrecision(6));
}

export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  customRate?: number
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to && (customRate === undefined || customRate === 1)) return amount;
  const converted =
    customRate && customRate > 0
      ? amount * customRate
      : (amount * (DEFAULT_FX_RATES_TO_VND[from] ?? 1)) / (DEFAULT_FX_RATES_TO_VND[to] ?? 1);
  if (to === 'VND' || to === 'JPY') {
    return Math.round(converted);
  }
  return Math.round(converted * 100) / 100;
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'VND',
  locale: 'vi-VN' | 'en-US' = 'vi-VN'
): string {
  const isNegative = amount < 0;
  const abs = Math.abs(amount);

  if (currency === 'VND') {
    const formatted = new Intl.NumberFormat(locale, {
      maximumFractionDigits: 0,
    }).format(Math.round(abs));
    return `${isNegative ? '-' : ''}${formatted} ₫`;
  }

  if (currency === 'JPY') {
    const formatted = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'JPY',
      maximumFractionDigits: 0,
    }).format(Math.round(abs));
    return isNegative ? `-${formatted}` : formatted;
  }

  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return isNegative ? `-${formatted}` : formatted;
}

export function formatCompactCurrency(
  amount: number,
  currency: CurrencyCode = 'VND',
  language: 'vi' | 'en' = 'vi'
): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (currency === 'VND') {
    if (abs >= 1_000_000_000) {
      return `${sign}${(abs / 1_000_000_000).toFixed(2).replace(/\.00$/, '')} ${language === 'vi' ? 'tỷ' : 'B'}`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')} ${language === 'vi' ? 'tr' : 'M'}`;
    }
    if (abs >= 1_000) {
      return `${sign}${Math.round(abs / 1_000)}k`;
    }
    return `${sign}${abs} ₫`;
  }
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}k`;
  return formatCurrency(amount, currency);
}

export interface JournalValidationResult {
  isValid: boolean;
  totalDebit: number;
  totalCredit: number;
  difference: number;
  errors: string[];
}

export function validateJournalEntry(
  lines: JournalLine[],
  period?: AccountingPeriod
): JournalValidationResult {
  const errors: string[] = [];
  const totalDebit = lines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0);
  const totalCredit = lines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0);
  const difference = Math.abs(totalDebit - totalCredit);

  if (period && period.status === 'closed') {
    errors.push(`Accounting period "${period.label}" is closed. Posting is prohibited.`);
  }

  if (lines.length < 2) {
    errors.push('Double-entry journal requires at least 2 lines (debit and credit).');
  }

  const hasNegative = lines.some((l) => l.debit < 0 || l.credit < 0);
  if (hasNegative) {
    errors.push('Debit and credit amounts must be non-negative.');
  }

  const hasInvalidLine = lines.some(
    (l) => !l.accountCode || (l.debit === 0 && l.credit === 0) || (l.debit > 0 && l.credit > 0)
  );
  if (hasInvalidLine) {
    errors.push('Each line must select an account and contain either a debit or a credit amount.');
  }

  if (totalDebit <= 0 || totalCredit <= 0) {
    errors.push('Total debit and credit must be greater than zero.');
  }

  if (difference > 0.001) {
    errors.push(`Entry is unbalanced by ${difference.toLocaleString('en-US')}. Total Debit must equal Total Credit.`);
  }

  return {
    isValid: errors.length === 0,
    totalDebit,
    totalCredit,
    difference,
    errors,
  };
}

export function postJournalEntry(
  entry: JournalEntry,
  period?: AccountingPeriod
): JournalEntry {
  if (entry.status === 'posted') {
    throw new Error('Journal entry is already posted and cannot be re-posted.');
  }
  if (entry.status === 'reversed') {
    throw new Error('Reversed journal entries cannot be posted.');
  }
  const validation = validateJournalEntry(entry.lines, period);
  if (!validation.isValid) {
    throw new Error(validation.errors[0]);
  }
  return {
    ...entry,
    status: 'posted',
  };
}

export function createReversalJournalEntry(
  original: JournalEntry,
  reversalDate: string,
  periodId: string,
  newEntryNumber: string
): { updatedOriginal: JournalEntry; reversalEntry: JournalEntry } {
  if (original.status !== 'posted') {
    throw new Error('Only posted journal entries can be reversed.');
  }

  const reversedLines: JournalLine[] = original.lines.map((line, index) => ({
    ...line,
    id: `${original.id}-rev-line-${index + 1}`,
    debit: line.credit,
    credit: line.debit,
    description: `Reversal: ${line.description}`,
  }));

  const reversalEntry: JournalEntry = {
    id: `je-rev-${Date.now()}`,
    entryNumber: newEntryNumber,
    transactionDate: reversalDate,
    postingDate: reversalDate,
    periodId,
    description: `Bút toán đảo cho ${original.entryNumber}: ${original.description}`,
    reference: `REV-${original.entryNumber}`,
    status: 'posted',
    reversedEntryId: original.id,
    lines: reversedLines,
  };

  const updatedOriginal: JournalEntry = {
    ...original,
    status: 'reversed',
  };

  return { updatedOriginal, reversalEntry };
}

export interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  accountNameEn: string;
  category: ChartOfAccount['category'];
  debitTotal: number;
  creditTotal: number;
  endingDebit: number;
  endingCredit: number;
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[];
  totalDebitMovement: number;
  totalCreditMovement: number;
  totalEndingDebit: number;
  totalEndingCredit: number;
  isBalanced: boolean;
}

export function computeTrialBalance(
  chartOfAccounts: ChartOfAccount[],
  journalEntries: JournalEntry[]
): TrialBalanceReport {
  const movementMap = new Map<string, { debit: number; credit: number }>();

  for (const coa of chartOfAccounts) {
    movementMap.set(coa.code, { debit: 0, credit: 0 });
  }

  for (const entry of journalEntries) {
    if (entry.status !== 'posted' && entry.status !== 'reversed') continue;
    for (const line of entry.lines) {
      const current = movementMap.get(line.accountCode) ?? { debit: 0, credit: 0 };
      current.debit += line.debit;
      current.credit += line.credit;
      movementMap.set(line.accountCode, current);
    }
  }

  const rows: TrialBalanceRow[] = chartOfAccounts.map((coa) => {
    const movement = movementMap.get(coa.code) ?? { debit: 0, credit: 0 };
    const openingSigned = coa.normalBalance === 'debit' ? coa.openingBalance : -coa.openingBalance;
    const netSigned = openingSigned + movement.debit - movement.credit;
    const endingDebit = netSigned > 0 ? netSigned : 0;
    const endingCredit = netSigned < 0 ? Math.abs(netSigned) : 0;

    return {
      accountCode: coa.code,
      accountName: coa.name,
      accountNameEn: coa.nameEn,
      category: coa.category,
      debitTotal: movement.debit,
      creditTotal: movement.credit,
      endingDebit,
      endingCredit,
    };
  });

  const totalDebitMovement = rows.reduce((s, r) => s + r.debitTotal, 0);
  const totalCreditMovement = rows.reduce((s, r) => s + r.creditTotal, 0);
  const totalEndingDebit = rows.reduce((s, r) => s + r.endingDebit, 0);
  const totalEndingCredit = rows.reduce((s, r) => s + r.endingCredit, 0);

  return {
    rows: rows.filter((r) => r.debitTotal > 0 || r.creditTotal > 0 || r.endingDebit > 0 || r.endingCredit > 0),
    totalDebitMovement,
    totalCreditMovement,
    totalEndingDebit,
    totalEndingCredit,
    isBalanced: Math.abs(totalEndingDebit - totalEndingCredit) < 0.01,
  };
}

export function calculateInvoiceTotals(invoice: InvoiceItem) {
  const subtotal = invoice.lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  const taxTotal = invoice.lines.reduce(
    (sum, l) => sum + l.quantity * l.unitPrice * (l.taxRatePct / 100),
    0
  );
  const total = Math.max(0, subtotal + taxTotal - invoice.discountAmount);
  const remaining = Math.max(0, total - invoice.paidAmount);
  return { subtotal, taxTotal, total, remaining };
}

export interface WorkspaceFinancialSummary {
  cashBalance: number;
  investmentBalance: number;
  physicalAssetsBookValue: number;
  physicalAssetsMarketValue: number;
  loanReceivables: number;
  totalAssets: number;
  creditCardLiabilities: number;
  accountOverdraftLiabilities: number;
  loanLiabilities: number;
  totalLiabilities: number;
  netWorth: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  netCashFlow: number;
  receivablesOutstanding: number;
  payablesOutstanding: number;
  pendingApprovalsCount: number;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentYearMonth(): string {
  return getTodayIsoDate().slice(0, 7);
}

export function getCurrentYear(): string {
  return getTodayIsoDate().slice(0, 4);
}

export function getTrailingMonthKeys(endMonthKey: string, count = 6): string[] {
  const [yrStr, moStr] = endMonthKey.split('-');
  const baseYear = Number(yrStr) || new Date().getFullYear();
  const baseMonth = Number(moStr) || new Date().getMonth() + 1;
  const result: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const dt = new Date(baseYear, baseMonth - 1 - offset, 1);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    result.push(`${y}-${m}`);
  }
  return result;
}

export function matchesDateRange(dateStr: string, dateRange: string): boolean {
  if (!dateRange || dateRange === 'years' || dateRange === 'all') {
    return true;
  }
  const quarterMatch = /^(\d{4})-Q([1-4])$/.exec(dateRange);
  if (quarterMatch) {
    const [, qYear, qNumStr] = quarterMatch;
    const qNum = Number(qNumStr);
    const startMonth = (qNum - 1) * 3 + 1;
    return [startMonth, startMonth + 1, startMonth + 2].some((m) =>
      dateStr.startsWith(`${qYear}-${String(m).padStart(2, '0')}`)
    );
  }
  return dateStr.startsWith(dateRange);
}

export function formatShortAccountName(account?: Pick<FinancialAccount, 'name' | 'type' | 'institution'> | null): string {
  if (!account) return '—';
  const inst = (account.institution || '').trim();
  const name = (account.name || '').trim();

  if (account.type === 'cash') {
    if (!inst || inst.toLowerCase().includes('tiền mặt') || name.toLowerCase().includes('tiền mặt')) {
      return 'Tiền mặt';
    }
    return inst;
  }

  if (inst) {
    if (inst.toLowerCase().includes('ssi')) return 'SSI';
    if (inst.toLowerCase().includes('hsbc')) return 'HSBC';
    if (inst.toLowerCase().includes('tpbank')) return 'TPBank';
    return inst.split('/')[0].trim();
  }

  if (name.includes('—')) {
    return name.split('—')[0].trim();
  }

  return name;
}

export function resolveExpenseCoaCode(
  category: string,
  chartOfAccounts: ChartOfAccount[]
): string {
  const norm = category.toLowerCase();
  const hasCode = (code: string) => chartOfAccounts.some((c) => c.code === code);

  if ((norm.includes('nhà') || norm.includes('thuê') || norm.includes('housing') || norm.includes('căn hộ')) && hasCode('6421')) {
    return '6421';
  }
  if ((norm.includes('ăn') || norm.includes('thực phẩm') || norm.includes('cà phê') || norm.includes('food') || norm.includes('dining')) && hasCode('6422')) {
    return '6422';
  }
  if ((norm.includes('di chuyển') || norm.includes('xăng') || norm.includes('xe') || norm.includes('transport') || norm.includes('vé')) && hasCode('6423')) {
    return '6423';
  }
  if ((norm.includes('tiện ích') || norm.includes('điện') || norm.includes('nước') || norm.includes('internet') || norm.includes('hóa đơn') || norm.includes('utilities')) && hasCode('6424')) {
    return '6424';
  }
  if ((norm.includes('giáo dục') || norm.includes('sức khỏe') || norm.includes('khám') || norm.includes('học') || norm.includes('education') || norm.includes('health')) && hasCode('6425')) {
    return '6425';
  }

  return (
    chartOfAccounts.find((c) => c.code === '642')?.code ||
    chartOfAccounts.find((c) => c.category === 'expense')?.code ||
    '642'
  );
}

export function createJournalEntryFromTransaction(
  tx: Transaction,
  workspace: WorkspaceData
): JournalEntry | null {
  if (tx.status !== 'posted' && tx.status !== 'approved') return null;
  if (tx.type !== 'income' && tx.type !== 'expense' && tx.type !== 'transfer' && tx.type !== 'refund') {
    return null;
  }

  const findAccountCode = (accId?: string, fallback = '112') => {
    const acc = workspace.accounts.find((a) => a.id === accId);
    return acc?.ledgerAccountCode || (acc?.type === 'cash' ? '111' : acc?.type === 'credit_card' ? '331' : fallback);
  };
  const findCoaName = (code: string, fallback: string) =>
    workspace.chartOfAccounts.find((c) => c.code === code)?.name || fallback;

  const period =
    workspace.periods.find((p) => p.status === 'open' && tx.date >= p.startDate && tx.date <= p.endDate) ||
    workspace.periods.find((p) => tx.date >= p.startDate && tx.date <= p.endDate) ||
    workspace.periods.find((p) => p.status === 'open') ||
    workspace.periods[0];

  let debitCode = '642';
  let creditCode = '112';

  if (isLoanFlowTransaction(tx)) {
    const lowerCat = tx.category.trim().toLowerCase();
    const isLendSide =
      tx.tags?.includes('lend') ||
      tx.tags?.includes('collect_lend') ||
      lowerCat === 'cho vay' ||
      lowerCat === 'thu hồi cho vay';
    const loanAccountCode = isLendSide ? '138' : '341';
    if (tx.type === 'expense') {
      debitCode = loanAccountCode;
      creditCode = findAccountCode(tx.sourceAccountId, '112');
    } else if (tx.type === 'income' || tx.type === 'refund') {
      debitCode = findAccountCode(tx.destinationAccountId, '112');
      creditCode = loanAccountCode;
    } else if (tx.type === 'transfer') {
      debitCode = findAccountCode(tx.destinationAccountId, '112');
      creditCode = findAccountCode(tx.sourceAccountId, '112');
    }
  } else if (tx.type === 'income' || tx.type === 'refund') {
    debitCode = findAccountCode(tx.destinationAccountId, '112');
    creditCode = workspace.chartOfAccounts.find((c) => c.category === 'revenue')?.code || '511';
  } else if (tx.type === 'expense') {
    debitCode = resolveExpenseCoaCode(tx.category, workspace.chartOfAccounts);
    creditCode = findAccountCode(tx.sourceAccountId, '112');
  } else if (tx.type === 'transfer') {
    debitCode = findAccountCode(tx.destinationAccountId, '112');
    creditCode = findAccountCode(tx.sourceAccountId, '112');
  }

  const baseId = `je-tx-${tx.id}`;
  return {
    id: baseId,
    entryNumber: `JE-${tx.referenceNumber}`,
    transactionDate: tx.date,
    postingDate: tx.date,
    periodId: period?.id || `per-${getCurrentYearMonth()}`,
    description: tx.counterparty?.trim()
      ? `${tx.description} (${tx.counterparty.trim()})`
      : tx.description || tx.category || '',
    reference: tx.referenceNumber,
    status: 'posted',
    lines: [
      {
        id: `${baseId}-1`,
        accountCode: debitCode,
        accountName: findCoaName(debitCode, `TK ${debitCode}`),
        debit: tx.amount,
        credit: 0,
        currency: tx.currency,
        description: tx.category,
        costCenter: tx.costCenter,
        project: tx.project,
      },
      {
        id: `${baseId}-2`,
        accountCode: creditCode,
        accountName: findCoaName(creditCode, `TK ${creditCode}`),
        debit: 0,
        credit: tx.amount,
        currency: tx.currency,
        description: tx.category,
        costCenter: tx.costCenter,
        project: tx.project,
      },
    ],
  };
}

export function computeWorkspaceSummary(
  workspace: WorkspaceData,
  currentMonthPrefix = getCurrentYearMonth()
): WorkspaceFinancialSummary {
  const activeAccounts = workspace.accounts.filter((a) => a.status === 'active');
  const toWsCurrency = (bal: number, accCurrency: CurrencyCode) =>
    accCurrency === workspace.currency ? bal : convertCurrency(bal, accCurrency, workspace.currency);

  const activeSavingsDepositsTotal = (workspace.savingsDeposits ?? [])
    .filter((d) => d.status === 'active' && d.principal > 0)
    .reduce((sum, d) => sum + toWsCurrency(d.principal, d.currency), 0);

  const cashBalance =
    activeAccounts
      .filter((a) => a.type === 'cash' || a.type === 'bank' || a.type === 'savings' || a.type === 'ewallet')
      .reduce((sum, a) => sum + Math.max(0, toWsCurrency(a.currentBalance, a.currency)), 0) +
    activeSavingsDepositsTotal;

  const investmentBalance = activeAccounts
    .filter((a) => a.type === 'investment')
    .reduce((sum, a) => sum + Math.max(0, toWsCurrency(a.currentBalance, a.currency)), 0);

  const otherPositiveAccountBalance = activeAccounts
    .filter((a) => a.type === 'other')
    .reduce((sum, a) => sum + Math.max(0, toWsCurrency(a.currentBalance, a.currency)), 0);

  const activePhysicalAssets = workspace.assets.filter((a) => a.status === 'active' && a.carryingValue > 0);
  const physicalAssetsBookValue = activePhysicalAssets.reduce((sum, a) => sum + Math.max(0, a.carryingValue), 0);
  const physicalAssetsMarketValue = activePhysicalAssets.reduce((sum, a) => sum + Math.max(0, a.marketValue), 0);

  const effectiveLoans = computeEffectiveLoans(workspace);
  const loanReceivables = effectiveLoans
    .filter((l) => l.direction === 'lend')
    .reduce((sum, l) => sum + Math.max(0, l.principalRemaining), 0);

  const totalAssets =
    cashBalance +
    investmentBalance +
    otherPositiveAccountBalance +
    physicalAssetsBookValue +
    loanReceivables;

  const creditCardLiabilities = activeAccounts
    .filter((a) => a.type === 'credit_card' || (a.type === 'loan' && a.currentBalance < 0))
    .reduce((sum, a) => sum + toWsCurrency(Math.abs(Math.min(0, a.currentBalance)), a.currency), 0);

  const accountOverdraftLiabilities = activeAccounts
    .filter((a) => a.type !== 'credit_card' && a.type !== 'loan' && a.currentBalance < 0)
    .reduce((sum, a) => sum + toWsCurrency(Math.abs(a.currentBalance), a.currency), 0);

  const loanLiabilities = effectiveLoans
    .filter((l) => l.direction !== 'lend')
    .reduce((sum, l) => sum + Math.max(0, l.principalRemaining), 0);
  const totalLiabilities = creditCardLiabilities + accountOverdraftLiabilities + loanLiabilities;
  const netWorth = totalAssets - totalLiabilities;

  const postedCurrentMonthTx = workspace.transactions.filter(
    (t) =>
      (t.status === 'posted' || t.status === 'approved') &&
      matchesDateRange(t.date, currentMonthPrefix)
  );

  // Internal transfers (including paired CSV legs) are strictly excluded from Income and Expense totals
  const monthlyIncome = postedCurrentMonthTx
    .filter((t) => isCountableIncome(t))
    .reduce((sum, t) => sum + t.amount, 0);

  const monthlyExpenses = postedCurrentMonthTx
    .filter((t) => isCountableExpense(t))
    .reduce((sum, t) => sum + t.amount, 0);

  const netCashFlow = monthlyIncome - monthlyExpenses;

  const receivablesOutstanding = workspace.invoices
    .filter((i) => i.direction === 'receivable' && i.status !== 'cancelled' && i.status !== 'draft')
    .reduce((sum, i) => sum + calculateInvoiceTotals(i).remaining, 0);

  const payablesOutstanding = workspace.invoices
    .filter((i) => i.direction === 'payable' && i.status !== 'cancelled' && i.status !== 'draft')
    .reduce((sum, i) => sum + calculateInvoiceTotals(i).remaining, 0);

  const pendingApprovalsCount = workspace.approvals.filter((a) => a.status === 'pending').length;

  return {
    cashBalance,
    investmentBalance,
    physicalAssetsBookValue,
    physicalAssetsMarketValue,
    loanReceivables,
    totalAssets,
    creditCardLiabilities,
    accountOverdraftLiabilities,
    loanLiabilities,
    totalLiabilities,
    netWorth,
    monthlyIncome,
    monthlyExpenses,
    netCashFlow,
    receivablesOutstanding,
    payablesOutstanding,
    pendingApprovalsCount,
  };
}

export function applyTransactionToAccounts(
  accounts: WorkspaceData['accounts'],
  tx: Pick<
    Transaction,
    | 'type'
    | 'amount'
    | 'sourceAccountId'
    | 'destinationAccountId'
    | 'currency'
    | 'originalAmount'
    | 'originalCurrency'
    | 'convertedAmount'
    | 'targetCurrency'
  >
): WorkspaceData['accounts'] {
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

  return accounts.map((acc) => {
    if (tx.type === 'income' || tx.type === 'refund') {
      if (acc.id === tx.destinationAccountId) {
        const delta = deltaForDestination(acc.currency);
        return {
          ...acc,
          currentBalance: acc.currentBalance + delta,
          availableBalance: acc.availableBalance + delta,
        };
      }
      return acc;
    }

    if (tx.type === 'expense') {
      if (acc.id === tx.sourceAccountId) {
        const delta = deltaForSource(acc.currency);
        return {
          ...acc,
          currentBalance: acc.currentBalance - delta,
          availableBalance: acc.availableBalance - delta,
        };
      }
      return acc;
    }

    if (tx.type === 'transfer') {
      if (acc.id === tx.sourceAccountId && acc.id === tx.destinationAccountId) {
        return acc;
      }
      if (acc.id === tx.sourceAccountId) {
        const delta = deltaForSource(acc.currency);
        return {
          ...acc,
          currentBalance: acc.currentBalance - delta,
          availableBalance: acc.availableBalance - delta,
        };
      }
      if (acc.id === tx.destinationAccountId) {
        const delta = deltaForDestination(acc.currency);
        return {
          ...acc,
          currentBalance: acc.currentBalance + delta,
          availableBalance: acc.availableBalance + delta,
        };
      }
      return acc;
    }

    if (tx.type === 'adjustment') {
      if (acc.id === tx.destinationAccountId) {
        const delta = deltaForDestination(acc.currency);
        return {
          ...acc,
          currentBalance: acc.currentBalance + delta,
          availableBalance: acc.availableBalance + delta,
        };
      }
      if (acc.id === tx.sourceAccountId) {
        const delta = deltaForSource(acc.currency);
        return {
          ...acc,
          currentBalance: acc.currentBalance - delta,
          availableBalance: acc.availableBalance - delta,
        };
      }
    }

    return acc;
  });
}

/**
 * Pure inverse of applyTransactionToAccounts: removes a posted transaction's exact
 * balance impact when deleting rows from the ledger.
 */
export function reverseTransactionFromAccounts(
  accounts: WorkspaceData['accounts'],
  tx: Pick<
    Transaction,
    | 'type'
    | 'amount'
    | 'status'
    | 'sourceAccountId'
    | 'destinationAccountId'
    | 'currency'
    | 'originalAmount'
    | 'originalCurrency'
    | 'convertedAmount'
    | 'targetCurrency'
  >
): WorkspaceData['accounts'] {
  if (tx.status !== 'posted' && tx.status !== 'approved') return accounts;

  if (tx.type === 'income' || tx.type === 'refund') {
    return applyTransactionToAccounts(accounts, {
      type: 'expense',
      amount: tx.amount,
      currency: tx.currency,
      originalAmount: tx.originalAmount,
      originalCurrency: tx.originalCurrency,
      sourceAccountId: tx.destinationAccountId,
    });
  }

  if (tx.type === 'expense') {
    return applyTransactionToAccounts(accounts, {
      type: 'income',
      amount: tx.amount,
      currency: tx.currency,
      originalAmount: tx.originalAmount,
      originalCurrency: tx.originalCurrency,
      destinationAccountId: tx.sourceAccountId,
    });
  }

  if (tx.type === 'transfer') {
    return applyTransactionToAccounts(accounts, {
      type: 'transfer',
      amount: tx.amount,
      currency: tx.currency,
      originalAmount: tx.convertedAmount ?? tx.originalAmount,
      originalCurrency: tx.targetCurrency ?? tx.originalCurrency,
      convertedAmount: tx.originalAmount ?? tx.amount,
      targetCurrency: tx.originalCurrency ?? tx.currency,
      sourceAccountId: tx.destinationAccountId,
      destinationAccountId: tx.sourceAccountId,
    });
  }

  if (tx.type === 'adjustment') {
    return applyTransactionToAccounts(accounts, {
      type: 'adjustment',
      amount: tx.amount,
      currency: tx.currency,
      originalAmount: tx.originalAmount,
      originalCurrency: tx.originalCurrency,
      convertedAmount: tx.convertedAmount,
      targetCurrency: tx.targetCurrency,
      sourceAccountId: tx.destinationAccountId,
      destinationAccountId: tx.sourceAccountId,
    });
  }

  return accounts;
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  const base = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : new Date();
  const targetDay = base.getDate();
  const next = new Date(base.getFullYear(), base.getMonth() + months, 1);
  const daysInMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(targetDay, daysInMonth));
  const y = next.getFullYear();
  const mo = String(next.getMonth() + 1).padStart(2, '0');
  const d = String(next.getDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

export interface AmortizationRow {
  monthIndex: number;
  beginningBalance: number;
  payment: number;
  principalPortion: number;
  interestPortion: number;
  endingBalance: number;
  status: 'paid' | 'upcoming';
}

export function generateLoanSchedule(
  principalOriginal: number,
  annualInterestRate: number,
  termMonths: number,
  monthsPaid: number
): AmortizationRow[] {
  const monthlyRate = annualInterestRate / 100 / 12;
  const fixedPayment =
    monthlyRate === 0
      ? principalOriginal / termMonths
      : (principalOriginal * (monthlyRate * Math.pow(1 + monthlyRate, termMonths))) /
        (Math.pow(1 + monthlyRate, termMonths) - 1);

  const rows: AmortizationRow[] = [];
  let balance = principalOriginal;

  for (let m = 1; m <= termMonths; m++) {
    const interestPortion = Math.round(balance * monthlyRate);
    let principalPortion = Math.round(fixedPayment - interestPortion);
    if (m === termMonths || principalPortion > balance) {
      principalPortion = Math.round(balance);
    }
    const payment = principalPortion + interestPortion;
    const endingBalance = Math.max(0, Math.round(balance - principalPortion));

    rows.push({
      monthIndex: m,
      beginningBalance: Math.round(balance),
      payment,
      principalPortion,
      interestPortion,
      endingBalance,
      status: m <= monthsPaid ? 'paid' : 'upcoming',
    });

    balance = endingBalance;
    if (balance <= 0) break;
  }

  return rows;
}

export function getAvailableMonths(workspace: WorkspaceData): string[] {
  const monthSet = new Set<string>([getCurrentYearMonth()]);

  for (const tx of workspace.transactions) {
    if (tx.date && tx.date.length >= 7) {
      monthSet.add(tx.date.slice(0, 7));
    }
  }
  for (const period of workspace.periods) {
    if (period.startDate && period.startDate.length >= 7) {
      monthSet.add(period.startDate.slice(0, 7));
    }
  }

  return Array.from(monthSet).sort((a, b) => b.localeCompare(a));
}

export interface ExpenseCategoryBreakdownItem {
  category: string;
  coaCode: string;
  coaName: string;
  expenseGroup: ExpenseGroup;
  amount: number;
  count: number;
  pctOfExpenses: number;
  pctOfIncome: number;
}

export function computeExpenseBreakdownByCategory(
  workspace: WorkspaceData,
  dateRange: string
): ExpenseCategoryBreakdownItem[] {
  const postedInRange = workspace.transactions.filter(
    (t) =>
      (t.status === 'posted' || t.status === 'approved') &&
      matchesDateRange(t.date, dateRange)
  );

  const totalIncome = postedInRange
    .filter((t) => isCountableIncome(t))
    .reduce((sum, t) => sum + t.amount, 0);

  const expenseTxs = postedInRange.filter((t) => isCountableExpense(t));
  const totalExpenses = expenseTxs.reduce((sum, t) => sum + t.amount, 0);

  const grouped = new Map<string, { amount: number; count: number }>();
  for (const tx of expenseTxs) {
    const key = tx.category || 'Khác';
    const prev = grouped.get(key) ?? { amount: 0, count: 0 };
    grouped.set(key, {
      amount: prev.amount + tx.amount,
      count: prev.count + 1,
    });
  }

  const inferGroup = (category: string): ExpenseGroup => {
    const matchedBudget = workspace.budgets.find(
      (b) => b.category.toLowerCase() === category.toLowerCase()
    );
    if (matchedBudget?.expenseGroup) return matchedBudget.expenseGroup;
    const norm = category.toLowerCase();
    if (
      norm.includes('nhà') ||
      norm.includes('ăn') ||
      norm.includes('di chuyển') ||
      norm.includes('tiện ích') ||
      norm.includes('sức khỏe') ||
      norm.includes('hóa đơn') ||
      norm.includes('thuê')
    ) {
      return 'essential';
    }
    if (norm.includes('đầu tư') || norm.includes('tiết kiệm') || norm.includes('tích lũy')) {
      return 'savings';
    }
    return 'lifestyle';
  };

  return Array.from(grouped.entries())
    .map(([category, info]) => {
      const coaCode = resolveExpenseCoaCode(category, workspace.chartOfAccounts);
      const coa = workspace.chartOfAccounts.find((c) => c.code === coaCode);
      return {
        category,
        coaCode,
        coaName: coa?.name || category,
        expenseGroup: inferGroup(category),
        amount: info.amount,
        count: info.count,
        pctOfExpenses: totalExpenses > 0 ? Math.round((info.amount / totalExpenses) * 1000) / 10 : 0,
        pctOfIncome: totalIncome > 0 ? Math.round((info.amount / totalIncome) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export interface MonthlyAllocationItem {
  budget: BudgetItem;
  coaCode: string;
  expenseGroup: ExpenseGroup;
  actualSpentInMonth: number;
  allocatedAmount: number;
  remaining: number;
  utilizationPct: number;
  pctOfSalary: number;
  isOverBudget: boolean;
}

export interface MonthlyAllocationSummary {
  monthPrefix: string;
  incomeActual: number;
  salaryBase: number;
  actualExpenses: number;
  netSavings: number;
  savingsRatePct: number;
  totalAllocated: number;
  unallocatedAmount: number;
  allocatedPct: number;
  items: MonthlyAllocationItem[];
}

export function computeMonthlyAllocationSummary(
  workspace: WorkspaceData,
  monthPrefix: string,
  overrideSalary?: number
): MonthlyAllocationSummary {
  const postedInMonth = workspace.transactions.filter(
    (t) =>
      (t.status === 'posted' || t.status === 'approved') &&
      matchesDateRange(t.date, monthPrefix)
  );

  const incomeActual = postedInMonth
    .filter((t) => isSalaryAllocationIncome(t))
    .reduce((sum, t) => sum + t.amount, 0);

  const actualExpenses = postedInMonth
    .filter((t) => isCountableExpense(t))
    .reduce((sum, t) => sum + t.amount, 0);

  const salaryBase =
    overrideSalary !== undefined && overrideSalary > 0
      ? overrideSalary
      : incomeActual > 0
        ? incomeActual
        : 0;

  const spentByCategory = new Map<string, number>();
  for (const tx of postedInMonth) {
    if (!isCountableExpense(tx)) continue;
    const cat = tx.category.toLowerCase();
    spentByCategory.set(cat, (spentByCategory.get(cat) ?? 0) + tx.amount);
  }

  const activeBudgets = getMonthBudgets(workspace, monthPrefix);
  const items: MonthlyAllocationItem[] = activeBudgets.map((budget) => {
    const actualSpentInMonth = spentByCategory.get(budget.category.toLowerCase()) ?? 0;
    const coaCode = budget.coaCode || resolveExpenseCoaCode(budget.category, workspace.chartOfAccounts);
    const expenseGroup: ExpenseGroup = budget.expenseGroup || 'essential';
    const remaining = budget.allocatedAmount - actualSpentInMonth;
    const utilizationPct =
      budget.allocatedAmount > 0 ? Math.round((actualSpentInMonth / budget.allocatedAmount) * 100) : 0;
    const pctOfSalary =
      salaryBase > 0 ? Math.round((budget.allocatedAmount / salaryBase) * 1000) / 10 : 0;

    return {
      budget,
      coaCode,
      expenseGroup,
      actualSpentInMonth,
      allocatedAmount: budget.allocatedAmount,
      remaining,
      utilizationPct,
      pctOfSalary,
      isOverBudget: actualSpentInMonth > budget.allocatedAmount,
    };
  });

  const totalAllocated = items.reduce((sum, i) => sum + i.allocatedAmount, 0);
  const unallocatedAmount = salaryBase - totalAllocated;
  const allocatedPct = salaryBase > 0 ? Math.round((totalAllocated / salaryBase) * 1000) / 10 : 0;
  const netSavings = incomeActual - actualExpenses;
  const savingsRatePct =
    incomeActual > 0 ? Math.round((netSavings / incomeActual) * 1000) / 10 : 0;

  return {
    monthPrefix,
    incomeActual,
    salaryBase,
    actualExpenses,
    netSavings,
    savingsRatePct,
    totalAllocated,
    unallocatedAmount,
    allocatedPct,
    items,
  };
}

/**
 * Shared single source of truth for both "Phân bổ lương → Bảng thiết lập tỷ lệ phân bổ"
 * and "Thu & Chi → Phân bổ theo danh mục" (read-only mirror, without % salary column).
 */
export function buildMonthlyAllocationRows(
  workspace: WorkspaceData,
  monthPrefix: string,
  periodFilter: 'all' | 'monthly' | 'annual' = 'all'
): MonthlyAllocationItem[] {
  const liveAllocation = computeMonthlyAllocationSummary(workspace, monthPrefix);
  const existingKeys = new Set(
    liveAllocation.items.map((item) => item.budget.category.trim().toLowerCase())
  );

  const spentByCategory = new Map<string, number>();
  for (const tx of workspace.transactions) {
    if (tx.status !== 'posted' && tx.status !== 'approved') continue;
    if (!isCountableExpense(tx)) continue;
    if (!matchesDateRange(tx.date, monthPrefix)) continue;
    const key = tx.category.trim().toLowerCase();
    spentByCategory.set(key, (spentByCategory.get(key) ?? 0) + tx.amount);
  }

  const starterVirtualItems: MonthlyAllocationItem[] =
    periodFilter === 'annual'
      ? []
      : STARTER_LIFE_BUDGETS.filter(
          (tpl) => !existingKeys.has(tpl.category.trim().toLowerCase())
        ).map((tpl, idx) => {
          const spent = spentByCategory.get(tpl.category.trim().toLowerCase()) ?? 0;
          return {
            budget: {
              id: `virtual-starter-${idx}`,
              name: tpl.name,
              category: tpl.category,
              expenseGroup: tpl.expenseGroup,
              period: 'monthly' as const,
              scope: 'category' as const,
              allocatedAmount: 0,
              spentAmount: 0,
              alertThresholdPct: 85,
            },
            coaCode: '',
            expenseGroup: tpl.expenseGroup,
            actualSpentInMonth: spent,
            allocatedAmount: 0,
            remaining: -spent,
            utilizationPct: 0,
            pctOfSalary: 0,
            isOverBudget: false,
          };
        });

  const combined = [
    ...liveAllocation.items.filter(
      (item) => periodFilter === 'all' || item.budget.period === periodFilter
    ),
    ...starterVirtualItems,
  ];

  const order = workspace.budgetCategoryOrder;
  if (!order || order.length === 0) return combined;

  const rankMap = new Map<string, number>();
  order.forEach((cat, idx) => {
    const key = cat.trim().toLowerCase();
    if (key && !rankMap.has(key)) rankMap.set(key, idx);
  });

  return combined
    .map((item, originalIdx) => ({
      item,
      originalIdx,
      rank: rankMap.get(item.budget.category.trim().toLowerCase()) ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.originalIdx - b.originalIdx))
    .map((entry) => entry.item);
}

/**
 * Pure helper to move an allocation category from fromIndex to toIndex.
 */
export function reorderAllocationCategoryKeys(
  currentKeys: string[],
  fromIndex: number,
  toIndex: number
): string[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= currentKeys.length ||
    toIndex >= currentKeys.length ||
    fromIndex === toIndex
  ) {
    return [...currentKeys];
  }
  const next = [...currentKeys];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export interface SalaryMonthCategoryRow {
  category: string;
  coaCode: string;
  expenseGroup: ExpenseGroup;
  spent: number;
  allocated: number;
  remaining: number;
  pctOfSalary: number;
  utilizationPct: number;
  txCount: number;
  isOverBudget: boolean;
}

export interface SalaryMonthGroupStat {
  key: 'essential' | 'lifestyle' | 'savings';
  targetPct: number;
  targetAmount: number;
  actualAmount: number;
  pctOfSalary: number;
}

export interface SalaryMonthSnapshot {
  monthPrefix: string;
  salaryBase: number;
  salarySource: 'override' | 'plan' | 'actual' | 'none';
  incomeActual: number;
  actualExpenses: number;
  remainingSpendable: number;
  spentPctOfSalary: number;
  savingsActual: number;
  savingsRatePct: number;
  daysInMonth: number;
  daysElapsed: number;
  daysRemaining: number;
  dailySafeSpend: number;
  avgDailySpend: number;
  paceStatus: 'healthy' | 'caution' | 'over';
  txCount: number;
  groups: SalaryMonthGroupStat[];
  categories: SalaryMonthCategoryRow[];
  summary: MonthlyAllocationSummary;
}

export function computeSalaryMonthSnapshot(
  workspace: WorkspaceData,
  monthPrefix: string,
  overrideSalary?: number,
  todayIso: string = getTodayIsoDate()
): SalaryMonthSnapshot {
  const normalizedMonth = monthPrefix.slice(0, 7);
  const postedInMonth = workspace.transactions.filter(
    (t) =>
      (t.status === 'posted' || t.status === 'approved') &&
      matchesDateRange(t.date, normalizedMonth)
  );

  const incomeActual = postedInMonth
    .filter((t) => isSalaryAllocationIncome(t))
    .reduce((sum, t) => sum + t.amount, 0);

  const actualExpenses = postedInMonth
    .filter((t) => isCountableExpense(t))
    .reduce((sum, t) => sum + t.amount, 0);

  let salaryBase = 0;
  let salarySource: SalaryMonthSnapshot['salarySource'] = 'none';
  if (overrideSalary !== undefined && overrideSalary > 0) {
    salaryBase = overrideSalary;
    salarySource = 'override';
  } else if (incomeActual > 0) {
    salaryBase = incomeActual;
    salarySource = 'actual';
  }

  const summary = computeMonthlyAllocationSummary(workspace, normalizedMonth, salaryBase > 0 ? salaryBase : undefined);

  const [yrStr, moStr] = normalizedMonth.split('-');
  const yr = Number(yrStr) || Number(todayIso.slice(0, 4));
  const mo = Number(moStr) || Number(todayIso.slice(5, 7));
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const currentMonth = todayIso.slice(0, 7);
  let daysElapsed = daysInMonth;
  let daysRemaining = 0;
  if (normalizedMonth === currentMonth) {
    const dayOfMonth = Math.min(daysInMonth, Math.max(1, Number(todayIso.slice(8, 10)) || 1));
    daysElapsed = dayOfMonth;
    daysRemaining = Math.max(1, daysInMonth - dayOfMonth + 1);
  } else if (normalizedMonth > currentMonth) {
    daysElapsed = 0;
    daysRemaining = daysInMonth;
  }

  const remainingSpendable = salaryBase - actualExpenses;
  const spentPctOfSalary = salaryBase > 0 ? Math.round((actualExpenses / salaryBase) * 1000) / 10 : 0;
  const savingsActual = Math.max(0, salaryBase - actualExpenses);
  const savingsRatePct =
    salaryBase > 0 ? Math.round(((salaryBase - actualExpenses) / salaryBase) * 1000) / 10 : 0;
  const dailySafeSpend =
    remainingSpendable > 0 && daysRemaining > 0 ? Math.floor(remainingSpendable / daysRemaining) : 0;
  const avgDailySpend = daysElapsed > 0 ? Math.round(actualExpenses / daysElapsed) : 0;

  let paceStatus: SalaryMonthSnapshot['paceStatus'] = 'healthy';
  if (salaryBase > 0) {
    if (actualExpenses > salaryBase) {
      paceStatus = 'over';
    } else {
      const expectedRatio = daysInMonth > 0 ? daysElapsed / daysInMonth : 1;
      const actualRatio = actualExpenses / salaryBase;
      if (spentPctOfSalary >= 85 || (daysElapsed > 0 && actualRatio > expectedRatio + 0.15)) {
        paceStatus = 'caution';
      }
    }
  }

  const budgetByCat = new Map<string, BudgetItem>();
  for (const b of workspace.budgets) {
    budgetByCat.set(b.category.trim().toLowerCase(), b);
  }

  const spentMap = new Map<string, { label: string; spent: number; txCount: number }>();
  for (const tx of postedInMonth) {
    if (!isCountableExpense(tx)) continue;
    const key = tx.category.trim().toLowerCase();
    const prev = spentMap.get(key);
    if (prev) {
      prev.spent += tx.amount;
      prev.txCount += 1;
    } else {
      spentMap.set(key, { label: tx.category, spent: tx.amount, txCount: 1 });
    }
  }

  const allCategoryKeys = new Set<string>([...spentMap.keys(), ...budgetByCat.keys()]);
  const categories: SalaryMonthCategoryRow[] = Array.from(allCategoryKeys)
    .map((key) => {
      const spentInfo = spentMap.get(key);
      const budget = budgetByCat.get(key);
      const category = spentInfo?.label || budget?.category || key;
      const spent = spentInfo?.spent ?? 0;
      const allocated = budget?.allocatedAmount ?? 0;
      const expenseGroup: ExpenseGroup = budget?.expenseGroup || 'essential';
      const coaCode = budget?.coaCode || resolveExpenseCoaCode(category, workspace.chartOfAccounts);
      const remaining = allocated - spent;
      const pctOfSalary = salaryBase > 0 ? Math.round((spent / salaryBase) * 1000) / 10 : 0;
      const utilizationPct = allocated > 0 ? Math.round((spent / allocated) * 100) : 0;
      return {
        category,
        coaCode,
        expenseGroup,
        spent,
        allocated,
        remaining,
        pctOfSalary,
        utilizationPct,
        txCount: spentInfo?.txCount ?? 0,
        isOverBudget: allocated > 0 ? spent > allocated : false,
      };
    })
    .filter((row) => row.spent > 0 || row.allocated > 0)
    .sort((a, b) => b.spent - a.spent || b.allocated - a.allocated);

  const essentialActual = categories
    .filter((c) => c.expenseGroup === 'essential')
    .reduce((s, c) => s + c.spent, 0);
  const lifestyleActual = categories
    .filter((c) => c.expenseGroup === 'lifestyle')
    .reduce((s, c) => s + c.spent, 0);
  const savingsGroupActual = Math.max(0, salaryBase - essentialActual - lifestyleActual);

  const groups: SalaryMonthGroupStat[] = [
    {
      key: 'essential',
      targetPct: 50,
      targetAmount: Math.round(salaryBase * 0.5),
      actualAmount: essentialActual,
      pctOfSalary: salaryBase > 0 ? Math.round((essentialActual / salaryBase) * 1000) / 10 : 0,
    },
    {
      key: 'lifestyle',
      targetPct: 30,
      targetAmount: Math.round(salaryBase * 0.3),
      actualAmount: lifestyleActual,
      pctOfSalary: salaryBase > 0 ? Math.round((lifestyleActual / salaryBase) * 1000) / 10 : 0,
    },
    {
      key: 'savings',
      targetPct: 20,
      targetAmount: Math.round(salaryBase * 0.2),
      actualAmount: savingsGroupActual,
      pctOfSalary: salaryBase > 0 ? Math.round((savingsGroupActual / salaryBase) * 1000) / 10 : 0,
    },
  ];

  return {
    monthPrefix: normalizedMonth,
    salaryBase,
    salarySource,
    incomeActual,
    actualExpenses,
    remainingSpendable,
    spentPctOfSalary,
    savingsActual,
    savingsRatePct,
    daysInMonth,
    daysElapsed,
    daysRemaining,
    dailySafeSpend,
    avgDailySpend,
    paceStatus,
    txCount: postedInMonth.length,
    groups,
    categories,
    summary,
  };
}

export const PERSONAL_EXPENSE_CATEGORIES = [
  'Nhà ở & Phí quản lý',
  'Ăn uống & Thực phẩm',
  'Di chuyển & Nhiên liệu',
  'Tiện ích & Internet',
  'Giáo dục & Phát triển',
  'Sức khỏe & Thể thao',
  'Giải trí & Mua sắm',
  'Chi tiêu khác',
];

export const PERSONAL_INCOME_CATEGORIES = [
  'Lương chính thức',
  'Thưởng & KPI',
  'Freelance / Tư vấn',
  'Kinh doanh / Bán hàng',
  'Đầu tư & Cổ tức',
  'Lãi tiết kiệm',
  'Cho thuê tài sản',
  'Thu nhập khác',
];

export interface AnnualMonthComparisonRow {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
  net: number;
  netWorth: number;
  savingsRatePct: number;
}

export interface IncomeBreakdownRow {
  category: string;
  amount: number;
  pct: number;
}

export interface AnnualComparisonSummary {
  year: string;
  months: AnnualMonthComparisonRow[];
  totalIncome: number;
  totalExpense: number;
  totalNet: number;
  avgMonthlyExpense: number;
  savingsRatePct: number;
  incomeBreakdown: IncomeBreakdownRow[];
}

export function computeYearMonthlyNetWorthSeries(
  workspace: WorkspaceData,
  yearPrefix = getCurrentYear()
): { monthKey: string; netWorth: number }[] {
  const currentNetWorth = computeWorkspaceSummary(workspace, `${yearPrefix}-12`).netWorth;
  const monthlyNetMap = new Map<string, number>();
  let latestMonthKey = `${yearPrefix}-12`;

  for (const tx of workspace.transactions) {
    if (tx.status !== 'posted' && tx.status !== 'approved') continue;
    if (!tx.date || tx.date.length < 7) continue;
    const mk = tx.date.slice(0, 7);
    if (mk > latestMonthKey) latestMonthKey = mk;
    if (isCountableIncome(tx)) {
      monthlyNetMap.set(mk, (monthlyNetMap.get(mk) ?? 0) + tx.amount);
    } else if (isCountableExpense(tx)) {
      monthlyNetMap.set(mk, (monthlyNetMap.get(mk) ?? 0) - tx.amount);
    }
  }

  // Build ordered month-keys from `${yearPrefix}-01` up to max(`${yearPrefix}-12`, latestMonthKey)
  const endYr = Math.max(Number(yearPrefix), Number(latestMonthKey.slice(0, 4)));
  const startYr = Math.min(Number(yearPrefix), Number(latestMonthKey.slice(0, 4)));
  const allMonthKeys: string[] = [];
  for (let y = startYr; y <= endYr; y += 1) {
    for (let m = 1; m <= 12; m += 1) {
      allMonthKeys.push(`${y}-${String(m).padStart(2, '0')}`);
    }
  }

  // Walk backwards from currentNetWorth at the latest active month (or end of latest year)
  const netWorthByMonth = new Map<string, number>();
  let running = currentNetWorth;
  for (let i = allMonthKeys.length - 1; i >= 0; i -= 1) {
    const mk = allMonthKeys[i];
    if (mk > latestMonthKey) {
      netWorthByMonth.set(mk, currentNetWorth);
      continue;
    }
    netWorthByMonth.set(mk, running);
    const netFlow = monthlyNetMap.get(mk) ?? 0;
    running -= netFlow;
  }

  return Array.from({ length: 12 }, (_, idx) => {
    const mk = `${yearPrefix}-${String(idx + 1).padStart(2, '0')}`;
    return {
      monthKey: mk,
      netWorth: netWorthByMonth.get(mk) ?? currentNetWorth,
    };
  });
}

export function computeTrailingCashFlowHistory(
  workspace: WorkspaceData,
  endMonthKey = getCurrentYearMonth(),
  count = 6
): { month: string; monthKey: string; income: number; expense: number; net: number }[] {
  const keys = getTrailingMonthKeys(endMonthKey, count);
  return keys.map((mk) => {
    const s = computeWorkspaceSummary(workspace, mk);
    const mNum = Number(mk.split('-')[1] || 1);
    return {
      month: `T${mNum}`,
      monthKey: mk,
      income: s.monthlyIncome,
      expense: s.monthlyExpenses,
      net: s.netCashFlow,
    };
  });
}

export function computeTrailingNetWorthHistory(
  workspace: WorkspaceData,
  endMonthKey = getCurrentYearMonth(),
  count = 6
): { label: string; monthKey: string; value: number }[] {
  const keys = getTrailingMonthKeys(endMonthKey, count);
  const currentNetWorth = computeWorkspaceSummary(workspace, endMonthKey).netWorth;

  const monthlyNetMap = new Map<string, number>();
  for (const tx of workspace.transactions) {
    if (tx.status !== 'posted' && tx.status !== 'approved') continue;
    if (!tx.date || tx.date.length < 7) continue;
    const mk = tx.date.slice(0, 7);
    if (isCountableIncome(tx)) {
      monthlyNetMap.set(mk, (monthlyNetMap.get(mk) ?? 0) + tx.amount);
    } else if (isCountableExpense(tx)) {
      monthlyNetMap.set(mk, (monthlyNetMap.get(mk) ?? 0) - tx.amount);
    }
  }

  const values: number[] = new Array(keys.length).fill(currentNetWorth);
  let running = currentNetWorth;
  for (let i = keys.length - 1; i >= 0; i -= 1) {
    values[i] = running;
    running -= monthlyNetMap.get(keys[i]) ?? 0;
  }

  return keys.map((mk, idx) => {
    const mNum = Number(mk.split('-')[1] || 1);
    return {
      label: `T${mNum}`,
      monthKey: mk,
      value: values[idx],
    };
  });
}

export function computeAnnualComparison(
  workspace: WorkspaceData,
  yearPrefix = getCurrentYear()
): AnnualComparisonSummary {
  const monthKeysSet = new Set<string>();
  for (const tx of workspace.transactions) {
    if (tx.date && tx.date.startsWith(yearPrefix) && tx.date.length >= 7) {
      monthKeysSet.add(tx.date.slice(0, 7));
    }
  }
  const monthKeys = Array.from(monthKeysSet).sort((a, b) => a.localeCompare(b));
  const nwSeries = computeYearMonthlyNetWorthSeries(workspace, yearPrefix);
  const nwMap = new Map(nwSeries.map((item) => [item.monthKey, item.netWorth]));
  const fallbackNw = computeWorkspaceSummary(workspace, yearPrefix).netWorth;

  const months: AnnualMonthComparisonRow[] = monthKeys.map((monthKey) => {
    const summary = computeWorkspaceSummary(workspace, monthKey);
    const monthNum = Number(monthKey.split('-')[1] || 0);
    return {
      monthKey,
      label: monthNum > 0 ? `T${monthNum}/${yearPrefix}` : monthKey,
      income: summary.monthlyIncome,
      expense: summary.monthlyExpenses,
      net: summary.netCashFlow,
      netWorth: nwMap.get(monthKey) ?? fallbackNw,
      savingsRatePct:
        summary.monthlyIncome > 0
          ? Math.round((summary.netCashFlow / summary.monthlyIncome) * 100)
          : 0,
    };
  });

  const postedInYear = workspace.transactions.filter(
    (t) =>
      (t.status === 'posted' || t.status === 'approved') &&
      matchesDateRange(t.date, yearPrefix)
  );

  const incomeByCategory = new Map<string, number>();
  for (const tx of postedInYear) {
    if (!isCountableIncome(tx)) continue;
    const cat = tx.category || 'Thu nhập khác';
    incomeByCategory.set(cat, (incomeByCategory.get(cat) ?? 0) + tx.amount);
  }

  const totalIncome = months.reduce((s, m) => s + m.income, 0);
  const totalExpense = months.reduce((s, m) => s + m.expense, 0);
  const totalNet = totalIncome - totalExpense;
  const avgMonthlyExpense = months.length > 0 ? Math.round(totalExpense / months.length) : 0;
  const savingsRatePct = totalIncome > 0 ? Math.round((totalNet / totalIncome) * 100) : 0;

  const incomeBreakdown: IncomeBreakdownRow[] = Array.from(incomeByCategory.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      pct: totalIncome > 0 ? Math.round((amount / totalIncome) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    year: yearPrefix,
    months,
    totalIncome,
    totalExpense,
    totalNet,
    avgMonthlyExpense,
    savingsRatePct,
    incomeBreakdown,
  };
}

export function getAvailableYears(workspace: WorkspaceData): string[] {
  const yearSet = new Set<string>([getCurrentYear()]);
  const addYear = (iso?: string) => {
    if (iso && /^\d{4}/.test(iso)) {
      yearSet.add(iso.slice(0, 4));
    }
  };
  for (const tx of workspace.transactions) {
    addYear(tx.date);
  }
  for (const dep of workspace.savingsDeposits ?? []) {
    addYear(dep.startDate);
    addYear(dep.settledAt);
    for (const ev of dep.history ?? []) addYear(ev.date);
  }
  for (const acc of workspace.accounts) {
    addYear(acc.openedAt);
  }
  for (const loan of workspace.loans) {
    addYear(loan.startDate);
  }
  for (const asset of workspace.assets) {
    addYear(asset.acquisitionDate);
  }
  return Array.from(yearSet).sort((a, b) => b.localeCompare(a));
}

export interface MultiYearComparisonRow {
  year: string;
  income: number;
  expense: number;
  net: number;
  netWorth: number;
  savingsRatePct: number;
  activeMonths: number;
  avgMonthlyExpense: number;
  incomeDeltaPct: number | null;
  expenseDeltaPct: number | null;
  netDeltaPct: number | null;
}

export interface MultiYearComparisonSummary {
  years: MultiYearComparisonRow[];
  bestSavingsYear: MultiYearComparisonRow | null;
  latestYear: MultiYearComparisonRow | null;
  totalIncomeAllYears: number;
  totalExpenseAllYears: number;
  totalNetAllYears: number;
}

function calcDeltaPct(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

export function computeMultiYearComparison(workspace: WorkspaceData): MultiYearComparisonSummary {
  const yearsAsc = [...getAvailableYears(workspace)].sort((a, b) => a.localeCompare(b));
  const rawAnnuals = yearsAsc.map((yr) => computeAnnualComparison(workspace, yr));

  const rows: MultiYearComparisonRow[] = rawAnnuals.map((ann, idx) => {
    const prev = idx > 0 ? rawAnnuals[idx - 1] : null;
    const nwSeries = computeYearMonthlyNetWorthSeries(workspace, ann.year);
    const yearEndNetWorth = nwSeries[nwSeries.length - 1]?.netWorth ?? 0;
    return {
      year: ann.year,
      income: ann.totalIncome,
      expense: ann.totalExpense,
      net: ann.totalNet,
      netWorth: yearEndNetWorth,
      savingsRatePct: ann.savingsRatePct,
      activeMonths: ann.months.length,
      avgMonthlyExpense: ann.avgMonthlyExpense,
      incomeDeltaPct: prev ? calcDeltaPct(ann.totalIncome, prev.totalIncome) : null,
      expenseDeltaPct: prev ? calcDeltaPct(ann.totalExpense, prev.totalExpense) : null,
      netDeltaPct: prev ? calcDeltaPct(ann.totalNet, prev.totalNet) : null,
    };
  });

  const activeRows = rows.filter((r) => r.income > 0 || r.expense > 0);
  const bestSavingsYear =
    activeRows.length > 0
      ? [...activeRows].sort((a, b) => b.net - a.net)[0]
      : null;

  return {
    years: rows,
    bestSavingsYear,
    latestYear: rows.length > 0 ? rows[rows.length - 1] : null,
    totalIncomeAllYears: rows.reduce((s, r) => s + r.income, 0),
    totalExpenseAllYears: rows.reduce((s, r) => s + r.expense, 0),
    totalNetAllYears: rows.reduce((s, r) => s + r.net, 0),
  };
}

export function formatCsvWithBom(rows: string[][]): string {
  const body = rows
    .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  return `\uFEFF${body}`;
}

export function buildTransactionsCsvRows(
  workspace: WorkspaceData,
  dateRange?: string
): string[][] {
  const accountMap = new Map(workspace.accounts.map((a) => [a.id, formatShortAccountName(a)]));
  const filtered = [...workspace.transactions]
    .filter((tx) => !dateRange || dateRange === 'all' || dateRange === 'years' || matchesDateRange(tx.date, dateRange))
    .sort((a, b) => b.date.localeCompare(a.date));

  const header = [
    'Date',
    'Reference',
    'Type',
    'Category',
    'COA Code',
    'Account',
    'Counterparty',
    'Description',
    'Amount',
    'Currency',
    'Status',
  ];

  const dataRows = filtered.map((tx) => {
    const accLabel =
      tx.type === 'transfer'
        ? `${accountMap.get(tx.sourceAccountId || '') || '—'} -> ${accountMap.get(tx.destinationAccountId || '') || '—'}`
        : accountMap.get(tx.sourceAccountId || tx.destinationAccountId || '') || '—';
    const coaCode =
      tx.type === 'expense'
        ? resolveExpenseCoaCode(tx.category, workspace.chartOfAccounts)
        : tx.type === 'income'
        ? '511'
        : '112';
    return [
      tx.date,
      tx.referenceNumber,
      tx.type,
      tx.category,
      coaCode,
      accLabel,
      tx.counterparty,
      tx.description,
      String(tx.amount),
      tx.currency,
      tx.status,
    ];
  });

  return [header, ...dataRows];
}

export function buildMultiYearCsvRows(workspace: WorkspaceData): string[][] {
  const multi = computeMultiYearComparison(workspace);
  const header = ['Year', 'Active Months', 'Income', 'Expense', 'Net Savings', 'Savings Rate (%)', 'Income YoY (%)'];
  const rows = multi.years.map((y) => [
    y.year,
    String(y.activeMonths),
    String(y.income),
    String(y.expense),
    String(y.net),
    String(y.savingsRatePct),
    y.incomeDeltaPct === null ? '' : String(y.incomeDeltaPct),
  ]);
  return [header, ...rows];
}

function splitCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseBankStatementCsv(
  csvText: string,
  defaultCurrency: CurrencyCode,
  defaultAccountId?: string
): Omit<Transaction, 'id'>[] {
  const clean = csvText.replace(/^\uFEFF/, '').trim();
  if (!clean) return [];
  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCells = splitCsvRow(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCells.some(
    (c) =>
      c.includes('date') ||
      c.includes('ngày') ||
      c.includes('amount') ||
      c.includes('số tiền') ||
      c.includes('description') ||
      c.includes('mô tả')
  );

  const header = hasHeader ? firstCells : [];
  const startIndex = hasHeader ? 1 : 0;

  const findCol = (keywords: string[], fallbackIdx: number) => {
    if (!hasHeader) return fallbackIdx;
    const idx = header.findIndex((h) => keywords.some((k) => h.includes(k)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  const dateCol = findCol(['date', 'ngày'], 0);
  const typeCol = hasHeader ? header.findIndex((h) => h === 'type' || h === 'loại') : -1;
  const catCol = hasHeader ? header.findIndex((h) => h.includes('category') || h.includes('danh mục')) : -1;
  const descCol = findCol(['description', 'mô tả', 'nội dung', 'diễn giải'], 1);
  const amountCol = findCol(['amount', 'số tiền'], 2);
  const currCol = hasHeader ? header.findIndex((h) => h.includes('currency') || h.includes('tiền tệ')) : -1;
  const partyCol = hasHeader ? header.findIndex((h) => h.includes('counterparty') || h.includes('đối tác')) : -1;
  const refCol = hasHeader ? header.findIndex((h) => h.includes('reference') || h.includes('mã')) : -1;

  const results: Omit<Transaction, 'id'>[] = [];
  const today = getTodayIsoDate();

  for (let i = startIndex; i < lines.length; i += 1) {
    const cols = splitCsvRow(lines[i]);
    if (cols.length < 2) continue;

    const rawAmountStr = (cols[amountCol] ?? '').replace(/[^\d.-]/g, '');
    const rawNum = Number(rawAmountStr);
    if (!rawNum || Number.isNaN(rawNum)) continue;

    const rawType = typeCol >= 0 ? (cols[typeCol] || '').toLowerCase() : '';
    const isIncome =
      rawType === 'income' ||
      rawType === 'thu' ||
      (!rawType && rawNum > 0 && hasHeader && header[amountCol]?.includes('signed'));
    const txType: TransactionType =
      rawType === 'income' || rawType === 'thu'
        ? 'income'
        : rawType === 'transfer'
        ? 'transfer'
        : isIncome
        ? 'income'
        : 'expense';

    const absAmount = Math.abs(rawNum);
    const rawDate = (cols[dateCol] || '').trim();
    const normalizedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : today;
    const rawDesc = (cols[descCol] || '').trim() || (txType === 'income' ? 'Thu nhập từ CSV' : 'Chi tiêu từ CSV');
    const rawCat =
      (catCol >= 0 ? cols[catCol] : '')?.trim() ||
      (txType === 'income' ? 'Lương chính thức' : 'Ăn uống & Thực phẩm');
    const currCandidate = (currCol >= 0 ? cols[currCol] : '')?.trim().toUpperCase();
    const currency: CurrencyCode =
      currCandidate === 'USD' ||
      currCandidate === 'EUR' ||
      currCandidate === 'SGD' ||
      currCandidate === 'JPY' ||
      currCandidate === 'VND'
        ? currCandidate
        : defaultCurrency;

    results.push({
      date: normalizedDate,
      type: txType,
      amount: absAmount,
      currency,
      sourceAccountId: txType === 'expense' || txType === 'transfer' ? defaultAccountId : undefined,
      destinationAccountId: txType === 'income' ? defaultAccountId : undefined,
      category: rawCat,
      description: rawDesc,
      counterparty: (partyCol >= 0 ? cols[partyCol] : '')?.trim() || 'CSV Import',
      referenceNumber: (refCol >= 0 ? cols[refCol] : '')?.trim() || `CSV-${Date.now().toString().slice(-5)}-${i}`,
      status: 'posted',
      tags: ['csv-import'],
    });
  }

  return results;
}

export const LOAN_FLOW_TAG = 'loan-flow';

export type LoanFlowKind = 'lend' | 'collect_lend' | 'borrow' | 'repay_borrow';

export interface LoanFlowOption {
  id: LoanFlowKind;
  labelVi: string;
  labelEn: string;
  category: string;
  txType: 'expense' | 'income';
}

export const LOAN_FLOW_OPTIONS: LoanFlowOption[] = [
  { id: 'lend', labelVi: 'Cho vay', labelEn: 'Lend out', category: 'Cho vay', txType: 'expense' },
  { id: 'collect_lend', labelVi: 'Thu hồi cho vay', labelEn: 'Collect lent', category: 'Thu hồi cho vay', txType: 'income' },
  { id: 'borrow', labelVi: 'Đi vay', labelEn: 'Borrow', category: 'Đi vay', txType: 'income' },
  { id: 'repay_borrow', labelVi: 'Trả nợ vay', labelEn: 'Repay loan', category: 'Trả nợ vay', txType: 'expense' },
];

const LOAN_FLOW_CATEGORY_SET = new Set(LOAN_FLOW_OPTIONS.map((o) => o.category.toLowerCase()));

export function isLoanFlowTransaction(
  t: Pick<Transaction, 'tags'> & Partial<Pick<Transaction, 'category'>>
): boolean {
  if (t.tags?.includes(LOAN_FLOW_TAG)) return true;
  if (t.category && LOAN_FLOW_CATEGORY_SET.has(t.category.trim().toLowerCase())) return true;
  return false;
}

export function classifyLoanFlowKind(
  t: Pick<Transaction, 'type' | 'tags'> & Partial<Pick<Transaction, 'category'>>
): LoanFlowKind | null {
  if (!isLoanFlowTransaction(t)) return null;
  const tags = t.tags || [];
  if (tags.includes('lend')) return 'lend';
  if (tags.includes('collect_lend')) return 'collect_lend';
  if (tags.includes('borrow')) return 'borrow';
  if (tags.includes('repay_borrow')) return 'repay_borrow';
  const cat = (t.category || '').trim().toLowerCase();
  if (cat === 'cho vay') return 'lend';
  if (cat === 'thu hồi cho vay') return 'collect_lend';
  if (cat === 'đi vay') return 'borrow';
  if (cat === 'trả nợ vay') return 'repay_borrow';
  return t.type === 'expense' ? 'lend' : 'borrow';
}

export interface EffectiveLoanItem extends LoanItem {
  isDerivedFromTx?: boolean;
  walletTrail?: string;
  sourceTxIds?: string[];
}

function normalizeCounterpartyKey(raw: string | undefined): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Single source of truth combining manual loans (`workspace.loans`) with unlinked
 * `loan-flow` transactions in `workspace.transactions`, preventing double-counting.
 */
export function computeEffectiveLoans(workspace: WorkspaceData): EffectiveLoanItem[] {
  const manualLoans: EffectiveLoanItem[] = workspace.loans.map((l) => ({ ...l }));
  const manualKeys = new Set<string>();
  for (const l of manualLoans) {
    const dir = l.direction === 'lend' ? 'lend' : 'borrow';
    const lenderKey = normalizeCounterpartyKey(l.lender);
    const nameKey = normalizeCounterpartyKey(l.name);
    if (lenderKey) manualKeys.add(`${dir}::${lenderKey}`);
    if (nameKey) manualKeys.add(`${dir}::${nameKey}`);
  }

  const accountNameById = new Map<string, string>();
  for (const acc of workspace.accounts) {
    accountNameById.set(acc.id, acc.name);
  }

  const toWsCurrency = (amt: number, currency: CurrencyCode) =>
    currency === workspace.currency ? amt : convertCurrency(amt, currency, workspace.currency);

  interface DerivedBucket {
    direction: 'lend' | 'borrow';
    displayName: string;
    principalAdded: number;
    principalReduced: number;
    txCount: number;
    repaymentTxCount: number;
    earliestDate: string;
    latestDate: string;
    latestNote: string;
    wallets: Set<string>;
    txIds: string[];
  }

  const buckets = new Map<string, DerivedBucket>();

  const postedLoanTxs = workspace.transactions
    .filter((t) => (t.status === 'posted' || t.status === 'approved') && isLoanFlowTransaction(t))
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const tx of postedLoanTxs) {
    const kind = classifyLoanFlowKind(tx);
    if (!kind) continue;
    const direction: 'lend' | 'borrow' = kind === 'lend' || kind === 'collect_lend' ? 'lend' : 'borrow';
    const rawParty = (tx.counterparty || '').trim() || (tx.description || '').trim() || (direction === 'lend' ? 'Người vay' : 'Bên cho vay');
    const keyPart = normalizeCounterpartyKey(rawParty);
    const compositeKey = `${direction}::${keyPart}`;

    // Skip if already represented by a manual LoanItem with same direction & counterparty/name
    if (manualKeys.has(compositeKey)) continue;

    let bucket = buckets.get(compositeKey);
    if (!bucket) {
      bucket = {
        direction,
        displayName: rawParty,
        principalAdded: 0,
        principalReduced: 0,
        txCount: 0,
        repaymentTxCount: 0,
        earliestDate: tx.date,
        latestDate: tx.date,
        latestNote: tx.description || '',
        wallets: new Set<string>(),
        txIds: [],
      };
      buckets.set(compositeKey, bucket);
    }

    const amt = Math.max(0, toWsCurrency(tx.amount, tx.currency));
    if (kind === 'lend' || kind === 'borrow') {
      bucket.principalAdded += amt;
    } else {
      bucket.principalReduced += amt;
      bucket.repaymentTxCount += 1;
    }
    bucket.txCount += 1;
    bucket.txIds.push(tx.id);
    if (tx.date && (!bucket.earliestDate || tx.date < bucket.earliestDate)) {
      bucket.earliestDate = tx.date;
    }
    if (tx.date && (!bucket.latestDate || tx.date >= bucket.latestDate)) {
      bucket.latestDate = tx.date;
      if (tx.description) bucket.latestNote = tx.description;
    }
    const walletId = tx.sourceAccountId || tx.destinationAccountId;
    if (walletId && accountNameById.has(walletId)) {
      bucket.wallets.add(accountNameById.get(walletId)!);
    }
  }

  const derivedLoans: EffectiveLoanItem[] = [];
  for (const [compositeKey, b] of buckets.entries()) {
    const original = b.principalAdded > 0 ? b.principalAdded : b.principalReduced;
    const remaining = Math.max(0, b.principalAdded - b.principalReduced);
    const slug = compositeKey.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
    derivedLoans.push({
      id: `tx-loan-${slug}`,
      name: b.direction === 'lend' ? `Cho vay · ${b.displayName}` : `Đi vay · ${b.displayName}`,
      lender: b.displayName,
      direction: b.direction,
      loanType: 'personal',
      principalOriginal: original,
      principalRemaining: remaining,
      annualInterestRate: 0,
      termMonths: b.txCount,
      monthsPaid: b.repaymentTxCount,
      monthlyPayment: 0,
      startDate: b.earliestDate,
      nextDueDate: '',
      dueDate: '',
      notes: b.latestNote || undefined,
      isDerivedFromTx: true,
      walletTrail: Array.from(b.wallets).join(' → '),
      sourceTxIds: b.txIds,
    });
  }

  return [...manualLoans, ...derivedLoans];
}

export function isCountableIncome(
  t: Pick<Transaction, 'type' | 'tags'> & Partial<Pick<Transaction, 'category'>>
): boolean {
  return (
    t.type === 'income' &&
    !t.tags?.includes('internal-transfer-pair') &&
    !isLoanFlowTransaction(t)
  );
}

export const SALARY_ALLOCATION_INCOME_CATEGORIES = [
  'Lương chính thức',
  'Thưởng & KPI',
] as const;

const SALARY_ALLOCATION_CATEGORY_SET = new Set(
  SALARY_ALLOCATION_INCOME_CATEGORIES.map((c) => c.trim().toLowerCase())
);

export function isSalaryAllocationIncome(
  t: Pick<Transaction, 'type' | 'tags'> & Partial<Pick<Transaction, 'category'>>
): boolean {
  if (!isCountableIncome(t)) return false;
  const cat = (t.category || '').trim().toLowerCase();
  return SALARY_ALLOCATION_CATEGORY_SET.has(cat);
}

export function isCountableExpense(
  t: Pick<Transaction, 'type' | 'tags'> & Partial<Pick<Transaction, 'category'>>
): boolean {
  return (
    t.type === 'expense' &&
    !t.tags?.includes('internal-transfer-pair') &&
    !isLoanFlowTransaction(t)
  );
}

function sanitizeCsvText(raw: string | undefined, maxLen: number): string {
  if (!raw) return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function inferAccountTypeFromWalletName(walletName: string): AccountType {
  const norm = walletName.trim().toLowerCase();
  if (!norm) return 'bank';
  if (
    norm.includes('tiết kiệm') ||
    norm.includes('tiet kiem') ||
    norm.includes('saving') ||
    norm.includes('heo đất') ||
    norm.includes('heo dat') ||
    norm.includes('sổ tk')
  ) {
    return 'savings';
  }
  if (
    norm === 'cash' ||
    norm.includes('tiền mặt') ||
    norm.includes('tien mat') ||
    norm.includes('ví mặt') ||
    norm.includes('vi mat') ||
    norm.includes('petty cash')
  ) {
    return 'cash';
  }
  if (
    norm.includes('momo') ||
    norm.includes('zalopay') ||
    norm.includes('vnpay') ||
    norm.includes('viettelpay') ||
    norm.includes('shopeepay') ||
    norm.includes('e-wallet') ||
    norm.includes('ewallet') ||
    norm.includes('ví điện tử')
  ) {
    return 'ewallet';
  }
  if (
    norm.includes('tcbs') ||
    norm.includes('ssi') ||
    norm.includes('vndirect') ||
    norm.includes('vps') ||
    norm.includes('dnse') ||
    norm.includes('chứng khoán') ||
    norm.includes('chung khoan') ||
    norm.includes('invest') ||
    norm.includes('stock') ||
    norm.includes('crypto') ||
    norm.includes('binance') ||
    norm.includes('fmarket') ||
    norm.includes('tiết kiệm')
  ) {
    return 'investment';
  }
  if (
    norm.includes('credit') ||
    norm.includes('thẻ tín dụng') ||
    norm.includes('visa') ||
    norm.includes('mastercard')
  ) {
    return 'credit_card';
  }
  if (norm.includes('loan') || norm.includes('khoản vay')) {
    return 'loan';
  }
  return 'bank';
}

export function normalizeCsvDate(raw: string | undefined, fallback: string): string {
  const text = (raw || '').trim();
  if (!text) return fallback;
  const isoMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const mo = Number(m);
    const da = Number(d);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
    }
  }
  const dmyMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    const mo = Number(m);
    const da = Number(d);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
    }
  }
  return fallback;
}

export function deterministicCsvTxId(key: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < key.length; i += 1) {
    const c = key.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + ((h1 >>> 0) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `csv-${p1}-${p2}`;
}

export interface SmartCsvParsedRow {
  id: string;
  date: string;
  type: TransactionType;
  amount: number;
  currency: CurrencyCode;
  category: string;
  description: string;
  counterparty: string;
  walletName?: string;
  referenceNumber: string;
  status: TransactionStatus;
  tags: string[];
  isInternalTransferRow: boolean;
  isRefundLikeRow: boolean;
}

export interface SmartCsvWalletSummary {
  name: string;
  inferredType: AccountType;
  count: number;
}

export interface SmartCsvParseResult {
  rows: SmartCsvParsedRow[];
  wallets: SmartCsvWalletSummary[];
  skippedCount: number;
  dateRange: { min: string; max: string } | null;
  internalTransferRowCount: number;
  refundLikeRowCount: number;
  ignoredUserIdColumn: boolean;
  totalIncome: number;
  totalExpense: number;
  hasWalletColumn: boolean;
}

function parseCsvAmount(raw: string | undefined): number {
  if (!raw) return NaN;
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return NaN;
  const normalized = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)
    ? cleaned.replace(/,/g, '')
    : /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned.replace(/[^\d.-]/g, '');
  const n = Number(normalized);
  return Number.isFinite(n) ? n : NaN;
}

function isInternalTransferText(category: string, description: string): boolean {
  const cat = category.toLowerCase();
  const desc = description.toLowerCase();
  return (
    cat.includes('chuyển khoản nội bộ') ||
    cat.includes('chuyen khoan noi bo') ||
    cat.includes('internal transfer') ||
    desc.includes('assets - between accounts') ||
    desc.includes('between accounts')
  );
}

export function parseSmartFinanceCsv(
  csvText: string,
  defaultCurrency: CurrencyCode,
  options?: { treatInternalTransferPairs?: boolean }
): SmartCsvParseResult {
  const treatInternalTransferPairs = options?.treatInternalTransferPairs ?? true;
  const clean = csvText.replace(/^\uFEFF/, '').trim();
  if (!clean) {
    return {
      rows: [],
      wallets: [],
      skippedCount: 0,
      dateRange: null,
      internalTransferRowCount: 0,
      refundLikeRowCount: 0,
      ignoredUserIdColumn: false,
      totalIncome: 0,
      totalExpense: 0,
      hasWalletColumn: false,
    };
  }

  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      rows: [],
      wallets: [],
      skippedCount: 0,
      dateRange: null,
      internalTransferRowCount: 0,
      refundLikeRowCount: 0,
      ignoredUserIdColumn: false,
      totalIncome: 0,
      totalExpense: 0,
      hasWalletColumn: false,
    };
  }

  const firstCells = splitCsvRow(lines[0]).map((c) => c.trim().toLowerCase());
  const hasHeader = firstCells.some(
    (c) =>
      c.includes('date') ||
      c.includes('ngày') ||
      c.includes('amount') ||
      c.includes('số tiền') ||
      c.includes('description') ||
      c.includes('mô tả') ||
      c === 'note' ||
      c === 'wallet' ||
      c === 'category'
  );

  const header = hasHeader ? firstCells : [];
  const startIndex = hasHeader ? 1 : 0;

  const findExactOrIncludes = (exacts: string[], includes: string[], fallbackIdx: number) => {
    if (!hasHeader) return fallbackIdx;
    const exactIdx = header.findIndex((h) => exacts.includes(h));
    if (exactIdx >= 0) return exactIdx;
    const incIdx = header.findIndex((h) => includes.some((k) => h.includes(k)));
    return incIdx >= 0 ? incIdx : fallbackIdx;
  };

  const dateCol = findExactOrIncludes(['date', 'tx_date', 'ngày'], ['date', 'ngày'], 0);
  const typeCol = hasHeader
    ? findExactOrIncludes(['type', 'loại', 'tx_type'], ['type', 'loại'], -1)
    : -1;
  const amountCol = findExactOrIncludes(['amount', 'số tiền', 'so tien'], ['amount', 'số tiền'], 2);
  const catCol = hasHeader
    ? findExactOrIncludes(['category', 'danh mục', 'hạng mục'], ['category', 'danh mục', 'hạng mục'], -1)
    : -1;
  const descCol = findExactOrIncludes(
    ['note', 'description', 'ghi chú', 'mô tả', 'nội dung', 'diễn giải'],
    ['description', 'note', 'mô tả', 'nội dung', 'diễn giải', 'ghi chú'],
    hasHeader ? -1 : 1
  );
  const walletCol = hasHeader
    ? findExactOrIncludes(
        ['wallet', 'account', 'ví', 'tài khoản', 'vi', 'tai khoan'],
        ['wallet', 'account', 'tài khoản'],
        -1
      )
    : -1;
  const partyCol = hasHeader
    ? findExactOrIncludes(
        ['counterparty', 'đối tác', 'doi tac', 'merchant'],
        ['counterparty', 'đối tác', 'merchant'],
        -1
      )
    : -1;
  const currCol = hasHeader
    ? findExactOrIncludes(['currency', 'tiền tệ'], ['currency', 'tiền tệ'], -1)
    : -1;
  const refCol = hasHeader
    ? findExactOrIncludes(['reference', 'ref', 'mã tham chiếu', 'mã'], ['reference', 'mã tham chiếu'], -1)
    : -1;
  const ignoredUserIdColumn =
    hasHeader && header.some((h) => h === 'user_id' || h === 'userid' || h === 'uid');

  const today = getTodayIsoDate();
  const seenCounts = new Map<string, number>();
  const walletCounts = new Map<string, number>();
  const rows: SmartCsvParsedRow[] = [];
  let skippedCount = 0;
  let internalTransferRowCount = 0;
  let refundLikeRowCount = 0;
  let totalIncome = 0;
  let totalExpense = 0;
  let minDate = '';
  let maxDate = '';

  for (let i = startIndex; i < lines.length; i += 1) {
    const cols = splitCsvRow(lines[i]);
    if (cols.length < 2) {
      skippedCount += 1;
      continue;
    }

    const rawNum = parseCsvAmount(cols[amountCol]);
    if (!Number.isFinite(rawNum) || rawNum === 0) {
      skippedCount += 1;
      continue;
    }

    const rawType = typeCol >= 0 ? sanitizeCsvText(cols[typeCol], 30).toLowerCase() : '';
    let txType: TransactionType = 'expense';
    if (rawType === 'income' || rawType === 'thu' || rawType === 'credit' || rawType === 'in') {
      txType = 'income';
    } else if (rawType === 'transfer' || rawType === 'chuyển' || rawType === 'chuyen') {
      txType = 'transfer';
    } else if (rawType === 'refund' || rawType === 'hoàn tiền' || rawType === 'hoan tien') {
      txType = 'refund';
    } else if (rawType === 'expense' || rawType === 'chi' || rawType === 'debit' || rawType === 'out') {
      txType = 'expense';
    } else if (!rawType && rawNum > 0 && hasHeader && header[amountCol]?.includes('signed')) {
      txType = 'income';
    }

    const absAmount = Math.abs(rawNum);
    const normalizedDate = normalizeCsvDate(cols[dateCol], today);
    const rawCat = sanitizeCsvText(catCol >= 0 ? cols[catCol] : '', 80);
    const category =
      rawCat || (txType === 'income' ? 'Thu nhập khác' : txType === 'transfer' ? 'Chuyển khoản nội bộ' : 'Khác');
    const rawDesc = sanitizeCsvText(descCol >= 0 ? cols[descCol] : '', 240);
    const description =
      rawDesc || category || (txType === 'income' ? 'Thu nhập từ CSV' : 'Chi tiêu từ CSV');
    const rawWallet = sanitizeCsvText(walletCol >= 0 ? cols[walletCol] : '', 80);
    const rawParty = sanitizeCsvText(partyCol >= 0 ? cols[partyCol] : '', 120);
    const counterparty = rawParty || rawWallet || 'CSV Import';
    const rawRef = sanitizeCsvText(refCol >= 0 ? cols[refCol] : '', 60);

    const currCandidate = sanitizeCsvText(currCol >= 0 ? cols[currCol] : '', 8).toUpperCase();
    const currency: CurrencyCode =
      currCandidate === 'USD' ||
      currCandidate === 'EUR' ||
      currCandidate === 'SGD' ||
      currCandidate === 'JPY' ||
      currCandidate === 'VND'
        ? currCandidate
        : defaultCurrency;

    const isInternalTransferRow = isInternalTransferText(category, description);
    const isRefundLikeRow =
      txType === 'income' && !isInternalTransferRow && description.toLowerCase().startsWith('expenses -');

    if (isInternalTransferRow) internalTransferRowCount += 1;
    if (isRefundLikeRow) refundLikeRowCount += 1;

    if (!minDate || normalizedDate < minDate) minDate = normalizedDate;
    if (!maxDate || normalizedDate > maxDate) maxDate = normalizedDate;

    const tags = ['csv-import'];
    if (isInternalTransferRow && treatInternalTransferPairs) {
      tags.push('internal-transfer-pair');
    } else if (txType === 'income') {
      totalIncome += absAmount;
    } else if (txType === 'expense') {
      totalExpense += absAmount;
    }
    if (isRefundLikeRow) tags.push('refund-like');

    if (rawWallet) {
      walletCounts.set(rawWallet, (walletCounts.get(rawWallet) ?? 0) + 1);
    }

    const baseKey = [
      normalizedDate,
      txType,
      String(absAmount),
      currency,
      category.toLowerCase(),
      description.toLowerCase(),
      (rawWallet || counterparty).toLowerCase(),
      rawRef.toLowerCase(),
    ].join('|');
    const occ = (seenCounts.get(baseKey) ?? 0) + 1;
    seenCounts.set(baseKey, occ);

    const id = deterministicCsvTxId(`${baseKey}#${occ}`);
    const referenceNumber = rawRef || id.toUpperCase();

    rows.push({
      id,
      date: normalizedDate,
      type: txType,
      amount: absAmount,
      currency,
      category,
      description,
      counterparty,
      walletName: rawWallet || undefined,
      referenceNumber,
      status: 'posted',
      tags,
      isInternalTransferRow,
      isRefundLikeRow,
    });
  }

  const wallets: SmartCsvWalletSummary[] = Array.from(walletCounts.entries())
    .map(([name, count]) => ({
      name,
      inferredType: inferAccountTypeFromWalletName(name),
      count,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    rows,
    wallets,
    skippedCount,
    dateRange: minDate && maxDate ? { min: minDate, max: maxDate } : null,
    internalTransferRowCount,
    refundLikeRowCount,
    ignoredUserIdColumn,
    totalIncome,
    totalExpense,
    hasWalletColumn: walletCol >= 0,
  };
}

function normalizeWalletKey(name: string): string {
  const k = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (k === 'cash' || k === 'tiền mặt' || k === 'tien mat') return 'cash';
  return k;
}

export function resolveOrCreateAccountsForWallets(
  existingAccounts: FinancialAccount[],
  walletNames: string[],
  defaultCurrency: CurrencyCode
): {
  nextAccounts: FinancialAccount[];
  createdAccounts: FinancialAccount[];
  walletToAccountId: Map<string, string>;
} {
  const walletToAccountId = new Map<string, string>();
  const keyToAccountId = new Map<string, string>();
  for (const acc of existingAccounts) {
    keyToAccountId.set(normalizeWalletKey(acc.name), acc.id);
    if (acc.institution) {
      keyToAccountId.set(normalizeWalletKey(acc.institution), acc.id);
    }
  }

  const nextAccounts = [...existingAccounts];
  const createdAccounts: FinancialAccount[] = [];

  for (const rawName of walletNames) {
    const name = sanitizeCsvText(rawName, 80);
    if (!name) continue;
    const normKey = normalizeWalletKey(name);
    const existingId = keyToAccountId.get(normKey);
    if (existingId) {
      walletToAccountId.set(rawName, existingId);
      walletToAccountId.set(name, existingId);
      continue;
    }

    const inferredType = inferAccountTypeFromWalletName(name);
    const slug = normKey
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24);
    const id = `acc-csv-${slug || 'wallet'}-${deterministicCsvTxId(normKey).slice(4, 10)}`;
    const ledgerAccountCode =
      inferredType === 'cash'
        ? '111'
        : inferredType === 'investment'
        ? '121'
        : inferredType === 'credit_card'
        ? '331'
        : '112';
    const newAcc: FinancialAccount = {
      id,
      name,
      type: inferredType,
      institution: name,
      accountNumberMasked: inferredType === 'cash' ? 'Tiền mặt' : 'Tự tạo từ CSV',
      currency: defaultCurrency,
      openingBalance: 0,
      currentBalance: 0,
      availableBalance: 0,
      ledgerAccountCode,
      status: 'active',
    };
    nextAccounts.push(newAcc);
    createdAccounts.push(newAcc);
    keyToAccountId.set(normKey, id);
    walletToAccountId.set(rawName, id);
    walletToAccountId.set(name, id);
  }

  return { nextAccounts, createdAccounts, walletToAccountId };
}

export const DEFAULT_EXPENSE_CATEGORIES: string[] = [...PERSONAL_EXPENSE_CATEGORIES];

export function getMergedExpenseCategories(workspace: WorkspaceData): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw?: string) => {
    const clean = (raw || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  };
  for (const c of workspace.customExpenseCategories || []) push(c);
  for (const b of workspace.budgets || []) push(b.category);
  for (const list of Object.values(workspace.monthlyBudgetsByMonth || {})) {
    for (const b of list || []) push(b.category);
  }
  for (const t of workspace.transactions || []) {
    if (t.type === 'expense') push(t.category);
  }
  for (const c of DEFAULT_EXPENSE_CATEGORIES) push(c);
  return out;
}

export function getMonthIncomePlan(workspace: WorkspaceData, monthKey: string): number {
  const map = workspace.monthlyIncomePlansByMonth;
  if (map && typeof map[monthKey] === 'number' && Number.isFinite(map[monthKey]) && map[monthKey] >= 0) {
    return map[monthKey];
  }
  return workspace.monthlyIncomePlan ?? 0;
}

export function getMonthBudgets(workspace: WorkspaceData, monthKey: string): BudgetItem[] {
  const map = workspace.monthlyBudgetsByMonth;
  if (map && Array.isArray(map[monthKey])) {
    return map[monthKey];
  }
  return workspace.budgets || [];
}

export function hasMonthAllocationConfig(workspace: WorkspaceData, monthKey: string): boolean {
  const hasIncome =
    Boolean(workspace.monthlyIncomePlansByMonth) &&
    Object.prototype.hasOwnProperty.call(workspace.monthlyIncomePlansByMonth, monthKey);
  const hasBudgets =
    Boolean(workspace.monthlyBudgetsByMonth) &&
    Object.prototype.hasOwnProperty.call(workspace.monthlyBudgetsByMonth, monthKey);
  return hasIncome || hasBudgets;
}

export function findPreviousConfiguredMonth(
  workspace: WorkspaceData,
  targetMonthKey: string
): string | null {
  const keys = new Set<string>([
    ...Object.keys(workspace.monthlyIncomePlansByMonth || {}),
    ...Object.keys(workspace.monthlyBudgetsByMonth || {}),
  ]);
  const earlier = Array.from(keys)
    .filter((k) => /^\d{4}-\d{2}$/.test(k) && k < targetMonthKey)
    .sort((a, b) => b.localeCompare(a));
  return earlier[0] || null;
}

export function copyAllocationFromPreviousMonth(
  workspace: WorkspaceData,
  targetMonthKey: string
): {
  sourceMonthKey: string | null;
  incomePlan: number;
  budgets: BudgetItem[];
} {
  const prevKey = findPreviousConfiguredMonth(workspace, targetMonthKey);
  const sourceIncome = prevKey
    ? getMonthIncomePlan(workspace, prevKey)
    : workspace.monthlyIncomePlan ?? 0;
  const sourceBudgets = prevKey
    ? getMonthBudgets(workspace, prevKey)
    : workspace.budgets || [];

  const clonedBudgets: BudgetItem[] = sourceBudgets.map((b, idx) => ({
    ...b,
    id: `bg-${targetMonthKey}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    period: b.period,
    spentAmount: 0,
  }));

  return {
    sourceMonthKey: prevKey,
    incomePlan: sourceIncome,
    budgets: clonedBudgets,
  };
}

export interface StarterBudgetTemplate {
  name: string;
  category: string;
  expenseGroup: ExpenseGroup;
  defaultPct: number;
}

export const STARTER_LIFE_BUDGETS: StarterBudgetTemplate[] = [
  { name: 'Nhà ở & Phí quản lý', category: 'Nhà ở & Phí quản lý', expenseGroup: 'essential', defaultPct: 28 },
  { name: 'Ăn uống & Thực phẩm', category: 'Ăn uống & Thực phẩm', expenseGroup: 'essential', defaultPct: 18 },
  { name: 'Di chuyển & Nhiên liệu', category: 'Di chuyển & Nhiên liệu', expenseGroup: 'essential', defaultPct: 7 },
  { name: 'Tiện ích & Internet', category: 'Tiện ích & Internet', expenseGroup: 'essential', defaultPct: 5 },
  { name: 'Giáo dục & Phát triển', category: 'Giáo dục & Phát triển', expenseGroup: 'lifestyle', defaultPct: 6 },
  { name: 'Sức khỏe & Thể thao', category: 'Sức khỏe & Thể thao', expenseGroup: 'essential', defaultPct: 4 },
  { name: 'Giải trí & Mua sắm', category: 'Giải trí & Mua sắm', expenseGroup: 'lifestyle', defaultPct: 8 },
  { name: 'Chi tiêu khác', category: 'Chi tiêu khác', expenseGroup: 'lifestyle', defaultPct: 4 },
];

export function createStarterLifeBudgets(
  salaryBase = 0,
  idPrefix = 'bg-starter'
): BudgetItem[] {
  return STARTER_LIFE_BUDGETS.map((tpl, idx) => ({
    id: `${idPrefix}-${idx + 1}`,
    name: tpl.name,
    category: tpl.category,
    expenseGroup: tpl.expenseGroup,
    period: 'monthly',
    scope: 'category',
    allocatedAmount: salaryBase > 0 ? Math.round((salaryBase * tpl.defaultPct) / 100) : 0,
    spentAmount: 0,
    alertThresholdPct: 85,
  }));
}

export type AssetBreakdownKey =
  | 'cash_salary'
  | 'bank'
  | 'savings'
  | 'ewallet'
  | 'investment'
  | 'lending'
  | 'other_assets';

export interface AssetBreakdownSegment {
  key: AssetBreakdownKey;
  labelVi: string;
  labelEn: string;
  amount: number;
  pct: number;
  count: number;
  color: string;
  descriptionVi: string;
  descriptionEn: string;
}

export interface AssetBreakdownResult {
  totalAssets: number;
  remainingSalaryHint: number;
  segments: AssetBreakdownSegment[];
}

export function computeAssetBreakdown(
  workspace: WorkspaceData,
  monthPrefix = getCurrentYearMonth()
): AssetBreakdownResult {
  const activeAccounts = workspace.accounts.filter((a) => a.status === 'active');
  const toWsCurrency = (bal: number, accCurrency: CurrencyCode) =>
    accCurrency === workspace.currency ? bal : convertCurrency(bal, accCurrency, workspace.currency);

  const sumByType = (type: FinancialAccount['type']) => {
    const matched = activeAccounts.filter((a) => a.type === type);
    const amount = matched.reduce((s, a) => s + Math.max(0, toWsCurrency(a.currentBalance, a.currency)), 0);
    return { amount, count: matched.length };
  };

  const cashStat = sumByType('cash');
  const bankStat = sumByType('bank');
  const savingsAccStat = sumByType('savings');
  const activeSavingsDeposits = (workspace.savingsDeposits ?? []).filter(
    (d) => d.status === 'active' && d.principal > 0
  );
  const savingsDepositAmount = activeSavingsDeposits.reduce(
    (s, d) => s + Math.max(0, toWsCurrency(d.principal, d.currency)),
    0
  );
  const savingsStat = {
    amount: savingsAccStat.amount + savingsDepositAmount,
    count: savingsAccStat.count + activeSavingsDeposits.length,
  };
  const ewalletStat = sumByType('ewallet');
  const investmentStat = sumByType('investment');
  const otherAccStat = sumByType('other');

  const lendingLoans = computeEffectiveLoans(workspace).filter(
    (l) => l.direction === 'lend' && l.principalRemaining > 0
  );
  const lendingAmount = lendingLoans.reduce((s, l) => s + Math.max(0, l.principalRemaining), 0);

  const physicalAssets = workspace.assets.filter((a) => a.status === 'active' && a.carryingValue > 0);
  const physicalAmount = physicalAssets.reduce((s, a) => s + Math.max(0, a.carryingValue), 0);

  const otherTotal = otherAccStat.amount + physicalAmount;
  const otherCount = otherAccStat.count + physicalAssets.length;

  const salarySnap = computeSalaryMonthSnapshot(workspace, monthPrefix);
  const remainingSalaryHint = Math.max(0, salarySnap.remainingSpendable);

  const raw: Omit<AssetBreakdownSegment, 'pct'>[] = ASSET_BREAKDOWN_META.map((meta) => {
    switch (meta.key) {
      case 'cash_salary':
        return { ...meta, amount: cashStat.amount, count: cashStat.count };
      case 'bank':
        return { ...meta, amount: bankStat.amount, count: bankStat.count };
      case 'savings':
        return { ...meta, amount: savingsStat.amount, count: savingsStat.count };
      case 'ewallet':
        return { ...meta, amount: ewalletStat.amount, count: ewalletStat.count };
      case 'investment':
        return { ...meta, amount: investmentStat.amount, count: investmentStat.count };
      case 'lending':
        return { ...meta, amount: lendingAmount, count: lendingLoans.length };
      case 'other_assets':
      default:
        return { ...meta, amount: otherTotal, count: otherCount };
    }
  });

  const totalAssets = raw.reduce((s, r) => s + r.amount, 0);
  const segments: AssetBreakdownSegment[] = raw.map((item) => ({
    ...item,
    pct: totalAssets > 0 ? Math.round((item.amount / totalAssets) * 1000) / 10 : 0,
  }));

  return {
    totalAssets,
    remainingSalaryHint,
    segments,
  };
}

export const ASSET_BREAKDOWN_META: {
  key: AssetBreakdownKey;
  labelVi: string;
  labelEn: string;
  color: string;
  descriptionVi: string;
  descriptionEn: string;
}[] = [
  {
    key: 'cash_salary',
    labelVi: 'Lương còn lại / Tiền mặt',
    labelEn: 'Cash / Remaining Salary',
    color: '#10B981',
    descriptionVi: 'Số dư ví tiền mặt sẵn dùng và phần lương chưa chi tiêu.',
    descriptionEn: 'Available cash wallet balance and unspent monthly salary.',
  },
  {
    key: 'bank',
    labelVi: 'Ngân hàng',
    labelEn: 'Bank Accounts',
    color: '#2563EB',
    descriptionVi: 'Tiền gửi thanh toán tại các ngân hàng.',
    descriptionEn: 'Checking balances across bank accounts.',
  },
  {
    key: 'savings',
    labelVi: 'Ví tiết kiệm',
    labelEn: 'Savings Wallets',
    color: '#0EA5E9',
    descriptionVi: 'Các khoản sổ tiết kiệm và ví tích lũy sinh lời.',
    descriptionEn: 'Savings deposits and yield-bearing wallets.',
  },
  {
    key: 'ewallet',
    labelVi: 'Ví điện tử',
    labelEn: 'E-Wallets',
    color: '#8B5CF6',
    descriptionVi: 'Số dư trên MoMo, ZaloPay, VNPay, ShopeePay...',
    descriptionEn: 'Digital wallet balances.',
  },
  {
    key: 'investment',
    labelVi: 'Đầu tư',
    labelEn: 'Investments',
    color: '#F59E0B',
    descriptionVi: 'Cổ phiếu, chứng chỉ quỹ, trái phiếu, vàng...',
    descriptionEn: 'Stocks, funds, bonds, and investment portfolios.',
  },
  {
    key: 'lending',
    labelVi: 'Cho vay (phải thu)',
    labelEn: 'Lending (Receivables)',
    color: '#14B8A6',
    descriptionVi: 'Các khoản bạn đang cho người khác vay chưa thu hồi.',
    descriptionEn: 'Money lent out pending repayment.',
  },
  {
    key: 'other_assets',
    labelVi: 'Tài sản khác',
    labelEn: 'Other Assets',
    color: '#64748B',
    descriptionVi: 'Tài sản cố định (xe cộ, thiết bị, bất động sản...) và tài khoản khác.',
    descriptionEn: 'Physical assets and other positive-balance accounts.',
  },
];

export interface AssetSeriesPoint {
  periodKey: string;
  label: string;
  totalAssets: number;
  segments: Record<AssetBreakdownKey, number>;
}

function mapAccountTypeToAssetBucket(type: AccountType): AssetBreakdownKey | null {
  switch (type) {
    case 'cash':
      return 'cash_salary';
    case 'bank':
      return 'bank';
    case 'savings':
      return 'savings';
    case 'ewallet':
      return 'ewallet';
    case 'investment':
      return 'investment';
    case 'other':
      return 'other_assets';
    case 'credit_card':
    case 'loan':
    default:
      return null;
  }
}

function emptyAssetBuckets(): Record<AssetBreakdownKey, number> {
  return {
    cash_salary: 0,
    bank: 0,
    savings: 0,
    ewallet: 0,
    investment: 0,
    lending: 0,
    other_assets: 0,
  };
}

function buildMonthlyAssetSnapshots(
  workspace: WorkspaceData,
  startYear: number,
  endYear: number
): Map<string, Record<AssetBreakdownKey, number>> {
  const currentMonth = getCurrentYearMonth();
  let latestActiveMonth = `${endYear}-12`;
  const activeAccounts = workspace.accounts.filter((a) => a.status === 'active');
  const activeAccountById = new Map<string, FinancialAccount>();
  for (const acc of activeAccounts) {
    activeAccountById.set(acc.id, acc);
  }

  const toWsCurrency = (amt: number, currency: CurrencyCode) =>
    currency === workspace.currency ? amt : convertCurrency(amt, currency, workspace.currency);

  const normalizeMonth = (iso?: string): string | null => {
    if (!iso || iso.length < 7) return null;
    const mk = iso.slice(0, 7);
    return /^\d{4}-\d{2}$/.test(mk) ? mk : null;
  };

  let minYear = startYear;
  let maxYear = endYear;
  const trackMonth = (mk: string | null) => {
    if (!mk) return;
    const yr = Number(mk.slice(0, 4));
    if (Number.isFinite(yr)) {
      if (yr < minYear) minYear = yr;
      if (yr > maxYear) maxYear = yr;
    }
    if (mk > latestActiveMonth) latestActiveMonth = mk;
  };

  // Per-account monthly balance deltas (in each account's native currency!)
  const accDeltaByMonth = new Map<string, Map<string, number>>();
  const knownDeltaSumByAcc = new Map<string, number>();
  const addAccDelta = (mk: string | null, accountId: string | undefined, deltaNative: number) => {
    if (!mk || !accountId || !Number.isFinite(deltaNative) || deltaNative === 0) return;
    if (!activeAccountById.has(accountId)) return;
    trackMonth(mk);
    let m = accDeltaByMonth.get(mk);
    if (!m) {
      m = new Map<string, number>();
      accDeltaByMonth.set(mk, m);
    }
    m.set(accountId, (m.get(accountId) ?? 0) + deltaNative);
    knownDeltaSumByAcc.set(accountId, (knownDeltaSumByAcc.get(accountId) ?? 0) + deltaNative);
  };

  const deltaForSource = (
    tx: Transaction,
    accCurrency: CurrencyCode
  ) => {
    if (tx.originalCurrency && tx.originalAmount !== undefined && tx.originalCurrency === accCurrency) {
      return tx.originalAmount;
    }
    return convertCurrency(tx.amount, tx.currency, accCurrency);
  };

  const deltaForDest = (
    tx: Transaction,
    accCurrency: CurrencyCode
  ) => {
    if (tx.targetCurrency && tx.convertedAmount !== undefined && tx.targetCurrency === accCurrency) {
      return tx.convertedAmount;
    }
    if (tx.originalCurrency && tx.originalAmount !== undefined && tx.originalCurrency === accCurrency) {
      return tx.originalAmount;
    }
    return convertCurrency(tx.amount, tx.currency, accCurrency);
  };

  // 1. Collect transaction deltas per individual account (and track earliest posted tx month per account)
  const earliestTxMkByAcc = new Map<string, string>();
  const noteTxMkForAcc = (accId: string | undefined, mk: string) => {
    if (!accId || !activeAccountById.has(accId)) return;
    const prev = earliestTxMkByAcc.get(accId);
    if (!prev || mk < prev) {
      earliestTxMkByAcc.set(accId, mk);
    }
  };

  const postedTxs = workspace.transactions.filter(
    (t) => t.status === 'posted' || t.status === 'approved'
  );
  for (const tx of postedTxs) {
    const mk = normalizeMonth(tx.date);
    if (!mk) continue;
    trackMonth(mk);

    const srcAcc = tx.sourceAccountId ? activeAccountById.get(tx.sourceAccountId) : undefined;
    const dstAcc = tx.destinationAccountId ? activeAccountById.get(tx.destinationAccountId) : undefined;
    noteTxMkForAcc(srcAcc?.id, mk);
    noteTxMkForAcc(dstAcc?.id, mk);

    if (tx.type === 'transfer') {
      if (srcAcc && dstAcc && srcAcc.id === dstAcc.id) continue;
      if (srcAcc) addAccDelta(mk, srcAcc.id, -deltaForSource(tx, srcAcc.currency));
      if (dstAcc) addAccDelta(mk, dstAcc.id, deltaForDest(tx, dstAcc.currency));
    } else if (tx.type === 'income' || tx.type === 'refund') {
      if (dstAcc) addAccDelta(mk, dstAcc.id, deltaForDest(tx, dstAcc.currency));
      else if (srcAcc) addAccDelta(mk, srcAcc.id, deltaForSource(tx, srcAcc.currency));
    } else if (tx.type === 'expense') {
      if (srcAcc) addAccDelta(mk, srcAcc.id, -deltaForSource(tx, srcAcc.currency));
      else if (dstAcc) addAccDelta(mk, dstAcc.id, -deltaForDest(tx, dstAcc.currency));
    } else if (tx.type === 'adjustment') {
      if (dstAcc) addAccDelta(mk, dstAcc.id, deltaForDest(tx, dstAcc.currency));
      if (srcAcc) addAccDelta(mk, srcAcc.id, -deltaForSource(tx, srcAcc.currency));
    }
  }

  // 2. Collect bank-account balance deltas caused by savings deposit events
  //    (explicit history or deductedFromBank === true are always applied;
  //     deductedFromBank === false is always skipped;
  //     legacy deposits with undefined flag are reconciled against openingBalance + known deltas vs currentBalance
  //     so non-deducted legacy deposits never invent phantom bank balances in earlier months!)
  const savingsDeposits = workspace.savingsDeposits ?? [];
  const legacyCandidatesByAcc = new Map<
    string,
    { startMk: string; settledMk: string | null; amtNative: number }[]
  >();
  for (const dep of savingsDeposits) {
    const startMk = normalizeMonth(dep.startDate) || currentMonth;
    const settledMk = dep.status === 'settled' ? normalizeMonth(dep.settledAt) : null;
    trackMonth(startMk);
    trackMonth(settledMk);

    if (dep.history && dep.history.length > 0) {
      for (const ev of dep.history) {
        const evMk = normalizeMonth(ev.date);
        if (!evMk) continue;
        trackMonth(evMk);
        if (!ev.accountId) continue;
        const acc = activeAccountById.get(ev.accountId);
        if (!acc) continue;
        const amtNative =
          dep.currency === acc.currency
            ? ev.amount
            : convertCurrency(ev.amount, dep.currency, acc.currency);
        if (ev.type === 'open' || ev.type === 'topup') {
          addAccDelta(evMk, acc.id, -amtNative);
        } else if (ev.type === 'settle') {
          addAccDelta(evMk, acc.id, amtNative);
        }
      }
    } else if (dep.bankAccountId && dep.deductedFromBank === true) {
      const acc = activeAccountById.get(dep.bankAccountId);
      if (acc) {
        const amtNative =
          dep.currency === acc.currency
            ? dep.principal
            : convertCurrency(dep.principal, dep.currency, acc.currency);
        addAccDelta(startMk, acc.id, -amtNative);
        if (settledMk) {
          addAccDelta(settledMk, acc.id, amtNative);
        }
      }
    } else if (dep.bankAccountId && dep.deductedFromBank === undefined && dep.status === 'active') {
      const acc = activeAccountById.get(dep.bankAccountId);
      if (acc && dep.principal > 0) {
        const amtNative =
          dep.currency === acc.currency
            ? dep.principal
            : convertCurrency(dep.principal, dep.currency, acc.currency);
        const list = legacyCandidatesByAcc.get(acc.id) ?? [];
        list.push({ startMk, settledMk, amtNative });
        legacyCandidatesByAcc.set(acc.id, list);
      }
    }
  }

  for (const [accId, candidates] of legacyCandidatesByAcc.entries()) {
    const acc = activeAccountById.get(accId);
    if (!acc) continue;
    let expected = acc.openingBalance + (knownDeltaSumByAcc.get(accId) ?? 0);
    // Only apply legacy deposits whose bank deduction actually explains currentBalance better than omitting it
    const sorted = [...candidates].sort((a, b) => b.amtNative - a.amtNative);
    for (const cand of sorted) {
      const baselineErr = Math.abs(acc.currentBalance - expected);
      const withDepErr = Math.abs(acc.currentBalance - (expected - cand.amtNative));
      if (withDepErr + 1 < baselineErr) {
        addAccDelta(cand.startMk, accId, -cand.amtNative);
        if (cand.settledMk) {
          addAccDelta(cand.settledMk, accId, cand.amtNative);
        }
        expected -= cand.amtNative;
      }
    }
  }

  // 3. Prepare date-accurate savings deposit principal per month (computed directly forward)
  const getSavingsDepositTotalForMonth = (mk: string): number => {
    let total = 0;
    for (const dep of savingsDeposits) {
      if (dep.history && dep.history.length > 0) {
        let bal = 0;
        for (const ev of dep.history) {
          const evMk = normalizeMonth(ev.date);
          if (!evMk || evMk > mk) continue;
          if (ev.type === 'open' || ev.type === 'topup') bal += Math.max(0, ev.amount);
          else if (ev.type === 'settle') bal = Math.max(0, bal - Math.max(0, ev.amount));
        }
        if (bal > 0) total += toWsCurrency(bal, dep.currency);
      } else {
        if (dep.principal <= 0) continue;
        const startMk = normalizeMonth(dep.startDate) || currentMonth;
        const settledMk = dep.status === 'settled' ? normalizeMonth(dep.settledAt) : null;
        const isActiveInMonth =
          startMk <= mk &&
          (dep.status === 'active' || (settledMk !== null && mk < settledMk));
        if (isActiveInMonth) {
          total += toWsCurrency(dep.principal, dep.currency);
        }
      }
    }
    return total;
  };

  // 4. Prepare date-accurate lending receivables per month
  //    (manual lend loans honor startDate; tx-derived loans accumulate forward exactly like computeEffectiveLoans!)
  const manualLendLoans = workspace.loans.filter(
    (l) => l.direction === 'lend' && l.principalRemaining > 0
  );
  const manualLendKeys = new Set<string>();
  for (const l of workspace.loans) {
    const dir = l.direction === 'lend' ? 'lend' : 'borrow';
    const lenderKey = normalizeCounterpartyKey(l.lender);
    const nameKey = normalizeCounterpartyKey(l.name);
    if (lenderKey) manualLendKeys.add(`${dir}::${lenderKey}`);
    if (nameKey) manualLendKeys.add(`${dir}::${nameKey}`);
    trackMonth(normalizeMonth(l.startDate));
  }

  const lendTxEvents: { mk: string; key: string; delta: number }[] = [];
  for (const tx of postedTxs) {
    const kind = classifyLoanFlowKind(tx);
    if (kind !== 'lend' && kind !== 'collect_lend') continue;
    const rawParty =
      (tx.counterparty || '').trim() ||
      (tx.description || '').trim() ||
      'Người vay';
    const compositeKey = `lend::${normalizeCounterpartyKey(rawParty)}`;
    if (manualLendKeys.has(compositeKey)) continue;
    const mk = normalizeMonth(tx.date);
    if (!mk) continue;
    trackMonth(mk);
    const amt = Math.max(0, toWsCurrency(tx.amount, tx.currency));
    lendTxEvents.push({
      mk,
      key: compositeKey,
      delta: kind === 'lend' ? amt : -amt,
    });
  }
  lendTxEvents.sort((a, b) => a.mk.localeCompare(b.mk));

  const getLendingTotalForMonth = (mk: string): number => {
    let total = 0;
    for (const loan of manualLendLoans) {
      const startMk = normalizeMonth(loan.startDate) || currentMonth;
      if (startMk <= mk) {
        total += Math.max(0, loan.principalRemaining);
      }
    }
    const perCounterparty = new Map<string, number>();
    for (const ev of lendTxEvents) {
      if (ev.mk > mk) break;
      perCounterparty.set(ev.key, (perCounterparty.get(ev.key) ?? 0) + ev.delta);
    }
    for (const val of perCounterparty.values()) {
      if (val > 0) total += val;
    }
    return total;
  };

  // 5. Prepare date-accurate fixed physical assets per month (honoring acquisitionDate)
  const activeAssets = workspace.assets.filter(
    (a) => a.status === 'active' && a.carryingValue > 0
  );
  for (const asset of activeAssets) {
    trackMonth(normalizeMonth(asset.acquisitionDate));
  }
  const getPhysicalAssetsTotalForMonth = (mk: string): number => {
    let total = 0;
    for (const asset of activeAssets) {
      const acqMk = normalizeMonth(asset.acquisitionDate) || currentMonth;
      if (acqMk <= mk) {
        total += Math.max(0, asset.carryingValue);
      }
    }
    return total;
  };

  // 6. Compute per-account effective start month from openedAt (falling back to earliest posted tx if backdated)
  const effectiveStartMkByAcc = new Map<string, string | null>();
  for (const acc of activeAccounts) {
    const openedMk = normalizeMonth(acc.openedAt);
    if (openedMk) {
      trackMonth(openedMk);
      const earliestTxMk = earliestTxMkByAcc.get(acc.id);
      const startMk = earliestTxMk && earliestTxMk < openedMk ? earliestTxMk : openedMk;
      effectiveStartMkByAcc.set(acc.id, startMk);
    } else {
      effectiveStartMkByAcc.set(acc.id, null);
    }
  }

  // 7. Walk backward per individual active account from live currentBalance
  const allMonthKeys: string[] = [];
  for (let y = minYear; y <= maxYear; y += 1) {
    for (let m = 1; m <= 12; m += 1) {
      allMonthKeys.push(`${y}-${String(m).padStart(2, '0')}`);
    }
  }

  const runningAccBal = new Map<string, number>();
  for (const acc of activeAccounts) {
    runningAccBal.set(acc.id, acc.currentBalance);
  }

  const snapshots = new Map<string, Record<AssetBreakdownKey, number>>();

  for (let i = allMonthKeys.length - 1; i >= 0; i -= 1) {
    const mk = allMonthKeys[i];
    const buckets = emptyAssetBuckets();

    if (mk <= latestActiveMonth) {
      for (const acc of activeAccounts) {
        const startMk = effectiveStartMkByAcc.get(acc.id);
        if (startMk && mk < startMk) continue;
        const bucket = mapAccountTypeToAssetBucket(acc.type);
        if (!bucket) continue;
        const balNative = runningAccBal.get(acc.id) ?? 0;
        if (balNative > 0) {
          buckets[bucket] += toWsCurrency(balNative, acc.currency);
        }
      }

      buckets.savings += getSavingsDepositTotalForMonth(mk);
      buckets.lending += getLendingTotalForMonth(mk);
      buckets.other_assets += getPhysicalAssetsTotalForMonth(mk);

      const rounded = emptyAssetBuckets();
      for (const meta of ASSET_BREAKDOWN_META) {
        rounded[meta.key] = Math.max(0, Math.round(buckets[meta.key]));
      }
      snapshots.set(mk, rounded);

      const monthDeltas = accDeltaByMonth.get(mk);
      if (monthDeltas) {
        for (const [accId, delta] of monthDeltas.entries()) {
          runningAccBal.set(accId, (runningAccBal.get(accId) ?? 0) - delta);
        }
      }
    } else {
      for (const acc of activeAccounts) {
        const startMk = effectiveStartMkByAcc.get(acc.id);
        if (startMk && mk < startMk) continue;
        const bucket = mapAccountTypeToAssetBucket(acc.type);
        if (!bucket) continue;
        if (acc.currentBalance > 0) {
          buckets[bucket] += toWsCurrency(acc.currentBalance, acc.currency);
        }
      }
      buckets.savings += getSavingsDepositTotalForMonth(mk);
      buckets.lending += getLendingTotalForMonth(mk);
      buckets.other_assets += getPhysicalAssetsTotalForMonth(mk);
      const rounded = emptyAssetBuckets();
      for (const meta of ASSET_BREAKDOWN_META) {
        rounded[meta.key] = Math.max(0, Math.round(buckets[meta.key]));
      }
      snapshots.set(mk, rounded);
    }
  }

  return snapshots;
}

export function computeAssetBreakdownSeriesForYear(
  workspace: WorkspaceData,
  yearPrefix = getCurrentYear()
): AssetSeriesPoint[] {
  const yearNum = Number(yearPrefix) || new Date().getFullYear();
  const snapshots = buildMonthlyAssetSnapshots(workspace, yearNum, yearNum);
  return Array.from({ length: 12 }, (_, idx) => {
    const mk = `${yearPrefix}-${String(idx + 1).padStart(2, '0')}`;
    const segs = snapshots.get(mk) ?? emptyAssetBuckets();
    const totalAssets = ASSET_BREAKDOWN_META.reduce((s, m) => s + segs[m.key], 0);
    return {
      periodKey: mk,
      label: `T${idx + 1}`,
      totalAssets,
      segments: segs,
    };
  });
}

export function computeAssetBreakdownSeriesMultiYear(workspace: WorkspaceData): AssetSeriesPoint[] {
  const years = [...getAvailableYears(workspace)].sort((a, b) => a.localeCompare(b));
  const fallbackYear = getCurrentYear();
  const orderedYears = years.length > 0 ? years : [fallbackYear];
  const startYr = Number(orderedYears[0]) || new Date().getFullYear();
  const endYr = Number(orderedYears[orderedYears.length - 1]) || startYr;
  const snapshots = buildMonthlyAssetSnapshots(workspace, startYr, endYr);

  return orderedYears.map((yr) => {
    const mk = `${yr}-12`;
    const segs = snapshots.get(mk) ?? emptyAssetBuckets();
    const totalAssets = ASSET_BREAKDOWN_META.reduce((s, m) => s + segs[m.key], 0);
    return {
      periodKey: yr,
      label: yr,
      totalAssets,
      segments: segs,
    };
  });
}

