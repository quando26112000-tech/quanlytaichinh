import React, { useMemo, useState } from 'react';
import {
  Archive,
  Building2,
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
import { numberToInputString, parseNumericInput } from '../../utils/numberInput';
import { POPULAR_BANK_PRESETS, resolveBankBrand } from '../../utils/bankLogos';
import { BankBadge } from '../ui/BankBadge';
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
}) => {
  const isVi = language === 'vi';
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
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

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
    setDescription('');
    setFormError('');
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
    setDescription(acc.description || '');
    setFormError('');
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
          <h1 className="text-xl sm:text-2xl font-semibold text-neutral-950 dark:text-white tracking-tight">
            {isVi ? 'Tài khoản, Tài sản & Khoản vay' : 'Accounts, Assets & Loans'}
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {isVi
              ? 'Quản lý ví tiền mặt, ngân hàng, đầu tư, tài sản cố định và lịch trả nợ'
              : 'Manage cash, bank accounts, investments, fixed assets, and loan schedules'}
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
          {/* Compact Summary Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <Card padding="sm">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Tiền & Ngân hàng' : 'Cash & Banks'}
              </p>
              <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-neutral-900 dark:text-white mt-1 truncate">
                {formatCurrency(summary.cashBalance, workspace.currency, numberFormat)}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Đầu tư' : 'Investments'}
              </p>
              <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-neutral-900 dark:text-white mt-1 truncate">
                {formatCurrency(summary.investmentBalance, workspace.currency, numberFormat)}
              </p>
            </Card>
            <button
              type="button"
              onClick={() => onAddLoan && setSectionTab('loans')}
              className="text-left cursor-pointer"
            >
              <Card padding="sm" className="h-full hover:border-[#6F9B85] transition-colors">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {isVi ? 'Cho vay (Phải thu)' : 'Lending (Receivable)'}
                </p>
                <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-[#4E7A65] dark:text-[#86B89E] mt-1 truncate">
                  {formatCurrency(summary.loanReceivables, workspace.currency, numberFormat)}
                </p>
              </Card>
            </button>
            <button
              type="button"
              onClick={() => onAddLoan && setSectionTab('loans')}
              className="text-left cursor-pointer"
            >
              <Card padding="sm" className="h-full hover:border-[#C47C7C] transition-colors">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {isVi ? 'Đi vay & Thẻ tín dụng' : 'Borrowed & Credit Debt'}
                </p>
                <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-[#A65353] dark:text-[#E09292] mt-1 truncate">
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
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map((acc) => (
                <Card key={acc.id} className="flex flex-col justify-between gap-4 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <BankBadge
                        name={acc.name}
                        institution={acc.institution}
                        type={acc.type}
                        size="md"
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                          {acc.name}
                        </h3>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                          {acc.institution} · {acc.accountNumberMasked}
                        </p>
                      </div>
                    </div>
                    <StatusLabel
                      tone={acc.status === 'active' ? 'success' : 'neutral'}
                      label={acc.status === 'active' ? (isVi ? 'Hoạt động' : 'Active') : isVi ? 'Lưu trữ' : 'Archived'}
                    />
                  </div>

                  <div className="pt-3 border-t border-neutral-100 dark:border-neutral-900 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">
                        {isVi ? 'Số dư hiện tại' : 'Current Balance'}
                      </span>
                      <div className="text-right">
                        <span
                          className={`text-lg font-semibold font-mono tabular-nums ${
                            acc.currentBalance < 0 ? 'text-red-600 dark:text-red-400' : 'text-neutral-950 dark:text-white'
                          }`}
                        >
                          {formatCurrency(acc.currentBalance, acc.currency, numberFormat)}
                        </span>
                        {acc.currency !== workspace.currency && (
                          <p className="text-[11px] font-mono tabular-nums text-neutral-400">
                            ≈ {formatCurrency(convertCurrency(acc.currentBalance, acc.currency, workspace.currency), workspace.currency, numberFormat)}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                      <span>
                        {typeLabels[acc.type]} ·{' '}
                        <span
                          className={
                            acc.type === 'credit_card' || acc.type === 'loan' || acc.currentBalance < 0
                              ? 'text-red-600 dark:text-red-400 font-medium'
                              : 'text-emerald-600 dark:text-emerald-400 font-medium'
                          }
                        >
                          {acc.type === 'credit_card' || acc.type === 'loan' || acc.currentBalance < 0
                            ? isVi
                              ? 'Nợ phải trả'
                              : 'Liability'
                            : isVi
                            ? 'Tài sản'
                            : 'Asset'}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums">
                        {isVi ? `TK ${acc.ledgerAccountCode || '112'}` : `GL ${acc.ledgerAccountCode || '112'}`}
                      </span>
                    </div>
                    {acc.type === 'bank' && (() => {
                      const linkedSavings = computeBankLinkedSavingsTotal(
                        workspace.savingsDeposits,
                        acc.id,
                        acc.currency
                      );
                      if (linkedSavings <= 0) return null;
                      return (
                        <div className="flex items-center justify-between text-xs pt-1 text-sky-700 dark:text-sky-400">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <PiggyBank className="w-3.5 h-3.5" />
                            {isVi ? 'Tiết kiệm đang gửi' : 'Active savings'}
                          </span>
                          <span className="font-mono tabular-nums font-semibold">
                            {formatCurrency(linkedSavings, acc.currency, numberFormat)}
                          </span>
                        </div>
                      );
                    })()}
                    {acc.type === 'investment' && (() => {
                      const holdingCount = (workspace.investmentHoldings ?? []).filter(
                        (h) => h.accountId === acc.id
                      ).length;
                      if (holdingCount === 0) return null;
                      return (
                        <div className="flex items-center justify-between text-xs pt-1 text-amber-700 dark:text-amber-400">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <TrendingUp className="w-3.5 h-3.5" />
                            {isVi ? 'Danh mục nắm giữ' : 'Holdings'}
                          </span>
                          <span className="font-medium">
                            {holdingCount} {isVi ? 'mã' : 'positions'}
                          </span>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setSelectedAccount(acc);
                        setReconcileInput(numberToInputString(acc.currentBalance, { allowNegative: true }));
                      }}
                    >
                      {isVi ? 'Chi tiết & Đối chiếu' : 'Details & Reconcile'}
                    </Button>
                    {acc.type === 'bank' && onCreateSavingsDeposit && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreselectedSavingsBankId(acc.id);
                          setSectionTab('savings');
                        }}
                        title={isVi ? 'Mở sổ tiết kiệm từ ví này' : 'Open savings deposit from this bank'}
                        className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-xl border border-sky-200 dark:border-sky-900/70 bg-sky-50/70 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 text-xs font-medium hover:bg-sky-100/80 dark:hover:bg-sky-900/40 cursor-pointer transition-colors"
                      >
                        <PiggyBank className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Gửi TK' : 'Save'}</span>
                      </button>
                    )}
                    {acc.type === 'investment' && onAddInvestmentHolding && (
                      <button
                        type="button"
                        onClick={() => setSectionTab('investments')}
                        title={isVi ? 'Quản lý danh mục đầu tư' : 'Manage portfolio'}
                        className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 text-xs font-medium hover:bg-amber-100/80 dark:hover:bg-amber-900/40 cursor-pointer transition-colors"
                      >
                        <TrendingUp className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Danh mục' : 'Holdings'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(acc)}
                      aria-label={`${isVi ? 'Sửa' : 'Edit'} ${acc.name}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-900 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {onDeleteAccount && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(acc)}
                        aria-label={`${isVi ? 'Xóa' : 'Delete'} ${acc.name}`}
                        title={isVi ? 'Xóa ví / tài khoản' : 'Delete account'}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-red-600 hover:border-red-300 dark:hover:text-red-400 dark:hover:border-red-800 hover:bg-red-50/60 dark:hover:bg-red-950/30 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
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
                  {isVi ? 'Đối chiếu gần nhất' : 'Last Reconciled'}
                </p>
                <p className="text-sm font-medium text-neutral-950 dark:text-white mt-1">
                  {selectedAccount.lastReconciledAt || '—'} · TK {selectedAccount.ledgerAccountCode || '112'}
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
        <form id="account-form" onSubmit={handleSave} className="space-y-4">
          {/* Live Auto-Recognized Bank Logo Preview */}
          <div className="p-3 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 bg-[var(--app-surface-muted)]/40 dark:bg-white/[0.03] flex items-center gap-3">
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
            label={isVi ? 'Tên ví / tài khoản (sẽ hiển thị đúng tên này) *' : 'Wallet / Account Name *'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isVi ? 'VD: VCB Lương, Tiết kiệm cưới, MoMo ăn trưa...' : 'e.g. Salary Account, Travel Savings...'}
            error={formError}
          />

          {/* Quick Bank & E-Wallet Logo Picker */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              {isVi ? 'Chọn nhanh ngân hàng / ví (tự gắn logo)' : 'Quick Bank / E-Wallet Logo'}
            </p>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto ios-scroll p-1">
              {POPULAR_BANK_PRESETS.map((bank) => {
                const selected = institution.trim().toLowerCase() === bank.label.toLowerCase();
                return (
                  <button
                    key={bank.id}
                    type="button"
                    onClick={() => {
                      setInstitution(bank.label);
                      if (type !== 'savings' && type !== 'investment' && type !== 'loan') {
                        if (bank.category === 'ewallet') setType('ewallet');
                        else if (bank.category === 'card') setType('credit_card');
                        else setType('bank');
                      }
                      if (!name.trim()) {
                        setName(bank.label);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)] bg-[var(--app-surface-muted)]/70 dark:bg-white/[0.08] text-neutral-950 dark:text-white'
                        : 'border-neutral-200 dark:border-neutral-800 bg-[var(--app-surface)] dark:bg-[#121212] text-neutral-700 dark:text-neutral-300 hover:border-neutral-400'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-sm flex items-center justify-center text-[7px] font-bold shrink-0"
                      style={{ backgroundColor: bank.bgHex, color: bank.fgHex }}
                    >
                      {bank.shortCode.slice(0, 2)}
                    </span>
                    <span>{bank.label}</span>
                  </button>
                );
              })}
            </div>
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
          {!editingAccount && (
            <MoneyInput
              label={isVi ? 'Số dư ban đầu' : 'Opening Balance'}
              value={openingBalance}
              allowNegative
              allowDecimal={currency !== 'VND' && currency !== 'JPY'}
              suffix={currency}
              onValueChange={setOpeningBalance}
              helperText={isVi ? 'Thẻ tín dụng nhập số âm nếu có dư nợ' : 'Negative for credit card debt'}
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
