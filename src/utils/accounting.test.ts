import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STARTER_LIFE_BUDGETS,
  applyTransactionToAccounts,
  buildMonthlyAllocationRows,
  buildMultiYearCsvRows,
  buildTransactionsCsvRows,
  computeAnnualComparison,
  computeAssetBreakdown,
  computeAssetBreakdownSeriesForYear,
  computeAssetBreakdownSeriesMultiYear,
  computeEffectiveLoans,
  computeExpenseBreakdownByCategory,
  computeMonthlyAllocationSummary,
  computeMultiYearComparison,
  computeSalaryMonthSnapshot,
  computeTrailingCashFlowHistory,
  computeTrailingNetWorthHistory,
  computeTrialBalance,
  computeWorkspaceSummary,
  computeYearMonthlyNetWorthSeries,
  convertCurrency,
  createJournalEntryFromTransaction,
  createReversalJournalEntry,
  createStarterLifeBudgets,
  formatCsvWithBom,
  formatShortAccountName,
  generateLoanSchedule,
  getAvailableMonths,
  getAvailableYears,
  getCurrentYearMonth,
  getExchangeRate,
  isSalaryAllocationIncome,
  matchesDateRange,
  parseBankStatementCsv,
  postJournalEntry,
  reorderAllocationCategoryKeys,
  resolveExpenseCoaCode,
  validateJournalEntry,
} from './accounting';
import { SEED_WORKSPACES, createCleanWorkspace } from '../data/seedData';

test('Personal workspace demo data maintains exact mathematical consistency', () => {
  const personal = SEED_WORKSPACES.find((w) => w.id === 'ws-personal');
  assert.ok(personal, 'Personal workspace should exist');

  const summary = computeWorkspaceSummary(personal, '2026-12');
  assert.equal(summary.totalAssets, 850_000_000);
  assert.equal(summary.totalLiabilities, 120_000_000);
  assert.equal(summary.netWorth, 730_000_000);
  assert.equal(summary.monthlyIncome, 45_000_000);
  assert.equal(summary.monthlyExpenses, 22_500_000);
  assert.equal(summary.netCashFlow, 22_500_000);
});

test('Double-entry validator blocks unbalanced journal entries and closed periods', () => {
  const unbalanced = validateJournalEntry(
    [
      { id: '1', accountCode: '112', accountName: 'Bank', debit: 10_000_000, credit: 0, currency: 'VND', description: 'D' },
      { id: '2', accountCode: '511', accountName: 'Revenue', debit: 0, credit: 5_000_000, currency: 'VND', description: 'C' },
    ],
    { id: 'p-open', label: '12/2026', startDate: '2026-12-01', endDate: '2026-12-31', status: 'open' }
  );
  assert.equal(unbalanced.isValid, false);
  assert.equal(unbalanced.difference, 5_000_000);

  const closedPeriod = validateJournalEntry(
    [
      { id: '1', accountCode: '112', accountName: 'Bank', debit: 10_000_000, credit: 0, currency: 'VND', description: 'D' },
      { id: '2', accountCode: '511', accountName: 'Revenue', debit: 0, credit: 10_000_000, currency: 'VND', description: 'C' },
    ],
    { id: 'p-closed', label: '11/2026', startDate: '2026-11-01', endDate: '2026-11-30', status: 'closed' }
  );
  assert.equal(closedPeriod.isValid, false);
});

test('Posting and reversing a balanced journal entry preserves Trial Balance equilibrium', () => {
  const business = SEED_WORKSPACES.find((w) => w.id === 'ws-business')!;
  const openPeriod = business.periods.find((p) => p.status === 'open')!;

  const draft = {
    id: 'je-test',
    entryNumber: 'JE-TEST-01',
    transactionDate: '2026-12-09',
    postingDate: '2026-12-09',
    periodId: openPeriod.id,
    description: 'Test balanced entry',
    reference: 'REF-1',
    status: 'draft' as const,
    lines: [
      { id: 'l1', accountCode: '642', accountName: 'G&A', debit: 12_000_000, credit: 0, currency: 'VND' as const, description: 'Expense' },
      { id: 'l2', accountCode: '112', accountName: 'Bank', debit: 0, credit: 12_000_000, currency: 'VND' as const, description: 'Paid' },
    ],
  };

  const posted = postJournalEntry(draft, openPeriod);
  assert.equal(posted.status, 'posted');

  const tbAfterPost = computeTrialBalance(business.chartOfAccounts, [...business.journalEntries, posted]);
  assert.equal(tbAfterPost.isBalanced, true);
  assert.equal(tbAfterPost.totalEndingDebit, tbAfterPost.totalEndingCredit);

  const { updatedOriginal, reversalEntry } = createReversalJournalEntry(posted, '2026-12-09', openPeriod.id, 'JE-TEST-REV');
  assert.equal(updatedOriginal.status, 'reversed');
  assert.equal(reversalEntry.lines[0].credit, 12_000_000);
  assert.equal(reversalEntry.lines[1].debit, 12_000_000);

  const tbAfterReversal = computeTrialBalance(business.chartOfAccounts, [...business.journalEntries, updatedOriginal, reversalEntry]);
  assert.equal(tbAfterReversal.isBalanced, true);
});

test('Internal transfer shifts balances between accounts without inflating total cash', () => {
  const personal = SEED_WORKSPACES.find((w) => w.id === 'ws-personal')!;
  const cashBefore = computeWorkspaceSummary(personal).cashBalance;

  const updatedAccounts = applyTransactionToAccounts(personal.accounts, {
    type: 'transfer',
    amount: 20_000_000,
    currency: 'VND',
    sourceAccountId: 'acc-p-vcb',
    destinationAccountId: 'acc-p-tcb',
  });

  const vcb = updatedAccounts.find((a) => a.id === 'acc-p-vcb')!;
  const tcb = updatedAccounts.find((a) => a.id === 'acc-p-tcb')!;
  assert.equal(vcb.currentBalance, 75_000_000);
  assert.equal(tcb.currentBalance, 130_000_000);

  const cashAfter = computeWorkspaceSummary({ ...personal, accounts: updatedAccounts }).cashBalance;
  assert.equal(cashAfter, cashBefore);
});

