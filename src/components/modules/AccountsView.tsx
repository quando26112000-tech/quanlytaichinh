import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Edit3,
  Landmark,
  PiggyBank,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  AccountType,
  AssetItem,
  CurrencyCode,
  FinancialAccount,
  InvestmentHolding,
  Language,
  LoanItem,
  SavingsDepositItem,
  WorkspaceData,
} from '../../types/finance';
import { computeEffectiveLoans, computeWorkspaceSummary, convertCurrency, formatCurrency, getCurrentYearMonth, getTodayIsoDate, SUPPORTED_CURRENCIES } from '../../utils/accounting';
import { computeBankLinkedSavingsTotal } from '../../utils/savingsInvestments';
import { computeAccountLedgerDiscrepancies } from '../../utils/ledgerSync';
import type { AccountDiscrepancy } from '../../utils/ledgerSync';
import { numberToInputString, parseNumericInput } from '../../utils/numberInput';
import { filterBankPresets, POPULAR_BANK_PRESETS, resolveBankBrand } from '../../utils/bankLogos';
import { BankBadge } from '../ui/BankBadge';
import { DiscrepancyBanner } from '../ui/DiscrepancyBanner';
import { Button, Card, ConfirmDialog, DropdownSelect, InputField, Modal, MoneyInput, SegmentedTabs, SelectField, StatusLabel } from '../ui/Primitives';
import { EmptyState } from '../ui/StateViews';
import { AssetsLiabilitiesView } from './AssetsLiabilitiesView';
import { SavingsPanel } from './SavingsPanel';
import { InvestmentsPanel } from './InvestmentsPanel';

