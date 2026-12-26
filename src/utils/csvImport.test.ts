import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyTransactionToAccounts,
  computeWorkspaceSummary,
  createJournalEntryFromTransaction,
  inferAccountTypeFromWalletName,
  normalizeCsvDate,
  parseSmartFinanceCsv,
  resolveOrCreateAccountsForWallets,
} from './accounting';
import { createCleanWorkspace } from '../data/seedData';
import type { Transaction } from '../types/finance';

test('inferAccountTypeFromWalletName maps Vietnamese & English wallets accurately', () => {
  assert.equal(inferAccountTypeFromWalletName('MB Bank'), 'bank');
  assert.equal(inferAccountTypeFromWalletName('Techcombank'), 'bank');
  assert.equal(inferAccountTypeFromWalletName('Cash'), 'cash');
  assert.equal(inferAccountTypeFromWalletName('Tiền mặt'), 'cash');
  assert.equal(inferAccountTypeFromWalletName('MOMO'), 'ewallet');
  assert.equal(inferAccountTypeFromWalletName('ZaloPay'), 'ewallet');
  assert.equal(inferAccountTypeFromWalletName('TCBS'), 'investment');
});

test('normalizeCsvDate supports ISO and DD/MM/YYYY formats safely', () => {
  assert.equal(normalizeCsvDate('2026-03-16', '2026-01-01'), '2026-03-16');
  assert.equal(normalizeCsvDate('16/03/2026', '2026-01-01'), '2026-03-16');
  assert.equal(normalizeCsvDate('2026/3/6', '2026-01-01'), '2026-03-06');
  assert.equal(normalizeCsvDate('invalid-date', '2026-12-21'), '2026-12-21');
});

test('parseSmartFinanceCsv preserves identical same-day rows while keeping IDs deterministic on re-import', () => {
  const csv = [
    'date,type,amount,category,note,wallet,user_id',
    '2026-05-01,expense,35000,Ăn uống,Cà phê sáng,MB Bank,attacker-uid',
    '2026-05-01,expense,35000,Ăn uống,Cà phê sáng,MB Bank,attacker-uid',
    '2026-05-01,income,15000000,Lương,Lương tháng 5,Techcombank,attacker-uid',
    '2026-05-02,expense,500000,Chuyển khoản nội bộ,Assets - Between Accounts,MB Bank,attacker-uid',
    '2026-05-02,income,500000,Chuyển khoản nội bộ,Assets - Between Accounts,Cash,attacker-uid',
  ].join('\n');

  const first = parseSmartFinanceCsv(csv, 'VND');
  const second = parseSmartFinanceCsv(csv, 'VND');

  assert.equal(first.rows.length, 5);
  assert.equal(first.ignoredUserIdColumn, true);
  assert.equal(first.internalTransferRowCount, 2);
  assert.equal(first.wallets.length, 3);
  assert.notEqual(first.rows[0].id, first.rows[1].id, 'Two identical coffees on same day must both be kept');
  assert.deepEqual(
    first.rows.map((r) => r.id),
    second.rows.map((r) => r.id),
    'Re-importing the same CSV must generate identical deterministic IDs'
  );
  // Internal transfer pair is excluded from preview income/expense totals
  assert.equal(first.totalIncome, 15_000_000);
  assert.equal(first.totalExpense, 70_000);
});