test('Loan amortization schedule pays off principal completely to zero', () => {
  const schedule = generateLoanSchedule(120_000_000, 8.4, 24, 6);
  assert.equal(schedule.length, 24);
  assert.equal(schedule[5].status, 'paid');
  assert.equal(schedule[6].status, 'upcoming');
  assert.equal(schedule[schedule.length - 1].endingBalance, 0);
});

test('Posted transactions auto-generate balanced double-entry journal lines and Q4 range matches Oct-Dec', () => {
  const business = SEED_WORKSPACES.find((w) => w.id === 'ws-business')!;
  const je = createJournalEntryFromTransaction(
    {
      id: 'tx-auto-1',
      date: '2026-12-09',
      type: 'expense',
      amount: 3_500_000,
      currency: 'VND',
      sourceAccountId: business.accounts[0].id,
      category: 'Văn phòng phẩm',
      description: 'Mua thiết bị văn phòng',
      counterparty: 'Phong Vũ',
      referenceNumber: 'TX-9911',
      status: 'posted',
      tags: ['expense'],
    },
    business
  );
  assert.ok(je, 'Journal entry should be generated for posted expense');
  const val = validateJournalEntry(je.lines);
  assert.equal(val.isValid, true);
  assert.equal(val.totalDebit, 3_500_000);
  assert.equal(val.totalCredit, 3_500_000);

  assert.equal(matchesDateRange('2026-10-15', '2026-Q4'), true);
  assert.equal(matchesDateRange('2026-09-30', '2026-Q4'), false);
});

test('Personal workspace provides sorted multi-month history and accurate category breakdown', () => {
  const personal = SEED_WORKSPACES.find((w) => w.id === 'ws-personal')!;
  const months = getAvailableMonths(personal);
  assert.ok(months.includes('2026-12'));
  assert.ok(months.includes('2026-11'));
  assert.ok(months.includes('2026-10'));
  assert.equal(months[0] >= months[1], true);

  const novSummary = computeWorkspaceSummary(personal, '2026-11');
  assert.equal(novSummary.monthlyIncome, 42_000_000);
  assert.equal(novSummary.monthlyExpenses, 20_600_000);
  assert.equal(novSummary.netCashFlow, 21_400_000);

  const decBreakdown = computeExpenseBreakdownByCategory(personal, '2026-12');
  const decTotal = decBreakdown.reduce((sum, b) => sum + b.amount, 0);
  assert.equal(decTotal, 22_500_000);
  const housing = decBreakdown.find((b) => b.category === 'Nhà ở & Phí quản lý');
  assert.ok(housing);
  assert.equal(housing.coaCode, '6421');
  assert.equal(housing.amount, 9_500_000);
});

test('Monthly salary allocation computes month-specific spending and COA sub-account journals', () => {
  const personal = SEED_WORKSPACES.find((w) => w.id === 'ws-personal')!;

  const novAllocation = computeMonthlyAllocationSummary(personal, '2026-11');
  // Only "Lương chính thức" (38M) counts toward salary allocation; "Tư vấn chuyên môn" (4M) is excluded
  assert.equal(novAllocation.incomeActual, 38_000_000);
  assert.equal(novAllocation.salaryBase, 38_000_000);
  assert.equal(novAllocation.actualExpenses, 20_600_000);

  const foodBudget = novAllocation.items.find((i) => i.budget.category === 'Ăn uống & Thực phẩm');
  assert.ok(foodBudget);
  assert.equal(foodBudget.coaCode, '6422');
  assert.equal(foodBudget.actualSpentInMonth, 5_800_000);

  const customSalary = computeMonthlyAllocationSummary(personal, '2026-12', 50_000_000);
  assert.equal(customSalary.salaryBase, 50_000_000);
  assert.equal(customSalary.totalAllocated, 24_700_000);
  assert.equal(customSalary.unallocatedAmount, 25_300_000);

  assert.equal(resolveExpenseCoaCode('Ăn uống & Thực phẩm', personal.chartOfAccounts), '6422');
  assert.equal(resolveExpenseCoaCode('Tiện ích & Internet', personal.chartOfAccounts), '6424');

  const foodTx = createJournalEntryFromTransaction(
    {
      id: 'tx-food-test',
      date: '2026-12-10',
      type: 'expense',
      amount: 250_000,
      currency: 'VND',
      sourceAccountId: 'acc-p-vcb',
      category: 'Ăn uống & Thực phẩm',
      description: 'Cơm trưa',
      counterparty: 'Quán ăn',
      referenceNumber: 'TX-FOOD-1',
      status: 'posted',
      tags: ['expense'],
    },
    personal
  );
  assert.ok(foodTx);
  assert.equal(foodTx.lines[0].accountCode, '6422');
  assert.equal(foodTx.lines[1].accountCode, '112');
});

test('Annual comparison summarizes multi-month totals and monthly Net Worth series', () => {
  const personal = SEED_WORKSPACES.find((w) => w.id === 'ws-personal')!;
  const annual = computeAnnualComparison(personal, '2026');

  assert.equal(annual.months.length, 3);
  assert.equal(annual.months[0].monthKey, '2026-10');
  assert.equal(annual.months[1].monthKey, '2026-11');
  assert.equal(annual.months[2].monthKey, '2026-12');

  assert.equal(annual.totalIncome, 125_000_000);
  assert.equal(annual.totalExpense, 61_600_000);
  assert.equal(annual.totalNet, 63_400_000);
  assert.ok(annual.incomeBreakdown.some((r) => r.category === 'Lương chính thức'));

  const nwSeries = computeYearMonthlyNetWorthSeries(personal, '2026');
  assert.equal(nwSeries.length, 12);
  assert.equal(nwSeries[11].netWorth, 730_000_000);
  assert.equal(nwSeries[10].netWorth, 730_000_000 - 22_500_000);
  assert.equal(nwSeries[9].netWorth, 730_000_000 - 22_500_000 - 21_400_000);
});

