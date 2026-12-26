import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  addMonthsToIsoDate,
  applyTransactionToAccounts,
  computeSalaryMonthSnapshot,
  computeWorkspaceSummary,
  copyAllocationFromPreviousMonth,
  getMergedExpenseCategories,
  getMonthBudgets,
  getMonthIncomePlan,
  reverseTransactionFromAccounts,
} from './accounting';
import type { FinancialAccount, LoanItem, Transaction, WorkspaceData } from '../types/finance';

function makeAccount(id: string, balance: number, currency: 'VND' | 'USD' = 'VND'): FinancialAccount {
  return {
    id,
    name: id,
    type: 'bank',
    institution: 'Bank',
    accountNumberMasked: '•••• 0001',
    currency,
    openingBalance: balance,
    currentBalance: balance,
    availableBalance: balance,
    status: 'active',
  };
}

function makeEmptyWorkspace(accounts: FinancialAccount[], loans: LoanItem[]): WorkspaceData {
  return {
    id: 'ws-test',
    name: 'Test',
    type: 'personal',
    currency: 'VND',
    country: 'VN',
    timezone: 'Asia/Ho_Chi_Minh',
    accountingMode: 'basic',
    fiscalYearStartMonth: 1,
    accounts,
    transactions: [],
    recurringRules: [],
    budgets: [],
    goals: [],
    assets: [],
    loans,
    chartOfAccounts: [],
    journalEntries: [],
    periods: [],
    invoices: [],
    team: [],
    approvals: [],
    documents: [],
  };
}

describe('reverseTransactionFromAccounts', () => {
  it('restores exact account balances for posted income, expense, refund, and transfer', () => {
    const startAccounts = [makeAccount('a1', 10_000_000), makeAccount('a2', 2_000_000)];

    const txs: Transaction[] = [
      {
        id: 't1',
        date: '2026-12-01',
        type: 'income',
        amount: 5_000_000,
        currency: 'VND',
        destinationAccountId: 'a1',
        category: 'Lương',
        description: 'Lương',
        counterparty: 'CTY',
        referenceNumber: 'R1',
        status: 'posted',
        tags: [],
      },
      {
        id: 't2',
        date: '2026-12-02',
        type: 'expense',
        amount: 1_200_000,
        currency: 'VND',
        sourceAccountId: 'a1',
        category: 'Ăn uống',
        description: 'Cơm',
        counterparty: 'Quán',
        referenceNumber: 'R2',
        status: 'posted',
        tags: [],
      },
      {
        id: 't3',
        date: '2026-12-03',
        type: 'transfer',
        amount: 3_000_000,
        currency: 'VND',
        sourceAccountId: 'a1',
        destinationAccountId: 'a2',
        category: 'Chuyển nội bộ',
        description: 'Chuyển',
        counterparty: 'Nội bộ',
        referenceNumber: 'R3',
        status: 'posted',
        tags: [],
      },
      {
        id: 't4',
        date: '2026-12-04',
        type: 'refund',
        amount: 200_000,
        currency: 'VND',
        destinationAccountId: 'a2',
        category: 'Hoàn tiền',
        description: 'Refund',
        counterparty: 'Shop',
        referenceNumber: 'R4',
        status: 'posted',
        tags: [],
      },
    ];

    let afterApply = startAccounts;
    for (const tx of txs) {
      afterApply = applyTransactionToAccounts(afterApply, tx);
    }
    assert.equal(afterApply[0].currentBalance, 10_800_000);
    assert.equal(afterApply[1].currentBalance, 5_200_000);

    let afterReverse = afterApply;
    for (const tx of txs) {
      afterReverse = reverseTransactionFromAccounts(afterReverse, tx);
    }
    assert.equal(afterReverse[0].currentBalance, 10_000_000);
    assert.equal(afterReverse[1].currentBalance, 2_000_000);
  });

  it('ignores draft transactions when reversing', () => {
    const start = [makeAccount('a1', 5_000_000)];
    const draftTx = {
      type: 'expense' as const,
      amount: 1_000_000,
      currency: 'VND' as const,
      status: 'draft' as const,
      sourceAccountId: 'a1',
    };
    const res = reverseTransactionFromAccounts(start, draftTx);
    assert.equal(res[0].currentBalance, 5_000_000);
  });
});

