import test from 'node:test';
import assert from 'node:assert/strict';
import type { FinancialAccount, Transaction, WorkspaceData } from '../types/finance';
import {
  classifyTransactionMainGroup,
  computeAccountLedgerDiscrepancies,
  computeMonthlySpreadsheetSummary,
  extractLinkedInvestmentId,
  extractLinkedLoanId,
  extractLinkedSavingsEvent,
  extractLinkedSavingsId,
  getMonthDateBounds,
  getSignedTransactionAmount,
  investmentIdTag,
  loanIdTag,
  savingsEventTag,
  savingsIdTag,
} from './ledgerSync';

function makeAccount(partial: Partial<FinancialAccount>): FinancialAccount {
  return {
    id: partial.id || 'acc-1',
    name: partial.name || 'MB Bank',
    type: partial.type || 'bank',
    institution: partial.institution || 'MB Bank',
    accountNumberMasked: '**** 1234',
    currency: partial.currency || 'VND',
    openingBalance: partial.openingBalance ?? 0,
    currentBalance: partial.currentBalance ?? 0,
    availableBalance: partial.availableBalance ?? partial.currentBalance ?? 0,
    status: partial.status || 'active',
  };
}

function makeTx(partial: Partial<Transaction>): Transaction {
  return {
    id: partial.id || 'tx-1',
    date: partial.date || '2026-12-10',
    type: partial.type || 'expense',
    amount: partial.amount ?? 100_000,
    currency: partial.currency || 'VND',
    sourceAccountId: partial.sourceAccountId,
    destinationAccountId: partial.destinationAccountId,
    category: partial.category || 'Ăn uống & Thực phẩm',
    description: partial.description || 'Test tx',
    counterparty: partial.counterparty || 'Shop',
    referenceNumber: partial.referenceNumber || 'REF-1',
    status: partial.status || 'posted',
    tags: partial.tags || [],
    originalAmount: partial.originalAmount,
    originalCurrency: partial.originalCurrency,
    targetCurrency: partial.targetCurrency,
    convertedAmount: partial.convertedAmount,
  };
}

function makeWorkspace(overrides: Partial<WorkspaceData> = {}): WorkspaceData {
  return {
    id: 'ws-1',
    name: 'Personal',
    type: 'personal',
    currency: 'VND',
    country: 'VN',
    timezone: 'Asia/Ho_Chi_Minh',
    accountingMode: 'basic',
    fiscalYearStartMonth: 1,
    accounts: [],
    transactions: [],
    recurringRules: [],
    budgets: [],
    goals: [],
    assets: [],
    loans: [],
    chartOfAccounts: [],
    journalEntries: [],
    periods: [],
    invoices: [],
    team: [],
    approvals: [],
    documents: [],
    ...overrides,
  };
}

test('extracts linked savings, loan, and investment tags accurately', () => {
  const tx = makeTx({
    tags: ['transfer', 'linked-savings', savingsIdTag('sav-99'), savingsEventTag('open'), loanIdTag('ln-4'), investmentIdTag('inv-2')],
  });
  assert.equal(extractLinkedSavingsId(tx), 'sav-99');
  assert.equal(extractLinkedSavingsEvent(tx), 'open');
  assert.equal(extractLinkedLoanId(tx), 'ln-4');
  assert.equal(extractLinkedInvestmentId(tx), 'inv-2');
  assert.equal(extractLinkedSavingsId(makeTx({ tags: ['expense'] })), null);
});

test('classifyTransactionMainGroup maps all transaction flows cleanly', () => {
  assert.equal(classifyTransactionMainGroup(makeTx({ type: 'expense' })).labelVi, 'Chi');
  assert.equal(classifyTransactionMainGroup(makeTx({ type: 'income' })).labelVi, 'Thu');
  assert.equal(classifyTransactionMainGroup(makeTx({ type: 'refund' })).labelVi, 'Thu');
  assert.equal(classifyTransactionMainGroup(makeTx({ type: 'transfer' })).labelVi, 'Tài sản');
  assert.equal(
    classifyTransactionMainGroup(makeTx({ type: 'expense', category: 'Cho vay', tags: ['loan-flow', 'lend'] })).labelVi,
    'Tài sản'
  );
  assert.equal(
    classifyTransactionMainGroup(makeTx({ type: 'income', category: 'Đi vay', tags: ['loan-flow', 'borrow'] })).labelVi,
    'Nợ phải trả'
  );
  assert.equal(
    classifyTransactionMainGroup(makeTx({ type: 'expense', category: 'Trả nợ gốc', tags: ['loan-flow', 'repay_borrow'] })).labelVi,
    'Nợ phải trả'
  );
});

test('getSignedTransactionAmount reflects direction and filtered wallet', () => {
  assert.equal(getSignedTransactionAmount(makeTx({ type: 'expense', amount: 250_000 })), -250_000);
  assert.equal(getSignedTransactionAmount(makeTx({ type: 'income', amount: 500_000 })), 500_000);
  const transfer = makeTx({
    type: 'transfer',
    amount: 1_000_000,
    sourceAccountId: 'acc-a',
    destinationAccountId: 'acc-b',
  });
  assert.equal(getSignedTransactionAmount(transfer, 'acc-a'), -1_000_000);
  assert.equal(getSignedTransactionAmount(transfer, 'acc-b'), 1_000_000);
});