test('Short account names, multi-year comparison, and CSV export rows work accurately', () => {
  const personal = SEED_WORKSPACES.find((w) => w.id === 'ws-personal')!;

  // Short account names
  assert.equal(formatShortAccountName(personal.accounts.find((a) => a.id === 'acc-p-cash')), 'Tiền mặt');
  assert.equal(formatShortAccountName(personal.accounts.find((a) => a.id === 'acc-p-vcb')), 'Vietcombank');
  assert.equal(formatShortAccountName(personal.accounts.find((a) => a.id === 'acc-p-tcb')), 'Techcombank');
  assert.equal(formatShortAccountName(personal.accounts.find((a) => a.id === 'acc-p-momo')), 'MoMo');

  // Available years & Multi-year comparison (2023 from ast-p-1 acquisitionDate, plus 2024, 2025, 2026, and current calendar year)
  const currentYear = String(new Date().getFullYear());
  const expectedYears = Array.from(new Set([currentYear, '2026', '2025', '2024', '2023'])).sort((a, b) => Number(b) - Number(a));
  const years = getAvailableYears(personal);
  assert.deepEqual(years, expectedYears);

  const multi = computeMultiYearComparison(personal);
  assert.equal(multi.years.length, expectedYears.length);
  const byYear = new Map(multi.years.map((y) => [y.year, y]));
  assert.equal(byYear.get('2023')?.income, 0);
  assert.equal(byYear.get('2023')?.expense, 0);
  assert.equal(byYear.get('2024')?.income, 380_000_000);
  assert.equal(byYear.get('2024')?.expense, 220_000_000);
  assert.equal(byYear.get('2025')?.income, 440_000_000);
  assert.equal(byYear.get('2025')?.expense, 240_000_000);
  assert.equal(byYear.get('2025')?.incomeDeltaPct, 15.8);

  // CSV builders include UTF-8 BOM and accurate rows
  const txRows = buildTransactionsCsvRows(personal, '2026-12');
  assert.equal(txRows[0][0], 'Date');
  assert.equal(txRows.length, 10); // header + 9 transactions in Dec 2026
  const csvStr = formatCsvWithBom(txRows);
  assert.ok(csvStr.startsWith('\uFEFF'));

  const multiRows = buildMultiYearCsvRows(personal);
  assert.equal(multiRows.length, expectedYears.length + 1); // header + all available years
});

test('Multi-currency conversion and FX transfer update account balances in native currencies accurately', () => {
  assert.equal(getExchangeRate('USD', 'VND'), 25_400);
  assert.equal(convertCurrency(100, 'USD', 'VND'), 2_540_000);
  assert.equal(convertCurrency(2_540_000, 'VND', 'USD'), 100);

  const personal = SEED_WORKSPACES.find((w) => w.id === 'ws-personal')!;
  const withUsdAccount = [
    ...personal.accounts,
    {
      id: 'acc-p-usd',
      name: 'Ví USD',
      type: 'bank' as const,
      institution: 'HSBC USD',
      accountNumberMasked: '•••• 8801',
      currency: 'USD' as const,
      openingBalance: 1_000,
      currentBalance: 1_000,
      availableBalance: 1_000,
      ledgerAccountCode: '1122',
      status: 'active' as const,
    },
  ];

  // Summary converts USD balance (1,000 USD = 25,400,000 VND) cleanly
  const summaryWithUsd = computeWorkspaceSummary({ ...personal, accounts: withUsdAccount }, '2026-12');
  assert.equal(summaryWithUsd.netWorth, 730_000_000 + 25_400_000);

  // FX transfer: convert 5,080,000 VND from VCB into 200 USD in acc-p-usd
  const afterFx = applyTransactionToAccounts(withUsdAccount, {
    type: 'transfer',
    amount: 5_080_000,
    currency: 'VND',
    sourceAccountId: 'acc-p-vcb',
    destinationAccountId: 'acc-p-usd',
    originalAmount: 5_080_000,
    originalCurrency: 'VND',
    targetCurrency: 'USD',
    convertedAmount: 200,
  });

  const vcbAfter = afterFx.find((a) => a.id === 'acc-p-vcb')!;
  const usdAfter = afterFx.find((a) => a.id === 'acc-p-usd')!;
  assert.equal(vcbAfter.currentBalance, 95_000_000 - 5_080_000);
  assert.equal(usdAfter.currentBalance, 1_200);
});

test('Clean workspace starts completely empty at zero across balances, charts, and trial balance', () => {
  const cleanWs = createCleanWorkspace({
    name: 'Cá nhân — Tester',
    type: 'personal',
    currency: 'VND',
    ownerName: 'Tester',
    ownerEmail: 'tester@example.com',
  });

  const ym = getCurrentYearMonth();
  const summary = computeWorkspaceSummary(cleanWs, ym);
  assert.equal(summary.totalAssets, 0);
  assert.equal(summary.totalLiabilities, 0);
  assert.equal(summary.netWorth, 0);
  assert.equal(summary.monthlyIncome, 0);
  assert.equal(summary.monthlyExpenses, 0);
  assert.equal(cleanWs.transactions.length, 0);
  assert.equal(cleanWs.budgets.length, STARTER_LIFE_BUDGETS.length);
  assert.equal(cleanWs.budgets.every((b) => b.allocatedAmount === 0), true);

  const tb = computeTrialBalance(cleanWs.chartOfAccounts, cleanWs.journalEntries);
  assert.equal(tb.totalEndingDebit, 0);
  assert.equal(tb.totalEndingCredit, 0);
  assert.equal(tb.isBalanced, true);

  const cashFlow = computeTrailingCashFlowHistory(cleanWs, ym, 6);
  assert.equal(cashFlow.length, 6);
  assert.equal(cashFlow.every((pt) => pt.income === 0 && pt.expense === 0 && pt.net === 0), true);

  const nwHistory = computeTrailingNetWorthHistory(cleanWs, ym, 6);
  assert.equal(nwHistory.length, 6);
  assert.equal(nwHistory.every((pt) => pt.value === 0), true);
});

test('Bank statement CSV parser extracts income and expense entries accurately', () => {
  const csv = [
    'Date,Type,Category,Description,Amount,Currency',
    '2026-12-10,income,Lương chính thức,Lương tháng 12,25000000,VND',
    '2026-12-11,expense,Ăn uống & Thực phẩm,Siêu thị,850000,VND',
  ].join('\n');

  const parsed = parseBankStatementCsv(csv, 'VND', 'acc-cash-1');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].type, 'income');
  assert.equal(parsed[0].amount, 25_000_000);
  assert.equal(parsed[0].destinationAccountId, 'acc-cash-1');
  assert.equal(parsed[1].type, 'expense');
  assert.equal(parsed[1].amount, 850_000);
  assert.equal(parsed[1].sourceAccountId, 'acc-cash-1');
});

