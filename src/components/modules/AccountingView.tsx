import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Edit3,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  AccountingMode,
  ChartOfAccount,
  JournalEntry,
  JournalLine,
  Language,
  WorkspaceData,
} from '../../types/finance';
import {
  computeTrialBalance,
  formatCurrency,
  getTodayIsoDate,
  validateJournalEntry,
} from '../../utils/accounting';
import {
  Button,
  Card,
  ConfirmDialog,
  DropdownSelect,
  InputField,
  Modal,
  SegmentedTabs,
  SelectField,
  StatusLabel,
} from '../ui/Primitives';

interface AccountingViewProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  onToggleAccountingMode: (mode: AccountingMode) => void;
  onCreateJournalEntry: (entry: Omit<JournalEntry, 'id'>, postImmediately: boolean) => { ok: boolean; error?: string };
  onUpdateDraftEntry?: (entry: JournalEntry, postImmediately: boolean) => { ok: boolean; error?: string };
  onPostDraftEntry: (entryId: string) => { ok: boolean; error?: string };
  onReverseEntry: (entryId: string) => void;
  onDeleteEntry?: (entryId: string) => void;
  onClosePeriod: (periodId: string) => void;
  onAddCOA: (coa: Omit<ChartOfAccount, 'id'>) => void;
}

