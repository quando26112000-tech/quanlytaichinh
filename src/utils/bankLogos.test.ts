import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterBankPresets, POPULAR_BANK_PRESETS, resolveBankBrand } from './bankLogos';
import { computeWorkspaceSummary, inferAccountTypeFromWalletName } from './accounting';
import { computeShoppingSummary, createQuickShoppingItem, sanitizeShoppingState } from './shoppingCalc';
import type { FinancialAccount, WorkspaceData } from '../types/finance';

function makeWorkspace(accounts: FinancialAccount[]): WorkspaceData {
  return {
    id: 'ws-bank-test',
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
    loans: [],
    chartOfAccounts: [],
    journalEntries: [],
    periods: [],
    invoices: [],
    team: [],
    approvals: [],
    documents: [],
  };
}

describe('resolveBankBrand', () => {
  it('recognizes major Vietnamese banks and custom wallet names automatically', () => {
    assert.equal(resolveBankBrand('VCB Lương', '', 'bank')?.id, 'vcb');
    assert.equal(resolveBankBrand('Techcombank Chi tiêu', '', 'bank')?.id, 'tcb');
    assert.equal(resolveBankBrand('MB Bank Cá nhân', '', 'bank')?.id, 'mb');
    assert.equal(resolveBankBrand('ACB', '', 'bank')?.id, 'acb');
    assert.equal(resolveBankBrand('TPBank LiveBank', '', 'bank')?.id, 'tpbank');
    assert.equal(resolveBankBrand('Timo', '', 'bank')?.id, 'timo');
    assert.equal(resolveBankBrand('Cake by VPBank', '', 'bank')?.id, 'cake');
    assert.equal(resolveBankBrand('Shinhan Bank', '', 'bank')?.id, 'shinhan');
  });

  it('recognizes e-wallets and falls back gracefully for savings wallets', () => {
    assert.equal(resolveBankBrand('Ví MoMo', '', 'ewallet')?.id, 'momo');
    assert.equal(resolveBankBrand('ZaloPay', '', 'ewallet')?.id, 'zalopay');
    assert.equal(resolveBankBrand('ShopeePay', '', 'ewallet')?.id, 'shopeepay');
    const savingsFallback = resolveBankBrand('Heo đất mua nhà', '', 'savings');
    assert.equal(savingsFallback?.id, 'savings_default');
  });

  it('recognizes Vietnamese investment, brokerage, fintech, and PFM brands', () => {
    assert.equal(resolveBankBrand('TCBS Cổ phiếu', '', 'investment')?.id, 'tcbs');
    assert.equal(resolveBankBrand('SSI iBoard', '', 'investment')?.id, 'ssi');
    assert.equal(resolveBankBrand('VNDIRECT', '', 'investment')?.id, 'vndirect');
    assert.equal(resolveBankBrand('Finhay Tích lũy', '', 'investment')?.id, 'finhay');
    assert.equal(resolveBankBrand('Tikop', '', 'savings')?.id, 'tikop');
    assert.equal(resolveBankBrand('GrabPay', '', 'ewallet')?.id, 'grabpay');
    assert.equal(resolveBankBrand('Money Lover', '', 'ewallet')?.id, 'moneylover');
    assert.equal(resolveBankBrand('Liobank', '', 'bank')?.id, 'liobank');
  });
});

describe('filterBankPresets', () => {
  it('returns popular presets when query is empty', () => {
    const res = filterBankPresets('   ');
    assert.equal(res.length, POPULAR_BANK_PRESETS.length);
  });

  it('prioritizes exact short-code and alias matches for common abbreviations', () => {
    assert.equal(filterBankPresets('vcb')[0]?.label, 'Vietcombank');
    assert.equal(filterBankPresets('mb')[0]?.label, 'MB Bank');
    assert.equal(filterBankPresets('tcb')[0]?.label, 'Techcombank');
    assert.equal(filterBankPresets('momo')[0]?.label, 'MoMo');
  });

  it('matches diacritic-insensitive Vietnamese names and full catalog brands outside popular subset', () => {
    assert.equal(filterBankPresets('ngoai thuong')[0]?.label, 'Vietcombank');
    assert.equal(filterBankPresets('quan doi')[0]?.label, 'MB Bank');
    assert.equal(filterBankPresets('seabank')[0]?.label, 'SeABank');
    assert.equal(filterBankPresets('paypal')[0]?.label, 'PayPal');
  });

  it('handles longer custom wallet phrases containing a brand alias and returns empty for unknown text', () => {
    assert.equal(filterBankPresets('VCB Lương tháng 12')[0]?.label, 'Vietcombank');
    assert.equal(filterBankPresets('Ví tiền ăn sáng')?.length, 0);
  });
});