test('Starter life budgets match Ghi nhận Thu / Chi categories exactly with no COA code suffix', () => {
  const zeroBudgets = createStarterLifeBudgets(0, 'bg-zero');
  assert.equal(zeroBudgets.length, STARTER_LIFE_BUDGETS.length);
  assert.ok(zeroBudgets.some((b) => b.category === 'Nhà ở & Phí quản lý'));
  assert.ok(zeroBudgets.some((b) => b.category === 'Ăn uống & Thực phẩm'));
  assert.ok(zeroBudgets.some((b) => b.category === 'Tiện ích & Internet'));
  assert.ok(zeroBudgets.some((b) => b.category === 'Giải trí & Mua sắm'));
  assert.equal(zeroBudgets.every((b) => !/\(\d{4}\)/.test(b.category)), true);
  assert.equal(zeroBudgets.every((b) => b.allocatedAmount === 0), true);

  const scaled = createStarterLifeBudgets(20_000_000, 'bg-scaled');
  const housing = scaled.find((b) => b.category === 'Nhà ở & Phí quản lý');
  const food = scaled.find((b) => b.category === 'Ăn uống & Thực phẩm');
  assert.equal(housing?.allocatedAmount, 5_600_000);
  assert.equal(food?.allocatedAmount, 3_600_000);
});

test('Loan-flow transactions update account balances across accounts without affecting monthly salary allocation', () => {
  const ws = createCleanWorkspace({
    id: 'ws-loan-test',
    name: 'Loan Test',
    type: 'personal',
    currency: 'VND',
    ownerName: 'Tester',
    ownerEmail: 'tester@example.com',
  });
  ws.monthlyIncomePlan = 99_000_000; // Must NOT override actual ledger salary!
  ws.accounts = [
    {
      id: 'acc-a',
      name: 'VCB',
      institution: 'Vietcombank',
      type: 'bank',
      accountNumberMasked: '****1111',
      currency: 'VND',
      openingBalance: 30_000_000,
      currentBalance: 30_000_000,
      availableBalance: 30_000_000,
      status: 'active',
      ledgerAccountCode: '112',
    },
    {
      id: 'acc-b',
      name: 'MoMo',
      institution: 'MoMo',
      type: 'ewallet',
      accountNumberMasked: '****2222',
      currency: 'VND',
      openingBalance: 2_000_000,
      currentBalance: 2_000_000,
      availableBalance: 2_000_000,
      status: 'active',
      ledgerAccountCode: '112',
    },
  ];
  ws.transactions = [
    {
      id: 'tx-sal',
      date: '2026-12-05',
      type: 'income',
      amount: 20_000_000,
      currency: 'VND',
      destinationAccountId: 'acc-a',
      category: 'Lương chính thức',
      description: 'Lương tháng 12',
      counterparty: 'Công ty',
      referenceNumber: 'TX-SAL',
      status: 'posted',
      tags: ['income'],
    },
    {
      id: 'tx-lend-a',
      date: '2026-12-10',
      type: 'expense',
      amount: 5_000_000,
      currency: 'VND',
      sourceAccountId: 'acc-a',
      category: 'Cho vay',
      description: 'Cho anh Nam vay',
      counterparty: 'Anh Nam',
      referenceNumber: 'LN-1',
      status: 'posted',
      tags: ['expense', 'loan-flow', 'lend'],
    },
    {
      id: 'tx-collect-b',
      date: '2026-12-20',
      type: 'income',
      amount: 3_000_000,
      currency: 'VND',
      destinationAccountId: 'acc-b',
      category: 'Thu hồi cho vay',
      description: 'Anh Nam trả một phần',
      counterparty: 'Anh Nam',
      referenceNumber: 'LN-2',
      status: 'posted',
      tags: ['income', 'loan-flow', 'collect_lend'],
    },
  ];

  // Balances move from A (lend) and into B (collect)
  const afterLend = applyTransactionToAccounts(ws.accounts, ws.transactions[1]);
  const afterBoth = applyTransactionToAccounts(afterLend, ws.transactions[2]);
  assert.equal(afterBoth.find((a) => a.id === 'acc-a')?.currentBalance, 25_000_000);
  assert.equal(afterBoth.find((a) => a.id === 'acc-b')?.currentBalance, 5_000_000);

  // Salary allocation strictly uses recorded salary (20M), ignoring monthlyIncomePlan (99M) and loan flows
  const summary = computeMonthlyAllocationSummary(ws, '2026-12');
  assert.equal(summary.incomeActual, 20_000_000);
  assert.equal(summary.salaryBase, 20_000_000);
  assert.equal(summary.actualExpenses, 0);

  const snap = computeSalaryMonthSnapshot(ws, '2026-12', undefined, '2026-12-23');
  assert.equal(snap.salaryBase, 20_000_000);
  assert.equal(snap.salarySource, 'actual');
  assert.equal(snap.actualExpenses, 0);
  assert.equal(snap.remainingSpendable, 20_000_000);

  // Annual income breakdown must also exclude loan-flow repayments
  const annual = computeAnnualComparison(ws, '2026');
  assert.equal(annual.totalIncome, 20_000_000);
  assert.equal(annual.incomeBreakdown.some((r) => r.category === 'Thu hồi cho vay'), false);
});