interface AccountsViewProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  onCreateAccount: (account: Omit<FinancialAccount, 'id'>) => void;
  onUpdateAccount: (account: FinancialAccount) => void;
  onReconcileAccount: (accountId: string, statementBalance: number) => void;
  onDeleteAccount?: (accountId: string) => void;
  onAddAsset?: (asset: Omit<AssetItem, 'id'>) => void;
  onUpdateAsset?: (asset: AssetItem) => void;
  onDisposeAsset?: (assetId: string) => void;
  onAddLoan?: (loan: Omit<LoanItem, 'id'>) => void;
  onMakeLoanPayment?: (loanId: string) => void;
  onDeleteLoan?: (loanId: string) => void;
  onCreateSavingsDeposit?: (
    deposit: Omit<SavingsDepositItem, 'id' | 'status'>,
    deductFromBank: boolean
  ) => void;
  onTopUpSavingsDeposit?: (depositId: string, amount: number, sourceAccountId?: string) => void;
  onSettleSavingsDeposit?: (
    depositId: string,
    targetAccountId: string | undefined,
    interestAmount: number,
    recordInterestIncome: boolean
  ) => void;
  onDeleteSavingsDeposit?: (depositId: string, refundToBank: boolean) => void;
  onAddInvestmentHolding?: (holding: Omit<InvestmentHolding, 'id'>) => void;
  onUpdateInvestmentHolding?: (holding: InvestmentHolding) => void;
  onDeleteInvestmentHolding?: (holdingId: string) => void;
  onSyncInvestmentWalletBalance?: (accountId: string, newBalance: number) => void;
  onInvestmentCashTransfer?: (
    direction: 'deposit' | 'withdraw',
    bankAccountId: string,
    investmentAccountId: string,
    amount: number,
    note: string
  ) => void;
  onRecordDiscrepancyTx?: (item: AccountDiscrepancy) => void;
  onReconcileOpeningBalance?: (accountId: string, newOpeningBalance: number) => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  workspace,
  language,
  numberFormat,
  onCreateAccount,
  onUpdateAccount,
  onReconcileAccount,
  onDeleteAccount,
  onAddAsset,
  onUpdateAsset,
  onDisposeAsset,
  onAddLoan,
  onMakeLoanPayment,
  onDeleteLoan,
  onCreateSavingsDeposit,
  onTopUpSavingsDeposit,
  onSettleSavingsDeposit,
  onDeleteSavingsDeposit,
  onAddInvestmentHolding,
  onUpdateInvestmentHolding,
  onDeleteInvestmentHolding,
  onSyncInvestmentWalletBalance,
  onInvestmentCashTransfer,
  onRecordDiscrepancyTx,
  onReconcileOpeningBalance,
}) => {
  const isVi = language === 'vi';
  const discrepancies = useMemo(() => computeAccountLedgerDiscrepancies(workspace), [workspace]);
  const discrepancyById = useMemo(() => {
    const m = new Map<string, AccountDiscrepancy>();
    for (const d of discrepancies) m.set(d.accountId, d);
    return m;
  }, [discrepancies]);
  const [sectionTab, setSectionTab] = useState<'accounts' | 'savings' | 'investments' | 'loans' | 'assets'>('accounts');
  const [preselectedSavingsBankId, setPreselectedSavingsBankId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<FinancialAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FinancialAccount | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinancialAccount | null>(null);
  const [reconcileInput, setReconcileInput] = useState('');

  // Form state
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [institution, setInstitution] = useState('');
  const [masked, setMasked] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(workspace.currency);
  const [openingBalance, setOpeningBalance] = useState('0');
  const [openedAt, setOpenedAt] = useState(() => getTodayIsoDate());
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [showAllPresets, setShowAllPresets] = useState(false);

  const filteredBankPresets = useMemo(() => {
    if (showAllPresets) return POPULAR_BANK_PRESETS;
    return filterBankPresets(name);
  }, [name, showAllPresets]);

  const hasNameQuery = name.trim().length > 0;
  const visibleBankPresets = useMemo(() => {
    if (hasNameQuery && !showAllPresets) return filteredBankPresets;
    return showAllPresets ? POPULAR_BANK_PRESETS : POPULAR_BANK_PRESETS.slice(0, 14);
  }, [filteredBankPresets, hasNameQuery, showAllPresets]);

  const typeLabels: Record<AccountType, string> = {
    cash: isVi ? 'Tiền mặt' : 'Cash',
    bank: isVi ? 'Ngân hàng' : 'Bank Account',
    savings: isVi ? 'Ví tiết kiệm' : 'Savings Wallet',
    ewallet: isVi ? 'Ví điện tử' : 'Digital Wallet',
    credit_card: isVi ? 'Thẻ tín dụng' : 'Credit Card',
    investment: isVi ? 'Đầu tư' : 'Investment',
    loan: isVi ? 'Khoản vay' : 'Loan Account',
    other: isVi ? 'Khác' : 'Other',
  };

  const typeIcon = (t: AccountType) => {
    switch (t) {
      case 'cash':
        return <Wallet className="w-4 h-4" />;
      case 'bank':
        return <Landmark className="w-4 h-4" />;
      case 'credit_card':
        return <CreditCard className="w-4 h-4" />;
      case 'investment':
        return <TrendingUp className="w-4 h-4" />;
      default:
        return <Building2 className="w-4 h-4" />;
    }
  };

  const filtered = useMemo(() => {
    return workspace.accounts.filter((a) => {
      if (!showArchived && a.status === 'archived') return false;
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (
        search.trim() &&
        !a.name.toLowerCase().includes(search.toLowerCase()) &&
        !a.institution.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [workspace.accounts, showArchived, typeFilter, search]);

  const summary = useMemo(
    () => computeWorkspaceSummary(workspace, getCurrentYearMonth()),
    [workspace]
  );

  const openCreate = (presetType: AccountType = 'bank') => {
    setEditingAccount(null);
    setName('');
    setType(presetType);
    setInstitution('');
    setMasked('•••• 0000');
    setCurrency(workspace.currency);
    setOpeningBalance('0');
    setOpenedAt(getTodayIsoDate());
    setDescription('');
    setFormError('');
    setShowAllPresets(false);
    setIsModalOpen(true);
  };

  const openEdit = (acc: FinancialAccount) => {
    setEditingAccount(acc);
    setName(acc.name);
    setType(acc.type);
    setInstitution(acc.institution);
    setMasked(acc.accountNumberMasked);
    setCurrency(acc.currency);
    setOpeningBalance(String(acc.openingBalance));
    setOpenedAt(acc.openedAt || '');
    setDescription(acc.description || '');
    setFormError('');
    setShowAllPresets(false);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError(isVi ? 'Vui lòng nhập tên tài khoản.' : 'Account name is required.');
      return;
    }
    const bal = parseNumericInput(openingBalance);
    if (Number.isNaN(bal)) {
      setFormError(isVi ? 'Số dư không hợp lệ.' : 'Invalid balance amount.');
      return;
    }

    if (editingAccount) {
      onUpdateAccount({
        ...editingAccount,
        name: name.trim(),
        type,
        currency,
        institution: institution.trim() || 'Ngân hàng',
        accountNumberMasked: masked.trim() || '••••',
        openedAt: openedAt.trim() || undefined,
        description: description.trim(),
      });
    } else {
      onCreateAccount({
        name: name.trim(),
        type,
        institution: institution.trim() || (type === 'cash' ? 'Tiền mặt' : 'Ngân hàng'),
        accountNumberMasked: masked.trim() || '•••• 1001',
        currency,
        openingBalance: bal,
        currentBalance: bal,
        availableBalance: bal,
        ledgerAccountCode:
          type === 'cash'
            ? '111'
            : type === 'savings'
            ? '128'
            : type === 'credit_card'
            ? '331'
            : type === 'investment'
            ? '121'
            : '112',
        status: 'active',
        openedAt: openedAt.trim() || getTodayIsoDate(),
        lastReconciledAt: getTodayIsoDate(),
        description: description.trim(),
      });
    }
    setIsModalOpen(false);
  };

  const accountTransactions = useMemo(() => {
    if (!selectedAccount) return [];
    return workspace.transactions.filter(
      (t) => t.sourceAccountId === selectedAccount.id || t.destinationAccountId === selectedAccount.id
    );
  }, [selectedAccount, workspace.transactions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-[26px] font-extrabold text-neutral-950 dark:text-white tracking-tight">
            {isVi ? 'Tài khoản & Tài sản' : 'Accounts & Assets'}
          </h1>
          <p className="text-xs sm:text-[13px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            {isVi
              ? 'Quản lý ví, ngân hàng, đầu tư và khoản vay'
              : 'Manage wallets, banks, investments, and loans'}
          </p>
        </div>
        {sectionTab === 'accounts' && (
          <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => openCreate('bank')}>
            {isVi ? 'Thêm tài khoản' : 'Add Account'}
          </Button>
        )}
      </div>

      <SegmentedTabs
        activeId={sectionTab}
        onChange={(id) =>
          setSectionTab(id as 'accounts' | 'savings' | 'investments' | 'loans' | 'assets')
        }
        tabs={[
          { id: 'accounts', label: isVi ? 'Ví & Tài khoản' : 'Accounts', count: workspace.accounts.length },
          ...(onCreateSavingsDeposit
            ? [
                {
                  id: 'savings',
                  label: isVi ? 'Gửi tiết kiệm' : 'Savings',
                  count: (workspace.savingsDeposits ?? []).filter((d) => d.status === 'active').length,
                },
              ]
            : []),
          ...(onAddInvestmentHolding
            ? [
                {
                  id: 'investments',
                  label: isVi ? 'Đầu tư' : 'Investments',
                  count: workspace.accounts.filter((a) => a.status === 'active' && a.type === 'investment').length,
                },
              ]
            : []),
          ...(onAddLoan
            ? [
                {
                  id: 'loans',
                  label: isVi ? 'Vay & Cho vay' : 'Borrow & Lend',
                  count: computeEffectiveLoans(workspace).length,
                },
              ]
            : []),
          ...(onAddAsset
            ? [{ id: 'assets', label: isVi ? 'Tài sản cố định' : 'Fixed Assets', count: workspace.assets.length }]
            : []),
        ]}
      />

      {sectionTab === 'savings' &&
      onCreateSavingsDeposit &&
      onTopUpSavingsDeposit &&
      onSettleSavingsDeposit &&
      onDeleteSavingsDeposit ? (
        <SavingsPanel
          workspace={workspace}
          language={language}
          numberFormat={numberFormat}
          preselectedBankAccountId={preselectedSavingsBankId}
          onClearPreselectedBank={() => setPreselectedSavingsBankId(null)}
          onCreateDeposit={onCreateSavingsDeposit}
          onTopUpDeposit={onTopUpSavingsDeposit}
          onSettleDeposit={onSettleSavingsDeposit}
          onDeleteDeposit={onDeleteSavingsDeposit}
        />
      ) : sectionTab === 'investments' &&
        onAddInvestmentHolding &&
        onUpdateInvestmentHolding &&
        onDeleteInvestmentHolding &&
        onSyncInvestmentWalletBalance &&
        onInvestmentCashTransfer ? (
        <InvestmentsPanel
          workspace={workspace}
          language={language}
          numberFormat={numberFormat}
          onCreateInvestmentWallet={() => openCreate('investment')}
          onAddHolding={onAddInvestmentHolding}
          onUpdateHolding={onUpdateInvestmentHolding}
          onDeleteHolding={onDeleteInvestmentHolding}
          onSyncWalletBalance={onSyncInvestmentWalletBalance}
          onTransferCash={onInvestmentCashTransfer}
        />
      ) : (sectionTab === 'assets' || sectionTab === 'loans') && onAddAsset && onDisposeAsset && onAddLoan && onMakeLoanPayment ? (
        <AssetsLiabilitiesView
          key={sectionTab}
          workspace={workspace}
          language={language}
          numberFormat={numberFormat}
          initialTab={sectionTab === 'loans' ? 'liabilities' : 'assets'}
          embedded
          onAddAsset={onAddAsset}
          onUpdateAsset={onUpdateAsset}
          onDisposeAsset={onDisposeAsset}
          onAddLoan={onAddLoan}
          onMakeLoanPayment={onMakeLoanPayment}
          onDeleteLoan={onDeleteLoan}
        />
      ) : (
        <>
          <DiscrepancyBanner
            discrepancies={discrepancies}
            language={language}
            numberFormat={numberFormat}
            onRecordAdjustment={onRecordDiscrepancyTx}
            onReconcileOpening={
              onReconcileOpeningBalance
                ? (item) => onReconcileOpeningBalance(item.accountId, item.actualBalance - item.ledgerDelta)
                : undefined
            }
          />
          {/* 4 KPI Summary Cards — matches screenshot 07 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card padding="md" className="space-y-1">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Tiền & Ngân hàng' : 'Cash & Banks'}
              </p>
              <p className="text-base sm:text-xl font-extrabold font-mono tabular-nums text-neutral-950 dark:text-white break-words leading-tight">
                {formatCurrency(summary.cashBalance, workspace.currency, numberFormat)}
              </p>
            </Card>
            <Card padding="md" className="space-y-1">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Đầu tư' : 'Investments'}
              </p>
              <p className="text-base sm:text-xl font-extrabold font-mono tabular-nums text-neutral-950 dark:text-white break-words leading-tight">
                {formatCurrency(summary.investmentBalance, workspace.currency, numberFormat)}
              </p>
            </Card>
            <button
              type="button"
              onClick={() => onAddLoan && setSectionTab('loans')}
              className="text-left cursor-pointer"
            >
              <Card padding="md" className="h-full space-y-1 hover:border-[var(--app-accent)] transition-colors">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  {isVi ? 'Cho vay (Phải thu)' : 'Lending (Receivable)'}
                </p>
                <p className="text-base sm:text-xl font-extrabold font-mono tabular-nums text-[#047857] dark:text-emerald-400 break-words leading-tight">
                  {formatCurrency(summary.loanReceivables, workspace.currency, numberFormat)}
                </p>
              </Card>
            </button>
            <button
              type="button"
              onClick={() => onAddLoan && setSectionTab('loans')}
              className="text-left cursor-pointer"
            >
              <Card padding="md" className="h-full space-y-1 hover:border-[#EF4444]/60 transition-colors">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  {isVi ? 'Đi vay & Thẻ tín dụng' : 'Borrowed & Credit Debt'}
                </p>
                <p className="text-base sm:text-xl font-extrabold font-mono tabular-nums text-[#DC2626] dark:text-rose-400 break-words leading-tight">
                  {formatCurrency(summary.totalLiabilities, workspace.currency, numberFormat)}
                </p>
              </Card>
            </button>
          </div>

          {/* Filters */}
          <Card padding="sm" className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isVi ? 'Tìm theo tên tài khoản hoặc ngân hàng...' : 'Search accounts or institutions...'}
                aria-label={isVi ? 'Tìm kiếm tài khoản' : 'Search accounts'}
                className="w-full h-9 pl-9 pr-3 text-xs sm:text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white/50"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <DropdownSelect
                size="sm"
                value={typeFilter}
                onChange={setTypeFilter}
                ariaLabel={isVi ? 'Lọc theo loại tài khoản' : 'Filter by account type'}
                options={[
                  { value: 'all', label: isVi ? 'Tất cả loại tài khoản' : 'All account types' },
                  ...Object.entries(typeLabels).map(([k, v]) => ({ value: k, label: v })),
                ]}
              />

              <label className="inline-flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300 px-2 py-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="rounded border-neutral-300 dark:border-neutral-700 accent-neutral-950 dark:accent-white"
                />
                {isVi ? 'Hiện đã lưu trữ' : 'Show archived'}
              </label>
            </div>
          </Card>

          {/* Account Grid */}
          {filtered.length === 0 ? (
            <EmptyState
              variant={search ? 'search' : 'empty'}
              title={isVi ? 'Không tìm thấy tài khoản phù hợp' : 'No matching financial accounts'}
              description={
                isVi
                  ? 'Hãy thử thay đổi bộ lọc hoặc tạo tài khoản tiền mặt, ngân hàng đầu tiên.'
                  : 'Adjust your filters or add your first cash, bank, or credit card account.'
              }
              actionLabel={isVi ? 'Tạo tài khoản mới' : 'Create Account'}
              onAction={() => openCreate('bank')}
            />
          ) : (
            <Card padding="none" className="overflow-hidden divide-y divide-[var(--app-border-subtle)]">
              {filtered.map((acc) => {
                const disc = discrepancyById.get(acc.id);
                const linkedSavings =
                  acc.type === 'bank'
                    ? computeBankLinkedSavingsTotal(workspace.savingsDeposits, acc.id, acc.currency)
                    : 0;
                const holdingCount =
                  acc.type === 'investment'
                    ? (workspace.investmentHoldings ?? []).filter((h) => h.accountId === acc.id).length
                    : 0;
                const isLiability =
                  acc.type === 'credit_card' || acc.type === 'loan' || acc.currentBalance < 0;

                return (
                  <div
                    key={acc.id}
                    onClick={() => {
                      setSelectedAccount(acc);
                      setReconcileInput(numberToInputString(acc.currentBalance, { allowNegative: true }));
                    }}
                    className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--app-bg)]/80 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <BankBadge
                        name={acc.name}
                        institution={acc.institution}
                        type={acc.type}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h3 className="text-[14.5px] font-bold text-neutral-950 dark:text-white truncate">
                            {acc.name}
                          </h3>
                          {acc.status === 'archived' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-500 shrink-0">
                              {isVi ? 'Lưu trữ' : 'Archived'}
                            </span>
                          )}
                          {disc && (
                            <span
                              title={isVi ? 'Lệch sổ ghi chú' : 'Ledger mismatch'}
                              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400 shrink-0"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              {isVi ? 'Lệch' : 'Diff'}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                          <span className="truncate">{typeLabels[acc.type]}</span>
                          <span>·</span>
                          <span className={isLiability ? 'text-[#DC2626] dark:text-rose-400 font-semibold' : 'text-[#047857] dark:text-emerald-400 font-semibold'}>
                            {isLiability ? (isVi ? 'Nợ' : 'Liability') : isVi ? 'Tài sản' : 'Asset'}
                          </span>
                          {linkedSavings > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-sky-700 dark:text-sky-400 font-mono tabular-nums">
                                TK: {formatCurrency(linkedSavings, acc.currency, numberFormat)}
                              </span>
                            </>
                          )}
                          {holdingCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-amber-700 dark:text-amber-400">
                                {holdingCount} {isVi ? 'mã' : 'pos'}
                              </span>
                            </>
                          )}
                          {disc && (
                            <span className="text-amber-700 dark:text-amber-400 font-mono tabular-nums">
                              ({disc.diff > 0 ? '+' : ''}
                              {formatCurrency(disc.diff, disc.currency, numberFormat)})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                      <div className="text-right">
                        <p
                          className={`text-[15px] font-extrabold font-mono tabular-nums whitespace-nowrap ${
                            acc.currentBalance < 0
                              ? 'text-[#DC2626] dark:text-rose-400'
                              : 'text-neutral-950 dark:text-white'
                          }`}
                        >
                          {formatCurrency(acc.currentBalance, acc.currency, numberFormat)}
                        </p>
                        {acc.currency !== workspace.currency && (
                          <p className="text-[10.5px] font-mono tabular-nums text-neutral-400 whitespace-nowrap">
                            ≈ {formatCurrency(convertCurrency(acc.currentBalance, acc.currency, workspace.currency), workspace.currency, numberFormat)}
                          </p>
                        )}
                      </div>

                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {acc.type === 'bank' && onCreateSavingsDeposit && (
                          <button
                            type="button"
                            onClick={() => {
                              setPreselectedSavingsBankId(acc.id);
                              setSectionTab('savings');
                            }}
                            title={isVi ? 'Gửi tiết kiệm' : 'Savings'}
                            aria-label={`${isVi ? 'Gửi tiết kiệm từ' : 'Savings from'} ${acc.name}`}
                            className="h-7 w-7 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg border border-sky-200 dark:border-sky-900/70 bg-sky-50/70 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 hover:bg-sky-100/80 cursor-pointer"
                          >
                            <PiggyBank className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {acc.type === 'investment' && onAddInvestmentHolding && (
                          <button
                            type="button"
                            onClick={() => setSectionTab('investments')}
                            title={isVi ? 'Danh mục' : 'Holdings'}
                            aria-label={`${isVi ? 'Danh mục của' : 'Holdings for'} ${acc.name}`}
                            className="h-7 w-7 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100/80 cursor-pointer"
                          >
                            <TrendingUp className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(acc)}
                          aria-label={`${isVi ? 'Sửa' : 'Edit'} ${acc.name}`}
                          className="h-7 w-7 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-[var(--app-surface-muted)] dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {onDeleteAccount && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(acc)}
                            aria-label={`${isVi ? 'Xóa' : 'Delete'} ${acc.name}`}
                            title={isVi ? 'Xóa ví' : 'Delete account'}
                            className="h-7 w-7 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </>
      )}

      {/* Account Detail & Reconciliation Modal */}
      <Modal
        open={Boolean(selectedAccount)}
        onClose={() => setSelectedAccount(null)}
        title={selectedAccount?.name || ''}
        subtitle={
          selectedAccount
            ? `${selectedAccount.institution} · ${selectedAccount.accountNumberMasked} · ${typeLabels[selectedAccount.type]}`
            : ''
        }
        size="lg"
        footer={
          selectedAccount && (
            <>
              <Button
                variant="outline"
                icon={<Archive className="w-4 h-4" />}
                onClick={() => {
                  onUpdateAccount({
                    ...selectedAccount,
                    status: selectedAccount.status === 'active' ? 'archived' : 'active',
                  });
                  setSelectedAccount(null);
                }}
              >
                {selectedAccount.status === 'active'
                  ? isVi
                    ? 'Lưu trữ tài khoản'
                    : 'Archive'
                  : isVi
                  ? 'Khôi phục hoạt động'
                  : 'Restore'}
              </Button>
              {onDeleteAccount && (
                <Button
                  variant="ghost"
                  icon={<Trash2 className="w-4 h-4" />}
                  className="text-red-600 dark:text-red-400 mr-auto"
                  onClick={() => {
                    const target = selectedAccount;
                    setSelectedAccount(null);
                    setDeleteTarget(target);
                  }}
                >
                  {isVi ? 'Xóa ví' : 'Delete'}
                </Button>
              )}
              <Button variant="primary" onClick={() => setSelectedAccount(null)}>
                {isVi ? 'Đóng' : 'Close'}
              </Button>
            </>
          )
        }
      >
        {selectedAccount && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212]">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {isVi ? 'Số dư thực tế' : 'Current Balance'}
                </p>
                <p className="text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
                  {formatCurrency(selectedAccount.currentBalance, selectedAccount.currency, numberFormat)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212]">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {isVi ? 'Số dư khả dụng' : 'Available Balance'}
                </p>
                <p className="text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
                  {formatCurrency(selectedAccount.availableBalance, selectedAccount.currency, numberFormat)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212]">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {isVi ? 'Ngày mở / Đối chiếu' : 'Opened / Reconciled'}
                </p>
                <p className="text-sm font-medium text-neutral-950 dark:text-white mt-1">
                  {selectedAccount.openedAt ? `${isVi ? 'Mở' : 'Opened'} ${selectedAccount.openedAt}` : '—'}
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {isVi ? 'Đối chiếu' : 'Reconciled'}: {selectedAccount.lastReconciledAt || '—'} · TK {selectedAccount.ledgerAccountCode || '112'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                {isVi ? 'Đối chiếu sao kê (Reconciliation)' : 'Statement Reconciliation'}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi
                  ? 'Nhập số dư cuối kỳ trên sao kê ngân hàng để khớp sổ sách.'
                  : 'Enter ending bank statement balance to reconcile.'}
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                <div className="flex-1">
                  <MoneyInput
                    label={isVi ? 'Số dư trên sao kê' : 'Statement Ending Balance'}
                    value={reconcileInput}
                    allowNegative
                    allowDecimal={selectedAccount.currency !== 'VND' && selectedAccount.currency !== 'JPY'}
                    suffix={selectedAccount.currency}
                    onValueChange={setReconcileInput}
                  />
                </div>
                <Button
                  variant="primary"
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  onClick={() => {
                    const target = parseNumericInput(reconcileInput);
                    if (!Number.isNaN(target)) {
                      onReconcileAccount(selectedAccount.id, target);
                      setSelectedAccount({
                        ...selectedAccount,
                        currentBalance: target,
                        availableBalance: target,
                        lastReconciledAt: getTodayIsoDate(),
                      });
                    }
                  }}
                >
                  {isVi ? 'Xác nhận đối chiếu' : 'Mark Reconciled'}
                </Button>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white mb-2.5">
                {isVi ? 'Lịch sử giao dịch tài khoản' : 'Account History'} ({accountTransactions.length})
              </h3>
              {accountTransactions.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400 py-4 text-center border border-dashed border-neutral-200 dark:border-neutral-800 rounded-xl">
                  {isVi ? 'Chưa có giao dịch phát sinh trên tài khoản này.' : 'No transactions recorded on this account yet.'}
                </p>
              ) : (
                <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-900 max-h-60 overflow-y-auto">
                  {accountTransactions.map((t) => (
                    <div key={t.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-neutral-900 dark:text-neutral-200 truncate">{t.description}</p>
                        <p className="text-neutral-500 dark:text-neutral-400">{t.date} · {t.category}</p>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-neutral-950 dark:text-white shrink-0">
                        {formatCurrency(t.amount, t.currency, numberFormat)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit Account Modal */}
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          editingAccount
            ? isVi
              ? 'Chỉnh sửa tài khoản'
              : 'Edit Account'
            : isVi
            ? 'Thêm tài khoản mới'
            : 'Add Account'
        }
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button variant="primary" type="submit" form="account-form">
              {isVi ? 'Lưu tài khoản' : 'Save Account'}
            </Button>
          </>
        }
      >
        <form id="account-form" onSubmit={handleSave} className="space-y-3">
          {/* Live Auto-Recognized Bank Logo Preview */}
          <div className="p-2.5 rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-[var(--app-surface-muted)]/40 dark:bg-white/[0.03] flex items-center gap-3">
            <BankBadge name={name} institution={institution} type={type} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                {name.trim() || (isVi ? 'Tên ví của bạn' : 'Your Wallet Name')}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                {(() => {
                  const detected = resolveBankBrand(name, institution, type);
                  if (detected && detected.id !== 'savings_default') {
                    return isVi ? `Đã nhận diện logo: ${detected.label}` : `Detected: ${detected.label}`;
                  }
                  return `${typeLabels[type]} · ${institution.trim() || (isVi ? 'Chọn ngân hàng bên dưới để hiện logo' : 'Pick a bank below for logo')}`;
                })()}
              </p>
            </div>
          </div>

          <InputField
            label={isVi ? 'Tên ví / tài khoản (nhập để lọc nhanh hoặc tự đặt tên) *' : 'Wallet / Account Name *'}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setShowAllPresets(false);
              if (formError) setFormError('');
            }}
            placeholder={isVi ? 'VD: vcb, mb, tcb, momo, Tiết kiệm cưới...' : 'e.g. vcb, mb, momo, Travel Savings...'}
            error={formError}
          />

          {/* Quick Bank & E-Wallet Logo Picker */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                {hasNameQuery && !showAllPresets
                  ? isVi
                    ? `Gợi ý khớp (${filteredBankPresets.length})`
                    : `Matching (${filteredBankPresets.length})`
                  : isVi
                  ? 'Chọn nhanh ngân hàng / ví (tự gắn logo)'
                  : 'Quick Bank / E-Wallet Logo'}
              </p>
              {(hasNameQuery || POPULAR_BANK_PRESETS.length > 14) && (
                <button
                  type="button"
                  onClick={() => setShowAllPresets((prev) => !prev)}
                  className="text-[11px] font-medium text-[var(--app-accent)] hover:underline cursor-pointer shrink-0"
                >
                  {showAllPresets
                    ? isVi
                      ? 'Thu gọn'
                      : 'Show less'
                    : isVi
                    ? `Xem tất cả (${POPULAR_BANK_PRESETS.length})`
                    : `View all (${POPULAR_BANK_PRESETS.length})`}
                </button>
              )}
            </div>
            {visibleBankPresets.length === 0 ? (
              <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 px-3 py-2 flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <span className="truncate">
                  {isVi
                    ? 'Không tìm thấy logo khớp — sẽ giữ nguyên tên bạn nhập.'
                    : 'No matching brand — your custom name will be kept.'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllPresets(true)}
                  className="text-[11px] font-medium text-[var(--app-accent)] hover:underline shrink-0 cursor-pointer"
                >
                  {isVi ? 'Chọn thủ công' : 'Browse'}
                </button>
              </div>
            ) : (
              <div
                className={`flex flex-wrap gap-1.5 ${
                  showAllPresets ? 'max-h-[156px] overflow-y-auto ios-scroll pr-1 py-0.5' : ''
                }`}
              >
                {visibleBankPresets.map((bank) => {
                  const selected =
                    institution.trim().toLowerCase() === bank.label.toLowerCase() ||
                    name.trim().toLowerCase() === bank.label.toLowerCase();
                  return (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => {
                        setName(bank.label);
                        setInstitution(bank.label);
                        setFormError('');
                        setShowAllPresets(false);
                        if (bank.category === 'ewallet') setType('ewallet');
                        else if (bank.category === 'card') setType('credit_card');
                        else if (bank.category === 'investment') setType('investment');
                        else if (bank.category === 'savings') setType('savings');
                        else if (type !== 'savings' && type !== 'investment' && type !== 'loan') {
                          setType('bank');
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium leading-5 transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)] bg-[var(--app-accent)]/10 text-neutral-950 dark:text-white'
                          : 'border-neutral-200 dark:border-neutral-800 bg-[var(--app-surface)] dark:bg-[#121212] text-neutral-700 dark:text-neutral-300 hover:border-neutral-400 dark:hover:border-neutral-600'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-sm flex items-center justify-center text-[7px] font-bold shrink-0"
                        style={{ backgroundColor: bank.bgHex, color: bank.fgHex }}
                      >
                        {bank.shortCode.slice(0, 2)}
                      </span>
                      <span>{bank.label}</span>
                      {selected && <Check className="w-3 h-3 text-[var(--app-accent)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label={isVi ? 'Loại tài khoản' : 'Account Type'}
              value={type}
              onChange={(e) => setType(e.target.value as AccountType)}
              options={Object.entries(typeLabels).map(([v, l]) => ({ value: v, label: l }))}
            />
            <InputField
              label={isVi ? 'Ngân hàng / Tổ chức' : 'Institution'}
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="Vietcombank, MoMo, SSI..."
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label={isVi ? 'Đơn vị tiền tệ' : 'Currency'}
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              options={SUPPORTED_CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
            />
            <InputField
              label={isVi ? 'Số tài khoản (ẩn bớt)' : 'Masked Account No.'}
              value={masked}
              onChange={(e) => setMasked(e.target.value)}
              placeholder="•••• 1234"
            />
          </div>
          {!editingAccount ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <MoneyInput
                label={isVi ? 'Số dư ban đầu' : 'Opening Balance'}
                value={openingBalance}
                allowNegative
                allowDecimal={currency !== 'VND' && currency !== 'JPY'}
                suffix={currency}
                onValueChange={setOpeningBalance}
                helperText={isVi ? 'Thẻ tín dụng nhập số âm nếu có dư nợ' : 'Negative for credit card debt'}
              />
              <InputField
                label={isVi ? 'Ngày mở ví / tài khoản' : 'Opening Date'}
                type="date"
                value={openedAt}
                onChange={(e) => setOpenedAt(e.target.value)}
                helperText={isVi ? 'Biểu đồ tài sản chỉ tính từ ngày này' : 'Asset chart starts from this date'}
              />
            </div>
          ) : (
            <InputField
              label={isVi ? 'Ngày mở ví / tài khoản' : 'Opening Date'}
              type="date"
              value={openedAt}
              onChange={(e) => setOpenedAt(e.target.value)}
              helperText={
                isVi
                  ? 'Để trống nếu muốn giữ dữ liệu từ đầu kỳ; đặt ngày để biểu đồ Cơ cấu tài sản tính đúng tháng mở ví.'
                  : 'Set a date so the Asset Structure chart starts accurately from the month opened.'
              }
            />
          )}
          <InputField
            label={isVi ? 'Ghi chú / Mô tả' : 'Description'}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={isVi ? 'Mục đích sử dụng tài khoản...' : 'Account purpose...'}
          />
        </form>
      </Modal>

      {/* Delete Account Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget && onDeleteAccount) {
            onDeleteAccount(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
        title={isVi ? 'Xác nhận xóa ví / tài khoản' : 'Delete Account'}
        description={
          deleteTarget
            ? (() => {
                const linkedCount = workspace.transactions.filter(
                  (t) => t.sourceAccountId === deleteTarget.id || t.destinationAccountId === deleteTarget.id
                ).length;
                if (isVi) {
                  return linkedCount > 0
                    ? `Xóa "${deleteTarget.name}" khỏi danh sách ví? Hiện có ${linkedCount} giao dịch cũ liên kết với ví này (các giao dịch vẫn được giữ trong sổ Thu & Chi). Thay đổi sẽ tự đồng bộ lên Supabase.`
                    : `Bạn chắc chắn muốn xóa ví "${deleteTarget.name}"? Thay đổi sẽ tự đồng bộ lên Supabase.`;
                }
                return linkedCount > 0
                  ? `Delete "${deleteTarget.name}"? ${linkedCount} existing transactions reference it (history remains in Transactions).`
                  : `Are you sure you want to delete "${deleteTarget.name}"?`;
              })()
            : ''
        }
        confirmLabel={isVi ? 'Xóa ví' : 'Delete'}
        cancelLabel={isVi ? 'Hủy' : 'Cancel'}
        destructive
      />
    </div>
  );
};
