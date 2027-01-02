import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { FinancialAccount, Transaction } from '../types/finance';
import {
  applyExcelColumnFilters,
  buildInlinePatchedTransaction,
  countActiveExcelFilters,
  getDistinctColumnValues,
  getTransactionGroupLabel,
  isValidIsoDate,
  parseExcelAmountInput,
  sortTransactionsByColumn,
} from './excelLedger';

const accounts: FinancialAccount[] = [
  {
    id: 'acc-tpb',
    name: 'TPBank',
    type: 'bank',
    institution: 'TPBank',
    accountNumberMasked: '••1234',
    currency: 'VND',
    openingBalance: 0,
    currentBalance: 3_000_000,
    availableBalance: 3_000_000,
    ledgerAccountCode: '112',
    status: 'active',
    lastReconciledAt: '2027-01-01',
    description: '',
  },
  {
    id: 'acc-tcbs',
    name: 'TCBS',
    type: 'investment',
    institution: 'TCBS',
    accountNumberMasked: '••5678',
    currency: 'VND',
    openingBalance: 0,
    currentBalance: 100_000_000,
    availableBalance: 100_000_000,
    ledgerAccountCode: '121',
    status: 'active',
    lastReconciledAt: '2027-01-01',
    description: '',
  },
];

const accountNameById = (id?: string) => accounts.find((a) => a.id === id)?.name || '—';

const sampleTxs: Transaction[] = [
  {
    id: 't1',
    date: '2027-01-01',
    type: 'income',
    amount: 14_435_808,
    currency: 'VND',
    destinationAccountId: 'acc-tpb',
    category: 'Lương chính thức',
    description: 'Lương tháng 12 trả trước',
    counterparty: 'Công ty',
    referenceNumber: 'TX-1',
    status: 'posted',
    tags: ['income'],
  },
  {
    id: 't2',
    date: '2027-01-01',
    type: 'expense',
    amount: 109_000,
    currency: 'VND',
    sourceAccountId: 'acc-tpb',
    category: 'Ăn uống & Thực phẩm',
    description: '',
    counterparty: 'Cá nhân',
    referenceNumber: 'TX-2',
    status: 'posted',
    tags: ['expense'],
  },
  {
    id: 't3',
    date: '2027-01-02',
    type: 'transfer',
    amount: 14_435_808,
    currency: 'VND',
    sourceAccountId: 'acc-tpb',
    destinationAccountId: 'acc-tcbs',
    category: 'Chuyển khoản nội bộ',
    description: 'Chuyển lương vào đầu tư',
    counterparty: 'Nội bộ',
    referenceNumber: 'TX-3',
    status: 'posted',
    tags: ['transfer', 'savings-id:dep-1'],
  },
];

describe('excelLedger helpers', () => {
  it('classifies group labels matching Excel ledger view', () => {
    assert.equal(getTransactionGroupLabel(sampleTxs[0], true), 'Thu');
    assert.equal(getTransactionGroupLabel(sampleTxs[1], true), 'Chi');
    assert.equal(getTransactionGroupLabel(sampleTxs[2], true), 'Tài sản');
  });

  it('builds distinct column values with counts and handles blanks', () => {
    const groups = getDistinctColumnValues(sampleTxs, 'group', accountNameById, true);
    assert.deepEqual(
      groups.map((g) => [g.value, g.count]),
      [
        ['Chi', 1],
        ['Tài sản', 1],
        ['Thu', 1],
      ]
    );
    const notes = getDistinctColumnValues(sampleTxs, 'note', accountNameById, true);
    assert.ok(notes.some((n) => n.value === '(Trống)' && n.count === 1));
  });

  it('applies multi-column Excel filters and counts active columns', () => {
    const filters = {
      group: ['Thu', 'Chi'],
      account: ['TPBank'],
    };
    assert.equal(countActiveExcelFilters(filters), 2);
    const res = applyExcelColumnFilters(sampleTxs, filters, accountNameById, true);
    assert.deepEqual(res.map((t) => t.id), ['t1', 't2']);

    const empty = applyExcelColumnFilters(sampleTxs, { group: [] }, accountNameById, true);
    assert.equal(empty.length, 0);
  });

  it('sorts transactions numerically and alphabetically', () => {
    const byAmtAsc = sortTransactionsByColumn(sampleTxs, { column: 'amount', direction: 'asc' }, accountNameById, true);
    assert.equal(byAmtAsc[0].id, 't2');
    const byDateDesc = sortTransactionsByColumn(sampleTxs, { column: 'date', direction: 'desc' }, accountNameById, true);
    assert.equal(byDateDesc[0].id, 't3');
  });

  it('parses Vietnamese & international currency strings safely', () => {
    assert.equal(parseExcelAmountInput('156.000'), 156000);
    assert.equal(parseExcelAmountInput('+22.000.000 ₫'), 22000000);
    assert.equal(parseExcelAmountInput('1,250,500'), 1250500);
    assert.equal(parseExcelAmountInput('0'), null);
    assert.equal(parseExcelAmountInput('abc'), null);
  });

  it('validates ISO calendar dates strictly', () => {
    assert.equal(isValidIsoDate('2027-01-01'), true);
    assert.equal(isValidIsoDate('2027-02-29'), false);
    assert.equal(isValidIsoDate('01-01-2027'), false);
  });

  it('patches inline edits without dropping link tags or breaking account legs', () => {
    const amtPatch = buildInlinePatchedTransaction(sampleTxs[2], 'amount', '15.000.000', accounts, true);
    assert.equal(amtPatch.ok, true);
    if (amtPatch.ok) {
      assert.equal(amtPatch.nextTx.amount, 15_000_000);
      assert.equal(amtPatch.changed, true);
      assert.ok(amtPatch.nextTx.tags.includes('savings-id:dep-1'));
    }

    const groupPatch = buildInlinePatchedTransaction(sampleTxs[1], 'group', 'Thu', accounts, true);
    assert.equal(groupPatch.ok, true);
    if (groupPatch.ok) {
      assert.equal(groupPatch.nextTx.type, 'income');
      assert.equal(groupPatch.nextTx.destinationAccountId, 'acc-tpb');
      assert.equal(groupPatch.nextTx.sourceAccountId, undefined);
    }

    const transferSame = buildInlinePatchedTransaction(sampleTxs[2], 'account', 'acc-tpb->acc-tpb', accounts, true);
    assert.equal(transferSame.ok, false);

    const transferSwap = buildInlinePatchedTransaction(sampleTxs[2], 'account', 'acc-tcbs->acc-tpb', accounts, true);
    assert.equal(transferSwap.ok, true);
    if (transferSwap.ok) {
      assert.equal(transferSwap.nextTx.sourceAccountId, 'acc-tcbs');
      assert.equal(transferSwap.nextTx.destinationAccountId, 'acc-tpb');
    }
  });
});