test('Asset breakdown partitions cash, bank, savings, ewallet, investment, lending, and physical assets accurately', () => {
  const personal = SEED_WORKSPACES.find((w) => w.id === 'ws-personal')!;
  const breakdown = computeAssetBreakdown(personal, '2026-12');
  const expectedTotal = computeWorkspaceSummary(personal, '2026-12').totalAssets;

  assert.equal(breakdown.totalAssets, expectedTotal);
  const segByKey = new Map(breakdown.segments.map((s) => [s.key, s]));
  assert.equal(segByKey.size, 7);
  const sumSegments = breakdown.segments.reduce((s, r) => s + r.amount, 0);
  assert.equal(sumSegments, expectedTotal);

  for (const seg of breakdown.segments) {
    assert.ok(seg.pct >= 0 && seg.pct <= 100);
    if (seg.amount === 0) {
      assert.equal(seg.pct, 0);
    }
  }

  // Verify zero-asset clean workspace handles division by zero gracefully
  const cleanWs = createCleanWorkspace({
    name: 'Trống',
    type: 'personal',
    currency: 'VND',
    ownerName: 'A',
    ownerEmail: 'a@example.com',
  });
  const emptyBreakdown = computeAssetBreakdown(cleanWs, '2026-12');
  assert.equal(emptyBreakdown.totalAssets, 0);
  assert.equal(emptyBreakdown.segments.every((s) => s.amount === 0 && s.pct === 0), true);

  // Verify synthetic multi-type workspace splits savings, ewallet, investment, lending, and physical assets
  const synthetic = {
    ...cleanWs,
    accounts: [
      { id: 'a1', name: 'Tiền mặt', type: 'cash' as const, institution: 'Tiền mặt', accountNumberMasked: '—', currency: 'VND' as const, openingBalance: 10_000_000, currentBalance: 10_000_000, availableBalance: 10_000_000, ledgerAccountCode: '111', status: 'active' as const },
      { id: 'a2', name: 'VCB', type: 'bank' as const, institution: 'Vietcombank', accountNumberMasked: '1234', currency: 'VND' as const, openingBalance: 30_000_000, currentBalance: 30_000_000, availableBalance: 30_000_000, ledgerAccountCode: '112', status: 'active' as const },
      { id: 'a3', name: 'Sổ TK', type: 'savings' as const, institution: 'ACB', accountNumberMasked: '5678', currency: 'VND' as const, openingBalance: 20_000_000, currentBalance: 20_000_000, availableBalance: 20_000_000, ledgerAccountCode: '128', status: 'active' as const },
      { id: 'a4', name: 'MoMo', type: 'ewallet' as const, institution: 'MoMo', accountNumberMasked: '9000', currency: 'VND' as const, openingBalance: 5_000_000, currentBalance: 5_000_000, availableBalance: 5_000_000, ledgerAccountCode: '112', status: 'active' as const },
      { id: 'a5', name: 'SSI', type: 'investment' as const, institution: 'SSI', accountNumberMasked: '1111', currency: 'VND' as const, openingBalance: 15_000_000, currentBalance: 15_000_000, availableBalance: 15_000_000, ledgerAccountCode: '121', status: 'active' as const },
    ],
    loans: [
      {
        id: 'l1',
        name: 'Cho bạn vay',
        lender: 'Minh',
        direction: 'lend' as const,
        loanType: 'personal' as const,
        principalOriginal: 20_000_000,
        principalRemaining: 20_000_000,
        annualInterestRate: 0,
        termMonths: 12,
        monthsPaid: 0,
        monthlyPayment: 0,
        startDate: '2026-12-01',
        nextDueDate: '2027-01-01',
      },
    ],
    assets: [],
  };
  const syn = computeAssetBreakdown(synthetic, '2026-12');
  assert.equal(syn.totalAssets, 100_000_000);
  const synMap = new Map(syn.segments.map((s) => [s.key, s]));
  assert.equal(synMap.get('cash_salary')?.pct, 10);
  assert.equal(synMap.get('bank')?.pct, 30);
  assert.equal(synMap.get('savings')?.pct, 20);
  assert.equal(synMap.get('ewallet')?.pct, 5);
  assert.equal(synMap.get('investment')?.pct, 15);
  assert.equal(synMap.get('lending')?.pct, 20);
  assert.equal(synMap.get('other_assets')?.pct, 0);
});

test('Spec v5: buildMonthlyAllocationRows returns all starter categories even with zero spend and stays live-synced', () => {
  const cleanWs = createCleanWorkspace({
    name: 'Allocation Mirror Test',
    type: 'personal',
    currency: 'VND',
    ownerName: 'Tester',
    ownerEmail: 'tester@example.com',
  });
  cleanWs.budgets = [
    {
      id: 'b-food',
      name: 'Ăn uống & Thực phẩm',
      category: 'Ăn uống & Thực phẩm',
      expenseGroup: 'essential',
      period: 'monthly',
      scope: 'category',
      allocatedAmount: 4_000_000,
      spentAmount: 0,
      alertThresholdPct: 85,
    },
  ];
  cleanWs.transactions = [
    {
      id: 't-food',
      date: '2026-12-03',
      type: 'expense',
      amount: 1_200_000,
      currency: 'VND',
      category: 'Ăn uống & Thực phẩm',
      description: 'Đi chợ',
      counterparty: 'Siêu thị',
      referenceNumber: 'F-1',
      status: 'posted',
      tags: ['expense'],
    },
  ];

  const rows = buildMonthlyAllocationRows(cleanWs, '2026-12', 'all');
  assert.equal(rows.length, STARTER_LIFE_BUDGETS.length);
  const foodRow = rows.find((r) => r.budget.category === 'Ăn uống & Thực phẩm')!;
  assert.equal(foodRow.allocatedAmount, 4_000_000);
  assert.equal(foodRow.actualSpentInMonth, 1_200_000);
  assert.equal(foodRow.utilizationPct, 30);

  // Zero-spend starter row still appears identically
  const transportRow = rows.find((r) => r.budget.category === 'Di chuyển & Nhiên liệu');
  assert.ok(transportRow);
  assert.equal(transportRow!.allocatedAmount, 0);
  assert.equal(transportRow!.actualSpentInMonth, 0);

  // Live update reflects immediately
  cleanWs.budgets[0].allocatedAmount = 6_000_000;
  const updated = buildMonthlyAllocationRows(cleanWs, '2026-12', 'all');
  const updatedFood = updated.find((r) => r.budget.category === 'Ăn uống & Thực phẩm')!;
  assert.equal(updatedFood.allocatedAmount, 6_000_000);
  assert.equal(updatedFood.utilizationPct, 20);
});

