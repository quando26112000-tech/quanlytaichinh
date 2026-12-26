import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  CalendarClock,
  CheckCircle2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  CurrencyCode,
  FinancialAccount,
  Language,
  SavingsDepositItem,
  WorkspaceData,
} from '../../types/finance';
import {
  formatCurrency,
  getTodayIsoDate,
} from '../../utils/accounting';
import {
  computeDaysToMaturity,
  computeSavingsAccruedInterest,
  computeSavingsEarlyWithdrawInterest,
  computeSavingsMaturityDate,
  computeSavingsMaturityInterest,
  computeSavingsPortfolioSummary,
  computeSavingsProgressPct,
  SAVINGS_TERM_PRESETS,
} from '../../utils/savingsInvestments';
import { numberToInputString, parseNumericInput } from '../../utils/numberInput';
import { BankBadge } from '../ui/BankBadge';
import {
  Button,
  Card,
  ConfirmDialog,
  InputField,
  Modal,
  MoneyInput,
  SegmentedTabs,
  SelectField,
  StatusLabel,
} from '../ui/Primitives';
import { EmptyState } from '../ui/StateViews';

interface SavingsPanelProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  preselectedBankAccountId?: string | null;
  onClearPreselectedBank?: () => void;
  onCreateDeposit: (
    deposit: Omit<SavingsDepositItem, 'id' | 'status'>,
    deductFromBank: boolean
  ) => void;
  onTopUpDeposit: (depositId: string, amount: number, sourceAccountId?: string) => void;
  onSettleDeposit: (
    depositId: string,
    targetAccountId: string | undefined,
    interestAmount: number,
    recordInterestIncome: boolean
  ) => void;
  onDeleteDeposit: (depositId: string, refundToBank: boolean) => void;
}