test('computeAccountLedgerDiscrepancies detects unrecorded balance changes and ignores balanced accounts', () => {
  const ws = makeWorkspace({
    accounts: [
      makeAccount({ id: 'acc-ok', name: 'Vietcombank', openingBalance: 10_000_000, currentBalance: 9_500_000 }),
      makeAccount({ id: 'acc-diff', name: 'MB Bank', openingBalance: 5_000_000, currentBalance: 8_000_000 }),
    ],
    transactions: [
      makeTx({ id: 't1', type: 'expense', amount: 500_000, sourceAccountId: 'acc-ok' }),
      makeTx({ id: 't2', type: 'income', amount: 1_000_000, destinationAccountId: 'acc-diff' }),
    ],
  });
  const issues = computeAccountLedgerDiscrepancies(ws);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].accountId, 'acc-diff');
  assert.equal(issues[0].expectedBalance, 6_000_000);
  assert.equal(issues[0].actualBalance, 8_000_000);
  assert.equal(issues[0].diff, 2_000_000);
  assert.equal(issues[0].explainedByLegacySavings, false);
});

test('computeAccountLedgerDiscrepancies flags legacy unlinked savings explanation', () => {
  const ws = makeWorkspace({
    accounts: [
      makeAccount({ id: 'acc-bank', name: 'TCB', openingBalance: 20_000_000, currentBalance: 10_000_000 }),
    ],
    savingsDeposits: [
      {
        id: 'sav-old',
        name: 'Sổ cũ',
        bankAccountId: 'acc-bank',
        bankName: 'TCB',
        principal: 10_000_000,
        currency: 'VND',
        annualInterestRate: 5.5,
        termMonths: 6,
        startDate: '2026-10-01',
        autoRenew: true,
        status: 'active',
        deductedFromBank: true,
      },
    ],
  });
  const issues = computeAccountLedgerDiscrepancies(ws);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].diff, -10_000_000);
  assert.equal(issues[0].explainedByLegacySavings, true);
});

test('computeAccountLedgerDiscrepancies supports multi-currency FX transfers without false positives', () => {
  const ws = makeWorkspace({
    accounts: [
      makeAccount({ id: 'vnd', currency: 'VND', openingBalance: 30_000_000, currentBalance: 4_600_000 }),
      makeAccount({ id: 'usd', currency: 'USD', openingBalance: 0, currentBalance: 1000 }),
    ],
    transactions: [
      makeTx({
        id: 'fx-1',
        type: 'transfer',
        currency: 'VND',
        amount: 25_400_000,
        originalAmount: 25_400_000,
        originalCurrency: 'VND',
        targetCurrency: 'USD',
        convertedAmount: 1000,
        sourceAccountId: 'vnd',
        destinationAccountId: 'usd',
        tags: ['transfer', 'fx-exchange'],
      }),
    ],
  });
  assert.equal(computeAccountLedgerDiscrepancies(ws).length, 0);
});

test('computeMonthlySpreadsheetSummary aggregates income, expenses, variance, last month, and completion dates', () => {
  const bounds = getMonthDateBounds('2026-12');
  assert.equal(bounds.startDate, '2026-12-01');
  assert.equal(bounds.endDate, '2026-12-31');
  assert.equal(bounds.prevMonthKey, '2026-11');

  const ws = makeWorkspace({
    budgets: [
      {
        id: 'b1',
        name: 'Ăn uống',
        category: 'Ăn uống & Thực phẩm',
        period: 'monthly',
        scope: 'category',
        allocatedAmount: 3_000_000,
        spentAmount: 0,
        alertThresholdPct: 80,
      },
      {
        id: 'b2',
        name: 'Đi lại',
        category: 'Di chuyển',
        period: 'monthly',
        scope: 'category',
        allocatedAmount: 500_000,
        spentAmount: 0,
        alertThresholdPct: 80,
      },
    ],
    completedBudgetCategoriesByMonth: {
      '2026-12': {
        'ăn uống & thực phẩm': '2026-12-20',
      },
    },
    transactions: [
      makeTx({ id: 'i1', date: '2026-12-05', type: 'income', category: 'Lương chính thức', amount: 15_000_000 }),
      makeTx({ id: 'i2', date: '2026-12-10', type: 'income', category: 'Thưởng', amount: 1_000_000 }),
      makeTx({ id: 'e1', date: '2026-12-12', type: 'expense', category: 'Ăn uống & Thực phẩm', amount: 3_500_000 }),
      makeTx({ id: 'e2', date: '2026-12-14', type: 'expense', category: 'Di chuyển', amount: 300_000 }),
      makeTx({ id: 'ep1', date: '2026-11-15', type: 'expense', category: 'Ăn uống & Thực phẩm', amount: 2_800_000 }),
      makeTx({ id: 'ep2', date: '2026-11-20', type: 'expense', category: 'Du lịch', amount: 1_200_000 }),
    ],
  });

  const summary = computeMonthlySpreadsheetSummary(ws, '2026-12');
  assert.equal(summary.totalIncome, 16_000_000);
  assert.equal(summary.totalExpenses, 3_800_000);
  assert.equal(summary.balance, 12_200_000);
  assert.equal(summary.incomeItems.length, 2);
  assert.equal(summary.totalActual, 3_800_000);
  assert.equal(summary.totalBudget, 3_500_000);
  assert.equal(summary.totalVariance, 300_000);

  const food = summary.categoryRows.find((r) => r.category === 'Ăn uống & Thực phẩm');
  assert.ok(food);
  assert.equal(food.actual, 3_500_000);
  assert.equal(food.variance, 500_000);
  assert.equal(food.lastMonthActual, 2_800_000);
  assert.equal(food.completedDate, '2026-12-20');

  const travel = summary.categoryRows.find((r) => r.category === 'Du lịch');
  assert.ok(travel);
  assert.equal(travel.actual, 0);
  assert.equal(travel.lastMonthActual, 1_200_000);
});