test('Spec v5: computeEffectiveLoans syncs loan-flow transactions across summary & asset breakdown without double-counting', () => {
  const ws = createCleanWorkspace({
    name: 'Loan Sync Test',
    type: 'personal',
    currency: 'VND',
    ownerName: 'Tester',
    ownerEmail: 'tester@example.com',
  });
  ws.accounts = [
    {
      id: 'vcb',
      name: 'Vietcombank',
      institution: 'Vietcombank',
      type: 'bank',
      accountNumberMasked: '****1111',
      currency: 'VND',
      openingBalance: 20_000_000,
      currentBalance: 20_000_000,
      availableBalance: 20_000_000,
      status: 'active',
      ledgerAccountCode: '112',
    },
    {
      id: 'momo',
      name: 'MoMo',
      institution: 'MoMo',
      type: 'ewallet',
      accountNumberMasked: '****2222',
      currency: 'VND',
      openingBalance: 0,
      currentBalance: 0,
      availableBalance: 0,
      status: 'active',
      ledgerAccountCode: '112',
    },
  ];

  const baseSummary = computeWorkspaceSummary(ws, '2026-12');
  assert.equal(baseSummary.netWorth, 20_000_000);

  // Lend 5M from VCB to Anh Nam, collect 2M into MoMo -> net lending = 3M, Net Worth stays 20M!
  const lendTx = {
    id: 'tx-lend',
    date: '2026-03-10',
    type: 'expense' as const,
    amount: 5_000_000,
    currency: 'VND' as const,
    sourceAccountId: 'vcb',
    category: 'Cho vay',
    description: 'Cho Anh Nam vay',
    counterparty: 'Anh Nam',
    referenceNumber: 'LN-1',
    status: 'posted' as const,
    tags: ['expense', 'loan-flow', 'lend'],
  };
  const collectTx = {
    id: 'tx-collect',
    date: '2026-05-01',
    type: 'income' as const,
    amount: 2_000_000,
    currency: 'VND' as const,
    destinationAccountId: 'momo',
    category: 'Thu hồi cho vay',
    description: 'Anh Nam trả 2tr',
    counterparty: 'Anh Nam',
    referenceNumber: 'LN-2',
    status: 'posted' as const,
    tags: ['income', 'loan-flow', 'collect_lend'],
  };
  // Borrow 10M into VCB, repay 4M from VCB -> net debt = 6M, Net Worth stays 20M!
  const borrowTx = {
    id: 'tx-borrow',
    date: '2026-04-01',
    type: 'income' as const,
    amount: 10_000_000,
    currency: 'VND' as const,
    destinationAccountId: 'vcb',
    category: 'Đi vay',
    description: 'Vay VPBank',
    counterparty: 'VPBank',
    referenceNumber: 'LN-3',
    status: 'posted' as const,
    tags: ['income', 'loan-flow', 'borrow'],
  };
  const repayTx = {
    id: 'tx-repay',
    date: '2026-06-01',
    type: 'expense' as const,
    amount: 4_000_000,
    currency: 'VND' as const,
    sourceAccountId: 'vcb',
    category: 'Trả nợ vay',
    description: 'Trả nợ VPBank',
    counterparty: 'VPBank',
    referenceNumber: 'LN-4',
    status: 'posted' as const,
    tags: ['expense', 'loan-flow', 'repay_borrow'],
  };

  let accs = ws.accounts;
  for (const tx of [lendTx, collectTx, borrowTx, repayTx]) {
    accs = applyTransactionToAccounts(accs, tx);
  }
  ws.accounts = accs;
  ws.transactions = [lendTx, collectTx, borrowTx, repayTx];
  ws.loans = []; // empty manual loans!

  const loans = computeEffectiveLoans(ws);
  assert.equal(loans.length, 2);
  const nam = loans.find((l) => l.lender === 'Anh Nam')!;
  const vp = loans.find((l) => l.lender === 'VPBank')!;
  assert.equal(nam.isDerivedFromTx, true);
  assert.equal(nam.direction, 'lend');
  assert.equal(nam.principalOriginal, 5_000_000);
  assert.equal(nam.principalRemaining, 3_000_000);
  assert.equal(vp.direction, 'borrow');
  assert.equal(vp.principalOriginal, 10_000_000);
  assert.equal(vp.principalRemaining, 6_000_000);

  const syncedSummary = computeWorkspaceSummary(ws, '2026-12');
  assert.equal(syncedSummary.loanReceivables, 3_000_000);
  assert.equal(syncedSummary.loanLiabilities, 6_000_000);
  assert.equal(syncedSummary.totalAssets, 26_000_000); // VCB 21M + MoMo 2M + lending 3M
  assert.equal(syncedSummary.netWorth, 20_000_000); // exact invariant!

  const breakdown = computeAssetBreakdown(ws, '2026-12');
  assert.equal(breakdown.totalAssets, 26_000_000);
  assert.equal(breakdown.segments.find((s) => s.key === 'lending')?.amount, 3_000_000);

  // Deduplication: if a manual LoanItem already tracks Anh Nam, do NOT double-count!
  ws.loans = [
    {
      id: 'manual-nam',
      name: 'Cho Anh Nam vay',
      lender: 'Anh Nam',
      direction: 'lend',
      loanType: 'personal',
      principalOriginal: 5_000_000,
      principalRemaining: 3_000_000,
      annualInterestRate: 0,
      termMonths: 6,
      monthsPaid: 1,
      monthlyPayment: 500_000,
      startDate: '2026-03-10',
      nextDueDate: '2027-01-10',
    },
  ];
  const deduped = computeEffectiveLoans(ws);
  assert.equal(deduped.filter((l) => l.lender === 'Anh Nam').length, 1);
  assert.equal(computeWorkspaceSummary(ws, '2026-12').loanReceivables, 3_000_000);
});

