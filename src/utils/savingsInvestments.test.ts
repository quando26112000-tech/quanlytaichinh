import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBankLinkedSavingsTotal,
  computeDaysToMaturity,
  computeHoldingMetrics,
  computePortfolioSummary,
  computeSavingsAccruedInterest,
  computeSavingsEarlyWithdrawInterest,
  computeSavingsMaturityDate,
  computeSavingsMaturityInterest,
  computeSavingsPortfolioSummary,
  computeSavingsProgressPct,
} from './savingsInvestments';
import {
  computeAssetBreakdown,
  computeAssetBreakdownSeriesForYear,
  computeAssetBreakdownSeriesMultiYear,
  computeWorkspaceSummary,
  getAvailableYears,
} from './accounting';
import type { FinancialAccount, InvestmentHolding, SavingsDepositItem, WorkspaceData } from '../types/finance';

function makeMinimalWorkspace(overrides: Partial<WorkspaceData> = {}): WorkspaceData {
  return {
    id: 'ws-test',
    name: 'Test WS',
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

describe('savings deposit helpers', () => {
  it('computes maturity date and full-term interest accurately', () => {
    const start = '2026-01-15';
    const maturity = computeSavingsMaturityDate(start, 12);
    assert.equal(maturity, '2027-01-15');
    assert.equal(computeSavingsMaturityDate(start, 0), undefined);

    // 100M at 6%/year for 365 days = 6,000,000
    assert.equal(computeSavingsMaturityInterest(100_000_000, 6, 12, start), 6_000_000);
    // Zero principal / flexible term returns 0
    assert.equal(computeSavingsMaturityInterest(100_000_000, 6, 0, start), 0);
    assert.equal(computeSavingsMaturityInterest(0, 6, 12, start), 0);
  });

  it('computes accrued interest, early withdraw interest, days left, and progress', () => {
    const deposit: SavingsDepositItem = {
      id: 'sav-1',
      name: 'Sổ TK 12T MB',
      bankAccountId: 'acc-mb',
      bankName: 'MB Bank',
      principal: 100_000_000,
      currency: 'VND',
      annualInterestRate: 6,
      termMonths: 12,
      startDate: '2026-01-01',
      maturityDate: '2027-01-01',
      autoRenew: true,
      earlyWithdrawRate: 0.1,
      status: 'active',
    };

    // Halfway (~181 days to 2026-07-01)
    const accrued = computeSavingsAccruedInterest(deposit, '2026-07-01');
    assert.ok(accrued > 2_900_000 && accrued < 3_100_000);
    // Caps at maturity date
    assert.equal(
      computeSavingsAccruedInterest(deposit, '2028-01-01'),
      computeSavingsMaturityInterest(100_000_000, 6, 12, '2026-01-01')
    );
    // Early withdrawal at 0.1%/yr
    const early = computeSavingsEarlyWithdrawInterest(deposit, '2026-07-01');
    assert.ok(early > 45_000 && early < 55_000);
    // Days to maturity
    assert.equal(computeDaysToMaturity(deposit, '2026-12-20'), 12);
    assert.equal(computeSavingsProgressPct(deposit, '2027-01-01'), 100);
    assert.equal(computeSavingsProgressPct(deposit, '2026-01-01'), 0);
  });

  it('summarizes active deposits and excludes settled ones from principal', () => {
    const deposits: SavingsDepositItem[] = [
      {
        id: 'sav-1',
        name: 'Sổ MB 12T',
        bankAccountId: 'acc-mb',
        bankName: 'MB Bank',
        principal: 50_000_000,
        currency: 'VND',
        annualInterestRate: 6,
        termMonths: 12,
        startDate: '2026-01-01',
        maturityDate: '2027-01-01',
        autoRenew: true,
        status: 'active',
      },
      {
        id: 'sav-2',
        name: 'Sổ VCB 6T',
        bankAccountId: 'acc-vcb',
        bankName: 'Vietcombank',
        principal: 50_000_000,
        currency: 'VND',
        annualInterestRate: 4,
        termMonths: 6,
        startDate: '2026-06-01',
        maturityDate: '2026-12-01',
        autoRenew: false,
        status: 'settled',
        settledInterest: 1_000_000,
      },
    ];

    const sum = computeSavingsPortfolioSummary(deposits, 'VND', '2026-12-20');
    assert.equal(sum.activeCount, 1);
    assert.equal(sum.settledCount, 1);
    assert.equal(sum.totalPrincipal, 50_000_000);
    assert.equal(sum.weightedAvgRate, 6);
    assert.equal(sum.maturingSoonCount, 1);
    assert.equal(computeBankLinkedSavingsTotal(deposits, 'acc-mb', 'VND'), 50_000_000);
    assert.equal(computeBankLinkedSavingsTotal(deposits, 'acc-vcb', 'VND'), 0);
  });
});

describe('investment portfolio helpers', () => {
  it('computes cost basis, market value, unrealized P&L, and summary accurately', () => {
    const h1: InvestmentHolding = {
      id: 'h-1',
      accountId: 'acc-tcbs',
      assetClass: 'stock',
      symbol: 'FPT',
      name: 'FPT Corp',
      quantity: 100,
      avgCost: 100_000,
      currentPrice: 120_000,
      currency: 'VND',
      updatedAt: '2026-12-25',
    };
    const h2: InvestmentHolding = {
      id: 'h-2',
      accountId: 'acc-tcbs',
      assetClass: 'gold',
      symbol: 'SJC',
      name: 'Vàng miếng SJC',
      quantity: 1,
      avgCost: 85_000_000,
      currentPrice: 80_000_000,
      currency: 'VND',
      updatedAt: '2026-12-25',
    };

    const m1 = computeHoldingMetrics(h1);
    assert.equal(m1.costBasis, 10_000_000);
    assert.equal(m1.marketValue, 12_000_000);
    assert.equal(m1.unrealizedPnL, 2_000_000);
    assert.equal(m1.unrealizedPnLPct, 20);

    const accounts: FinancialAccount[] = [
      {
        id: 'acc-tcbs',
        name: 'TCBS',
        type: 'investment',
        institution: 'TCBS',
        accountNumberMasked: '•••• 8899',
        currency: 'VND',
        openingBalance: 95_000_000,
        currentBalance: 92_000_000,
        availableBalance: 92_000_000,
        status: 'active',
      },
    ];
    const port = computePortfolioSummary(accounts, [h1, h2], 'VND');
    assert.equal(port.holdingCount, 2);
    assert.equal(port.totalWalletBalance, 92_000_000);
    assert.equal(port.totalCostBasis, 95_000_000);
    assert.equal(port.totalMarketValue, 92_000_000);
    assert.equal(port.unrealizedPnL, -3_000_000);
    assert.equal(port.byAssetClass[0].assetClass, 'gold');
  });
});

describe('workspace accounting integration for savings deposits', () => {
  it('includes active bank-linked savings deposits once without double counting bank balance', () => {
    const ws = makeMinimalWorkspace({
      accounts: [
        {
          id: 'acc-mb',
          name: 'MB Bank',
          type: 'bank',
          institution: 'MB Bank',
          accountNumberMasked: '•••• 1234',
          currency: 'VND',
          openingBalance: 100_000_000,
          currentBalance: 40_000_000, // 60M moved into savings deposit
          availableBalance: 40_000_000,
          status: 'active',
        },
        {
          id: 'acc-tcbs',
          name: 'TCBS',
          type: 'investment',
          institution: 'TCBS',
          accountNumberMasked: '•••• 5678',
          currency: 'VND',
          openingBalance: 20_000_000,
          currentBalance: 20_000_000,
          availableBalance: 20_000_000,
          status: 'active',
        },
      ],
      savingsDeposits: [
        {
          id: 'sav-1',
          name: 'Sổ TK 12T MB',
          bankAccountId: 'acc-mb',
          bankName: 'MB Bank',
          principal: 60_000_000,
          currency: 'VND',
          annualInterestRate: 5.8,
          termMonths: 12,
          startDate: '2026-11-01',
          maturityDate: '2027-11-01',
          autoRenew: true,
          status: 'active',
        },
      ],
    });

    const summary = computeWorkspaceSummary(ws, '2026-12');
    assert.equal(summary.cashBalance, 100_000_000); // 40M bank + 60M savings deposit
    assert.equal(summary.investmentBalance, 20_000_000);
    assert.equal(summary.totalAssets, 120_000_000);

    const breakdown = computeAssetBreakdown(ws, '2026-12');
    assert.equal(breakdown.totalAssets, 120_000_000);
    const bankSeg = breakdown.segments.find((s) => s.key === 'bank');
    const savingsSeg = breakdown.segments.find((s) => s.key === 'savings');
    assert.equal(bankSeg?.amount, 40_000_000);
    assert.equal(savingsSeg?.amount, 60_000_000);
  });

  it('reconciles exact user screenshot case: overdraft bank balances become liabilities while Total Assets match chart and savings respect startDate', () => {
    const ws = makeMinimalWorkspace({
      accounts: [
        {
          id: 'mb',
          name: 'MB Bank',
          type: 'bank',
          institution: 'MB Bank',
          accountNumberMasked: '•••• 1111',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: -168_400_000, // -68.4M lending - 100M savings
          availableBalance: -168_400_000,
          status: 'active',
        },
        {
          id: 'vcb',
          name: 'Vietcombank',
          type: 'bank',
          institution: 'Vietcombank',
          accountNumberMasked: '•••• 2222',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: -25_000_000, // -25M lending
          availableBalance: -25_000_000,
          status: 'active',
        },
        {
          id: 'tcbs',
          name: 'TCBS',
          type: 'investment',
          institution: 'TCBS',
          accountNumberMasked: '•••• 3333',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: 39_000_000,
          availableBalance: 39_000_000,
          status: 'active',
        },
      ],
      savingsDeposits: [
        {
          id: 'sav-oct',
          name: 'Sổ TK T10',
          bankAccountId: 'mb',
          bankName: 'MB Bank',
          principal: 100_000_000,
          currency: 'VND',
          annualInterestRate: 5.8,
          termMonths: 12,
          startDate: '2026-10-15',
          maturityDate: '2027-10-15',
          autoRenew: true,
          status: 'active',
        },
      ],
      transactions: [
        {
          id: 'tx-lend-mb',
          date: '2026-12-05',
          type: 'expense',
          amount: 68_400_000,
          currency: 'VND',
          sourceAccountId: 'mb',
          category: 'Cho vay',
          description: 'Cho vay A',
          counterparty: 'A',
          referenceNumber: 'LN-1',
          status: 'posted',
          tags: ['loan-flow', 'lend'],
        },
        {
          id: 'tx-lend-vcb',
          date: '2026-12-08',
          type: 'expense',
          amount: 25_000_000,
          currency: 'VND',
          sourceAccountId: 'vcb',
          category: 'Cho vay',
          description: 'Cho vay B',
          counterparty: 'B',
          referenceNumber: 'LN-2',
          status: 'posted',
          tags: ['loan-flow', 'lend'],
        },
        {
          id: 'tx-inc-tcbs',
          date: '2026-12-10',
          type: 'income',
          amount: 39_000_000,
          currency: 'VND',
          destinationAccountId: 'tcbs',
          category: 'Lương chính thức',
          description: 'Thu nhập T12',
          counterparty: 'Công ty',
          referenceNumber: 'INC-1',
          status: 'posted',
          tags: ['income'],
        },
      ],
    });

    const summary = computeWorkspaceSummary(ws, '2026-12');
    const breakdown = computeAssetBreakdown(ws, '2026-12');
    const series = computeAssetBreakdownSeriesForYear(ws, '2026');

    assert.equal(summary.totalAssets, 232_400_000);
    assert.equal(breakdown.totalAssets, 232_400_000);
    assert.equal(summary.accountOverdraftLiabilities, 193_400_000);
    assert.equal(summary.totalLiabilities, 193_400_000);
    assert.equal(summary.netWorth, 39_000_000);

    // T1..T9 MUST have 0 savings, 0 investment, 0 lending, 0 totalAssets
    for (let i = 0; i < 9; i += 1) {
      assert.equal(series[i].segments.savings, 0, `T${i + 1} savings must be 0 before Oct`);
      assert.equal(series[i].segments.investment, 0, `T${i + 1} investment must be 0 before Dec`);
      assert.equal(series[i].segments.lending, 0, `T${i + 1} lending must be 0 before Dec`);
      assert.equal(series[i].totalAssets, 0, `T${i + 1} totalAssets must be 0`);
    }

    // T10..T11 MUST show only 100M savings
    for (const i of [9, 10]) {
      assert.equal(series[i].segments.savings, 100_000_000);
      assert.equal(series[i].segments.investment, 0);
      assert.equal(series[i].segments.lending, 0);
      assert.equal(series[i].totalAssets, 100_000_000);
    }

    // T12 MUST match summary & breakdown identically (232.4M)
    assert.equal(series[11].segments.savings, 100_000_000);
    assert.equal(series[11].segments.investment, 39_000_000);
    assert.equal(series[11].segments.lending, 93_400_000);
    assert.equal(series[11].totalAssets, 232_400_000);
  });

  it('tracks bank-linked savings swap without phantom jumps when bank has sufficient balance', () => {
    const ws = makeMinimalWorkspace({
      accounts: [
        {
          id: 'mb',
          name: 'MB Bank',
          type: 'bank',
          institution: 'MB Bank',
          accountNumberMasked: '•••• 1234',
          currency: 'VND',
          openingBalance: 150_000_000,
          currentBalance: 50_000_000,
          availableBalance: 50_000_000,
          status: 'active',
        },
      ],
      savingsDeposits: [
        {
          id: 'sav-swap',
          name: 'Sổ TK 6T',
          bankAccountId: 'mb',
          bankName: 'MB Bank',
          principal: 100_000_000,
          currency: 'VND',
          annualInterestRate: 5.5,
          termMonths: 6,
          startDate: '2026-10-05',
          autoRenew: true,
          status: 'active',
          deductedFromBank: true,
        },
      ],
    });

    const series = computeAssetBreakdownSeriesForYear(ws, '2026');
    for (let i = 0; i < 9; i += 1) {
      assert.equal(series[i].segments.bank, 150_000_000);
      assert.equal(series[i].segments.savings, 0);
      assert.equal(series[i].totalAssets, 150_000_000);
    }
    for (let i = 9; i < 12; i += 1) {
      assert.equal(series[i].segments.bank, 50_000_000);
      assert.equal(series[i].segments.savings, 100_000_000);
      assert.equal(series[i].totalAssets, 150_000_000);
    }
  });

  it('tracks savings history (open -> topup -> settle), standalone deposits, fixed assets, loans, and mixed positive/negative banks', () => {
    const ws = makeMinimalWorkspace({
      accounts: [
        {
          id: 'vcb',
          name: 'VCB',
          type: 'bank',
          institution: 'Vietcombank',
          accountNumberMasked: '•••• 1',
          currency: 'VND',
          openingBalance: 50_000_000,
          currentBalance: 50_000_000,
          availableBalance: 50_000_000,
          status: 'active',
        },
        {
          id: 'mb-neg',
          name: 'MB Negative',
          type: 'bank',
          institution: 'MB Bank',
          accountNumberMasked: '•••• 2',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: -68_400_000,
          availableBalance: -68_400_000,
          status: 'active',
        },
      ],
      savingsDeposits: [
        {
          id: 'sav-hist',
          name: 'Sổ TK lịch sử',
          bankName: 'ACB',
          principal: 0,
          currency: 'VND',
          annualInterestRate: 5.5,
          termMonths: 3,
          startDate: '2026-08-01',
          autoRenew: false,
          status: 'settled',
          settledAt: '2026-12-01',
          deductedFromBank: false,
          history: [
            { date: '2026-08-01', type: 'open', amount: 50_000_000 },
            { date: '2026-10-01', type: 'topup', amount: 20_000_000 },
            { date: '2026-12-01', type: 'settle', amount: 70_000_000 },
          ],
        },
        {
          id: 'sav-2025',
          name: 'Sổ TK 2025',
          bankName: 'TPBank',
          principal: 30_000_000,
          currency: 'VND',
          annualInterestRate: 5.2,
          termMonths: 12,
          startDate: '2025-11-10',
          autoRenew: true,
          status: 'active',
          deductedFromBank: false,
        },
      ],
      assets: [
        {
          id: 'ast-1',
          name: 'MacBook Pro',
          category: 'equipment',
          acquisitionDate: '2026-08-12',
          acquisitionCost: 30_000_000,
          carryingValue: 30_000_000,
          marketValue: 28_000_000,
          accumulatedDepreciation: 0,
          status: 'active',
        },
      ],
      loans: [
        {
          id: 'ln-manual',
          name: 'Cho vay thủ công',
          lender: 'Bạn C',
          direction: 'lend',
          loanType: 'personal',
          principalOriginal: 20_000_000,
          principalRemaining: 20_000_000,
          annualInterestRate: 0,
          termMonths: 12,
          monthsPaid: 0,
          monthlyPayment: 0,
          startDate: '2026-06-05',
          nextDueDate: '2027-06-05',
        },
      ],
      transactions: [
        {
          id: 'tx-lend-may',
          date: '2026-05-10',
          type: 'expense',
          amount: 20_000_000,
          currency: 'VND',
          sourceAccountId: 'mb-neg',
          category: 'Cho vay',
          description: 'Cho D vay',
          counterparty: 'D',
          referenceNumber: 'L1',
          status: 'posted',
          tags: ['loan-flow', 'lend'],
        },
        {
          id: 'tx-col-sep',
          date: '2026-09-10',
          type: 'income',
          amount: 8_000_000,
          currency: 'VND',
          destinationAccountId: 'mb-neg',
          category: 'Thu hồi cho vay',
          description: 'Thu nợ D',
          counterparty: 'D',
          referenceNumber: 'L2',
          status: 'posted',
          tags: ['loan-flow', 'collect_lend'],
        },
      ],
    });

    // Available years must include 2025 from sav-2025 startDate
    const years = getAvailableYears(ws);
    assert.ok(years.includes('2025') && years.includes('2026'));

    const summary = computeWorkspaceSummary(ws, '2026-12');
    // Positive assets: VCB 50M + sav-2025 30M + asset 30M + manual lend 20M + derived lend 12M = 142M
    assert.equal(summary.totalAssets, 142_000_000);
    // Negative bank liability: 68.4M
    assert.equal(summary.accountOverdraftLiabilities, 68_400_000);
    assert.equal(summary.netWorth, 142_000_000 - 68_400_000);

    const s2026 = computeAssetBreakdownSeriesForYear(ws, '2026');
    // Positive VCB (50M) MUST NOT be erased by negative MB (-68.4M)
    assert.equal(s2026[11].segments.bank, 50_000_000);
    // Savings history: T1-T7 = 30M, T8-T9 = 80M, T10-T11 = 100M, T12 = 30M (after settling 70M)
    assert.equal(s2026[6].segments.savings, 30_000_000);
    assert.equal(s2026[7].segments.savings, 80_000_000);
    assert.equal(s2026[9].segments.savings, 100_000_000);
    assert.equal(s2026[11].segments.savings, 30_000_000);
    // Fixed asset: T1-T7 = 0, T8-T12 = 30M
    assert.equal(s2026[6].segments.other_assets, 0);
    assert.equal(s2026[7].segments.other_assets, 30_000_000);
    // Lending: T1-T4 = 0, T5 = 20M (derived), T6-T8 = 40M (20M derived + 20M manual), T9-T12 = 32M (12M + 20M)
    assert.equal(s2026[3].segments.lending, 0);
    assert.equal(s2026[4].segments.lending, 20_000_000);
    assert.equal(s2026[5].segments.lending, 40_000_000);
    assert.equal(s2026[8].segments.lending, 32_000_000);
    assert.equal(s2026[11].totalAssets, 142_000_000);

    // Multi-year: 2025 only has sav-2025 (30M) + VCB (50M) = 80M; 2026 has 142M
    const multi = computeAssetBreakdownSeriesMultiYear(ws);
    const y2025 = multi.find((p) => p.periodKey === '2025');
    const y2026 = multi.find((p) => p.periodKey === '2026');
    assert.equal(y2025?.segments.savings, 30_000_000);
    assert.equal(y2025?.segments.other_assets, 0);
    assert.equal(y2025?.segments.lending, 0);
    assert.equal(y2026?.totalAssets, 142_000_000);
  });

  it('does NOT invent phantom bank balance for legacy savings deposit without bank deduction (Image 2)', () => {
    const ws = makeMinimalWorkspace({
      accounts: [
        {
          id: 'mb',
          name: 'MB Bank',
          type: 'bank',
          institution: 'MB Bank',
          accountNumberMasked: '•••• 1111',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: -68_400_000,
          availableBalance: -68_400_000,
          ledgerAccountCode: '1121',
          status: 'active',
        },
        {
          id: 'vcb',
          name: 'Vietcombank',
          type: 'bank',
          institution: 'Vietcombank',
          accountNumberMasked: '•••• 2222',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: -25_000_000,
          availableBalance: -25_000_000,
          ledgerAccountCode: '1121',
          status: 'active',
        },
        {
          id: 'tcbs',
          name: 'TCBS',
          type: 'investment',
          institution: 'TCBS',
          accountNumberMasked: '•••• 3333',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: 39_000_000,
          availableBalance: 39_000_000,
          ledgerAccountCode: '1211',
          status: 'active',
        },
      ],
      // Legacy deposit saved before deductedFromBank & history fields existed;
      // MB Bank (-68.4M) only reflects the 68.4M lend tx, NOT a 100M deduction!
      savingsDeposits: [
        {
          id: 'sav-legacy-nodeduct',
          name: 'Tiết kiệm MB T10',
          bankName: 'MB Bank',
          bankAccountId: 'mb',
          principal: 100_000_000,
          currency: 'VND',
          termMonths: 12,
          annualInterestRate: 5.5,
          startDate: '2026-10-15',
          maturityDate: '2027-10-15',
          autoRenew: true,
          status: 'active',
        },
      ],
      transactions: [
        {
          id: 'tx-inc',
          date: '2026-12-25',
          type: 'income',
          amount: 39_000_000,
          currency: 'VND',
          destinationAccountId: 'tcbs',
          category: 'Thu nhập khác',
          description: 'Quỹ du lịch',
          counterparty: 'Như Ý',
          referenceNumber: 'TX-1',
          status: 'posted',
          tags: [],
        },
        {
          id: 'tx-l1',
          date: '2026-12-25',
          type: 'expense',
          amount: 68_400_000,
          currency: 'VND',
          sourceAccountId: 'mb',
          category: 'Cho vay',
          description: 'Cho vay MB',
          counterparty: 'Chị Mai',
          referenceNumber: 'LN-1',
          status: 'posted',
          tags: ['loan-flow', 'lend'],
        },
        {
          id: 'tx-l2',
          date: '2026-12-25',
          type: 'expense',
          amount: 25_000_000,
          currency: 'VND',
          sourceAccountId: 'vcb',
          category: 'Cho vay',
          description: 'Cho vay VCB',
          counterparty: 'Chị Mai',
          referenceNumber: 'LN-2',
          status: 'posted',
          tags: ['loan-flow', 'lend'],
        },
      ],
    });

    const series = computeAssetBreakdownSeriesForYear(ws, '2026');
    // T1..T9 MUST ALL be 0 (NO phantom 100M dark-blue Ngân hàng bar!)
    for (let i = 0; i < 9; i += 1) {
      assert.equal(series[i].segments.bank, 0, `T${i + 1} bank should be 0`);
      assert.equal(series[i].segments.savings, 0, `T${i + 1} savings should be 0`);
      assert.equal(series[i].totalAssets, 0, `T${i + 1} totalAssets should be 0`);
    }
    // T10..T11: only 100M savings
    for (let i = 9; i < 11; i += 1) {
      assert.equal(series[i].segments.bank, 0, `T${i + 1} bank should be 0`);
      assert.equal(series[i].segments.savings, 100_000_000, `T${i + 1} savings should be 100M`);
      assert.equal(series[i].totalAssets, 100_000_000, `T${i + 1} totalAssets should be 100M`);
    }
    // T12: 100M savings + 39M investment + 93.4M lending = 232.4M
    assert.equal(series[11].segments.bank, 0);
    assert.equal(series[11].segments.savings, 100_000_000);
    assert.equal(series[11].segments.investment, 39_000_000);
    assert.equal(series[11].segments.lending, 93_400_000);
    assert.equal(series[11].totalAssets, 232_400_000);
  });

  it('reconciles legacy savings deposit that DID deduct from bank balance', () => {
    const ws = makeMinimalWorkspace({
      accounts: [
        {
          id: 'mb',
          name: 'MB Bank',
          type: 'bank',
          institution: 'MB Bank',
          accountNumberMasked: '•••• 1111',
          currency: 'VND',
          openingBalance: 150_000_000,
          currentBalance: 50_000_000,
          availableBalance: 50_000_000,
          ledgerAccountCode: '1121',
          status: 'active',
        },
      ],
      savingsDeposits: [
        {
          id: 'sav-legacy-deducted',
          name: 'Tiết kiệm cũ',
          bankName: 'MB Bank',
          bankAccountId: 'mb',
          principal: 100_000_000,
          currency: 'VND',
          termMonths: 12,
          annualInterestRate: 5.5,
          startDate: '2026-10-05',
          maturityDate: '2027-10-05',
          autoRenew: true,
          status: 'active',
        },
      ],
    });

    const series = computeAssetBreakdownSeriesForYear(ws, '2026');
    // T1..T9: 150M in bank, 0 in savings
    assert.equal(series[8].segments.bank, 150_000_000);
    assert.equal(series[8].segments.savings, 0);
    assert.equal(series[8].totalAssets, 150_000_000);
    // T10..T12: 50M in bank + 100M in savings = 150M (no jump)
    assert.equal(series[9].segments.bank, 50_000_000);
    assert.equal(series[9].segments.savings, 100_000_000);
    assert.equal(series[9].totalAssets, 150_000_000);
  });

  it('tracks all 7 asset structure categories accurately month by month', () => {
    const ws = makeMinimalWorkspace({
      accounts: [
        {
          id: 'acc-cash',
          name: 'Tiền mặt',
          type: 'cash',
          institution: 'Cash',
          accountNumberMasked: '—',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: 10_000_000,
          availableBalance: 10_000_000,
          ledgerAccountCode: '1111',
          status: 'active',
        },
        {
          id: 'acc-bank',
          name: 'VCB',
          type: 'bank',
          institution: 'Vietcombank',
          accountNumberMasked: '•••• 1234',
          currency: 'VND',
          openingBalance: 20_000_000,
          currentBalance: 20_000_000,
          availableBalance: 20_000_000,
          ledgerAccountCode: '1121',
          status: 'active',
        },
        {
          id: 'acc-ew',
          name: 'MoMo',
          type: 'ewallet',
          institution: 'MoMo',
          accountNumberMasked: '•••• 5678',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: 5_000_000,
          availableBalance: 5_000_000,
          ledgerAccountCode: '1131',
          status: 'active',
        },
        {
          id: 'acc-inv',
          name: 'TCBS',
          type: 'investment',
          institution: 'TCBS',
          accountNumberMasked: '•••• 9999',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: 40_000_000,
          availableBalance: 40_000_000,
          ledgerAccountCode: '1211',
          status: 'active',
        },
      ],
      savingsDeposits: [
        {
          id: 'sav-6',
          name: 'Sổ T6',
          bankName: 'ACB',
          principal: 30_000_000,
          currency: 'VND',
          termMonths: 6,
          annualInterestRate: 5,
          startDate: '2026-06-01',
          maturityDate: '2026-12-01',
          autoRenew: true,
          status: 'active',
          deductedFromBank: false,
        },
      ],
      assets: [
        {
          id: 'ast-5',
          name: 'Xe máy',
          category: 'vehicle',
          acquisitionDate: '2026-05-10',
          acquisitionCost: 50_000_000,
          carryingValue: 50_000_000,
          marketValue: 50_000_000,
          accumulatedDepreciation: 0,
          depreciationMethod: 'none',
          status: 'active',
        },
      ],
      transactions: [
        {
          id: 't-cash-2',
          date: '2026-02-05',
          type: 'income',
          amount: 10_000_000,
          currency: 'VND',
          destinationAccountId: 'acc-cash',
          category: 'Lương chính thức',
          description: 'Thu tiền mặt',
          counterparty: 'Công ty',
          referenceNumber: 'C1',
          status: 'posted',
          tags: [],
        },
        {
          id: 't-ew-4',
          date: '2026-04-05',
          type: 'income',
          amount: 5_000_000,
          currency: 'VND',
          destinationAccountId: 'acc-ew',
          category: 'Thu nhập khác',
          description: 'Nạp ví MoMo',
          counterparty: 'Khách',
          referenceNumber: 'E1',
          status: 'posted',
          tags: [],
        },
        {
          id: 't-inv-8',
          date: '2026-08-05',
          type: 'income',
          amount: 40_000_000,
          currency: 'VND',
          destinationAccountId: 'acc-inv',
          category: 'Thu nhập khác',
          description: 'Cổ tức TCBS',
          counterparty: 'TCBS',
          referenceNumber: 'I1',
          status: 'posted',
          tags: [],
        },
        {
          id: 't-lend-10',
          date: '2026-10-05',
          type: 'expense',
          amount: 15_000_000,
          currency: 'VND',
          category: 'Cho vay',
          description: 'Cho bạn vay',
          counterparty: 'Bạn X',
          referenceNumber: 'L10',
          status: 'posted',
          tags: ['loan-flow', 'lend'],
        },
        {
          id: 't-col-11',
          date: '2026-11-05',
          type: 'income',
          amount: 6_000_000,
          currency: 'VND',
          category: 'Thu hồi cho vay',
          description: 'Thu nợ bạn',
          counterparty: 'Bạn X',
          referenceNumber: 'L11',
          status: 'posted',
          tags: ['loan-flow', 'collect_lend'],
        },
      ],
    });

    const series = computeAssetBreakdownSeriesForYear(ws, '2026');
    const summary = computeWorkspaceSummary(ws, '2026-12');
    // T1: only bank 20M
    assert.equal(series[0].totalAssets, 20_000_000);
    // T2: + cash 10M = 30M
    assert.equal(series[1].segments.cash_salary, 10_000_000);
    assert.equal(series[1].totalAssets, 30_000_000);
    // T4: + ewallet 5M = 35M
    assert.equal(series[3].segments.ewallet, 5_000_000);
    assert.equal(series[3].totalAssets, 35_000_000);
    // T5: + asset 50M = 85M
    assert.equal(series[4].segments.other_assets, 50_000_000);
    assert.equal(series[4].totalAssets, 85_000_000);
    // T6: + savings 30M = 115M
    assert.equal(series[5].segments.savings, 30_000_000);
    assert.equal(series[5].totalAssets, 115_000_000);
    // T8: + investment 40M = 155M
    assert.equal(series[7].segments.investment, 40_000_000);
    assert.equal(series[7].totalAssets, 155_000_000);
    // T10: + lending 15M = 170M
    assert.equal(series[9].segments.lending, 15_000_000);
    assert.equal(series[9].totalAssets, 170_000_000);
    // T11: lending collected 6M -> 9M remaining -> 164M
    assert.equal(series[10].segments.lending, 9_000_000);
    assert.equal(series[10].totalAssets, 164_000_000);
    // T12 MUST exactly equal summary.totalAssets (164M)
    assert.equal(series[11].totalAssets, summary.totalAssets);
  });

  it('respects account openedAt date so wallets do not appear before they were opened', () => {
    const ws = makeMinimalWorkspace({
      accounts: [
        {
          id: 'bank-dec',
          name: 'Vietcombank',
          type: 'bank',
          institution: 'Vietcombank',
          accountNumberMasked: '•••• 1111',
          currency: 'VND',
          openingBalance: 100_336_825,
          currentBalance: 100_336_825,
          availableBalance: 100_336_825,
          status: 'active',
          openedAt: '2026-12-01',
        },
        {
          id: 'ewallet-dec',
          name: 'MoMo',
          type: 'ewallet',
          institution: 'MoMo',
          accountNumberMasked: '•••• 2222',
          currency: 'VND',
          openingBalance: 2_236,
          currentBalance: 2_236,
          availableBalance: 2_236,
          status: 'active',
          openedAt: '2026-12-10',
        },
      ],
      savingsDeposits: [
        {
          id: 'sav-oct',
          name: 'Tiết kiệm T10',
          bankName: 'Vietcombank',
          bankAccountId: 'bank-dec',
          principal: 100_000_000,
          currency: 'VND',
          annualInterestRate: 5.5,
          termMonths: 6,
          startDate: '2026-10-01',
          autoRenew: false,
          status: 'active',
          deductedFromBank: false,
        },
      ],
    });

    const series = computeAssetBreakdownSeriesForYear(ws, '2026');
    // T1-T9: neither bank nor ewallet was opened, savings has not started -> 0
    for (let m = 0; m < 9; m += 1) {
      assert.equal(series[m].totalAssets, 0);
      assert.equal(series[m].segments.bank, 0);
      assert.equal(series[m].segments.ewallet, 0);
      assert.equal(series[m].segments.savings, 0);
    }
    // T10-T11: only savings 100M
    assert.equal(series[9].segments.bank, 0);
    assert.equal(series[9].segments.ewallet, 0);
    assert.equal(series[9].segments.savings, 100_000_000);
    assert.equal(series[10].totalAssets, 100_000_000);
    // T12: bank + ewallet + savings = 200,339,061
    assert.equal(series[11].segments.bank, 100_336_825);
    assert.equal(series[11].segments.ewallet, 2_236);
    assert.equal(series[11].segments.savings, 100_000_000);
    assert.equal(series[11].totalAssets, 200_339_061);
  });

  it('includes account openedAt year in getAvailableYears and honors backdated transactions', () => {
    const ws = makeMinimalWorkspace({
      accounts: [
        {
          id: 'bank-old',
          name: 'MB Bank',
          type: 'bank',
          institution: 'MB Bank',
          accountNumberMasked: '•••• 3333',
          currency: 'VND',
          openingBalance: 0,
          currentBalance: 5_000_000,
          availableBalance: 5_000_000,
          status: 'active',
          openedAt: '2026-08-01',
        },
        {
          id: 'bank-2024',
          name: 'BIDV',
          type: 'bank',
          institution: 'BIDV',
          accountNumberMasked: '•••• 4444',
          currency: 'VND',
          openingBalance: 10_000_000,
          currentBalance: 10_000_000,
          availableBalance: 10_000_000,
          status: 'active',
          openedAt: '2024-03-15',
        },
      ],
      transactions: [
        {
          id: 'tx-backdated',
          date: '2026-05-10',
          type: 'income',
          amount: 5_000_000,
          currency: 'VND',
          destinationAccountId: 'bank-old',
          category: 'Thu nhập khác',
          description: 'Backdated tx',
          counterparty: 'Test',
          referenceNumber: 'BD1',
          status: 'posted',
          tags: [],
        },
      ],
    });

    assert.ok(getAvailableYears(ws).includes('2024'));
    const series = computeAssetBreakdownSeriesForYear(ws, '2026');
    // T4: MB Bank has no tx yet (only BIDV 10M)
    assert.equal(series[3].segments.bank, 10_000_000);
    // T5: MB Bank backdated +5M appears together with BIDV 10M = 15M
    assert.equal(series[4].segments.bank, 15_000_000);
  });
});