describe('savings account type', () => {
  it('infers savings type from Vietnamese & English wallet names', () => {
    assert.equal(inferAccountTypeFromWalletName('Ví tiết kiệm cưới'), 'savings');
    assert.equal(inferAccountTypeFromWalletName('Sổ TK 12 tháng'), 'savings');
    assert.equal(inferAccountTypeFromWalletName('Emergency Saving'), 'savings');
  });

  it('includes savings accounts in workspace cashBalance and totalAssets', () => {
    const ws = makeWorkspace([
      {
        id: 'acc-sav',
        name: 'Ví tiết kiệm dài hạn',
        type: 'savings',
        institution: 'Vietcombank',
        accountNumberMasked: '•••• 9988',
        currency: 'VND',
        openingBalance: 40_000_000,
        currentBalance: 40_000_000,
        availableBalance: 40_000_000,
        status: 'active',
      },
      {
        id: 'acc-cash',
        name: 'Tiền mặt',
        type: 'cash',
        institution: 'Ví tiền mặt',
        accountNumberMasked: 'CASH',
        currency: 'VND',
        openingBalance: 5_000_000,
        currentBalance: 5_000_000,
        availableBalance: 5_000_000,
        status: 'active',
      },
    ]);
    const summary = computeWorkspaceSummary(ws, '2026-12');
    assert.equal(summary.cashBalance, 45_000_000);
    assert.equal(summary.totalAssets, 45_000_000);
    assert.equal(summary.netWorth, 45_000_000);
  });
});

describe('shoppingCalc', () => {
  it('computes live running totals, budget warning, and expense note summary accurately', () => {
    const summary = computeShoppingSummary(
      [
        { id: '1', name: 'Thịt heo', quantity: 2, unitPrice: 85_000, checked: true },
        { id: '2', name: 'Rau cải', quantity: 1, unitPrice: 25_000, checked: false },
        { id: '3', name: 'Sữa tươi', quantity: 3, unitPrice: 35_000, checked: true },
      ],
      250_000
    );

    assert.equal(summary.itemCount, 3);
    assert.equal(summary.checkedCount, 2);
    assert.equal(summary.totalUnits, 6);
    assert.equal(summary.totalAmount, 300_000);
    assert.equal(summary.checkedAmount, 275_000);
    assert.equal(summary.remainingAmount, -50_000);
    assert.equal(summary.isOverBudget, true);
    assert.equal(summary.budgetUsedPct, 120);
    assert.equal(summary.noteSummary, 'Đi siêu thị: Thịt heo x2, Rau cải, Sữa tươi x3');
  });

  it('sanitizes malformed localStorage state safely', () => {
    const clean = sanitizeShoppingState({
      budget: 500_000,
      items: [
        { id: 'ok', name: '  Trứng gà  ', quantity: 2, unitPrice: 32_000, checked: true },
        { id: '', name: 'Broken', quantity: -1, unitPrice: 1000 },
        null,
      ],
    });
    assert.equal(clean.budget, 500_000);
    assert.equal(clean.items.length, 1);
    assert.equal(clean.items[0].name, 'Trứng gà');
    assert.equal(clean.items[0].quantity, 2);
  });

  it('supports rapid amount-only shopping tally entries without requiring names', () => {
    const item1 = createQuickShoppingItem(125_000, 0);
    const item2 = createQuickShoppingItem(45_000, 1);
    assert.equal(item1.unitPrice, 125_000);
    assert.equal(item1.quantity, 1);
    assert.equal(item1.name, 'Khoản #1');
    assert.equal(item2.name, 'Khoản #2');

    const summary = computeShoppingSummary([item1, item2], 200_000);
    assert.equal(summary.totalAmount, 170_000);
    assert.equal(summary.remainingAmount, 30_000);
    assert.equal(summary.noteSummary, 'Đi siêu thị (2 khoản)');

    const sanitized = sanitizeShoppingState({
      budget: 0,
      items: [{ id: 'amt-only', name: '', quantity: 1, unitPrice: 99_000 }],
    });
    assert.equal(sanitized.items.length, 1);
    assert.equal(sanitized.items[0].unitPrice, 99_000);
  });
});