test('Spec v5: stacked asset breakdown series produces 12 months for a single year and chronological years for multi-year', () => {
  const ws = createCleanWorkspace({
    name: 'Asset Series Test',
    type: 'personal',
    currency: 'VND',
    ownerName: 'Tester',
    ownerEmail: 'tester@example.com',
  });
  ws.accounts = [
    {
      id: 'vcb',
      name: 'Vietcombank',
      institution: 'Vietcombank',
      type: 'bank',
      accountNumberMasked: '****1111',
      currency: 'VND',
      openingBalance: 10_000_000,
      currentBalance: 25_000_000,
      availableBalance: 25_000_000,
      status: 'active',
      ledgerAccountCode: '112',
    },
  ];
  ws.transactions = [
    {
      id: 't-2025',
      date: '2025-11-10',
      type: 'income',
      amount: 10_000_000,
      currency: 'VND',
      destinationAccountId: 'vcb',
      category: 'Lương',
      description: 'Lương 2025',
      counterparty: 'Cty',
      referenceNumber: '1',
      status: 'posted',
      tags: ['income'],
    },
    {
      id: 't-2026-lend',
      date: '2026-04-05',
      type: 'expense',
      amount: 5_000_000,
      currency: 'VND',
      sourceAccountId: 'vcb',
      category: 'Cho vay',
      description: 'Cho Minh vay',
      counterparty: 'Minh',
      referenceNumber: '2',
      status: 'posted',
      tags: ['expense', 'loan-flow', 'lend'],
    },
  ];

  const yearSeries = computeAssetBreakdownSeriesForYear(ws, '2026');
  assert.equal(yearSeries.length, 12);
  assert.equal(yearSeries[0].label, 'T1');
  assert.equal(yearSeries[11].label, 'T12');

  // T12 matches computeAssetBreakdown totalAssets exactly (25M bank + 5M lending = 30M)
  const expectedTotal = computeAssetBreakdown(ws, '2026-12').totalAssets;
  assert.equal(yearSeries[11].totalAssets, expectedTotal);
  assert.equal(yearSeries[11].segments.lending, 5_000_000);
  // Before lending in 2026-04, lending = 0 and bank = 30M (total invariant = 30M!)
  assert.equal(yearSeries[2].segments.lending, 0);
  assert.equal(yearSeries[2].segments.bank, 30_000_000);
  assert.equal(yearSeries[2].totalAssets, 30_000_000);

  const multiSeries = computeAssetBreakdownSeriesMultiYear(ws);
  assert.ok(multiSeries.length >= 2);
  assert.deepEqual(
    multiSeries.map((p) => p.label),
    [...multiSeries.map((p) => p.label)].sort()
  );
  assert.equal(multiSeries[multiSeries.length - 1].totalAssets, expectedTotal);
});

test('Spec v6: reorderAllocationCategoryKeys moves items immutably and ignores invalid indices', () => {
  const initial = ['Nhà ở & Phí quản lý', 'Ăn uống & Thực phẩm', 'Di chuyển & Nhiên liệu', 'Giải trí & Mua sắm'];

  // Move item upward (index 2 -> 0)
  const movedUp = reorderAllocationCategoryKeys(initial, 2, 0);
  assert.deepEqual(movedUp, ['Di chuyển & Nhiên liệu', 'Nhà ở & Phí quản lý', 'Ăn uống & Thực phẩm', 'Giải trí & Mua sắm']);
  // Original array must stay untouched
  assert.deepEqual(initial, ['Nhà ở & Phí quản lý', 'Ăn uống & Thực phẩm', 'Di chuyển & Nhiên liệu', 'Giải trí & Mua sắm']);

  // Move item downward (index 0 -> 3)
  const movedDown = reorderAllocationCategoryKeys(initial, 0, 3);
  assert.deepEqual(movedDown, ['Ăn uống & Thực phẩm', 'Di chuyển & Nhiên liệu', 'Giải trí & Mua sắm', 'Nhà ở & Phí quản lý']);

  // No-op & out-of-bounds return shallow copy unchanged
  assert.deepEqual(reorderAllocationCategoryKeys(initial, 1, 1), initial);
  assert.deepEqual(reorderAllocationCategoryKeys(initial, -1, 2), initial);
  assert.deepEqual(reorderAllocationCategoryKeys(initial, 0, 99), initial);
});

test('Spec v6: buildMonthlyAllocationRows respects budgetCategoryOrder (case-insensitive) and appends unlisted categories', () => {
  const ws = createCleanWorkspace({
    name: 'Order Sync Test',
    type: 'personal',
    currency: 'VND',
    ownerName: 'Tester',
    ownerEmail: 'tester@example.com',
  });
  ws.budgets = [
    {
      id: 'b-food',
      name: 'Ăn uống & Thực phẩm',
      category: 'Ăn uống & Thực phẩm',
      expenseGroup: 'essential',
      period: 'monthly',
      scope: 'category',
      allocatedAmount: 5_000_000,
      spentAmount: 0,
      alertThresholdPct: 85,
    },
    {
      id: 'b-custom',
      name: 'Thú cưng',
      category: 'Thú cưng',
      expenseGroup: 'lifestyle',
      period: 'monthly',
      scope: 'category',
      allocatedAmount: 1_000_000,
      spentAmount: 0,
      alertThresholdPct: 85,
    },
  ];
  ws.budgetCategoryOrder = ['thú cưng', 'GIẢI TRÍ & MUA SẮM', 'ăn uống & thực phẩm'];

  const rows = buildMonthlyAllocationRows(ws, '2026-12', 'all');
  assert.equal(rows[0].budget.category, 'Thú cưng');
  assert.equal(rows[1].budget.category, 'Giải trí & Mua sắm');
  assert.equal(rows[2].budget.category, 'Ăn uống & Thực phẩm');

  // Unlisted starter categories follow after ordered items
  assert.ok(rows.length > 3);
  assert.equal(rows[0].allocatedAmount, 1_000_000);
  assert.equal(rows[2].allocatedAmount, 5_000_000);
});