test('Internal transfer legs update wallet balances accurately without inflating monthly KPIs', () => {
  const csv = [
    'date,type,amount,category,note,wallet,user_id',
    '2026-12-01,income,10000000,Lương,Lương T12,MB Bank,old-uid',
    '2026-12-02,expense,2000000,Chuyển khoản nội bộ,Assets - Between Accounts,MB Bank,old-uid',
    '2026-12-02,income,2000000,Chuyển khoản nội bộ,Assets - Between Accounts,Cash,old-uid',
    '2026-12-03,expense,500000,Ăn uống,Cơm tối,Cash,old-uid',
  ].join('\n');

  const parsed = parseSmartFinanceCsv(csv, 'VND');
  const ws = createCleanWorkspace({
    name: 'Test',
    type: 'personal',
    currency: 'VND',
    ownerName: 'Tester',
    ownerEmail: 't@example.com',
  });

  const { nextAccounts, walletToAccountId } = resolveOrCreateAccountsForWallets(
    ws.accounts,
    parsed.wallets.map((w) => w.name),
    'VND'
  );

  let accounts = nextAccounts;
  const txs: Transaction[] = parsed.rows.map((r) => {
    const accId = r.walletName ? walletToAccountId.get(r.walletName) : undefined;
    const tx: Transaction = {
      id: r.id,
      date: r.date,
      type: r.type,
      amount: r.amount,
      currency: r.currency,
      sourceAccountId: r.type === 'expense' ? accId : undefined,
      destinationAccountId: r.type === 'income' ? accId : undefined,
      category: r.category,
      description: r.description,
      counterparty: r.counterparty,
      referenceNumber: r.referenceNumber,
      status: r.status,
      tags: r.tags,
    };
    accounts = applyTransactionToAccounts(accounts, tx);
    return tx;
  });

  const mb = accounts.find((a) => a.name === 'MB Bank')!;
  const cashAccounts = accounts.filter((a) => a.type === 'cash');
  assert.equal(cashAccounts.length, 1, 'Cash CSV wallet must reuse existing Tiền mặt account instead of duplicating');
  assert.equal(mb.currentBalance, 8_000_000);
  assert.equal(cashAccounts[0].currentBalance, 1_500_000);

  const summary = computeWorkspaceSummary({ ...ws, accounts, transactions: txs }, '2026-12');
  assert.equal(summary.monthlyIncome, 10_000_000);
  assert.equal(summary.monthlyExpenses, 500_000);
  assert.equal(summary.netCashFlow, 9_500_000);
});

test('Real chitieu_2026 CSV parses all 1,320 rows, 7 wallets, and stays safely under Supabase 5MB limit', () => {
  const csvPath = path.resolve(process.cwd(), 'public/assets/aistudio/chitieu_2026_1056e5af.csv');
  if (!fs.existsSync(csvPath)) {
    return; // Skip gracefully if personal CSV is not present in clean zip bundles
  }
  const text = fs.readFileSync(csvPath, 'utf8');
  const parsed = parseSmartFinanceCsv(text, 'VND');

  assert.equal(parsed.rows.length, 1320);
  assert.equal(parsed.skippedCount, 0);
  assert.equal(parsed.ignoredUserIdColumn, true);
  assert.equal(parsed.wallets.length, 7);
  assert.deepEqual(
    parsed.wallets.map((w) => w.name).sort(),
    ['Cash', 'MB Bank', 'MOMO', 'TCBS', 'TP Bank', 'Techcombank', 'Vietcombank']
  );
  assert.equal(parsed.dateRange?.min, '2026-01-01');
  assert.equal(parsed.dateRange?.max, '2026-12-20');

  // Verify full workspace JSON size (with all 1,320 transactions + 1,320 journal entries) < 5MB Supabase constraint
  const ws = createCleanWorkspace({
    name: 'Personal',
    type: 'personal',
    currency: 'VND',
    ownerName: 'Quan',
    ownerEmail: 'test@example.com',
  });
  const { nextAccounts, walletToAccountId } = resolveOrCreateAccountsForWallets(
    ws.accounts,
    parsed.wallets.map((w) => w.name),
    'VND'
  );
  const wsForJe = { ...ws, accounts: nextAccounts };
  const txs: Transaction[] = parsed.rows.map((r) => {
    const accId = r.walletName ? walletToAccountId.get(r.walletName) : undefined;
    return {
      id: r.id,
      date: r.date,
      type: r.type,
      amount: r.amount,
      currency: r.currency,
      sourceAccountId: r.type === 'expense' ? accId : undefined,
      destinationAccountId: r.type === 'income' ? accId : undefined,
      category: r.category,
      description: r.description,
      counterparty: r.counterparty,
      referenceNumber: r.referenceNumber,
      status: r.status,
      tags: r.tags,
    };
  });
  const jes = txs.map((tx) => createJournalEntryFromTransaction(tx, wsForJe)).filter(Boolean);
  const payloadBytes = Buffer.byteLength(
    JSON.stringify({ ...ws, accounts: nextAccounts, transactions: txs, journalEntries: jes }),
    'utf8'
  );
  assert.ok(
    payloadBytes < 4_500_000,
    `Serialized workspace size (${payloadBytes} bytes) must stay comfortably under Supabase 5MB limit`
  );
});