export const SavingsPanel: React.FC<SavingsPanelProps> = ({
  workspace,
  language,
  numberFormat,
  preselectedBankAccountId,
  onClearPreselectedBank,
  onCreateDeposit,
  onTopUpDeposit,
  onSettleDeposit,
  onDeleteDeposit,
}) => {
  const isVi = language === 'vi';
  const today = getTodayIsoDate();
  const deposits = workspace.savingsDeposits ?? [];

  const [statusFilter, setStatusFilter] = useState<'active' | 'settled'>('active');
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [name, setName] = useState('');
  const [bankAccountId, setBankAccountId] = useState('');
  const [customBankName, setCustomBankName] = useState('');
  const [deductFromBank, setDeductFromBank] = useState(true);
  const [principalInput, setPrincipalInput] = useState('10000000');
  const [termMonths, setTermMonths] = useState<number>(6);
  const [rateInput, setRateInput] = useState('5.5');
  const [earlyRateInput, setEarlyRateInput] = useState('0.1');
  const [startDate, setStartDate] = useState(today);
  const [autoRenew, setAutoRenew] = useState(true);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Top-up modal state
  const [topUpTarget, setTopUpTarget] = useState<SavingsDepositItem | null>(null);
  const [topUpAmountInput, setTopUpAmountInput] = useState('5000000');
  const [topUpSourceId, setTopUpSourceId] = useState('');
  const [topUpError, setTopUpError] = useState('');

  // Settle modal state
  const [settleTarget, setSettleTarget] = useState<SavingsDepositItem | null>(null);
  const [settleDestId, setSettleDestId] = useState('');
  const [settleMode, setSettleMode] = useState<'maturity' | 'accrued' | 'early' | 'custom'>('accrued');
  const [customInterestInput, setCustomInterestInput] = useState('0');
  const [recordInterestIncome, setRecordInterestIncome] = useState(true);

  // Delete confirm state
  const [deleteTarget, setDeleteTarget] = useState<SavingsDepositItem | null>(null);
  const [refundOnDelete, setRefundOnDelete] = useState(true);

  const fundingAccounts = useMemo(
    () =>
      workspace.accounts.filter(
        (a) =>
          a.status === 'active' &&
          (a.type === 'bank' || a.type === 'cash' || a.type === 'ewallet' || a.type === 'savings')
      ),
    [workspace.accounts]
  );

  const accountById = useMemo(() => {
    const map = new Map<string, FinancialAccount>();
    for (const acc of workspace.accounts) map.set(acc.id, acc);
    return map;
  }, [workspace.accounts]);

  const summary = useMemo(
    () => computeSavingsPortfolioSummary(deposits, workspace.currency, today),
    [deposits, workspace.currency, today]
  );

  const filteredDeposits = useMemo(
    () =>
      deposits
        .filter((d) => d.status === statusFilter)
        .sort((a, b) => (a.maturityDate || '9999').localeCompare(b.maturityDate || '9999')),
    [deposits, statusFilter]
  );

  const openCreateModal = (presetBankId?: string) => {
    const fallbackId = presetBankId || fundingAccounts[0]?.id || '';
    const chosenAcc = fallbackId ? accountById.get(fallbackId) : undefined;
    setBankAccountId(fallbackId);
    setCustomBankName(chosenAcc?.institution || chosenAcc?.name || '');
    setDeductFromBank(Boolean(fallbackId));
    setName(chosenAcc ? (isVi ? `Sổ tiết kiệm ${chosenAcc.name}` : `${chosenAcc.name} Savings`) : '');
    setPrincipalInput('10000000');
    setTermMonths(6);
    setRateInput('5.5');
    setEarlyRateInput('0.1');
    setStartDate(today);
    setAutoRenew(true);
    setNotes('');
    setFormError('');
    setCreateOpen(true);
  };

  useEffect(() => {
    if (preselectedBankAccountId) {
      openCreateModal(preselectedBankAccountId);
      onClearPreselectedBank?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedBankAccountId]);

  const selectedBankAcc = bankAccountId ? accountById.get(bankAccountId) : undefined;
  const effectiveCurrency: CurrencyCode = selectedBankAcc?.currency || workspace.currency;
  const previewPrincipal = Math.max(0, parseNumericInput(principalInput) || 0);
  const previewRate = Math.max(0, Number(String(rateInput).replace(',', '.')) || 0);
  const previewMaturityDate = computeSavingsMaturityDate(startDate, termMonths);
  const previewMaturityInterest = computeSavingsMaturityInterest(
    previewPrincipal,
    previewRate,
    termMonths,
    startDate
  );

  const handleSaveCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const principal = parseNumericInput(principalInput);
    const rate = Number(String(rateInput).replace(',', '.'));
    const earlyRate = Number(String(earlyRateInput).replace(',', '.'));

    if (!name.trim()) {
      setFormError(isVi ? 'Vui lòng nhập tên sổ tiết kiệm.' : 'Please enter a savings book name.');
      return;
    }
    if (!Number.isFinite(principal) || principal <= 0) {
      setFormError(isVi ? 'Số tiền gửi phải lớn hơn 0.' : 'Principal must be greater than 0.');
      return;
    }
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      setFormError(isVi ? 'Lãi suất không hợp lệ (0 - 100%/năm).' : 'Invalid interest rate.');
      return;
    }

    const bankLabel =
      selectedBankAcc?.institution ||
      selectedBankAcc?.name ||
      customBankName.trim() ||
      (isVi ? 'Ngân hàng' : 'Bank');

    onCreateDeposit(
      {
        name: name.trim(),
        bankAccountId: bankAccountId || undefined,
        bankName: bankLabel,
        principal: Math.round(principal),
        currency: effectiveCurrency,
        annualInterestRate: Math.round(rate * 100) / 100,
        termMonths,
        startDate,
        maturityDate: previewMaturityDate,
        autoRenew,
        earlyWithdrawRate: Number.isFinite(earlyRate) && earlyRate >= 0 ? earlyRate : 0.1,
        notes: notes.trim() || undefined,
      },
      Boolean(bankAccountId && deductFromBank)
    );
    setCreateOpen(false);
    setStatusFilter('active');
  };

  const openTopUp = (d: SavingsDepositItem) => {
    setTopUpTarget(d);
    setTopUpAmountInput('5000000');
    setTopUpSourceId(d.bankAccountId || fundingAccounts[0]?.id || '');
    setTopUpError('');
  };

  const handleConfirmTopUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topUpTarget) return;
    const amt = parseNumericInput(topUpAmountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setTopUpError(isVi ? 'Số tiền gửi thêm phải lớn hơn 0.' : 'Amount must be positive.');
      return;
    }
    onTopUpDeposit(topUpTarget.id, Math.round(amt), topUpSourceId || undefined);
    setTopUpTarget(null);
  };

  const openSettle = (d: SavingsDepositItem) => {
    const daysLeft = computeDaysToMaturity(d, today);
    const isMatured = daysLeft !== null && daysLeft <= 0;
    const accrued = computeSavingsAccruedInterest(d, today);
    setSettleTarget(d);
    setSettleDestId(d.bankAccountId || fundingAccounts[0]?.id || '');
    setSettleMode(isMatured ? 'maturity' : 'accrued');
    setCustomInterestInput(numberToInputString(accrued));
    setRecordInterestIncome(true);
  };

  const computedSettleInterest = useMemo(() => {
    if (!settleTarget) return 0;
    if (settleMode === 'maturity') {
      return computeSavingsMaturityInterest(
        settleTarget.principal,
        settleTarget.annualInterestRate,
        settleTarget.termMonths,
        settleTarget.startDate
      );
    }
    if (settleMode === 'early') {
      return computeSavingsEarlyWithdrawInterest(settleTarget, today);
    }
    if (settleMode === 'custom') {
      return Math.max(0, Math.round(parseNumericInput(customInterestInput) || 0));
    }
    return computeSavingsAccruedInterest(settleTarget, today);
  }, [settleTarget, settleMode, customInterestInput, today]);

  const handleConfirmSettle = () => {
    if (!settleTarget) return;
    onSettleDeposit(
      settleTarget.id,
      settleDestId || undefined,
      computedSettleInterest,
      recordInterestIncome
    );
    setSettleTarget(null);
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <Card padding="sm">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Tổng gốc đang gửi' : 'Total Principal'}
          </p>
          <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1 truncate">
            {formatCurrency(summary.totalPrincipal, workspace.currency, numberFormat)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Lãi tạm tính đến nay' : 'Accrued Interest'}
          </p>
          <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1 truncate">
            +{formatCurrency(summary.totalAccruedInterest, workspace.currency, numberFormat)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Lãi dự kiến đến hạn' : 'Maturity Interest'}
          </p>
          <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-sky-600 dark:text-sky-400 mt-1 truncate">
            +{formatCurrency(summary.totalMaturityInterest, workspace.currency, numberFormat)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Lãi suất TB / năm' : 'Weighted Avg Rate'}
          </p>
          <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1 truncate">
            {summary.weightedAvgRate.toFixed(2)}%{isVi ? ' / năm' : ' / yr'}
          </p>
        </Card>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedTabs
          activeId={statusFilter}
          onChange={(id) => setStatusFilter(id as 'active' | 'settled')}
          tabs={[
            { id: 'active', label: isVi ? 'Đang gửi' : 'Active', count: summary.activeCount },
            { id: 'settled', label: isVi ? 'Đã tất toán' : 'Settled', count: summary.settledCount },
          ]}
        />
        <Button
          variant="primary"
          size="sm"
          icon={<Plus className="w-4 h-4" />}
          onClick={() => openCreateModal()}
        >
          {isVi ? 'Mở sổ tiết kiệm' : 'New Savings Book'}
        </Button>
      </div>

      {/* List */}
      {filteredDeposits.length === 0 ? (
        <EmptyState
          variant="empty"
          title={
            statusFilter === 'active'
              ? isVi
                ? 'Chưa có sổ tiết kiệm đang gửi'
                : 'No active savings deposits'
              : isVi
              ? 'Chưa có sổ đã tất toán'
              : 'No settled deposits'
          }
          description={
            statusFilter === 'active'
              ? isVi
                ? 'Mở sổ tiết kiệm gắn trực tiếp với ví ngân hàng để theo dõi gốc, lãi suất, ngày đáo hạn và tất toán tự động.'
                : 'Open a bank-linked savings deposit to track principal, interest rate, maturity date, and settlements.'
              : isVi
              ? 'Các sổ tiết kiệm sau khi tất toán sẽ được lưu tại đây để tra cứu lịch sử lãi.'
              : 'Settled savings books appear here for interest history.'
          }
          actionLabel={statusFilter === 'active' ? (isVi ? 'Mở sổ tiết kiệm đầu tiên' : 'Open Savings Book') : undefined}
          onAction={statusFilter === 'active' ? () => openCreateModal() : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDeposits.map((dep) => {
            const linkedAcc = dep.bankAccountId ? accountById.get(dep.bankAccountId) : undefined;
            const accrued = computeSavingsAccruedInterest(dep, today);
            const expected = computeSavingsMaturityInterest(
              dep.principal,
              dep.annualInterestRate,
              dep.termMonths,
              dep.startDate
            );
            const daysLeft = computeDaysToMaturity(dep, today);
            const progressPct = computeSavingsProgressPct(dep, today);
            const isMatured = daysLeft !== null && daysLeft <= 0;

            return (
              <Card key={dep.id} className="flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <BankBadge
                      name={dep.bankName}
                      institution={dep.bankName}
                      type="savings"
                      size="md"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                        {dep.name}
                      </h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                        {dep.bankName}
                        {linkedAcc ? ` · ${isVi ? 'Ví' : 'Wallet'}: ${linkedAcc.name}` : ''}
                      </p>
                    </div>
                  </div>
                  <StatusLabel
                    tone={
                      dep.status === 'settled'
                        ? 'neutral'
                        : isMatured
                        ? 'warning'
                        : 'info'
                    }
                    label={
                      dep.status === 'settled'
                        ? isVi
                          ? 'Đã tất toán'
                          : 'Settled'
                        : dep.termMonths === 0
                        ? isVi
                          ? 'Không kỳ hạn'
                          : 'Flexible'
                        : `${dep.termMonths} ${isVi ? 'tháng' : 'mo'}`
                    }
                  />
                </div>

                {/* Principal & Rates */}
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--app-border-subtle)] dark:border-neutral-800/80">
                  <div>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {isVi ? 'Số tiền gốc' : 'Principal'}
                    </p>
                    <p className="text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
                      {formatCurrency(dep.principal, dep.currency, numberFormat)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {isVi ? 'Lãi suất' : 'Interest Rate'}
                    </p>
                    <p className="text-base font-semibold font-mono tabular-nums text-sky-600 dark:text-sky-400 mt-0.5">
                      {dep.annualInterestRate.toFixed(2)}%/năm
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {dep.status === 'settled'
                        ? isVi
                          ? 'Lãi đã nhận'
                          : 'Interest Earned'
                        : isVi
                        ? 'Lãi tạm tính'
                        : 'Accrued'}
                    </p>
                    <p className="text-xs sm:text-sm font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                      +{formatCurrency(accrued, dep.currency, numberFormat)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {isVi ? 'Lãi dự kiến cuối kỳ' : 'Expected Maturity'}
                    </p>
                    <p className="text-xs sm:text-sm font-semibold font-mono tabular-nums text-neutral-800 dark:text-neutral-200 mt-0.5">
                      {dep.termMonths > 0
                        ? `+${formatCurrency(expected, dep.currency, numberFormat)}`
                        : '—'}
                    </p>
                  </div>
                </div>

                {/* Progress & Dates */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5" />
                      {dep.startDate}
                      {dep.maturityDate ? ` → ${dep.maturityDate}` : ''}
                    </span>
                    <span className="font-medium text-neutral-700 dark:text-neutral-300">
                      {dep.status === 'settled'
                        ? dep.settledAt || ''
                        : dep.termMonths === 0
                        ? isVi
                          ? 'Rút linh hoạt'
                          : 'Withdraw anytime'
                        : isMatured
                        ? isVi
                          ? 'Đã đến hạn'
                          : 'Matured'
                        : isVi
                        ? `Còn ${daysLeft} ngày`
                        : `${daysLeft}d left`}
                    </span>
                  </div>
                  {dep.termMonths > 0 && dep.status === 'active' && (
                    <div className="w-full h-1.5 rounded-full bg-[var(--app-surface-muted)] dark:bg-neutral-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isMatured ? 'bg-amber-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  )}
                  {dep.autoRenew && dep.status === 'active' && (
                    <p className="inline-flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                      <RefreshCw className="w-3 h-3" />
                      {isVi ? 'Tự động tái tục khi đáo hạn' : 'Auto-renew on maturity'}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-2 border-t border-[var(--app-border-subtle)] dark:border-neutral-800/80">
                  {dep.status === 'active' && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        icon={<Plus className="w-3.5 h-3.5" />}
                        onClick={() => openTopUp(dep)}
                      >
                        {isVi ? 'Gửi thêm' : 'Top up'}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        className="flex-1"
                        icon={<ArrowDownToLine className="w-3.5 h-3.5" />}
                        onClick={() => openSettle(dep)}
                      >
                        {isVi ? 'Tất toán' : 'Settle'}
                      </Button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteTarget(dep);
                      setRefundOnDelete(dep.status === 'active' && Boolean(dep.bankAccountId));
                    }}
                    aria-label={`${isVi ? 'Xóa' : 'Delete'} ${dep.name}`}
                    className="min-h-[36px] min-w-[36px] ml-auto flex items-center justify-center rounded-xl border border-[var(--app-border)] dark:border-neutral-800 text-neutral-500 hover:text-red-600 hover:border-red-300 dark:hover:text-red-400 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Savings Deposit Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={isVi ? 'Mở sổ tiết kiệm mới' : 'Open Savings Deposit'}
        subtitle={
          isVi
            ? 'Gắn trực tiếp với ví ngân hàng để theo dõi gốc & lãi chuẩn xác'
            : 'Link directly to a bank wallet to track principal and interest accurately'
        }
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button variant="primary" type="submit" form="savings-create-form">
              {isVi ? 'Xác nhận mở sổ' : 'Open Deposit'}
            </Button>
          </>
        }
      >
        <form id="savings-create-form" onSubmit={handleSaveCreate} className="space-y-4">
          <InputField
            label={isVi ? 'Tên sổ tiết kiệm *' : 'Deposit Name *'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isVi ? 'VD: Sổ tiết kiệm 12 tháng MB, Quỹ khẩn cấp...' : 'e.g. 12M Fixed Deposit...'}
            error={formError}
          />

          <SelectField
            label={isVi ? 'Ngân hàng / Ví nguồn' : 'Source Bank Wallet'}
            value={bankAccountId}
            onChange={(e) => {
              const id = e.target.value;
              setBankAccountId(id);
              const acc = accountById.get(id);
              if (acc) {
                setCustomBankName(acc.institution || acc.name);
                setDeductFromBank(true);
              } else {
                setDeductFromBank(false);
              }
            }}
            options={[
              { value: '', label: isVi ? 'Không gắn ví nguồn (ghi nhận độc lập)' : 'Standalone (no source wallet)' },
              ...fundingAccounts.map((a) => ({
                value: a.id,
                label: `${a.name} (${formatCurrency(a.currentBalance, a.currency, numberFormat)})`,
              })),
            ]}
          />

          {!bankAccountId && (
            <InputField
              label={isVi ? 'Tên ngân hàng gửi' : 'Bank Name'}
              value={customBankName}
              onChange={(e) => setCustomBankName(e.target.value)}
              placeholder="Vietcombank, MB Bank, Techcombank..."
            />
          )}

          {bankAccountId && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--app-border)] dark:border-neutral-800 bg-[var(--app-surface-muted)]/45 dark:bg-white/[0.03] cursor-pointer">
              <input
                type="checkbox"
                checked={deductFromBank}
                onChange={(e) => setDeductFromBank(e.target.checked)}
                className="mt-0.5 rounded border-neutral-300 accent-[var(--app-accent)]"
              />
              <span className="text-xs text-neutral-700 dark:text-neutral-300">
                <span className="font-semibold block">
                  {isVi ? 'Trừ tiền trực tiếp từ số dư ví ngân hàng này' : 'Deduct principal from source wallet balance'}
                </span>
                <span className="text-neutral-500 dark:text-neutral-400">
                  {isVi
                    ? 'Tổng tài sản giữ nguyên, chỉ chuyển từ Ngân hàng sang Ví tiết kiệm.'
                    : 'Total assets stay unchanged — money moves from Bank to Savings.'}
                </span>
              </span>
            </label>
          )}

          <MoneyInput
            label={isVi ? 'Số tiền gửi gốc *' : 'Principal Amount *'}
            value={principalInput}
            onValueChange={setPrincipalInput}
            suffix={effectiveCurrency}
            allowDecimal={effectiveCurrency !== 'VND' && effectiveCurrency !== 'JPY'}
          />

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              {isVi ? 'Kỳ hạn gửi' : 'Term'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SAVINGS_TERM_PRESETS.map((preset) => {
                const active = termMonths === preset.months;
                return (
                  <button
                    key={preset.months}
                    type="button"
                    onClick={() => setTermMonths(preset.months)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] border-[var(--app-accent)]'
                        : 'border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#121212] text-neutral-700 dark:text-neutral-300 hover:border-neutral-400'
                    }`}
                  >
                    {isVi ? preset.labelVi : preset.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <InputField
              label={isVi ? 'Lãi suất (%/năm)' : 'Rate (%/yr)'}
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={rateInput}
              onChange={(e) => setRateInput(e.target.value)}
            />
            <InputField
              label={isVi ? 'Rút trước hạn (%)' : 'Early rate (%)'}
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={earlyRateInput}
              onChange={(e) => setEarlyRateInput(e.target.value)}
            />
            <InputField
              label={isVi ? 'Ngày gửi' : 'Start Date'}
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="col-span-2 sm:col-span-1"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRenew}
              onChange={(e) => setAutoRenew(e.target.checked)}
              className="rounded border-neutral-300 accent-[var(--app-accent)]"
            />
            {isVi ? 'Tự động tái tục khi đáo hạn' : 'Auto-renew on maturity'}
          </label>

          {/* Live Interest Preview */}
          <div className="p-3.5 rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/25 flex items-center justify-between gap-3">
            <div className="text-xs space-y-0.5">
              <p className="font-semibold text-sky-900 dark:text-sky-200">
                {termMonths > 0
                  ? `${isVi ? 'Đáo hạn dự kiến' : 'Maturity'}: ${previewMaturityDate || '—'}`
                  : isVi
                  ? 'Tiết kiệm không kỳ hạn'
                  : 'Flexible savings'}
              </p>
              <p className="text-sky-700/90 dark:text-sky-300/80">
                {isVi ? 'Tính theo chuẩn 365 ngày ngân hàng VN' : '365-day bank convention'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-sky-700 dark:text-sky-300">
                {isVi ? 'Lãi dự kiến' : 'Expected Interest'}
              </p>
              <p className="text-sm sm:text-base font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                +{formatCurrency(previewMaturityInterest, effectiveCurrency, numberFormat)}
              </p>
            </div>
          </div>

          <InputField
            label={isVi ? 'Ghi chú (tùy chọn)' : 'Notes (optional)'}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isVi ? 'Mã sổ, mục đích tích lũy...' : 'Book ID, goal...'}
          />
        </form>
      </Modal>

      {/* Top-up Modal */}
      <Modal
        open={Boolean(topUpTarget)}
        onClose={() => setTopUpTarget(null)}
        title={isVi ? 'Gửi thêm tiền vào sổ' : 'Top Up Savings'}
        subtitle={topUpTarget?.name}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setTopUpTarget(null)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button variant="primary" type="submit" form="savings-topup-form">
              {isVi ? 'Gửi thêm' : 'Confirm Top Up'}
            </Button>
          </>
        }
      >
        <form id="savings-topup-form" onSubmit={handleConfirmTopUp} className="space-y-4">
          <MoneyInput
            label={isVi ? 'Số tiền gửi thêm' : 'Amount'}
            value={topUpAmountInput}
            onValueChange={setTopUpAmountInput}
            suffix={topUpTarget?.currency || workspace.currency}
            error={topUpError}
          />
          <SelectField
            label={isVi ? 'Rút từ ví nguồn' : 'Source Wallet'}
            value={topUpSourceId}
            onChange={(e) => setTopUpSourceId(e.target.value)}
            options={[
              { value: '', label: isVi ? 'Không trừ ví nguồn' : 'Do not deduct wallet' },
              ...fundingAccounts.map((a) => ({
                value: a.id,
                label: `${a.name} (${formatCurrency(a.currentBalance, a.currency, numberFormat)})`,
              })),
            ]}
          />
        </form>
      </Modal>

      {/* Settle Modal */}
      <Modal
        open={Boolean(settleTarget)}
        onClose={() => setSettleTarget(null)}
        title={isVi ? 'Tất toán sổ tiết kiệm' : 'Settle Savings Deposit'}
        subtitle={settleTarget?.name}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setSettleTarget(null)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button
              variant="primary"
              icon={<CheckCircle2 className="w-4 h-4" />}
              onClick={handleConfirmSettle}
            >
              {isVi ? 'Xác nhận tất toán' : 'Confirm Settlement'}
            </Button>
          </>
        }
      >
        {settleTarget && (
          <div className="space-y-4">
            <SelectField
              label={isVi ? 'Nhận gốc + lãi về ví' : 'Receive Into Wallet'}
              value={settleDestId}
              onChange={(e) => setSettleDestId(e.target.value)}
              options={[
                { value: '', label: isVi ? 'Không cộng vào ví' : 'Do not credit wallet' },
                ...fundingAccounts.map((a) => ({
                  value: a.id,
                  label: `${a.name} (${formatCurrency(a.currentBalance, a.currency, numberFormat)})`,
                })),
              ]}
            />

            <SelectField
              label={isVi ? 'Cách tính lãi tất toán' : 'Interest Calculation'}
              value={settleMode}
              onChange={(e) =>
                setSettleMode(e.target.value as 'maturity' | 'accrued' | 'early' | 'custom')
              }
              options={[
                { value: 'maturity', label: isVi ? 'Đúng hạn (đủ lãi cả kỳ)' : 'Full maturity interest' },
                { value: 'accrued', label: isVi ? 'Lãi tạm tính theo số ngày đã gửi' : 'Accrued to date' },
                {
                  value: 'early',
                  label: isVi
                    ? `Rút trước hạn (${settleTarget.earlyWithdrawRate ?? 0.1}%/năm)`
                    : `Early withdrawal (${settleTarget.earlyWithdrawRate ?? 0.1}%/yr)`,
                },
                { value: 'custom', label: isVi ? 'Nhập số tiền lãi thực nhận' : 'Custom interest amount' },
              ]}
            />

            {settleMode === 'custom' && (
              <MoneyInput
                label={isVi ? 'Tiền lãi thực nhận' : 'Actual Interest'}
                value={customInterestInput}
                onValueChange={setCustomInterestInput}
                suffix={settleTarget.currency}
              />
            )}

            <div className="p-3.5 rounded-xl border border-[var(--app-border)] dark:border-neutral-800 bg-[var(--app-surface-muted)]/45 dark:bg-white/[0.03] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-500">{isVi ? 'Gốc' : 'Principal'}</span>
                <span className="font-mono tabular-nums font-medium text-neutral-950 dark:text-white">
                  {formatCurrency(settleTarget.principal, settleTarget.currency, numberFormat)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">{isVi ? 'Tiền lãi' : 'Interest'}</span>
                <span className="font-mono tabular-nums font-medium text-emerald-600 dark:text-emerald-400">
                  +{formatCurrency(computedSettleInterest, settleTarget.currency, numberFormat)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[var(--app-border)] dark:border-neutral-800 text-sm font-semibold">
                <span>{isVi ? 'Tổng nhận về' : 'Total Payout'}</span>
                <span className="font-mono tabular-nums text-neutral-950 dark:text-white">
                  {formatCurrency(
                    settleTarget.principal + computedSettleInterest,
                    settleTarget.currency,
                    numberFormat
                  )}
                </span>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={recordInterestIncome}
                onChange={(e) => setRecordInterestIncome(e.target.checked)}
                className="rounded border-neutral-300 accent-[var(--app-accent)]"
              />
              {isVi
                ? 'Tự động ghi khoản "Lãi tiết kiệm" vào sổ Thu & Chi'
                : 'Log interest as "Savings Interest" income transaction'}
            </label>
          </div>
        )}
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteDeposit(deleteTarget.id, refundOnDelete);
          }
          setDeleteTarget(null);
        }}
        title={isVi ? 'Xóa sổ tiết kiệm?' : 'Delete Savings Book?'}
        description={
          deleteTarget
            ? deleteTarget.status === 'active' && deleteTarget.bankAccountId
              ? isVi
                ? `Xóa "${deleteTarget.name}" (${formatCurrency(deleteTarget.principal, deleteTarget.currency, numberFormat)})? Tiền gốc sẽ được hoàn về ví ngân hàng liên kết.`
                : `Delete "${deleteTarget.name}"? Principal will be refunded to the linked bank wallet.`
              : isVi
              ? `Bạn chắc chắn muốn xóa "${deleteTarget.name}"?`
              : `Are you sure you want to delete "${deleteTarget.name}"?`
            : ''
        }
        confirmLabel={isVi ? 'Xóa sổ' : 'Delete'}
        cancelLabel={isVi ? 'Hủy' : 'Cancel'}
        destructive
      />
    </div>
  );
};