test('Salary allocation strictly sums only Lương chính thức + Thưởng & KPI and excludes all other income', () => {
  const ws = createCleanWorkspace({
    name: 'Salary Base Filter Test',
    type: 'personal',
    currency: 'VND',
    ownerName: 'Tester',
    ownerEmail: 'tester@example.com',
  });
  ws.transactions = [
    {
      id: 's1',
      date: '2026-12-05',
      type: 'income',
      amount: 25_000_000,
      currency: 'VND',
      category: 'Lương chính thức',
      description: 'Lương T12',
      counterparty: 'Công ty',
      referenceNumber: '1',
      status: 'posted',
      tags: ['income'],
    },
    {
      id: 's2',
      date: '2026-12-10',
      type: 'income',
      amount: 5_000_000,
      currency: 'VND',
      category: 'Thưởng & KPI',
      description: 'Thưởng KPI Q4',
      counterparty: 'Công ty',
      referenceNumber: '2',
      status: 'posted',
      tags: ['income'],
    },
    {
      id: 's3',
      date: '2026-12-12',
      type: 'income',
      amount: 8_000_000,
      currency: 'VND',
      category: 'Freelance / Tư vấn',
      description: 'Dự án ngoài',
      counterparty: 'Khách',
      referenceNumber: '3',
      status: 'posted',
      tags: ['income'],
    },
    {
      id: 's4',
      date: '2026-12-15',
      type: 'income',
      amount: 1_500_000,
      currency: 'VND',
      category: 'Lãi tiết kiệm',
      description: 'Lãi ngân hàng',
      counterparty: 'Bank',
      referenceNumber: '4',
      status: 'posted',
      tags: ['income'],
    },
    {
      id: 's5',
      date: '2026-12-18',
      type: 'income',
      amount: 2_000_000,
      currency: 'VND',
      category: 'Thu nhập khác',
      description: 'Bán đồ cũ',
      counterparty: 'Chợ tốt',
      referenceNumber: '5',
      status: 'posted',
      tags: ['income'],
    },
    {
      id: 's6',
      date: '2026-12-20',
      type: 'income',
      amount: 3_000_000,
      currency: 'VND',
      category: 'Thu hồi cho vay',
      description: 'Bạn trả nợ',
      counterparty: 'Minh',
      referenceNumber: '6',
      status: 'posted',
      tags: ['income', 'loan-flow', 'collect_lend'],
    },
    {
      id: 'e1',
      date: '2026-12-06',
      type: 'expense',
      amount: 10_000_000,
      currency: 'VND',
      category: 'Nhà ở & Phí quản lý',
      description: 'Tiền nhà',
      counterparty: 'Chủ nhà',
      referenceNumber: '7',
      status: 'posted',
      tags: ['expense'],
    },
  ];

  // Predicate checks
  assert.equal(isSalaryAllocationIncome(ws.transactions[0]), true);
  assert.equal(isSalaryAllocationIncome(ws.transactions[1]), true);
  assert.equal(isSalaryAllocationIncome({ ...ws.transactions[0], category: '  lương chính thức ' }), true);
  assert.equal(isSalaryAllocationIncome({ ...ws.transactions[1], category: 'thưởng & kpi' }), true);
  assert.equal(isSalaryAllocationIncome(ws.transactions[2]), false);
  assert.equal(isSalaryAllocationIncome(ws.transactions[3]), false);
  assert.equal(isSalaryAllocationIncome(ws.transactions[4]), false);
  assert.equal(isSalaryAllocationIncome(ws.transactions[5]), false);

  // Allocation & SalaryMonthSnapshot strictly sum 25M + 5M = 30M
  const alloc = computeMonthlyAllocationSummary(ws, '2026-12');
  assert.equal(alloc.incomeActual, 30_000_000);
  assert.equal(alloc.salaryBase, 30_000_000);
  assert.equal(alloc.netSavings, 20_000_000);

  const snap = computeSalaryMonthSnapshot(ws, '2026-12', undefined, '2026-12-24');
  assert.equal(snap.salaryBase, 30_000_000);
  assert.equal(snap.incomeActual, 30_000_000);
  assert.equal(snap.remainingSpendable, 20_000_000);

  // Total income in WorkspaceSummary ("Thu chi tổng" / "Báo cáo") still includes all countable income (25+5+8+1.5+2 = 41.5M)
  const summary = computeWorkspaceSummary(ws, '2026-12');
  assert.equal(summary.monthlyIncome, 41_500_000);
});

test('Spec v9: asset breakdown series does not emit phantom positive bank bars when current bank balance is negative', () => {
  const ws = createCleanWorkspace({
    id: 'ws-phantom-bank-test',
    name: 'Phantom Bank Regression',
    type: 'personal',
    currency: 'VND',
    ownerName: 'Tester',
    ownerEmail: 'tester@example.com',
  });
  ws.accounts = [
    {
      id: 'mb',
      name: 'MB Bank',
      institution: 'MB',
      type: 'bank',
      accountNumberMasked: '****1111',
      currency: 'VND',
      openingBalance: 0,
      currentBalance: -68_400_000,
      availableBalance: -68_400_000,
      status: 'active',
      ledgerAccountCode: '112',
    },
    {
      id: 'vcb',
      name: 'Vietcombank',
      institution: 'VCB',
      type: 'bank',
      accountNumberMasked: '****2222',
      currency: 'VND',
      openingBalance: 0,
      currentBalance: -25_000_000,
      availableBalance: -25_000_000,
      status: 'active',
      ledgerAccountCode: '112',
    },
    {
      id: 'tcbs',
      name: 'TCBS',
      institution: 'TCBS',
      type: 'investment',
      accountNumberMasked: '****3333',
      currency: 'VND',
      openingBalance: 0,
      currentBalance: 35_000_000,
      availableBalance: 35_000_000,
      status: 'active',
      ledgerAccountCode: '121',
    },
  ];
  ws.transactions = [
    {
      id: 'tx-lend-mb',
      date: '2026-12-05',
      type: 'expense',
      amount: 68_400_000,
      currency: 'VND',
      sourceAccountId: 'mb',
      category: 'Cho vay',
      description: 'Cho vay từ MB',
      counterparty: 'Đối tác A',
      referenceNumber: 'LN-101',
      status: 'posted',
      tags: ['expense', 'loan-flow', 'lend'],
    },
    {
      id: 'tx-lend-vcb',
      date: '2026-12-08',
      type: 'expense',
      amount: 25_000_000,
      currency: 'VND',
      sourceAccountId: 'vcb',
      category: 'Cho vay',
      description: 'Cho vay từ VCB',
      counterparty: 'Đối tác B',
      referenceNumber: 'LN-102',
      status: 'posted',
      tags: ['expense', 'loan-flow', 'lend'],
    },
    {
      id: 'tx-inc-tcbs',
      date: '2026-12-10',
      type: 'income',
      amount: 35_000_000,
      currency: 'VND',
      destinationAccountId: 'tcbs',
      category: 'Lương chính thức',
      description: 'Thu nhập T12',
      counterparty: 'Công ty',
      referenceNumber: 'TX-103',
      status: 'posted',
      tags: ['income'],
    },
  ];

  const series = computeAssetBreakdownSeriesForYear(ws, '2026');
  assert.equal(series.length, 12);
  // T12 shows 0 bank, 35M investment, 93.4M lending = 128.4M total assets
  assert.equal(series[11].segments.bank, 0);
  assert.equal(series[11].segments.investment, 35_000_000);
  assert.equal(series[11].segments.lending, 93_400_000);
  assert.equal(series[11].totalAssets, 128_400_000);

  // Walking backward before Dec lending: raw bank (-93.4M) - (-93.4M) = 0, NEVER phantom +93.4M!
  for (let i = 0; i < 11; i += 1) {
    assert.equal(series[i].segments.bank, 0, `Month T${i + 1} must not show phantom bank balance`);
    assert.equal(series[i].segments.lending, 0, `Month T${i + 1} lending should be 0 before T12`);
  }
});