describe('computeWorkspaceSummary loan direction separation', () => {
  it('counts lending (direction=lend) as receivable asset and borrowing as liability', () => {
    const ws = makeEmptyWorkspace(
      [makeAccount('cash', 50_000_000)],
      [
        {
          id: 'l-borrow',
          name: 'Vay mua xe',
          lender: 'VPBank',
          direction: 'borrow',
          loanType: 'auto',
          principalOriginal: 100_000_000,
          principalRemaining: 30_000_000,
          annualInterestRate: 9,
          termMonths: 24,
          monthsPaid: 12,
          monthlyPayment: 5_000_000,
          nextDueDate: '2027-01-05',
        },
        {
          id: 'l-legacy',
          name: 'Khoản vay cũ (chưa có direction)',
          lender: 'Techcombank',
          loanType: 'personal',
          principalOriginal: 20_000_000,
          principalRemaining: 10_000_000,
          annualInterestRate: 8,
          termMonths: 12,
          monthsPaid: 6,
          monthlyPayment: 2_000_000,
          nextDueDate: '2027-01-10',
        },
        {
          id: 'l-lend',
          name: 'Cho Minh mượn',
          lender: 'Minh',
          direction: 'lend',
          loanType: 'personal',
          principalOriginal: 25_000_000,
          principalRemaining: 15_000_000,
          annualInterestRate: 0,
          termMonths: 5,
          monthsPaid: 2,
          monthlyPayment: 5_000_000,
          nextDueDate: '2027-01-15',
        },
      ]
    );

    const summary = computeWorkspaceSummary(ws, '2026-12');
    assert.equal(summary.loanReceivables, 15_000_000);
    assert.equal(summary.totalAssets, 65_000_000); // 50M cash + 15M lending receivable
    assert.equal(summary.loanLiabilities, 40_000_000); // 30M borrow + 10M legacy borrow
    assert.equal(summary.totalLiabilities, 40_000_000);
    assert.equal(summary.netWorth, 25_000_000); // 65M - 40M
  });
});

describe('addMonthsToIsoDate', () => {
  it('advances dates cleanly across month-end and year boundaries', () => {
    assert.equal(addMonthsToIsoDate('2026-01-31', 1), '2026-02-28');
    assert.equal(addMonthsToIsoDate('2026-12-15', 1), '2027-01-15');
    assert.equal(addMonthsToIsoDate('2026-05-10', 12), '2027-05-10');
  });
});

describe('computeSalaryMonthSnapshot', () => {
  it('calculates remaining salary, daily safe spend, and 50/30/20 group stats accurately', () => {
    const ws = makeEmptyWorkspace([makeAccount('a1', 30_000_000)], []);
    ws.monthlyIncomePlan = 20_000_000;
    ws.budgets = [
      {
        id: 'b1',
        name: 'Ăn uống',
        scope: 'category',
        category: 'Ăn uống & Thực phẩm',
        expenseGroup: 'essential',
        allocatedAmount: 6_000_000,
        spentAmount: 0,
        period: 'monthly',
        alertThresholdPct: 80,
      },
      {
        id: 'b2',
        name: 'Giải trí',
        scope: 'category',
        category: 'Giải trí & Mua sắm',
        expenseGroup: 'lifestyle',
        allocatedAmount: 3_000_000,
        spentAmount: 0,
        period: 'monthly',
        alertThresholdPct: 80,
      },
    ];
    ws.transactions = [
      {
        id: 'tx1',
        date: '2026-12-05',
        type: 'expense',
        amount: 3_000_000,
        currency: 'VND',
        sourceAccountId: 'a1',
        category: 'Ăn uống & Thực phẩm',
        description: 'Siêu thị',
        counterparty: 'Winmart',
        referenceNumber: 'R1',
        status: 'posted',
        tags: [],
      },
      {
        id: 'tx2',
        date: '2026-12-10',
        type: 'expense',
        amount: 2_000_000,
        currency: 'VND',
        sourceAccountId: 'a1',
        category: 'Giải trí & Mua sắm',
        description: 'Mua đồ',
        counterparty: 'Shopee',
        referenceNumber: 'R2',
        status: 'posted',
        tags: [],
      },
      {
        id: 'tx-prev',
        date: '2026-11-28',
        type: 'expense',
        amount: 9_000_000,
        currency: 'VND',
        sourceAccountId: 'a1',
        category: 'Ăn uống & Thực phẩm',
        description: 'Tháng trước',
        counterparty: 'Khác',
        referenceNumber: 'R3',
        status: 'posted',
        tags: [],
      },
    ];

    const snap = computeSalaryMonthSnapshot(ws, '2026-12', 20_000_000, '2026-12-21');
    assert.equal(snap.salaryBase, 20_000_000);
    assert.equal(snap.salarySource, 'override');
    assert.equal(snap.actualExpenses, 5_000_000);
    assert.equal(snap.remainingSpendable, 15_000_000);
    assert.equal(snap.spentPctOfSalary, 25);
    assert.equal(snap.daysRemaining, 11); // Dec 21..31 inclusive
    assert.equal(snap.dailySafeSpend, Math.floor(15_000_000 / 11));
    assert.equal(snap.paceStatus, 'healthy');
    assert.equal(snap.groups.find((g) => g.key === 'essential')?.actualAmount, 3_000_000);
    assert.equal(snap.groups.find((g) => g.key === 'lifestyle')?.actualAmount, 2_000_000);
    assert.equal(snap.groups.find((g) => g.key === 'savings')?.actualAmount, 15_000_000);
  });

  it('flags over status and falls back to actual income when no salary plan is set', () => {
    const ws = makeEmptyWorkspace([makeAccount('a1', 5_000_000)], []);
    ws.transactions = [
      {
        id: 'inc1',
        date: '2026-12-01',
        type: 'income',
        amount: 10_000_000,
        currency: 'VND',
        destinationAccountId: 'a1',
        category: 'Lương chính thức',
        description: 'Lương',
        counterparty: 'CTY',
        referenceNumber: 'I1',
        status: 'posted',
        tags: [],
      },
      {
        id: 'exp1',
        date: '2026-12-03',
        type: 'expense',
        amount: 12_000_000,
        currency: 'VND',
        sourceAccountId: 'a1',
        category: 'Nhà ở & Phí quản lý',
        description: 'Thuê nhà',
        counterparty: 'Chủ nhà',
        referenceNumber: 'E1',
        status: 'posted',
        tags: [],
      },
    ];

    const snap = computeSalaryMonthSnapshot(ws, '2026-12', undefined, '2026-12-10');
    assert.equal(snap.salarySource, 'actual');
    assert.equal(snap.salaryBase, 10_000_000);
    assert.equal(snap.remainingSpendable, -2_000_000);
    assert.equal(snap.dailySafeSpend, 0);
    assert.equal(snap.paceStatus, 'over');
  });
});