export const AccountingView: React.FC<AccountingViewProps> = ({
  workspace,
  language,
  numberFormat,
  onToggleAccountingMode,
  onCreateJournalEntry,
  onUpdateDraftEntry,
  onPostDraftEntry,
  onReverseEntry,
  onDeleteEntry,
  onClosePeriod,
  onAddCOA,
}) => {
  const isVi = language === 'vi';
  const [subTab, setSubTab] = useState<'journal' | 'coa' | 'ledger' | 'trial_balance' | 'periods'>('journal');
  const [selectedLedgerCode, setSelectedLedgerCode] = useState(workspace.chartOfAccounts[0]?.code || '112');
  const [jeModalOpen, setJeModalOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<JournalEntry | null>(null);
  const [coaModalOpen, setCoaModalOpen] = useState(false);
  const [periodToClose, setPeriodToClose] = useState<string | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<JournalEntry | null>(null);
  const [detailEntry, setDetailEntry] = useState<JournalEntry | null>(null);
  const [postErrorMsg, setPostErrorMsg] = useState('');

  // Journal Entry Composer State
  const [jeDate, setJeDate] = useState(() => getTodayIsoDate());
  const [jePeriodId, setJePeriodId] = useState(
    workspace.periods.find((p) => p.status === 'open')?.id || workspace.periods[0]?.id || ''
  );
  const [jeDesc, setJeDesc] = useState('');
  const [jeRef, setJeRef] = useState('');
  const [jeAdjusting, setJeAdjusting] = useState(false);
  const [jeLines, setJeLines] = useState<JournalLine[]>([
    {
      id: 'l-1',
      accountCode: workspace.chartOfAccounts[0]?.code || '112',
      accountName: workspace.chartOfAccounts[0]?.name || 'Tiền gửi ngân hàng',
      debit: 10_000_000,
      credit: 0,
      currency: workspace.currency,
      description: '',
    },
    {
      id: 'l-2',
      accountCode: workspace.chartOfAccounts[workspace.chartOfAccounts.length - 1]?.code || '511',
      accountName: workspace.chartOfAccounts[workspace.chartOfAccounts.length - 1]?.name || 'Doanh thu',
      debit: 0,
      credit: 10_000_000,
      currency: workspace.currency,
      description: '',
    },
  ]);
  const [jeSubmitError, setJeSubmitError] = useState('');

  // Add COA state
  const [coaCode, setCoaCode] = useState('');
  const [coaName, setCoaName] = useState('');
  const [coaNameEn, setCoaNameEn] = useState('');
  const [coaCat, setCoaCat] = useState<ChartOfAccount['category']>('expense');
  const [coaError, setCoaError] = useState('');

  const isAdvanced = workspace.accountingMode === 'advanced';
  const selectedPeriod = workspace.periods.find((p) => p.id === jePeriodId);
  const validation = useMemo(() => validateJournalEntry(jeLines, selectedPeriod), [jeLines, selectedPeriod]);
  const trialBalance = useMemo(
    () => computeTrialBalance(workspace.chartOfAccounts, workspace.journalEntries),
    [workspace.chartOfAccounts, workspace.journalEntries]
  );

  const ledgerLines = useMemo(() => {
    const list: { date: string; entryNumber: string; desc: string; debit: number; credit: number; status: string }[] = [];
    for (const je of workspace.journalEntries) {
      if (je.status !== 'posted' && je.status !== 'reversed') continue;
      for (const l of je.lines) {
        if (l.accountCode === selectedLedgerCode) {
          list.push({
            date: je.postingDate,
            entryNumber: je.entryNumber,
            desc: l.description || je.description,
            debit: l.debit,
            credit: l.credit,
            status: je.status,
          });
        }
      }
    }
    return list;
  }, [workspace.journalEntries, selectedLedgerCode]);

  const openNewJeModal = () => {
    const openP = workspace.periods.find((p) => p.status === 'open') || workspace.periods[0];
    setEditingDraft(null);
    setJePeriodId(openP?.id || '');
    setJeDate(getTodayIsoDate());
    setJeDesc('');
    setJeRef(`DOC-${Date.now().toString().slice(-4)}`);
    setJeAdjusting(false);
    setJeSubmitError('');
    setJeLines([
      {
        id: `l-${Date.now()}-1`,
        accountCode: workspace.chartOfAccounts[0]?.code || '112',
        accountName: workspace.chartOfAccounts[0]?.name || '',
        debit: 10_000_000,
        credit: 0,
        currency: workspace.currency,
        description: '',
      },
      {
        id: `l-${Date.now()}-2`,
        accountCode: workspace.chartOfAccounts.find((c) => c.code === '511')?.code || workspace.chartOfAccounts[1]?.code || '',
        accountName: workspace.chartOfAccounts.find((c) => c.code === '511')?.name || workspace.chartOfAccounts[1]?.name || '',
        debit: 0,
        credit: 10_000_000,
        currency: workspace.currency,
        description: '',
      },
    ]);
    setJeModalOpen(true);
  };

  const openEditJeModal = (je: JournalEntry) => {
    if (je.status !== 'draft') return;
    setEditingDraft(je);
    setJePeriodId(je.periodId);
    setJeDate(je.postingDate);
    setJeDesc(je.description);
    setJeRef(je.reference);
    setJeAdjusting(Boolean(je.isAdjusting));
    setJeSubmitError('');
    setJeLines(je.lines.map((l) => ({ ...l })));
    setJeModalOpen(true);
  };

  const updateLine = (idx: number, patch: Partial<JournalLine>) => {
    setJeLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const next = { ...line, ...patch };
        if (patch.accountCode) {
          const found = workspace.chartOfAccounts.find((c) => c.code === patch.accountCode);
          if (found) next.accountName = found.name;
        }
        return next;
      })
    );
  };

  const handleCreateJE = (postImmediately: boolean) => {
    setJeSubmitError('');
    if (!jeDesc.trim()) {
      setJeSubmitError(isVi ? 'Vui lòng nhập diễn giải bút toán.' : 'Description is required.');
      return;
    }
    if (postImmediately && !validation.isValid) {
      setJeSubmitError(validation.errors[0]);
      return;
    }

    if (editingDraft && onUpdateDraftEntry) {
      const res = onUpdateDraftEntry(
        {
          ...editingDraft,
          transactionDate: jeDate,
          postingDate: jeDate,
          periodId: jePeriodId,
          description: jeDesc.trim(),
          reference: jeRef.trim() || 'MANUAL',
          status: postImmediately ? 'posted' : 'draft',
          isAdjusting: jeAdjusting,
          lines: jeLines,
        },
        postImmediately
      );
      if (!res.ok) {
        setJeSubmitError(res.error || 'Failed to update draft entry.');
        return;
      }
      setEditingDraft(null);
      setJeModalOpen(false);
      return;
    }

    const res = onCreateJournalEntry(
      {
        entryNumber: `JE-${Date.now().toString().slice(-5)}`,
        transactionDate: jeDate,
        postingDate: jeDate,
        periodId: jePeriodId,
        description: jeDesc.trim(),
        reference: jeRef.trim() || 'MANUAL',
        status: postImmediately ? 'posted' : 'draft',
        isAdjusting: jeAdjusting,
        lines: jeLines,
      },
      postImmediately
    );
    if (!res.ok) {
      setJeSubmitError(res.error || 'Failed to save entry.');
      return;
    }
    setJeModalOpen(false);
  };

  const handleSaveCOA = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = coaCode.trim();
    const trimmedName = coaName.trim();
    if (!trimmedCode || !trimmedName) {
      setCoaError(isVi ? 'Vui lòng nhập đầy đủ số hiệu và tên tài khoản.' : 'Account code and name are required.');
      return;
    }
    if (workspace.chartOfAccounts.some((c) => c.code.toLowerCase() === trimmedCode.toLowerCase())) {
      setCoaError(isVi ? `Số hiệu tài khoản ${trimmedCode} đã tồn tại.` : `Account code ${trimmedCode} already exists.`);
      return;
    }
    setCoaError('');
    onAddCOA({
      code: trimmedCode,
      name: trimmedName,
      nameEn: coaNameEn.trim() || trimmedName,
      category: coaCat,
      normalBalance: coaCat === 'asset' || coaCat === 'expense' ? 'debit' : 'credit',
      isSystem: false,
      openingBalance: 0,
    });
    setCoaModalOpen(false);
    setCoaCode('');
    setCoaName('');
    setCoaNameEn('');
  };

  const postedJournalSummary = useMemo(() => {
    const rows: {
      id: string;
      entryNumber: string;
      date: string;
      description: string;
      debitLabel: string;
      creditLabel: string;
      amount: number;
    }[] = [];
    let totalDebit = 0;
    let totalCredit = 0;
    for (const je of workspace.journalEntries) {
      if (je.status === 'reversed') continue;
      const drLines = je.lines.filter((l) => l.debit > 0);
      const crLines = je.lines.filter((l) => l.credit > 0);
      const drSum = drLines.reduce((s, l) => s + l.debit, 0);
      const crSum = crLines.reduce((s, l) => s + l.credit, 0);
      totalDebit += drSum;
      totalCredit += crSum;
      rows.push({
        id: je.id,
        entryNumber: je.entryNumber,
        date: je.postingDate,
        description: je.description,
        debitLabel: drLines.map((l) => `${l.accountCode} – ${l.accountName}`).join(', ') || '—',
        creditLabel: crLines.map((l) => `${l.accountCode} – ${l.accountName}`).join(', ') || '—',
        amount: Math.max(drSum, crSum),
      });
    }
    const balanced = Math.abs(totalDebit - totalCredit) < 0.01;
    return { rows, totalDebit, totalCredit, balanced };
  }, [workspace.journalEntries]);

  return (
    <div className="space-y-5">
      {/* Header matching screenshot 08 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-[26px] font-extrabold text-neutral-950 dark:text-white tracking-tight">
            {isVi ? 'Sổ kế toán' : 'Accounting Ledger'}
          </h1>
          <p className="text-xs sm:text-[13px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            {isVi
              ? 'Bút toán kép tự sinh từ sổ thu chi · đối chiếu Nợ/Có'
              : 'Double-entry journal synced from transactions · Dr/Cr balance check'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 h-9 bg-[var(--app-surface-muted)] dark:bg-[#141D19] rounded-[10px]">
            <button
              type="button"
              onClick={() => onToggleAccountingMode('basic')}
              className={`h-7 px-3 text-xs font-semibold rounded-lg cursor-pointer transition-colors flex items-center ${
                !isAdvanced
                  ? 'bg-[var(--app-surface)] dark:bg-[#1F2C26] text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {isVi ? 'Cơ bản' : 'Basic'}
            </button>
            <button
              type="button"
              onClick={() => onToggleAccountingMode('advanced')}
              className={`h-7 px-3 text-xs font-semibold rounded-lg cursor-pointer transition-colors flex items-center ${
                isAdvanced
                  ? 'bg-[var(--app-surface)] dark:bg-[#1F2C26] text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {isVi ? 'Kế toán kép' : 'Dr/Cr'}
            </button>
          </div>

          <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={openNewJeModal}>
            {isVi ? 'Lập bút toán' : 'New Entry'}
          </Button>
        </div>
      </div>

      {/* 3 KPI Summary Cards — matches screenshot 08 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card padding="md" className="space-y-1">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Tổng phát sinh Nợ' : 'Total Debit'}
          </p>
          <p className="text-lg sm:text-[22px] font-extrabold font-mono tabular-nums text-neutral-950 dark:text-white break-words leading-tight">
            {formatCurrency(postedJournalSummary.totalDebit, workspace.currency, numberFormat)}
          </p>
        </Card>
        <Card padding="md" className="space-y-1">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Tổng phát sinh Có' : 'Total Credit'}
          </p>
          <p className="text-lg sm:text-[22px] font-extrabold font-mono tabular-nums text-neutral-950 dark:text-white break-words leading-tight">
            {formatCurrency(postedJournalSummary.totalCredit, workspace.currency, numberFormat)}
          </p>
        </Card>
        <Card padding="md" className="space-y-2">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Cân đối' : 'Balance'}
          </p>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
              postedJournalSummary.balanced
                ? 'bg-[#DCF7EC] text-[#047857] dark:bg-emerald-500/20 dark:text-emerald-300'
                : 'bg-[#FEE2E2] text-[#DC2626] dark:bg-rose-500/20 dark:text-rose-300'
            }`}
          >
            {postedJournalSummary.balanced ? (isVi ? '✓ Khớp' : '✓ Balanced') : isVi ? 'Lệch' : 'Unbalanced'}
          </span>
        </Card>
      </div>

      <SegmentedTabs
        activeId={subTab}
        onChange={(id) => setSubTab(id as typeof subTab)}
        tabs={[
          { id: 'journal', label: isVi ? 'Nhật ký chung' : 'Journal', count: workspace.journalEntries.length },
          { id: 'trial_balance', label: isVi ? 'Bảng cân đối thử' : 'Trial Balance' },
          { id: 'ledger', label: isVi ? 'Sổ cái' : 'General Ledger' },
          { id: 'coa', label: isVi ? 'Hệ thống TK' : 'Chart of Accounts', count: workspace.chartOfAccounts.length },
          { id: 'periods', label: isVi ? 'Kỳ kế toán' : 'Periods', count: workspace.periods.length },
        ]}
      />

      {/* 1. General Journal / Journal Entries */}
      {subTab === 'journal' && (
        <div className="space-y-4">
          {/* Clean Summary Double-Entry Table — matches screenshot 08 */}
          {postedJournalSummary.rows.length > 0 && (
            <Card padding="none" className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#111815] text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      <th className="py-3 px-4 whitespace-nowrap">{isVi ? 'Số CT' : 'Entry #'}</th>
                      <th className="py-3 px-3 whitespace-nowrap">{isVi ? 'Ngày' : 'Date'}</th>
                      <th className="py-3 px-3">{isVi ? 'Diễn giải' : 'Description'}</th>
                      <th className="py-3 px-3 whitespace-nowrap">{isVi ? 'TK Nợ' : 'Debit'}</th>
                      <th className="py-3 px-3 whitespace-nowrap">{isVi ? 'TK Có' : 'Credit'}</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">{isVi ? 'Số tiền' : 'Amount'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--app-border-subtle)] text-[13px]">
                    {postedJournalSummary.rows.map((row) => (
                      <tr
                        key={`sum-${row.id}`}
                        className="hover:bg-[var(--app-bg)]/80 dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                          {row.entryNumber}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                          {row.date}
                        </td>
                        <td className="py-3 px-3 text-neutral-900 dark:text-neutral-100 max-w-[240px] truncate">
                          {row.description}
                        </td>
                        <td className="py-3 px-3 text-neutral-700 dark:text-neutral-300 whitespace-nowrap max-w-[190px] truncate">
                          {row.debitLabel}
                        </td>
                        <td className="py-3 px-3 text-neutral-700 dark:text-neutral-300 whitespace-nowrap max-w-[190px] truncate">
                          {row.creditLabel}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-neutral-950 dark:text-white whitespace-nowrap">
                          {formatCurrency(row.amount, workspace.currency, numberFormat)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[var(--app-border)] bg-[var(--app-bg)] dark:bg-[#0D1411] text-[13px] font-bold">
                      <td colSpan={5} className="py-3 px-4 text-neutral-950 dark:text-white">
                        {isVi ? 'Tổng cộng' : 'Total'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-neutral-950 dark:text-white whitespace-nowrap">
                        {formatCurrency(postedJournalSummary.totalDebit, workspace.currency, numberFormat)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>
          )}

          {workspace.journalEntries.map((je) => {
            const totalDr = je.lines.reduce((s, l) => s + l.debit, 0);
            const totalCr = je.lines.reduce((s, l) => s + l.credit, 0);
            const period = workspace.periods.find((p) => p.id === je.periodId);

            return (
              <Card key={je.id} padding="none" className="overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[var(--app-border-subtle)] bg-[var(--app-bg)]/70 dark:bg-[#0D1411] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-neutral-900 dark:text-white">{je.entryNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-neutral-600 dark:text-neutral-300">{je.postingDate}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-neutral-500 dark:text-neutral-400">{period?.label || je.periodId}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-neutral-800 dark:text-neutral-200">{je.description}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {je.status === 'posted' && (
                      <StatusLabel tone="locked" label={isVi ? 'Đã ghi sổ (Khóa sửa)' : 'Posted (Locked)'} />
                    )}
                    {je.status === 'draft' && (
                      <StatusLabel tone="warning" label={isVi ? 'Bản nháp' : 'Draft'} />
                    )}
                    {je.status === 'reversed' && (
                      <StatusLabel tone="neutral" label={isVi ? 'Đã đảo bút toán' : 'Reversed'} />
                    )}

                    {je.status === 'draft' && (
                      <>
                        {onUpdateDraftEntry && (
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Edit3 className="w-3.5 h-3.5" />}
                            onClick={() => openEditJeModal(je)}
                          >
                            {isVi ? 'Sửa nháp' : 'Edit Draft'}
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            const res = onPostDraftEntry(je.id);
                            if (!res.ok) {
                              setPostErrorMsg(
                                res.error ||
                                  (isVi
                                    ? 'Kỳ kế toán của bút toán này đã khóa sổ hoặc số liệu Nợ/Có không cân đối.'
                                    : 'The accounting period is closed or debit/credit lines are unbalanced.')
                              );
                              setDetailEntry(je);
                            }
                          }}
                        >
                          {isVi ? 'Ghi sổ' : 'Post'}
                        </Button>
                      </>
                    )}
                    {je.status === 'posted' && (
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<RotateCcw className="w-3.5 h-3.5" />}
                        onClick={() => onReverseEntry(je.id)}
                      >
                        {isVi ? 'Đảo bút toán' : 'Reverse'}
                      </Button>
                    )}
                    {onDeleteEntry && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30"
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        onClick={() => setEntryToDelete(je)}
                      >
                        {isVi ? 'Xóa' : 'Delete'}
                      </Button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-neutral-100 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                        <th className="py-2 px-5">{isVi ? 'Mã TK' : 'Code'}</th>
                        <th className="py-2 px-4">{isVi ? 'Tên tài khoản' : 'Account'}</th>
                        <th className="py-2 px-4">{isVi ? 'Diễn giải dòng' : 'Line Memo'}</th>
                        <th className="py-2 px-4 text-right">
                          {isAdvanced ? (isVi ? 'Bên Nợ (Debit)' : 'Debit') : isVi ? 'Tăng / Ghi nhận (+)' : 'Debit / In'}
                        </th>
                        <th className="py-2 px-5 text-right">
                          {isAdvanced ? (isVi ? 'Bên Có (Credit)' : 'Credit') : isVi ? 'Giảm / Đối ứng (-)' : 'Credit / Out'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {je.lines.map((line, lineIdx) => (
                        <tr key={line.id || `${je.id}-line-${lineIdx}`}>
                          <td className="py-2.5 px-5 font-mono text-neutral-600 dark:text-neutral-300">{line.accountCode}</td>
                          <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">{line.accountName}</td>
                          <td className="py-2.5 px-4 text-neutral-500 dark:text-neutral-400">{line.description || '—'}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-white">
                            {line.debit > 0 ? formatCurrency(line.debit, line.currency, numberFormat) : '—'}
                          </td>
                          <td className="py-2.5 px-5 text-right font-mono tabular-nums text-neutral-900 dark:text-white">
                            {line.credit > 0 ? formatCurrency(line.credit, line.currency, numberFormat) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-[#0A0A0A] font-semibold font-mono tabular-nums">
                        <td colSpan={3} className="py-2 px-5 text-right font-sans text-neutral-600 dark:text-neutral-300">
                          {isVi ? 'Tổng cộng Nợ / Có:' : 'Totals:'}
                        </td>
                        <td className="py-2 px-4 text-right text-neutral-900 dark:text-white">
                          {formatCurrency(totalDr, workspace.currency, numberFormat)}
                        </td>
                        <td className="py-2 px-5 text-right text-neutral-900 dark:text-white">
                          {formatCurrency(totalCr, workspace.currency, numberFormat)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* 2. Trial Balance */}
      {subTab === 'trial_balance' && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                {isVi ? 'Bảng Cân Đối Thử (Trial Balance)' : 'Trial Balance'}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Tổng hợp số dư cuối kỳ của tất cả tài khoản đã ghi sổ' : 'Ending debit and credit balances across all posted accounts'}
              </p>
            </div>
            <StatusLabel
              tone={trialBalance.isBalanced ? 'success' : 'danger'}
              label={
                trialBalance.isBalanced
                  ? isVi
                    ? 'Cân đối hoàn toàn (Nợ = Có)'
                    : 'Balanced (Dr = Cr)'
                  : isVi
                  ? 'Lệch cân đối'
                  : 'Unbalanced'
              }
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-4">{isVi ? 'Mã TK' : 'Code'}</th>
                  <th className="py-3 px-4">{isVi ? 'Tên tài khoản' : 'Account Name'}</th>
                  <th className="py-3 px-4 text-right">{isVi ? 'Phát sinh Nợ' : 'Period Debit'}</th>
                  <th className="py-3 px-4 text-right">{isVi ? 'Phát sinh Có' : 'Period Credit'}</th>
                  <th className="py-3 px-4 text-right">{isVi ? 'Dư cuối Nợ' : 'Ending Debit'}</th>
                  <th className="py-3 px-4 text-right">{isVi ? 'Dư cuối Có' : 'Ending Credit'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {trialBalance.rows.map((r) => (
                  <tr key={r.accountCode} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40">
                    <td className="py-2.5 px-4 font-mono font-medium text-neutral-800 dark:text-neutral-200">{r.accountCode}</td>
                    <td className="py-2.5 px-4 text-neutral-900 dark:text-neutral-100">
                      {isVi ? r.accountName : r.accountNameEn}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                      {formatCurrency(r.debitTotal, workspace.currency, numberFormat)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                      {formatCurrency(r.creditTotal, workspace.currency, numberFormat)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-neutral-900 dark:text-white">
                      {r.endingDebit > 0 ? formatCurrency(r.endingDebit, workspace.currency, numberFormat) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-neutral-900 dark:text-white">
                      {r.endingCredit > 0 ? formatCurrency(r.endingCredit, workspace.currency, numberFormat) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#121212] font-semibold font-mono tabular-nums">
                  <td colSpan={2} className="py-3 px-4 font-sans text-neutral-900 dark:text-white">
                    {isVi ? 'Tổng cộng' : 'Total'}
                  </td>
                  <td className="py-3 px-4 text-right">{formatCurrency(trialBalance.totalDebitMovement, workspace.currency, numberFormat)}</td>
                  <td className="py-3 px-4 text-right">{formatCurrency(trialBalance.totalCreditMovement, workspace.currency, numberFormat)}</td>
                  <td className="py-3 px-4 text-right text-[#16A34A] dark:text-emerald-400">
                    {formatCurrency(trialBalance.totalEndingDebit, workspace.currency, numberFormat)}
                  </td>
                  <td className="py-3 px-4 text-right text-[#16A34A] dark:text-emerald-400">
                    {formatCurrency(trialBalance.totalEndingCredit, workspace.currency, numberFormat)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}

      {/* 3. General Ledger Drilldown */}
      {subTab === 'ledger' && (
        <Card className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-neutral-900 dark:text-white" />
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                {isVi ? 'Sổ cái chi tiết theo tài khoản' : 'General Ledger Account Inquiry'}
              </h2>
            </div>
            <DropdownSelect
              size="sm"
              value={selectedLedgerCode}
              onChange={setSelectedLedgerCode}
              ariaLabel={isVi ? 'Chọn tài khoản sổ cái' : 'Select ledger account'}
              options={workspace.chartOfAccounts.map((c) => ({
                value: c.code,
                label: `${c.code} — ${isVi ? c.name : c.nameEn}`,
              }))}
            />
          </div>

          <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] text-neutral-500">
                  <th className="py-2.5 px-4">{isVi ? 'Ngày ghi sổ' : 'Posting Date'}</th>
                  <th className="py-2.5 px-4">{isVi ? 'Số bút toán' : 'Entry #'}</th>
                  <th className="py-2.5 px-4">{isVi ? 'Diễn giải' : 'Memo'}</th>
                  <th className="py-2.5 px-4 text-right">{isVi ? 'Nợ (Debit)' : 'Debit'}</th>
                  <th className="py-2.5 px-4 text-right">{isVi ? 'Có (Credit)' : 'Credit'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {ledgerLines.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-neutral-500 dark:text-neutral-400">
                      {isVi ? 'Chưa có phát sinh trên tài khoản này trong kỳ.' : 'No posted activity for this account.'}
                    </td>
                  </tr>
                ) : (
                  ledgerLines.map((row, idx) => (
                    <tr key={`${row.entryNumber}-${idx}`}>
                      <td className="py-2.5 px-4 font-mono">{row.date}</td>
                      <td className="py-2.5 px-4 font-mono font-medium">{row.entryNumber}</td>
                      <td className="py-2.5 px-4 text-neutral-700 dark:text-neutral-300">{row.desc}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {row.debit > 0 ? formatCurrency(row.debit, workspace.currency, numberFormat) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {row.credit > 0 ? formatCurrency(row.credit, workspace.currency, numberFormat) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 4. Chart of Accounts */}
      {subTab === 'coa' && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
              {isVi ? 'Hệ thống Tài khoản Kế toán (COA)' : 'Chart of Accounts'}
            </h2>
            <Button
              variant="outline"
              size="sm"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setCoaError('');
                setCoaModalOpen(true);
              }}
            >
              {isVi ? 'Thêm tài khoản kế toán' : 'Add Account'}
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] text-neutral-500">
                  <th className="py-2.5 px-4">{isVi ? 'Số hiệu' : 'Code'}</th>
                  <th className="py-2.5 px-4">{isVi ? 'Tên tài khoản' : 'Account Name'}</th>
                  <th className="py-2.5 px-4">{isVi ? 'Phân loại' : 'Category'}</th>
                  <th className="py-2.5 px-4">{isVi ? 'Tính chất số dư' : 'Normal Balance'}</th>
                  <th className="py-2.5 px-4 text-right">{isVi ? 'Số dư đầu kỳ' : 'Opening Balance'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {workspace.chartOfAccounts.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-neutral-900 dark:text-white">{c.code}</td>
                    <td className="py-2.5 px-4 font-medium text-neutral-800 dark:text-neutral-200">
                      {isVi ? c.name : c.nameEn}
                    </td>
                    <td className="py-2.5 px-4 capitalize text-neutral-600 dark:text-neutral-400">{c.category}</td>
                    <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400">
                      {c.normalBalance === 'debit' ? (isVi ? 'Dư Nợ (Debit)' : 'Debit') : isVi ? 'Dư Có (Credit)' : 'Credit'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-white">
                      {formatCurrency(c.openingBalance, workspace.currency, numberFormat)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 5. Accounting Periods & Closing */}
      {subTab === 'periods' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workspace.periods.map((p) => (
            <Card key={p.id} className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">{p.label}</h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">
                    {p.startDate} → {p.endDate}
                  </p>
                </div>
                <StatusLabel
                  tone={p.status === 'open' ? 'success' : 'locked'}
                  label={p.status === 'open' ? (isVi ? 'Đang mở' : 'Open') : isVi ? 'Đã khóa sổ' : 'Closed'}
                />
              </div>

              {p.status === 'closed' ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                  {isVi ? `Khóa ngày ${p.closedAt} bởi ${p.closedBy}` : `Closed on ${p.closedAt} by ${p.closedBy}`}
                </p>
              ) : (
                <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Lock className="w-3.5 h-3.5" />}
                    onClick={() => setPeriodToClose(p.id)}
                  >
                    {isVi ? 'Khóa sổ kỳ này' : 'Close Period'}
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Journal Entry Composer Modal */}
      <Modal
        open={jeModalOpen}
        onClose={() => setJeModalOpen(false)}
        title={
          editingDraft
            ? isVi
              ? `Chỉnh sửa bút toán nháp ${editingDraft.entryNumber}`
              : `Edit Draft Journal ${editingDraft.entryNumber}`
            : isVi
            ? 'Lập bút toán nhật ký kép (Journal Entry)'
            : 'Create Double-Entry Journal'
        }
        subtitle={
          isVi
            ? 'Tổng bên Nợ (Debit) bắt buộc phải bằng Tổng bên Có (Credit) để được phép ghi sổ.'
            : 'Total Debit must equal Total Credit before posting.'
        }
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setJeModalOpen(false)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button variant="outline" onClick={() => handleCreateJE(false)}>
              {isVi ? 'Lưu bản nháp' : 'Save Draft'}
            </Button>
            <Button
              variant="primary"
              disabled={!validation.isValid}
              onClick={() => handleCreateJE(true)}
            >
              {isVi ? 'Ghi sổ bút toán' : 'Post Entry'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <InputField
              label={isVi ? 'Ngày chứng từ' : 'Posting Date'}
              type="date"
              value={jeDate}
              onChange={(e) => setJeDate(e.target.value)}
            />
            <SelectField
              label={isVi ? 'Kỳ kế toán' : 'Accounting Period'}
              value={jePeriodId}
              onChange={(e) => setJePeriodId(e.target.value)}
              options={workspace.periods.map((p) => ({
                value: p.id,
                label: `${p.label} (${p.status === 'closed' ? (isVi ? 'Đã khóa' : 'Closed') : isVi ? 'Đang mở' : 'Open'})`,
              }))}
            />
            <InputField
              label={isVi ? 'Số tham chiếu' : 'Reference'}
              value={jeRef}
              onChange={(e) => setJeRef(e.target.value)}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <InputField
                label={isVi ? 'Diễn giải bút toán *' : 'Journal Description *'}
                value={jeDesc}
                onChange={(e) => setJeDesc(e.target.value)}
                placeholder={isVi ? 'VD: Kết chuyển chi phí khấu hao thiết bị tháng 12' : 'e.g. Monthly depreciation adjustment'}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 pb-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={jeAdjusting}
                onChange={(e) => setJeAdjusting(e.target.checked)}
                className="rounded border-neutral-300 text-neutral-900 dark:text-white"
              />
              {isVi ? 'Bút toán điều chỉnh cuối kỳ' : 'Adjusting entry'}
            </label>
          </div>

          {/* Journal Lines Table */}
          <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                    <th className="py-2.5 px-3">{isVi ? 'Tài khoản kế toán' : 'Account'}</th>
                    <th className="py-2.5 px-3">{isVi ? 'Diễn giải dòng' : 'Line Memo'}</th>
                    <th className="py-2.5 px-3 text-right">{isVi ? 'Nợ (Debit)' : 'Debit'}</th>
                    <th className="py-2.5 px-3 text-right">{isVi ? 'Có (Credit)' : 'Credit'}</th>
                    <th className="py-2.5 px-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {jeLines.map((line, idx) => (
                    <tr key={line.id}>
                      <td className="py-2 px-3 min-w-[210px]">
                        <DropdownSelect
                          size="sm"
                          fullWidth
                          ariaLabel={`Account line ${idx + 1}`}
                          value={line.accountCode}
                          onChange={(val) => updateLine(idx, { accountCode: val })}
                          options={workspace.chartOfAccounts.map((c) => ({
                            value: c.code,
                            label: `${c.code} — ${isVi ? c.name : c.nameEn}`,
                          }))}
                        />
                      </td>
                      <td className="py-2 px-3 min-w-[160px]">
                        <input
                          type="text"
                          aria-label={`Memo line ${idx + 1}`}
                          value={line.description}
                          onChange={(e) => updateLine(idx, { description: e.target.value })}
                          placeholder={isVi ? 'Ghi chú dòng...' : 'Line memo...'}
                          className="w-full min-h-[36px] px-2 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121212] text-neutral-900 dark:text-neutral-100"
                        />
                      </td>
                      <td className="py-2 px-3 min-w-[130px]">
                        <input
                          type="number"
                          aria-label={`Debit line ${idx + 1}`}
                          value={line.debit}
                          onChange={(e) => updateLine(idx, { debit: Number(e.target.value) || 0 })}
                          className="w-full min-h-[36px] px-2 text-right font-mono tabular-nums rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121212] text-neutral-900 dark:text-neutral-100"
                        />
                      </td>
                      <td className="py-2 px-3 min-w-[130px]">
                        <input
                          type="number"
                          aria-label={`Credit line ${idx + 1}`}
                          value={line.credit}
                          onChange={(e) => updateLine(idx, { credit: Number(e.target.value) || 0 })}
                          className="w-full min-h-[36px] px-2 text-right font-mono tabular-nums rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121212] text-neutral-900 dark:text-neutral-100"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        {jeLines.length > 2 && (
                          <button
                            type="button"
                            aria-label="Xóa dòng"
                            onClick={() => setJeLines((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 text-neutral-400 hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2.5 bg-neutral-50 dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="ghost"
                size="sm"
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={() =>
                  setJeLines((prev) => [
                    ...prev,
                    {
                      id: `l-${Date.now()}`,
                      accountCode: workspace.chartOfAccounts[0]?.code || '112',
                      accountName: workspace.chartOfAccounts[0]?.name || '',
                      debit: 0,
                      credit: 0,
                      currency: workspace.currency,
                      description: '',
                    },
                  ])
                }
              >
                {isVi ? 'Thêm dòng định khoản' : 'Add Line'}
              </Button>

              <div className="flex items-center gap-5 text-xs font-mono tabular-nums">
                <span>
                  {isVi ? 'Tổng Nợ:' : 'Debit:'}{' '}
                  <strong className="text-neutral-900 dark:text-white">
                    {formatCurrency(validation.totalDebit, workspace.currency, numberFormat)}
                  </strong>
                </span>
                <span>
                  {isVi ? 'Tổng Có:' : 'Credit:'}{' '}
                  <strong className="text-neutral-900 dark:text-white">
                    {formatCurrency(validation.totalCredit, workspace.currency, numberFormat)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Live Validation Banner */}
          {validation.isValid ? (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
              <span>
                {isVi
                  ? 'Bút toán hợp lệ và cân đối hoàn toàn (Tổng Nợ = Tổng Có). Sẵn sàng ghi sổ.'
                  : 'Journal entry is balanced (Total Debit = Total Credit) and ready to post.'}
              </span>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 flex items-start gap-2 text-xs text-red-900 dark:text-red-200" role="alert">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  {isVi ? 'Không thể ghi sổ bút toán chưa hợp lệ:' : 'Cannot post invalid entry:'}
                </p>
                {validation.errors.map((err, i) => (
                  <p key={i}>{err}</p>
                ))}
              </div>
            </div>
          )}

          {jeSubmitError && (
            <p className="text-xs text-[#DC2626] font-medium" role="alert">
              {jeSubmitError}
            </p>
          )}
        </div>
      </Modal>

      {/* Add COA Modal */}
      <Modal
        open={coaModalOpen}
        onClose={() => setCoaModalOpen(false)}
        title={isVi ? 'Thêm tài khoản vào Hệ thống tài khoản' : 'Add Chart of Account'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCoaModalOpen(false)}>{isVi ? 'Hủy' : 'Cancel'}</Button>
            <Button variant="primary" type="submit" form="coa-form">{isVi ? 'Lưu tài khoản' : 'Save'}</Button>
          </>
        }
      >
        <form id="coa-form" onSubmit={handleSaveCOA} className="space-y-4">
          <InputField
            label={isVi ? 'Số hiệu tài khoản *' : 'Account Code *'}
            value={coaCode}
            onChange={(e) => {
              setCoaCode(e.target.value);
              if (coaError) setCoaError('');
            }}
            placeholder="6421"
            error={coaError}
          />
          <InputField
            label={isVi ? 'Tên tài khoản (Tiếng Việt) *' : 'Account Name *'}
            value={coaName}
            onChange={(e) => {
              setCoaName(e.target.value);
              if (coaError) setCoaError('');
            }}
            placeholder="Chi phí phần mềm SaaS"
          />
          <InputField label={isVi ? 'Tên tiếng Anh' : 'English Name'} value={coaNameEn} onChange={(e) => setCoaNameEn(e.target.value)} placeholder="SaaS Subscriptions" />
          <SelectField
            label={isVi ? 'Phân loại' : 'Category'}
            value={coaCat}
            onChange={(e) => setCoaCat(e.target.value as ChartOfAccount['category'])}
            options={[
              { value: 'asset', label: isVi ? 'Tài sản (Asset)' : 'Asset' },
              { value: 'liability', label: isVi ? 'Nợ phải trả (Liability)' : 'Liability' },
              { value: 'equity', label: isVi ? 'Vốn chủ sở hữu (Equity)' : 'Equity' },
              { value: 'revenue', label: isVi ? 'Doanh thu (Revenue)' : 'Revenue' },
              { value: 'expense', label: isVi ? 'Chi phí (Expense)' : 'Expense' },
            ]}
          />
        </form>
      </Modal>

      {/* Close Period Confirmation */}
      <ConfirmDialog
        open={Boolean(periodToClose)}
        onClose={() => setPeriodToClose(null)}
        onConfirm={() => {
          if (periodToClose) onClosePeriod(periodToClose);
        }}
        title={isVi ? 'Xác nhận khóa sổ kỳ kế toán' : 'Confirm Accounting Period Closing'}
        description={
          isVi
            ? 'Sau khi khóa sổ, mọi bút toán phát sinh trong kỳ này sẽ bị chặn ghi sổ trực tiếp để đảm bảo tính toàn vẹn báo cáo tài chính.'
            : 'Once closed, new journal entries cannot be posted into this accounting period.'
        }
        confirmLabel={isVi ? 'Khóa sổ ngay' : 'Close Period'}
        destructive
      />

      {/* Delete Journal Entry Confirmation */}
      <ConfirmDialog
        open={Boolean(entryToDelete)}
        onClose={() => setEntryToDelete(null)}
        onConfirm={() => {
          if (entryToDelete && onDeleteEntry) {
            onDeleteEntry(entryToDelete.id);
          }
          setEntryToDelete(null);
        }}
        title={isVi ? 'Xác nhận xóa bút toán' : 'Confirm Delete Journal Entry'}
        description={
          entryToDelete
            ? isVi
              ? `Bạn có chắc muốn xóa bút toán ${entryToDelete.entryNumber} (“${entryToDelete.description}”) khỏi Sổ kế toán? Hành động này sẽ cập nhật lại Bảng cân đối thử & Sổ cái ngay lập tức và không thể hoàn tác.`
              : `Are you sure you want to delete journal entry ${entryToDelete.entryNumber} (“${entryToDelete.description}”)? Trial Balance and General Ledger will recalculate immediately.`
            : ''
        }
        confirmLabel={isVi ? 'Xóa bút toán' : 'Delete Entry'}
        destructive
      />

      {/* Post Failure Detail Alert */}
      <Modal
        open={Boolean(detailEntry)}
        onClose={() => {
          setDetailEntry(null);
          setPostErrorMsg('');
        }}
        title={isVi ? 'Không thể ghi sổ bút toán nháp' : 'Cannot Post Draft Entry'}
        size="sm"
        footer={
          <Button
            variant="primary"
            onClick={() => {
              setDetailEntry(null);
              setPostErrorMsg('');
            }}
          >
            OK
          </Button>
        }
      >
        <p className="text-sm text-neutral-600 dark:text-neutral-300" role="alert">
          {postErrorMsg ||
            (isVi
              ? 'Kỳ kế toán của bút toán này đã khóa sổ hoặc số liệu Nợ/Có không cân đối.'
              : 'The accounting period is closed or debit/credit lines are unbalanced.')}
        </p>
      </Modal>
    </div>
  );
};