describe('per-month allocation and expense categories (Spec v2)', () => {
  it('reads month-specific salary & budgets and falls back to workspace defaults', () => {
    const ws = makeEmptyWorkspace([makeAccount('a1', 10_000_000)], []);
    ws.monthlyIncomePlan = 18_000_000;
    ws.budgets = [
      {
        id: 'b-default',
        name: 'Ăn uống',
        scope: 'category',
        category: 'Ăn uống & Thực phẩm',
        expenseGroup: 'essential',
        allocatedAmount: 5_000_000,
        spentAmount: 0,
        period: 'monthly',
        alertThresholdPct: 80,
      },
    ];
    ws.monthlyIncomePlansByMonth = { '2026-11': 22_000_000 };
    ws.monthlyBudgetsByMonth = {
      '2026-11': [
        {
          id: 'b-nov',
          name: 'Nhà ở',
          scope: 'category',
          category: 'Nhà ở & Tiền thuê',
          expenseGroup: 'essential',
          allocatedAmount: 7_000_000,
          spentAmount: 3_000_000,
          period: 'monthly',
          alertThresholdPct: 80,
        },
      ],
    };

    assert.equal(getMonthIncomePlan(ws, '2026-11'), 22_000_000);
    assert.equal(getMonthIncomePlan(ws, '2026-12'), 18_000_000);
    assert.equal(getMonthBudgets(ws, '2026-11')[0].allocatedAmount, 7_000_000);
    assert.equal(getMonthBudgets(ws, '2026-12')[0].id, 'b-default');

    const copied = copyAllocationFromPreviousMonth(ws, '2026-12');
    assert.equal(copied.sourceMonthKey, '2026-11');
    assert.equal(copied.incomePlan, 22_000_000);
    assert.equal(copied.budgets.length, 1);
    assert.equal(copied.budgets[0].allocatedAmount, 7_000_000);
    assert.equal(copied.budgets[0].spentAmount, 0);
    assert.equal(copied.budgets[0].period, 'monthly');
    assert.notEqual(copied.budgets[0].id, 'b-nov');
  });

  it('merges custom, budget, transaction, and default categories without case duplicates', () => {
    const ws = makeEmptyWorkspace([], []);
    ws.customExpenseCategories = ['Thú cưng', 'ăn uống & thực phẩm'];
    const merged = getMergedExpenseCategories(ws);
    assert.ok(merged.includes('Thú cưng'));
    assert.equal(
      merged.filter((c) => c.toLowerCase() === 'ăn uống & thực phẩm').length,
      1
    );
    assert.ok(merged.length >= DEFAULT_EXPENSE_CATEGORIES.length + 1);
  });
});

