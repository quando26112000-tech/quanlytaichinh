import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Download,
  Edit3,
  Eye,
  Info,
  Lock,
  Paperclip,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AccountType,
  CurrencyCode,
  DateRangeFilter,
  Language,
  Transaction,
  TransactionStatus,
  TransactionType,
  WorkspaceData,
} from '../../types/finance';
import {
  LOAN_FLOW_OPTIONS,
  LOAN_FLOW_TAG,
  PERSONAL_EXPENSE_CATEGORIES,
  PERSONAL_INCOME_CATEGORIES,
  SUPPORTED_CURRENCIES,
  convertCurrency,
  createJournalEntryFromTransaction,
  formatCsvWithBom,
  formatCurrency,
  formatShortAccountName,
  getCurrentYearMonth,
  getExchangeRate,
  getMergedExpenseCategories,
  getTodayIsoDate,
  isCountableExpense,
  isCountableIncome,
  isLoanFlowTransaction,
  matchesDateRange,
  parseBankStatementCsv,
  parseSmartFinanceCsv,
  resolveExpenseCoaCode,
} from '../../utils/accounting';
import type { LoanFlowKind, SmartCsvParseResult } from '../../utils/accounting';
import { Button, Card, DropdownSelect, InfoHint, InputField, Modal, MoneyInput, SegmentedTabs, SelectField, StatusLabel } from '../ui/Primitives';
import { formatNumericInput, numberToInputString, parseNumericInput } from '../../utils/numberInput';
import {
  classifyTransactionMainGroup,
  computeAccountLedgerDiscrepancies,
  getSignedTransactionAmount,
} from '../../utils/ledgerSync';
import type { AccountDiscrepancy } from '../../utils/ledgerSync';
import { DiscrepancyBanner } from '../ui/DiscrepancyBanner';
import { EmptyState } from '../ui/StateViews';
import { ExcelColumnFilter } from '../ui/ExcelColumnFilter';
import {
  applyExcelColumnFilters,
  buildInlinePatchedTransaction,
  countActiveExcelFilters,
  getDistinctColumnValues,
  getTransactionGroupKey,
  getTransactionGroupLabel,
  sortTransactionsByColumn,
} from '../../utils/excelLedger';
import type { ExcelColumnFilters, ExcelColumnKey, ExcelSortDir, ExcelSortState } from '../../utils/excelLedger';
import { SalaryMonthlyPanel } from './SalaryMonthlyPanel';
import { MonthlyCalendarPanel } from './MonthlyCalendarPanel';

export interface BulkImportOutcome {
  importedCount: number;
  duplicateCount: number;
  createdWalletsCount: number;
  syncedToCloud: boolean;
  syncedTxCount?: number;
  totalTxCount?: number;
  syncError?: string;
}

export interface DeleteTransactionsOutcome {
  ok: boolean;
  deletedCount: number;
  syncedToCloud: boolean;
  error?: string;
}

interface TransactionsViewProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  dateRange?: DateRangeFilter;
  isCloudMode?: boolean;
  cloudSyncError?: string;
  cloudConfigNotice?: string;
  cloudHost?: string;
  onChangeDateRange?: (nextRange: DateRangeFilter) => void;
  onExportCsv?: (scopeRange: string) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
  onImportTransactions?: (txs: Omit<Transaction, 'id'>[]) => void;
  onBulkImportCsv?: (parsed: SmartCsvParseResult) => Promise<BulkImportOutcome>;
  onForcePushToCloud?: () => Promise<{ ok: boolean; syncedTxCount?: number; totalTxCount?: number; error?: string }>;
  onUpdateTransaction?: (tx: Transaction) => void;
  onApproveOrRejectTransaction?: (txId: string, decision: 'posted' | 'rejected') => void;
  onReverseTransaction: (txId: string) => void;
  onDeleteTransactions?: (txIds: string[]) => Promise<DeleteTransactionsOutcome>;
  onDeleteAllTransactions?: () => Promise<DeleteTransactionsOutcome>;
  onToggleRecurring: (ruleId: string) => void;
  onQuickCreateAccount?: (name: string) => string | undefined;
  onUpdateMonthlyIncomePlan?: (amount: number, monthKey?: string) => void;
  onCopyAllocationFromPreviousMonth?: (targetMonthKey: string) => void;
  onToggleCompletedCategory?: (monthKey: string, category: string) => void;
  onReconcileOpeningBalance?: (accountId: string, newOpeningBalance: number) => void;
  onOpenBudgets?: () => void;
}

type QuickFilterChip = 'all' | 'expense' | 'income' | 'internal' | 'csv';
type SortOrder = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  workspace,
  language,
  numberFormat,
  dateRange = getCurrentYearMonth(),
  isCloudMode = false,
  cloudSyncError,
  cloudConfigNotice,
  cloudHost,
  onChangeDateRange,
  onExportCsv,
  onAddTransaction,
  onImportTransactions,
  onBulkImportCsv,
  onForcePushToCloud,
  onUpdateTransaction,
  onApproveOrRejectTransaction,
  onReverseTransaction,
  onDeleteTransactions,
  onDeleteAllTransactions,
  onToggleRecurring,
  onQuickCreateAccount,
  onUpdateMonthlyIncomePlan,
  onCopyAllocationFromPreviousMonth,
  onToggleCompletedCategory,
  onReconcileOpeningBalance,
  onOpenBudgets,
}) => {
  const isVi = language === 'vi';
  const discrepancies = useMemo(() => computeAccountLedgerDiscrepancies(workspace), [workspace]);
  const [pushingCloud, setPushingCloud] = useState(false);
  const [ledgerMode, setLedgerMode] = useState<'total' | 'monthly' | 'calendar'>('monthly');
  const [salaryMonth, setSalaryMonth] = useState<string>(
    dateRange.length >= 7 ? dateRange.slice(0, 7) : getCurrentYearMonth()
  );
  const [activeTab, setActiveTab] = useState<'all' | 'recurring' | 'import'>('all');
  const [periodScope, setPeriodScope] = useState<'selected' | 'all'>('selected');
  const [quickChip, setQuickChip] = useState<QuickFilterChip>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TransactionStatus>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [minAmount, setMinAmount] = useState<string>('');
  const [maxAmount, setMaxAmount] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('date_desc');
  const [excelSort, setExcelSort] = useState<ExcelSortState | null>(null);
  const [columnFilters, setColumnFilters] = useState<ExcelColumnFilters>({});
  const [editingCell, setEditingCell] = useState<{ txId: string; field: ExcelColumnKey } | null>(null);
  const [inlineDraft, setInlineDraft] = useState<string>('');
  const [inlineDstDraft, setInlineDstDraft] = useState<string>('');
  const [inlineError, setInlineError] = useState<string>('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteConfirm, setDeleteConfirm] = useState<{
    mode: 'ids' | 'all';
    ids: string[];
    label: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [quickWalletOpen, setQuickWalletOpen] = useState(false);
  const [quickWalletName, setQuickWalletName] = useState('');
  const [csvImportMsg, setCsvImportMsg] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const [csvRawText, setCsvRawText] = useState('');
  const [treatInternalPairs, setTreatInternalPairs] = useState(true);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvOutcome, setCsvOutcome] = useState<(BulkImportOutcome & { dateRange: { min: string; max: string } | null }) | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(150);

  const csvPreview = useMemo(() => {
    if (!csvRawText) return null;
    return parseSmartFinanceCsv(csvRawText, workspace.currency, {
      treatInternalTransferPairs: treatInternalPairs,
    });
  }, [csvRawText, workspace.currency, treatInternalPairs]);

  const existingTxIdSet = useMemo(() => new Set(workspace.transactions.map((t) => t.id)), [workspace.transactions]);

  const existingWalletKeySet = useMemo(() => {
    const keys = new Set<string>();
    for (const acc of workspace.accounts) {
      const n = acc.name.trim().toLowerCase().replace(/\s+/g, ' ');
      keys.add(n === 'tiền mặt' || n === 'tien mat' ? 'cash' : n);
      if (acc.institution) {
        const inst = acc.institution.trim().toLowerCase().replace(/\s+/g, ' ');
        keys.add(inst === 'tiền mặt' || inst === 'tien mat' ? 'cash' : inst);
      }
    }
    return keys;
  }, [workspace.accounts]);

  const accountTypeLabel = (t: AccountType) => {
    const map: Record<AccountType, string> = {
      cash: isVi ? 'Tiền mặt' : 'Cash',
      bank: isVi ? 'Ngân hàng' : 'Bank',
      savings: isVi ? 'Ví tiết kiệm' : 'Savings',
      ewallet: isVi ? 'Ví điện tử' : 'E-wallet',
      credit_card: isVi ? 'Thẻ tín dụng' : 'Credit Card',
      investment: isVi ? 'Đầu tư' : 'Investment',
      loan: isVi ? 'Khoản vay' : 'Loan',
      other: isVi ? 'Khác' : 'Other',
    };
    return map[t];
  };

  const todayIso = getTodayIsoDate();
  const defaultTxDate =
    dateRange.length === 7
      ? dateRange === todayIso.slice(0, 7)
        ? todayIso
        : `${dateRange}-01`
      : todayIso;

  const [txType, setTxType] = useState<TransactionType>('expense');
  const [isFxMode, setIsFxMode] = useState(false);
  const [isLoanMode, setIsLoanMode] = useState(false);
  const [loanFlowKind, setLoanFlowKind] = useState<LoanFlowKind>('lend');
  const [amount, setAmount] = useState('');
  const [txCurrency, setTxCurrency] = useState<CurrencyCode>(workspace.currency);
  const [targetCurrency, setTargetCurrency] = useState<CurrencyCode>(workspace.currency === 'VND' ? 'USD' : 'VND');
  const [fxRate, setFxRate] = useState('25400');
  const [date, setDate] = useState(defaultTxDate);
  const [sourceId, setSourceId] = useState(workspace.accounts[0]?.id || '');
  const [destId, setDestId] = useState(workspace.accounts[1]?.id || workspace.accounts[0]?.id || '');
  const [category, setCategory] = useState('Ăn uống & Thực phẩm');
  const [description, setDescription] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [costCenter, setCostCenter] = useState('');
  const [project, setProject] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [amountError, setAmountError] = useState('');
  const [descError, setDescError] = useState('');
  const [accountError, setAccountError] = useState('');

  const activeAccounts = workspace.accounts.filter((a) => a.status === 'active');

  const availableCategories = useMemo(() => {
    const set = new Set<string>(getMergedExpenseCategories(workspace));
    for (const tx of workspace.transactions) {
      if (tx.category) set.add(tx.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [workspace]);

  const expenseCategoryOptions = useMemo(() => {
    const set = new Set<string>([
      ...PERSONAL_EXPENSE_CATEGORIES,
      ...getMergedExpenseCategories(workspace),
    ]);
    return Array.from(set);
  }, [workspace]);

  const accountLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of workspace.accounts) {
      map.set(a.id, `${a.name} ${a.institution} ${formatShortAccountName(a)}`.toLowerCase());
    }
    return map;
  }, [workspace.accounts]);

  const excelAccountNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of workspace.accounts) {
      map.set(a.id, a.name);
    }
    return (id?: string) => (id ? map.get(id) || '—' : '—');
  }, [workspace.accounts]);

  const baseFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minVal = minAmount.trim() !== '' ? parseNumericInput(minAmount) : null;
    const maxVal = maxAmount.trim() !== '' ? parseNumericInput(maxAmount) : null;

    return workspace.transactions.filter((tx) => {
      if (fromDate || toDate) {
        if (fromDate && tx.date < fromDate) return false;
        if (toDate && tx.date > toDate) return false;
      } else if (periodScope === 'selected' && !matchesDateRange(tx.date, dateRange)) {
        return false;
      }

      if (quickChip === 'expense' && !isCountableExpense(tx)) return false;
      if (quickChip === 'income' && !isCountableIncome(tx)) return false;
      if (quickChip === 'internal' && tx.type !== 'transfer' && !tx.tags.includes('internal-transfer-pair')) return false;
      if (quickChip === 'csv' && !tx.tags.includes('csv-import') && !tx.id.startsWith('csv-')) return false;

      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (
        accountFilter !== 'all' &&
        tx.sourceAccountId !== accountFilter &&
        tx.destinationAccountId !== accountFilter
      ) {
        return false;
      }
      if (minVal !== null && Number.isFinite(minVal) && tx.amount < minVal) return false;
      if (maxVal !== null && Number.isFinite(maxVal) && tx.amount > maxVal) return false;

      if (q) {
        const srcName = tx.sourceAccountId ? accountLookup.get(tx.sourceAccountId) || '' : '';
        const dstName = tx.destinationAccountId ? accountLookup.get(tx.destinationAccountId) || '' : '';
        const hit =
          tx.description.toLowerCase().includes(q) ||
          tx.counterparty.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          tx.referenceNumber.toLowerCase().includes(q) ||
          srcName.includes(q) ||
          dstName.includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    workspace.transactions,
    periodScope,
    dateRange,
    quickChip,
    typeFilter,
    statusFilter,
    accountFilter,
    categoryFilter,
    fromDate,
    toDate,
    minAmount,
    maxAmount,
    search,
    accountLookup,
  ]);

  const excelColumnOptions = useMemo(() => {
    const keys: ExcelColumnKey[] = ['date', 'group', 'category', 'amount', 'account', 'note'];
    const result = {} as Record<ExcelColumnKey, { value: string; count: number }[]>;
    for (const k of keys) {
      result[k] = getDistinctColumnValues(baseFiltered, k, excelAccountNameById, isVi);
    }
    return result;
  }, [baseFiltered, excelAccountNameById, isVi]);

  const filtered = useMemo(() => {
    const colFiltered = applyExcelColumnFilters(baseFiltered, columnFilters, excelAccountNameById, isVi);
    if (excelSort) {
      return sortTransactionsByColumn(colFiltered, excelSort, excelAccountNameById, isVi);
    }
    return [...colFiltered].sort((a, b) => {
      if (sortOrder === 'date_asc') return a.date.localeCompare(b.date);
      if (sortOrder === 'amount_desc') return b.amount - a.amount;
      if (sortOrder === 'amount_asc') return a.amount - b.amount;
      return b.date.localeCompare(a.date);
    });
  }, [baseFiltered, columnFilters, excelSort, excelAccountNameById, isVi, sortOrder]);

  const activeExcelFilterCount = useMemo(
    () => countActiveExcelFilters(columnFilters),
    [columnFilters]
  );

  const handleSetColumnFilter = (col: ExcelColumnKey, values: string[] | undefined) => {
    setColumnFilters((prev) => {
      const next = { ...prev };
      if (!values) delete next[col];
      else next[col] = values;
      return next;
    });
    setVisibleLimit(150);
  };

  const handleSetExcelSort = (col: ExcelColumnKey, dir: ExcelSortDir) => {
    setExcelSort({ column: col, direction: dir });
  };

  const incomeCategoryOptions = useMemo(() => {
    const set = new Set<string>(PERSONAL_INCOME_CATEGORIES);
    for (const tx of workspace.transactions) {
      if ((tx.type === 'income' || tx.type === 'refund') && tx.category) set.add(tx.category);
    }
    return Array.from(set);
  }, [workspace.transactions]);

  const EDITABLE_FIELD_ORDER: ExcelColumnKey[] = ['date', 'group', 'category', 'amount', 'account', 'note'];

  const startInlineEdit = (tx: Transaction, field: ExcelColumnKey) => {
    if (!onUpdateTransaction) return;
    setInlineError('');
    setEditingCell({ txId: tx.id, field });
    if (field === 'date') setInlineDraft(tx.date);
    else if (field === 'group') {
      const k = getTransactionGroupKey(tx);
      setInlineDraft(k === 'asset' ? 'transfer' : k);
    } else if (field === 'category') setInlineDraft(tx.category);
    else if (field === 'amount') setInlineDraft(String(Math.round(tx.amount)));
    else if (field === 'account') {
      if (tx.type === 'transfer') {
        setInlineDraft(tx.sourceAccountId || '');
        setInlineDstDraft(tx.destinationAccountId || '');
      } else {
        setInlineDraft(
          tx.type === 'income' || tx.type === 'refund'
            ? tx.destinationAccountId || tx.sourceAccountId || ''
            : tx.sourceAccountId || tx.destinationAccountId || ''
        );
      }
    } else {
      setInlineDraft(tx.description || '');
    }
  };

  const cancelInlineEdit = () => {
    setEditingCell(null);
    setInlineError('');
  };

  const commitInlineEdit = (
    tx: Transaction,
    field: ExcelColumnKey,
    overrideValue?: string,
    advanceNext = false
  ) => {
    if (!onUpdateTransaction) {
      cancelInlineEdit();
      return;
    }
    const rawValue =
      overrideValue !== undefined
        ? overrideValue
        : field === 'account' && tx.type === 'transfer'
        ? `${inlineDraft}->${inlineDstDraft}`
        : inlineDraft;

    const result = buildInlinePatchedTransaction(tx, field, rawValue, workspace.accounts, isVi);
    if (!result.ok) {
      setInlineError(result.error);
      return;
    }
    if (result.changed) {
      onUpdateTransaction(result.nextTx);
    }
    setInlineError('');
    if (advanceNext) {
      const nextIdx = EDITABLE_FIELD_ORDER.indexOf(field) + 1;
      if (nextIdx < EDITABLE_FIELD_ORDER.length) {
        startInlineEdit(result.nextTx, EDITABLE_FIELD_ORDER[nextIdx]);
        return;
      }
    }
    setEditingCell(null);
  };

  const filteredTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    let transferTotal = 0;
    let transferCount = 0;
    let loanInflow = 0;
    let loanOutflow = 0;
    let loanCount = 0;
    let csvCount = 0;
    for (const tx of filtered) {
      if (tx.tags.includes('csv-import') || tx.referenceNumber.startsWith('CSV-')) {
        csvCount += 1;
      }
      if (tx.status !== 'posted' && tx.status !== 'approved') continue;
      if (isLoanFlowTransaction(tx)) {
        loanCount += 1;
        if (tx.type === 'income') loanInflow += tx.amount;
        else loanOutflow += tx.amount;
        continue;
      }
      if (tx.type === 'transfer') {
        transferCount += 1;
        transferTotal += tx.amount;
        continue;
      }
      if (isCountableIncome(tx)) {
        income += tx.amount;
        incomeCount += 1;
      } else if (isCountableExpense(tx)) {
        expense += tx.amount;
        expenseCount += 1;
      }
    }
    return {
      income,
      expense,
      net: income - expense,
      incomeCount,
      expenseCount,
      avgIncome: incomeCount > 0 ? Math.round(income / incomeCount) : 0,
      avgExpense: expenseCount > 0 ? Math.round(expense / expenseCount) : 0,
      transferTotal,
      transferCount,
      loanInflow,
      loanOutflow,
      loanCount,
      csvCount,
    };
  }, [filtered]);

  const activeAdvancedCount = useMemo(() => {
    let count = 0;
    if (categoryFilter !== 'all') count += 1;
    if (statusFilter !== 'all') count += 1;
    if (fromDate) count += 1;
    if (toDate) count += 1;
    if (minAmount.trim() !== '') count += 1;
    if (maxAmount.trim() !== '') count += 1;
    if (sortOrder !== 'date_desc') count += 1;
    return count;
  }, [categoryFilter, statusFilter, fromDate, toDate, minAmount, maxAmount, sortOrder]);

  const hasAnyFilter =
    Boolean(search.trim()) ||
    quickChip !== 'all' ||
    typeFilter !== 'all' ||
    accountFilter !== 'all' ||
    activeExcelFilterCount > 0 ||
    Boolean(excelSort) ||
    activeAdvancedCount > 0;

  const resetAllFilters = () => {
    setSearch('');
    setQuickChip('all');
    setTypeFilter('all');
    setStatusFilter('all');
    setAccountFilter('all');
    setCategoryFilter('all');
    setFromDate('');
    setToDate('');
    setMinAmount('');
    setMaxAmount('');
    setSortOrder('date_desc');
    setExcelSort(null);
    setColumnFilters({});
  };

  const validSelectedIds = useMemo(() => {
    const filteredSet = new Set(filtered.map((t) => t.id));
    const list: string[] = [];
    selectedIds.forEach((id) => {
      if (filteredSet.has(id)) list.push(id);
    });
    return list;
  }, [filtered, selectedIds]);

  const selectedTotals = useMemo(() => {
    const selectedSet = new Set(validSelectedIds);
    let income = 0;
    let expense = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    let transferTotal = 0;
    let transferCount = 0;
    let loanInflow = 0;
    let loanOutflow = 0;
    let loanCount = 0;
    let grossTotal = 0;
    for (const tx of filtered) {
      if (!selectedSet.has(tx.id)) continue;
      grossTotal += tx.amount;
      if (isLoanFlowTransaction(tx)) {
        loanCount += 1;
        if (tx.type === 'income') loanInflow += tx.amount;
        else loanOutflow += tx.amount;
        continue;
      }
      if (tx.type === 'transfer') {
        transferCount += 1;
        transferTotal += tx.amount;
        continue;
      }
      if (isCountableIncome(tx)) {
        income += tx.amount;
        incomeCount += 1;
      } else if (isCountableExpense(tx)) {
        expense += tx.amount;
        expenseCount += 1;
      }
    }
    return {
      count: validSelectedIds.length,
      income,
      expense,
      net: income - expense,
      incomeCount,
      expenseCount,
      transferTotal,
      transferCount,
      loanInflow,
      loanOutflow,
      loanCount,
      grossTotal,
    };
  }, [filtered, validSelectedIds]);

  const allFilteredSelected = filtered.length > 0 && validSelectedIds.length === filtered.length;

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((t) => t.id)));
    }
  };

  const invertSelection = () => {
    setSelectedIds((prev) => {
      const next = new Set<string>();
      for (const tx of filtered) {
        if (!prev.has(tx.id)) next.add(tx.id);
      }
      return next;
    });
  };

  const exportSelectedRowsCsv = () => {
    const selectedSet = new Set(validSelectedIds);
    const chosen = filtered.filter((tx) => selectedSet.has(tx.id));
    if (chosen.length === 0) return;
    const header = [
      'Date',
      'Ref',
      'Type',
      'Description',
      'Counterparty',
      'Category',
      'Account',
      'Amount',
      'Currency',
      'Status',
    ];
    const rows = chosen.map((tx) => [
      tx.date,
      tx.referenceNumber,
      tx.type,
      tx.description,
      tx.counterparty,
      tx.category,
      tx.type === 'transfer'
        ? `${accountNameById(tx.sourceAccountId)} -> ${accountNameById(tx.destinationAccountId)}`
        : accountNameById(tx.sourceAccountId || tx.destinationAccountId),
      String(tx.amount),
      tx.currency,
      tx.status,
    ]);
    const csv = formatCsvWithBom([header, ...rows]);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `so-thu-chi-da-chon-${chosen.length}-dong.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleRowSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const executeConfirmedDelete = async () => {
    if (!deleteConfirm) return;
    setIsDeleting(true);
    try {
      if (deleteConfirm.mode === 'all' && onDeleteAllTransactions) {
        await onDeleteAllTransactions();
        setSelectedIds(new Set());
      } else if (deleteConfirm.mode === 'ids' && onDeleteTransactions) {
        await onDeleteTransactions(deleteConfirm.ids);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          deleteConfirm.ids.forEach((id) => next.delete(id));
          return next;
        });
      }
      setDeleteConfirm(null);
      setDetailTx(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const openModalWithType = (type: TransactionType, fxMode = false, loanMode = false) => {
    setEditingTx(null);
    setTxType(fxMode ? 'transfer' : loanMode ? 'expense' : type);
    setIsFxMode(fxMode);
    setIsLoanMode(loanMode);
    setLoanFlowKind('lend');
    setAmount('');
    const wsCurr = workspace.currency;
    const defTarget: CurrencyCode = wsCurr === 'VND' ? 'USD' : 'VND';
    setTxCurrency(wsCurr);
    setTargetCurrency(defTarget);
    setFxRate(numberToInputString(getExchangeRate(wsCurr, defTarget), { allowDecimal: true }));
    setDate(defaultTxDate);
    setSourceId(activeAccounts[0]?.id || '');
    setDestId(activeAccounts[1]?.id || activeAccounts[0]?.id || '');
    setCategory(
      fxMode
        ? 'Đổi tiền tệ (FX)'
        : loanMode
        ? 'Cho vay'
        : type === 'income'
        ? 'Lương chính thức'
        : type === 'transfer'
        ? 'Chuyển khoản nội bộ'
        : 'Ăn uống & Thực phẩm'
    );
    setDescription('');
    setCounterparty('');
    setCostCenter('');
    setProject('');
    setAttachmentName('');
    setAmountError('');
    setDescError('');
    setAccountError('');
    setSaveFeedback(null);
    setIsModalOpen(true);
  };

  const openEditDraft = (tx: Transaction) => {
    setEditingTx(tx);
    setTxType(tx.type);
    const wasFx = tx.tags.includes('fx-exchange');
    const wasLoan = isLoanFlowTransaction(tx);
    setIsFxMode(wasFx);
    setIsLoanMode(wasLoan);
    if (wasLoan) {
      const matchedOpt = LOAN_FLOW_OPTIONS.find(
        (o) => tx.tags.includes(o.id) || tx.category.trim().toLowerCase() === o.category.toLowerCase()
      );
      setLoanFlowKind(matchedOpt?.id || (tx.type === 'income' ? 'collect_lend' : 'lend'));
    }
    const editCurr = tx.originalCurrency ?? tx.currency;
    const allowEditDec = editCurr !== 'VND' && editCurr !== 'JPY';
    setAmount(numberToInputString(tx.originalAmount ?? tx.amount, { allowDecimal: allowEditDec }));
    setTxCurrency(editCurr);
    setTargetCurrency(tx.targetCurrency ?? (workspace.currency === 'VND' ? 'USD' : 'VND'));
    setFxRate(
      numberToInputString(
        tx.exchangeRate ?? getExchangeRate(editCurr, workspace.currency),
        { allowDecimal: true }
      )
    );
    setDate(tx.date);
    setSourceId(tx.sourceAccountId || activeAccounts[0]?.id || '');
    setDestId(tx.destinationAccountId || activeAccounts[1]?.id || activeAccounts[0]?.id || '');
    setCategory(tx.category);
    setDescription(tx.description);
    setCounterparty(tx.counterparty);
    setCostCenter(tx.costCenter || '');
    setProject(tx.project || '');
    setAttachmentName(tx.attachmentName || '');
    setAmountError('');
    setDescError('');
    setAccountError('');
    setSaveFeedback(null);
    setDetailTx(null);
    setIsModalOpen(true);
  };

  const saveTransaction = (targetStatus: 'posted' | 'draft') => {
    setAmountError('');
    setDescError('');
    setAccountError('');

    setSaveFeedback(null);

    const numericAmount = parseNumericInput(amount);
    if (!numericAmount || numericAmount <= 0) {
      const msg = isVi ? 'Không thể ghi sổ: số tiền phải lớn hơn 0.' : 'Cannot save: amount must be positive.';
      setAmountError(isVi ? 'Số tiền phải > 0.' : 'Amount must be positive.');
      setSaveFeedback({ tone: 'error', message: msg });
      return;
    }

    const wsCurr = workspace.currency;
    if (isFxMode) {
      if (sourceId === destId && txCurrency === targetCurrency) {
        const msg = isVi ? 'Chọn tài khoản hoặc tiền tệ khác nhau để quy đổi.' : 'Choose different currencies or accounts.';
        setAccountError(msg);
        setSaveFeedback({ tone: 'error', message: msg });
        return;
      }
      const parsedFxRate = parseNumericInput(fxRate);
      const rate = parsedFxRate > 0 ? parsedFxRate : getExchangeRate(txCurrency, targetCurrency);
      const converted = convertCurrency(numericAmount, txCurrency, targetCurrency, rate);
      const wsAmount = txCurrency === wsCurr ? numericAmount : convertCurrency(numericAmount, txCurrency, wsCurr);

      const payload: Omit<Transaction, 'id'> = {
        date,
        type: 'transfer',
        amount: wsAmount,
        currency: wsCurr,
        originalAmount: numericAmount,
        originalCurrency: txCurrency,
        exchangeRate: rate,
        targetCurrency,
        convertedAmount: converted,
        sourceAccountId: sourceId,
        destinationAccountId: destId,
        category: category.trim() || 'Đổi tiền tệ (FX)',
        description:
          description.trim() ||
          `${isVi ? 'Đổi tiền' : 'FX'} ${formatCurrency(numericAmount, txCurrency)} → ${formatCurrency(converted, targetCurrency)}`,
        counterparty: counterparty.trim() || (isVi ? 'Quy đổi ngoại tệ' : 'FX Desk'),
        referenceNumber: editingTx?.referenceNumber || `FX-${Date.now().toString().slice(-6)}`,
        status: targetStatus,
        attachmentName: attachmentName.trim() || undefined,
        tags: ['transfer', 'fx-exchange'],
      };

      const wasEditing = Boolean(editingTx);
      if (editingTx && onUpdateTransaction) {
        onUpdateTransaction({ ...editingTx, ...payload });
      } else {
        onAddTransaction(payload);
      }
      setEditingTx(null);
      setAmount('');
      setDescription('');
      setCounterparty('');
      setAttachmentName('');
      if (wasEditing) {
        setSaveFeedback(null);
        setIsModalOpen(false);
        return;
      }
      setSaveFeedback({
        tone: 'success',
        message: isVi
          ? `${targetStatus === 'draft' ? 'Đã lưu nháp' : 'Đã ghi sổ'} đổi tiền ${formatCurrency(numericAmount, txCurrency, numberFormat)} → ${formatCurrency(converted, targetCurrency, numberFormat)}. Bạn có thể tiếp tục ghi giao dịch khác.`
          : `${targetStatus === 'draft' ? 'Saved draft' : 'Posted'} FX ${formatCurrency(numericAmount, txCurrency, numberFormat)} → ${formatCurrency(converted, targetCurrency, numberFormat)}.`,
      });
      return;
    }

    if (txType === 'transfer' && sourceId === destId) {
      const msg = isVi ? 'Tài khoản nguồn và đích phải khác nhau.' : 'Source and destination accounts must differ.';
      setAccountError(msg);
      setSaveFeedback({ tone: 'error', message: msg });
      return;
    }

    const isForeign = txCurrency !== wsCurr;
    const parsedFxRate = parseNumericInput(fxRate);
    const rate = isForeign ? (parsedFxRate > 0 ? parsedFxRate : getExchangeRate(txCurrency, wsCurr)) : 1;
    const ledgerAmount = isForeign ? convertCurrency(numericAmount, txCurrency, wsCurr, rate) : numericAmount;
    const finalDescription = description.trim() || category;

    const loanOpt = isLoanMode ? LOAN_FLOW_OPTIONS.find((o) => o.id === loanFlowKind) || LOAN_FLOW_OPTIONS[0] : null;
    const effectiveTxType: TransactionType = loanOpt ? loanOpt.txType : txType;
    const effectiveCategory = loanOpt ? loanOpt.category : category;
    const baseTags = isForeign ? [effectiveTxType, 'multi-currency'] : [effectiveTxType];
    const finalTags = loanOpt ? [...baseTags, LOAN_FLOW_TAG, loanOpt.id] : baseTags;

    const payload: Omit<Transaction, 'id'> = {
      date,
      type: effectiveTxType,
      amount: ledgerAmount,
      currency: wsCurr,
      originalAmount: isForeign ? numericAmount : undefined,
      originalCurrency: isForeign ? txCurrency : undefined,
      exchangeRate: isForeign ? rate : undefined,
      sourceAccountId:
        effectiveTxType === 'expense' || effectiveTxType === 'transfer' || effectiveTxType === 'adjustment'
          ? sourceId
          : undefined,
      destinationAccountId:
        effectiveTxType === 'income' || effectiveTxType === 'refund' || effectiveTxType === 'transfer'
          ? destId
          : undefined,
      category: effectiveCategory,
      description: finalDescription || effectiveCategory,
      counterparty: counterparty.trim() || (effectiveTxType === 'transfer' ? 'Nội bộ' : loanOpt ? (isVi ? 'Đối tác vay' : 'Loan party') : 'Cá nhân'),
      referenceNumber: editingTx?.referenceNumber || `${loanOpt ? 'LN' : 'TX'}-${Date.now().toString().slice(-6)}`,
      status: targetStatus,
      costCenter: costCenter.trim() || undefined,
      project: project.trim() || undefined,
      attachmentName: attachmentName.trim() || undefined,
      tags: finalTags,
    };

    const wasEditing = Boolean(editingTx);
    if (editingTx && onUpdateTransaction) {
      onUpdateTransaction({ ...editingTx, ...payload });
    } else {
      onAddTransaction(payload);
    }
    setEditingTx(null);
    setAmount('');
    setDescription('');
    setCounterparty('');
    setAttachmentName('');
    setCostCenter('');
    setProject('');
    if (wasEditing) {
      setSaveFeedback(null);
      setIsModalOpen(false);
      return;
    }
    setSaveFeedback({
      tone: 'success',
      message: isVi
        ? `${targetStatus === 'draft' ? 'Đã lưu nháp' : 'Đã ghi sổ'} ${effectiveCategory}: ${formatCurrency(numericAmount, txCurrency, numberFormat)} (${date}). Bạn có thể tiếp tục ghi giao dịch tiếp theo.`
        : `${targetStatus === 'draft' ? 'Saved draft' : 'Posted'} ${effectiveCategory}: ${formatCurrency(numericAmount, txCurrency, numberFormat)} (${date}).`,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveTransaction('posted');
  };

  const accountNameById = (id?: string) => {
    const acc = workspace.accounts.find((a) => a.id === id);
    return acc ? acc.name : '—';
  };

  const statusTone = (s: TransactionStatus) => {
    if (s === 'posted' || s === 'approved') return 'success';
    if (s === 'pending' || s === 'draft') return 'warning';
    if (s === 'rejected') return 'danger';
    return 'neutral';
  };

  const statusText = (s: TransactionStatus) => {
    const map: Record<TransactionStatus, string> = {
      draft: isVi ? 'Nháp' : 'Draft',
      pending: isVi ? 'Chờ duyệt' : 'Pending',
      approved: isVi ? 'Đã duyệt' : 'Approved',
      posted: isVi ? 'Đã ghi sổ' : 'Posted',
      reversed: isVi ? 'Đã đảo bút toán' : 'Reversed',
      rejected: isVi ? 'Từ chối' : 'Rejected',
    };
    return map[s];
  };

  const detailLinkedJournal = useMemo(() => {
    if (!detailTx) return null;
    if (detailTx.journalEntryId) {
      const existing = workspace.journalEntries.find((j) => j.id === detailTx.journalEntryId);
      if (existing) return existing;
    }
    return createJournalEntryFromTransaction(detailTx, workspace);
  }, [detailTx, workspace]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl sm:text-2xl font-semibold text-neutral-950 dark:text-white tracking-tight">
            {isVi ? 'Thu & Chi' : 'Ledger'}
          </h1>
          <InfoHint
            text={
              isVi
                ? 'Ghi chép thu chi từng tháng, tra cứu lịch sử và đồng bộ hai chiều với ví, tiết kiệm, đầu tư, vay.'
                : 'Record income, expenses, transfers, and view double-entry journals.'
            }
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onExportCsv && (
            <Button
              variant="outline"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={() => onExportCsv(periodScope === 'selected' ? dateRange : 'all')}
            >
              {isVi ? 'Xuất CSV' : 'Export CSV'}
            </Button>
          )}
          <Button variant="primary" size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => openModalWithType('expense')}>
            {isVi ? 'Ghi Thu / Chi' : 'Add Entry'}
          </Button>
        </div>
      </div>

      <DiscrepancyBanner
        discrepancies={discrepancies}
        language={language}
        numberFormat={numberFormat}
        onRecordAdjustment={(item: AccountDiscrepancy) => {
          const isExtra = item.diff > 0;
          openModalWithType(isExtra ? 'income' : 'expense');
          setTxCurrency(item.currency);
          const allowDec = item.currency !== 'VND' && item.currency !== 'JPY';
          setAmount(numberToInputString(Math.abs(item.diff), { allowDecimal: allowDec }));
          if (isExtra) setDestId(item.accountId);
          else setSourceId(item.accountId);
          setCategory(isExtra ? 'Thu khác' : 'Chi khác');
          setDescription(
            isVi
              ? `Điều chỉnh lệch số dư ví ${item.accountName}`
              : `Balance reconciliation for ${item.accountName}`
          );
        }}
        onReconcileOpening={
          onReconcileOpeningBalance
            ? (item) => onReconcileOpeningBalance(item.accountId, item.actualBalance - item.ledgerDelta)
            : undefined
        }
      />

      {/* Primary Segmented Mode Switcher: Theo tháng | Lịch | Sổ thu chi (matches screenshots 01/04/05) */}
      <div className="flex flex-col gap-3">
        <div className="inline-flex self-start items-center p-1 rounded-[12px] bg-[var(--app-surface-muted)] dark:bg-[#141D19] gap-1 max-w-full overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              if (dateRange.length >= 7) setSalaryMonth(dateRange.slice(0, 7));
              setLedgerMode('monthly');
            }}
            className={`h-8 px-4 rounded-[9px] text-xs sm:text-[13.5px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              ledgerMode === 'monthly'
                ? 'bg-[var(--app-surface)] dark:bg-[#1F2C26] text-neutral-950 dark:text-white shadow-[0_1px_3px_rgba(15,23,42,0.08)]'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            {isVi ? 'Theo tháng' : 'Monthly'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (dateRange.length >= 7) setSalaryMonth(dateRange.slice(0, 7));
              setLedgerMode('calendar');
            }}
            className={`h-8 px-4 rounded-[9px] text-xs sm:text-[13.5px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              ledgerMode === 'calendar'
                ? 'bg-[var(--app-surface)] dark:bg-[#1F2C26] text-neutral-950 dark:text-white shadow-[0_1px_3px_rgba(15,23,42,0.08)]'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            {isVi ? 'Lịch' : 'Calendar'}
          </button>
          <button
            type="button"
            onClick={() => setLedgerMode('total')}
            className={`h-8 px-4 rounded-[9px] text-xs sm:text-[13.5px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              ledgerMode === 'total'
                ? 'bg-[var(--app-surface)] dark:bg-[#1F2C26] text-neutral-950 dark:text-white shadow-[0_1px_3px_rgba(15,23,42,0.08)]'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            {isVi ? 'Sổ thu chi' : 'All Ledger'}
          </button>
        </div>

        {ledgerMode === 'total' && (
          <SegmentedTabs
            activeId={activeTab}
            onChange={(id) => setActiveTab(id as 'all' | 'recurring' | 'import')}
            tabs={[
              { id: 'all', label: isVi ? 'Danh sách' : 'List', count: filtered.length },
              { id: 'recurring', label: isVi ? 'Định kỳ hằng tháng' : 'Recurring', count: workspace.recurringRules.length },
              { id: 'import', label: isVi ? 'Nhập CSV' : 'Import CSV' },
            ]}
          />
        )}
      </div>

      {ledgerMode === 'monthly' ? (
        <SalaryMonthlyPanel
          workspace={workspace}
          language={language}
          numberFormat={numberFormat}
          monthPrefix={salaryMonth}
          onChangeMonth={(nextMonth) => {
            setSalaryMonth(nextMonth);
            onChangeDateRange?.(nextMonth);
          }}
          onCopyAllocationFromPreviousMonth={onCopyAllocationFromPreviousMonth}
          onToggleCompletedCategory={onToggleCompletedCategory}
          onOpenBudgets={onOpenBudgets}
          onSelectTx={(tx) => setDetailTx(tx)}
          onEditTx={onUpdateTransaction ? (tx) => openEditDraft(tx) : undefined}
          onAddExpense={(defaultCat) => {
            openModalWithType('expense');
            if (defaultCat) setCategory(defaultCat);
          }}
          onAddIncome={() => openModalWithType('income')}
          onDeleteTx={
            onDeleteTransactions
              ? (tx) =>
                  setDeleteConfirm({
                    mode: 'ids',
                    ids: [tx.id],
                    label: `"${tx.description}" (${formatCurrency(tx.amount, tx.currency, numberFormat)})`,
                  })
              : undefined
          }
          accountNameById={accountNameById}
        />
      ) : ledgerMode === 'calendar' ? (
        <MonthlyCalendarPanel
          workspace={workspace}
          language={language}
          numberFormat={numberFormat}
          monthPrefix={salaryMonth}
          onChangeMonth={(nextMonth) => {
            setSalaryMonth(nextMonth);
            onChangeDateRange?.(nextMonth);
          }}
          onSelectTx={(tx) => setDetailTx(tx)}
          onAddExpense={(targetDate) => {
            openModalWithType('expense');
            if (targetDate) setDate(targetDate);
          }}
          onAddIncome={(targetDate) => {
            openModalWithType('income');
            if (targetDate) setDate(targetDate);
          }}
          onDeleteTx={
            onDeleteTransactions
              ? (tx) =>
                  setDeleteConfirm({
                    mode: 'ids',
                    ids: [tx.id],
                    label: `"${tx.description}" (${formatCurrency(tx.amount, tx.currency, numberFormat)})`,
                  })
              : undefined
          }
          accountNameById={accountNameById}
        />
      ) : (
        <>

          {activeTab === 'all' && (
        <>
          <Card padding="sm" className="space-y-3">
            {/* Quick filter chips */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: isVi ? 'Tất cả' : 'All' },
                    { id: 'expense', label: isVi ? 'Chỉ Chi' : 'Expense' },
                    { id: 'income', label: isVi ? 'Chỉ Thu' : 'Income' },
                    { id: 'internal', label: isVi ? 'Nội bộ' : 'Transfers' },
                    { id: 'csv', label: isVi ? 'Từ CSV' : 'CSV Import' },
                  ] as const
                ).map((chip) => {
                  const active = quickChip === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => {
                        setQuickChip(chip.id);
                        setTypeFilter('all');
                        setVisibleLimit(150);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                        active
                          ? 'bg-[var(--app-accent)] border-[var(--app-accent)] text-[#042B1E] dark:text-[#042117]'
                          : 'bg-[var(--app-surface)] dark:bg-[#111815] border-[var(--app-border)] text-neutral-700 dark:text-neutral-300 hover:bg-[var(--app-surface-muted)]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  {isVi ? 'Xóa bộ lọc' : 'Reset filters'}
                </button>
              )}
            </div>

            {/* Main filter controls */}
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isVi ? 'Tìm nội dung, danh mục, ví, mã...' : 'Search description, category, wallet...'}
                  aria-label={isVi ? 'Tìm kiếm giao dịch' : 'Search transactions'}
                  className="w-full h-10 sm:h-9 pl-9 pr-3 text-[16px] sm:text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white/50"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <DropdownSelect
                  size="sm"
                  value={periodScope}
                  onChange={(val) => {
                    setPeriodScope(val as 'selected' | 'all');
                    setFromDate('');
                    setToDate('');
                  }}
                  ariaLabel={isVi ? 'Phạm vi kỳ' : 'Period scope'}
                  options={[
                    { value: 'selected', label: isVi ? `Kỳ ${dateRange}` : `Period ${dateRange}` },
                    { value: 'all', label: isVi ? 'Tất cả lịch sử' : 'All history' },
                  ]}
                />

                <DropdownSelect
                  size="sm"
                  value={accountFilter}
                  onChange={setAccountFilter}
                  ariaLabel={isVi ? 'Lọc theo ví / tài khoản' : 'Filter by account'}
                  options={[
                    { value: 'all', label: isVi ? 'Mọi ví / TK' : 'All accounts' },
                    ...workspace.accounts.map((a) => ({
                      value: a.id,
                      label: a.name,
                    })),
                  ]}
                />

                <Button
                  variant={showAdvancedFilters || activeAdvancedCount > 0 ? 'primary' : 'outline'}
                  size="sm"
                  icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                  onClick={() => setShowAdvancedFilters((v) => !v)}
                >
                  {isVi ? 'Lọc nâng cao' : 'Filters'}
                  {activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}
                </Button>
              </div>
            </div>

            {/* Collapsible Advanced Filters */}
            {showAdvancedFilters && (
              <div className="pt-3 border-t border-[var(--app-border-subtle)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <SelectField
                  label={isVi ? 'Danh mục' : 'Category'}
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  options={[
                    { value: 'all', label: isVi ? 'Tất cả danh mục' : 'All categories' },
                    ...availableCategories.map((c) => ({ value: c, label: c })),
                  ]}
                />
                <SelectField
                  label={isVi ? 'Trạng thái' : 'Status'}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | TransactionStatus)}
                  options={[
                    { value: 'all', label: isVi ? 'Mọi trạng thái' : 'All statuses' },
                    { value: 'posted', label: isVi ? 'Đã ghi sổ' : 'Posted' },
                    { value: 'pending', label: isVi ? 'Chờ duyệt' : 'Pending' },
                    { value: 'draft', label: isVi ? 'Nháp' : 'Draft' },
                    { value: 'reversed', label: isVi ? 'Đã đảo' : 'Reversed' },
                  ]}
                />
                <SelectField
                  label={isVi ? 'Loại chi tiết' : 'Exact type'}
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
                  options={[
                    { value: 'all', label: isVi ? 'Mọi loại' : 'All types' },
                    { value: 'expense', label: isVi ? 'Chi' : 'Expense' },
                    { value: 'income', label: isVi ? 'Thu' : 'Income' },
                    { value: 'transfer', label: isVi ? 'Chuyển nội bộ' : 'Transfer' },
                    { value: 'refund', label: isVi ? 'Hoàn tiền' : 'Refund' },
                  ]}
                />
                <SelectField
                  label={isVi ? 'Sắp xếp' : 'Sort'}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                  options={[
                    { value: 'date_desc', label: isVi ? 'Mới nhất trước' : 'Newest first' },
                    { value: 'date_asc', label: isVi ? 'Cũ nhất trước' : 'Oldest first' },
                    { value: 'amount_desc', label: isVi ? 'Số tiền giảm dần' : 'Amount high → low' },
                    { value: 'amount_asc', label: isVi ? 'Số tiền tăng dần' : 'Amount low → high' },
                  ]}
                />
                <InputField
                  label={isVi ? 'Từ ngày' : 'From date'}
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
                <InputField
                  label={isVi ? 'Đến ngày' : 'To date'}
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
                <MoneyInput
                  label={isVi ? 'Số tiền tối thiểu' : 'Min amount'}
                  value={minAmount}
                  onValueChange={(val) => setMinAmount(val)}
                  placeholder="0"
                />
                <MoneyInput
                  label={isVi ? 'Số tiền tối đa' : 'Max amount'}
                  value={maxAmount}
                  onValueChange={(val) => setMaxAmount(val)}
                  placeholder="∞"
                />
              </div>
            )}

            {/* Filter-aware / Selection-aware Totals Strip */}
            <div
              className={`pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs transition-colors ${
                selectedTotals.count > 0
                  ? 'border-[var(--app-accent)]/30 bg-[var(--app-accent-soft)]/50 dark:bg-sky-950/30 -mx-4 px-4 -mb-4 pb-3 rounded-b-[10px]'
                  : 'border-neutral-100 dark:border-neutral-900'
              }`}
            >
              {selectedTotals.count > 0 ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-neutral-700 dark:text-neutral-200">
                  <span className="font-sans font-semibold text-[var(--app-accent)]">
                    {isVi
                      ? `Đã chọn ${selectedTotals.count.toLocaleString(numberFormat)} / ${filtered.length.toLocaleString(numberFormat)} dòng`
                      : `Selected ${selectedTotals.count} / ${filtered.length}`}
                  </span>
                  <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {isVi ? 'Thu' : 'In'}: +{formatCurrency(selectedTotals.income, workspace.currency, numberFormat)}
                  </span>
                  <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                  <span className="text-neutral-900 dark:text-neutral-100">
                    {isVi ? 'Chi' : 'Out'}: -{formatCurrency(selectedTotals.expense, workspace.currency, numberFormat)}
                  </span>
                  <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                  <span className={selectedTotals.net >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-red-600 dark:text-red-400 font-semibold'}>
                    {isVi ? 'Ròng' : 'Net'}: {selectedTotals.net >= 0 ? '+' : ''}
                    {formatCurrency(selectedTotals.net, workspace.currency, numberFormat)}
                  </span>
                  {selectedTotals.transferCount > 0 && (
                    <>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="text-sky-600 dark:text-sky-400">
                        {isVi ? 'Nội bộ' : 'Transfer'}: {formatCurrency(selectedTotals.transferTotal, workspace.currency, numberFormat)}
                      </span>
                    </>
                  )}
                  {selectedTotals.loanCount > 0 && (
                    <>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="text-amber-600 dark:text-amber-400">
                        {isVi ? 'Vay/Cho vay' : 'Loan flows'}: +{formatCurrency(selectedTotals.loanInflow, workspace.currency, numberFormat)} / -{formatCurrency(selectedTotals.loanOutflow, workspace.currency, numberFormat)}
                      </span>
                    </>
                  )}
                  <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                  <span className="font-semibold text-neutral-950 dark:text-white">
                    {isVi ? 'Tổng tiền đã chọn' : 'Selected total'}: {formatCurrency(selectedTotals.grossTotal, workspace.currency, numberFormat)}
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                  <span className="font-sans font-medium text-neutral-900 dark:text-white">
                    {filtered.length.toLocaleString(numberFormat)} {isVi ? 'dòng' : 'rows'}
                  </span>
                  {quickChip === 'expense' || typeFilter === 'expense' ? (
                    <>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="font-sans text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {isVi ? 'Lọc: Chỉ Chi' : 'Filter: Expense'}
                      </span>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="text-neutral-900 dark:text-neutral-100 font-semibold">
                        {isVi ? 'Tổng chi' : 'Total out'}: -{formatCurrency(filteredTotals.expense, workspace.currency, numberFormat)}
                      </span>
                      {filteredTotals.expenseCount > 0 && (
                        <>
                          <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                          <span className="text-neutral-500 dark:text-neutral-400">
                            {isVi ? 'TB/khoản' : 'Avg'}: {formatCurrency(filteredTotals.avgExpense, workspace.currency, numberFormat)}
                          </span>
                        </>
                      )}
                    </>
                  ) : quickChip === 'income' || typeFilter === 'income' ? (
                    <>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="font-sans text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        {isVi ? 'Lọc: Chỉ Thu' : 'Filter: Income'}
                      </span>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        {isVi ? 'Tổng thu' : 'Total in'}: +{formatCurrency(filteredTotals.income, workspace.currency, numberFormat)}
                      </span>
                      {filteredTotals.incomeCount > 0 && (
                        <>
                          <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                          <span className="text-neutral-500 dark:text-neutral-400">
                            {isVi ? 'TB/khoản' : 'Avg'}: {formatCurrency(filteredTotals.avgIncome, workspace.currency, numberFormat)}
                          </span>
                        </>
                      )}
                    </>
                  ) : quickChip === 'internal' || typeFilter === 'transfer' ? (
                    <>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="font-sans text-[11px] font-medium text-sky-600 dark:text-sky-400">
                        {isVi ? 'Lọc: Chuyển nội bộ' : 'Filter: Internal'}
                      </span>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="text-neutral-900 dark:text-neutral-100 font-semibold">
                        {isVi ? 'Tổng luân chuyển' : 'Moved'}: {formatCurrency(filteredTotals.transferTotal, workspace.currency, numberFormat)}
                      </span>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="font-sans text-neutral-500 dark:text-neutral-400">
                        {isVi ? 'Không tính vào Thu/Chi ròng' : 'Excluded from net cashflow'}
                      </span>
                    </>
                  ) : (
                    <>
                      {quickChip === 'csv' && (
                        <>
                          <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                          <span className="font-sans text-[11px] font-medium text-[var(--app-accent)]">
                            {isVi ? `Lọc: Từ CSV (${filteredTotals.csvCount})` : `Filter: CSV (${filteredTotals.csvCount})`}
                          </span>
                        </>
                      )}
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {isVi ? 'Thu' : 'In'}: +{formatCurrency(filteredTotals.income, workspace.currency, numberFormat)}
                      </span>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className="text-neutral-900 dark:text-neutral-100">
                        {isVi ? 'Chi' : 'Out'}: -{formatCurrency(filteredTotals.expense, workspace.currency, numberFormat)}
                      </span>
                      <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                      <span className={filteredTotals.net >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-red-600 dark:text-red-400 font-semibold'}>
                        {isVi ? 'Ròng' : 'Net'}: {filteredTotals.net >= 0 ? '+' : ''}
                        {formatCurrency(filteredTotals.net, workspace.currency, numberFormat)}
                      </span>
                      {filteredTotals.transferCount > 0 && (
                        <>
                          <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                          <span className="text-sky-600 dark:text-sky-400">
                            {isVi ? 'Nội bộ' : 'Transfer'}: {formatCurrency(filteredTotals.transferTotal, workspace.currency, numberFormat)}
                          </span>
                        </>
                      )}
                      {filteredTotals.loanCount > 0 && (
                        <>
                          <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                          <span className="text-amber-600 dark:text-amber-400">
                            {isVi ? 'Vay/Cho vay' : 'Loan flows'}: +{formatCurrency(filteredTotals.loanInflow, workspace.currency, numberFormat)} / -{formatCurrency(filteredTotals.loanOutflow, workspace.currency, numberFormat)}
                          </span>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}

              {selectedTotals.count === 0 && filtered.length > 0 && (
                <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
                  {isVi ? 'Chọn dòng để xem tổng & thao tác xóa' : 'Select rows to sum or delete'}
                </span>
              )}
            </div>
          </Card>

          {/* Bulk Selection Action Bar (only shown after clicking row/checkbox) */}
          {validSelectedIds.length > 0 && (
            <div className="rounded-xl border border-[var(--app-accent)]/35 dark:border-sky-500/40 bg-[var(--app-accent-soft)]/70 dark:bg-sky-950/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-neutral-900 dark:text-sky-100 font-medium">
                <span>
                  {isVi
                    ? `Đã chọn ${validSelectedIds.length.toLocaleString(numberFormat)} giao dịch`
                    : `${validSelectedIds.length} selected`}
                </span>
                {isCloudMode && onDeleteTransactions && (
                  <span className="text-neutral-600 dark:text-sky-200/80 font-normal">
                    · {isVi ? 'Xóa sẽ đồng bộ ngay trên Supabase' : 'Delete syncs to Supabase'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button variant="outline" size="sm" onClick={invertSelection}>
                  {isVi ? 'Đảo chọn' : 'Invert'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Download className="w-3.5 h-3.5" />}
                  onClick={exportSelectedRowsCsv}
                >
                  {isVi ? 'Xuất CSV' : 'Export CSV'}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setSelectedIds(new Set())}>
                  {isVi ? 'Bỏ chọn' : 'Clear'}
                </Button>
                {onDeleteTransactions && (
                  <Button
                    variant="danger"
                    size="sm"
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() =>
                      setDeleteConfirm({
                        mode: 'ids',
                        ids: validSelectedIds,
                        label: isVi
                          ? `${validSelectedIds.length.toLocaleString(numberFormat)} giao dịch đã chọn`
                          : `${validSelectedIds.length} selected transactions`,
                      })
                    }
                  >
                    {isVi ? `Xóa ${validSelectedIds.length.toLocaleString(numberFormat)} dòng` : `Delete ${validSelectedIds.length}`}
                  </Button>
                )}
                {onDeleteAllTransactions && workspace.transactions.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteConfirm({
                        mode: 'all',
                        ids: [],
                        label: isVi
                          ? `toàn bộ ${workspace.transactions.length.toLocaleString(numberFormat)} giao dịch`
                          : `all ${workspace.transactions.length} transactions`,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isVi ? 'Xóa toàn bộ' : 'Clear all'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Inline Edit Validation Notice */}
          {inlineError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {inlineError}
              </span>
              <button
                type="button"
                onClick={() => setInlineError('')}
                className="text-rose-500 hover:text-rose-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Excel Column Filter Bar */}
          {activeExcelFilterCount > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-neutral-500 dark:text-neutral-400 font-medium">
                {isVi ? 'Đang lọc theo cột:' : 'Column filters:'}
              </span>
              {(Object.entries(columnFilters) as [ExcelColumnKey, string[] | undefined][])
                .filter(([, vals]) => Array.isArray(vals))
                .map(([col, vals]) => {
                  const colLabels: Record<ExcelColumnKey, string> = {
                    date: isVi ? 'Ngày' : 'Date',
                    group: isVi ? 'Nhóm' : 'Group',
                    category: isVi ? 'Danh mục' : 'Category',
                    amount: isVi ? 'Số tiền' : 'Amount',
                    account: isVi ? 'Tài khoản' : 'Account',
                    note: isVi ? 'Ghi chú' : 'Note',
                  };
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => handleSetColumnFilter(col, undefined)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--app-accent-soft)] text-[var(--app-accent-soft-fg)] font-semibold hover:brightness-95 cursor-pointer"
                    >
                      <span>
                        {colLabels[col]} ({vals?.length ?? 0})
                      </span>
                      <X className="w-3 h-3" />
                    </button>
                  );
                })}
              <button
                type="button"
                onClick={() => {
                  setColumnFilters({});
                  setExcelSort(null);
                }}
                className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white underline cursor-pointer ml-1"
              >
                {isVi ? 'Xóa lọc cột' : 'Clear column filters'}
              </button>
            </div>
          )}

          {filtered.length === 0 ? (
            <EmptyState
              variant={hasAnyFilter ? 'search' : 'empty'}
              title={isVi ? 'Chưa có giao dịch phù hợp' : 'No matching transactions'}
              description={
                isVi
                  ? 'Thử xóa bộ lọc, chuyển sang "Tất cả lịch sử" hoặc ghi khoản mới.'
                  : 'Try resetting filters, switching to All history, or recording a new entry.'
              }
              actionLabel={hasAnyFilter ? (isVi ? 'Xóa bộ lọc' : 'Reset filters') : isVi ? 'Ghi chi tiêu mới' : 'New Expense'}
              onAction={() => (hasAnyFilter ? resetAllFilters() : openModalWithType('expense'))}
            />
          ) : (
            <Card padding="none" className="overflow-hidden">
              <div className="px-4 py-2 border-b border-[var(--app-border-subtle)] bg-[var(--app-bg)]/60 dark:bg-[#0D1411] flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                <span>
                  {isVi
                    ? 'Nhấp trực tiếp vào từng ô để sửa kiểu Excel · Enter để lưu · Tab để sang ô kế · Esc để hủy'
                    : 'Click any cell to edit inline (Excel-style) · Enter to save · Tab next · Esc cancel'}
                </span>
                <span className="hidden sm:inline font-medium text-neutral-400">
                  {isVi ? 'Nhấp biểu tượng phễu ở tiêu đề cột để lọc' : 'Click header funnel icon to filter'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#111815]">
                      <th className="py-2.5 pl-3.5 pr-1.5 w-9">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          aria-label={isVi ? 'Chọn tất cả giao dịch đang lọc' : 'Select all filtered'}
                          className="rounded border-neutral-300 dark:border-neutral-700 accent-[var(--app-accent)] cursor-pointer"
                        />
                      </th>
                      <th className="py-2.5 px-2.5 whitespace-nowrap">
                        <ExcelColumnFilter
                          column="date"
                          label={isVi ? 'Ngày' : 'Date'}
                          options={excelColumnOptions.date}
                          selectedValues={columnFilters.date}
                          sortDir={excelSort?.column === 'date' ? excelSort.direction : null}
                          isVi={isVi}
                          onApplyFilter={handleSetColumnFilter}
                          onSort={handleSetExcelSort}
                        />
                      </th>
                      <th className="py-2.5 px-2.5 whitespace-nowrap">
                        <ExcelColumnFilter
                          column="group"
                          label={isVi ? 'Nhóm' : 'Group'}
                          options={excelColumnOptions.group}
                          selectedValues={columnFilters.group}
                          sortDir={excelSort?.column === 'group' ? excelSort.direction : null}
                          isVi={isVi}
                          onApplyFilter={handleSetColumnFilter}
                          onSort={handleSetExcelSort}
                        />
                      </th>
                      <th className="py-2.5 px-2.5 whitespace-nowrap">
                        <ExcelColumnFilter
                          column="category"
                          label={isVi ? 'Danh mục' : 'Category'}
                          options={excelColumnOptions.category}
                          selectedValues={columnFilters.category}
                          sortDir={excelSort?.column === 'category' ? excelSort.direction : null}
                          isVi={isVi}
                          onApplyFilter={handleSetColumnFilter}
                          onSort={handleSetExcelSort}
                        />
                      </th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                        <ExcelColumnFilter
                          column="amount"
                          label={isVi ? 'Số tiền' : 'Amount'}
                          align="right"
                          options={excelColumnOptions.amount}
                          selectedValues={columnFilters.amount}
                          sortDir={excelSort?.column === 'amount' ? excelSort.direction : null}
                          isVi={isVi}
                          onApplyFilter={handleSetColumnFilter}
                          onSort={handleSetExcelSort}
                          formatOption={(val) =>
                            formatCurrency(Number(val) || 0, workspace.currency, numberFormat)
                          }
                        />
                      </th>
                      <th className="py-2.5 px-2.5 whitespace-nowrap">
                        <ExcelColumnFilter
                          column="account"
                          label={isVi ? 'Tài khoản' : 'Account'}
                          options={excelColumnOptions.account}
                          selectedValues={columnFilters.account}
                          sortDir={excelSort?.column === 'account' ? excelSort.direction : null}
                          isVi={isVi}
                          onApplyFilter={handleSetColumnFilter}
                          onSort={handleSetExcelSort}
                        />
                      </th>
                      <th className="py-2.5 px-2.5">
                        <ExcelColumnFilter
                          column="note"
                          label={isVi ? 'Ghi chú' : 'Note'}
                          options={excelColumnOptions.note}
                          selectedValues={columnFilters.note}
                          sortDir={excelSort?.column === 'note' ? excelSort.direction : null}
                          isVi={isVi}
                          onApplyFilter={handleSetColumnFilter}
                          onSort={handleSetExcelSort}
                        />
                      </th>
                      <th className="py-2.5 pl-1.5 pr-3 text-right w-12">
                        <span className="sr-only">{isVi ? 'Chi tiết' : 'Details'}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="text-[13px] divide-y divide-[var(--app-border-subtle)]">
                    {filtered.slice(0, visibleLimit).map((tx) => {
                      const isSelected = selectedIds.has(tx.id);
                      const groupKey = getTransactionGroupKey(tx);
                      const groupLabel = getTransactionGroupLabel(tx, isVi);
                      const signedAmt = getSignedTransactionAmount(tx, accountFilter);
                      const isPos = signedAmt > 0;
                      const accountText =
                        tx.type === 'transfer'
                          ? `${accountNameById(tx.sourceAccountId)} → ${accountNameById(tx.destinationAccountId)}`
                          : accountNameById(tx.sourceAccountId || tx.destinationAccountId);
                      const noteText =
                        tx.description && tx.description.trim().toLowerCase() !== tx.category.trim().toLowerCase()
                          ? tx.description
                          : '';

                      const isEditing = (f: ExcelColumnKey) =>
                        editingCell?.txId === tx.id && editingCell?.field === f;

                      const groupBadgeClass =
                        groupKey === 'income'
                          ? 'bg-[#DCF7EC] text-[#047857] dark:bg-emerald-500/20 dark:text-emerald-300'
                          : groupKey === 'expense'
                          ? 'bg-[#FEE2E2] text-[#DC2626] dark:bg-rose-500/20 dark:text-rose-300'
                          : 'bg-[#DBEAFE] text-[#1D4ED8] dark:bg-blue-500/20 dark:text-blue-300';

                      const editableCellClass = onUpdateTransaction
                        ? 'cursor-text hover:bg-[var(--app-accent-soft)]/35 dark:hover:bg-emerald-500/10 hover:shadow-[inset_0_0_0_1px_rgba(5,184,122,0.35)] transition-colors'
                        : '';

                      const inlineInputClass =
                        'w-full h-7 px-1.5 rounded-md bg-[var(--app-surface)] dark:bg-[#0B110E] text-[13px] text-neutral-950 dark:text-white border border-[var(--app-accent)] ring-2 ring-[var(--app-accent)]/25 focus:outline-none';

                      const categoryChoices = Array.from(
                        new Set([
                          tx.category,
                          ...(tx.type === 'income' || tx.type === 'refund'
                            ? incomeCategoryOptions
                            : expenseCategoryOptions),
                          ...(tx.type === 'transfer' ? ['Chuyển khoản nội bộ', 'Gửi tiết kiệm', 'Thu hồi cho vay', 'Cho vay'] : []),
                        ].filter(Boolean))
                      );

                      return (
                        <tr
                          key={tx.id}
                          aria-selected={isSelected}
                          className={`transition-colors ${
                            isSelected
                              ? 'bg-[var(--app-accent-soft)]/45 dark:bg-emerald-500/12 shadow-[inset_3px_0_0_0_var(--app-accent)]'
                              : 'bg-[var(--app-surface)] dark:bg-[#111815] hover:bg-[var(--app-bg)]/80 dark:hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="py-2.5 pl-3.5 pr-1.5 align-middle">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleRowSelection(tx.id)}
                              aria-label={isVi ? `Chọn ${tx.description}` : `Select ${tx.description}`}
                              className="rounded border-neutral-300 dark:border-neutral-700 accent-[var(--app-accent)] cursor-pointer"
                            />
                          </td>

                          {/* Date Cell */}
                          <td
                            onClick={() => !isEditing('date') && startInlineEdit(tx, 'date')}
                            className={`py-2 px-2.5 whitespace-nowrap font-mono tabular-nums text-[12.5px] text-neutral-800 dark:text-neutral-200 align-middle min-w-[116px] ${
                              isEditing('date') ? 'py-1' : editableCellClass
                            }`}
                          >
                            {isEditing('date') ? (
                              <input
                                type="date"
                                autoFocus
                                value={inlineDraft}
                                onChange={(e) => setInlineDraft(e.target.value)}
                                onBlur={() => commitInlineEdit(tx, 'date')}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitInlineEdit(tx, 'date');
                                  else if (e.key === 'Tab') {
                                    e.preventDefault();
                                    commitInlineEdit(tx, 'date', undefined, true);
                                  } else if (e.key === 'Escape') cancelInlineEdit();
                                }}
                                className={`${inlineInputClass} font-mono text-xs`}
                              />
                            ) : (
                              tx.date
                            )}
                          </td>

                          {/* Group Cell */}
                          <td
                            onClick={() => !isEditing('group') && startInlineEdit(tx, 'group')}
                            className={`py-2 px-2.5 whitespace-nowrap align-middle min-w-[96px] ${
                              isEditing('group') ? 'py-1' : editableCellClass
                            }`}
                          >
                            {isEditing('group') ? (
                              <select
                                autoFocus
                                value={inlineDraft}
                                onChange={(e) => {
                                  const next = e.target.value;
                                  setInlineDraft(next);
                                  commitInlineEdit(tx, 'group', next);
                                }}
                                onBlur={() => commitInlineEdit(tx, 'group')}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') cancelInlineEdit();
                                  else if (e.key === 'Tab') {
                                    e.preventDefault();
                                    commitInlineEdit(tx, 'group', undefined, true);
                                  }
                                }}
                                className={inlineInputClass}
                              >
                                <option value="income">{isVi ? 'Thu' : 'Income'}</option>
                                <option value="expense">{isVi ? 'Chi' : 'Expense'}</option>
                                <option value="transfer">{isVi ? 'Tài sản' : 'Asset'}</option>
                              </select>
                            ) : (
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-bold whitespace-nowrap ${groupBadgeClass}`}
                              >
                                {groupLabel}
                              </span>
                            )}
                          </td>

                          {/* Category Cell */}
                          <td
                            onClick={() => !isEditing('category') && startInlineEdit(tx, 'category')}
                            className={`py-2 px-2.5 whitespace-nowrap text-neutral-900 dark:text-neutral-100 font-medium align-middle max-w-[200px] ${
                              isEditing('category') ? 'py-1 min-w-[175px]' : `truncate ${editableCellClass}`
                            }`}
                          >
                            {isEditing('category') ? (
                              <select
                                autoFocus
                                value={inlineDraft}
                                onChange={(e) => {
                                  const next = e.target.value;
                                  setInlineDraft(next);
                                  commitInlineEdit(tx, 'category', next);
                                }}
                                onBlur={() => commitInlineEdit(tx, 'category')}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') cancelInlineEdit();
                                  else if (e.key === 'Tab') {
                                    e.preventDefault();
                                    commitInlineEdit(tx, 'category', undefined, true);
                                  }
                                }}
                                className={inlineInputClass}
                              >
                                {categoryChoices.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              tx.category
                            )}
                          </td>

                          {/* Amount Cell */}
                          <td
                            onClick={() => !isEditing('amount') && startInlineEdit(tx, 'amount')}
                            className={`py-2 px-2.5 whitespace-nowrap text-right font-mono tabular-nums font-bold align-middle min-w-[138px] ${
                              isEditing('amount') ? 'py-1' : editableCellClass
                            }`}
                          >
                            {isEditing('amount') ? (
                              <input
                                type="text"
                                inputMode="numeric"
                                autoFocus
                                value={inlineDraft}
                                onChange={(e) => setInlineDraft(e.target.value)}
                                onBlur={() => commitInlineEdit(tx, 'amount')}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitInlineEdit(tx, 'amount');
                                  else if (e.key === 'Tab') {
                                    e.preventDefault();
                                    commitInlineEdit(tx, 'amount', undefined, true);
                                  } else if (e.key === 'Escape') cancelInlineEdit();
                                }}
                                className={`${inlineInputClass} text-right font-mono`}
                              />
                            ) : (
                              <>
                                <span
                                  className={
                                    isPos
                                      ? 'text-[#047857] dark:text-emerald-400'
                                      : tx.type === 'transfer'
                                      ? 'text-neutral-950 dark:text-neutral-100'
                                      : 'text-[#DC2626] dark:text-rose-400'
                                  }
                                >
                                  {signedAmt > 0 ? '+' : signedAmt < 0 ? '-' : ''}
                                  {formatCurrency(Math.abs(signedAmt), tx.currency, numberFormat)}
                                </span>
                                {tx.originalCurrency && tx.originalCurrency !== tx.currency && tx.originalAmount !== undefined && (
                                  <span className="block text-[10px] font-mono text-neutral-400 font-normal">
                                    {formatCurrency(tx.originalAmount, tx.originalCurrency, numberFormat)}
                                  </span>
                                )}
                              </>
                            )}
                          </td>

                          {/* Account Cell */}
                          <td
                            onClick={() => !isEditing('account') && startInlineEdit(tx, 'account')}
                            className={`py-2 px-2.5 whitespace-nowrap text-neutral-800 dark:text-neutral-200 align-middle max-w-[200px] ${
                              isEditing('account') ? 'py-1 min-w-[180px]' : `truncate ${editableCellClass}`
                            }`}
                          >
                            {isEditing('account') ? (
                              tx.type === 'transfer' ? (
                                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                  <select
                                    autoFocus
                                    value={inlineDraft}
                                    onChange={(e) => setInlineDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitInlineEdit(tx, 'account');
                                      else if (e.key === 'Escape') cancelInlineEdit();
                                    }}
                                    className={`${inlineInputClass} text-xs`}
                                  >
                                    {workspace.accounts.map((a) => (
                                      <option key={a.id} value={a.id}>
                                        {a.name}
                                      </option>
                                    ))}
                                  </select>
                                  <span className="text-neutral-400 text-xs">→</span>
                                  <select
                                    value={inlineDstDraft}
                                    onChange={(e) => setInlineDstDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitInlineEdit(tx, 'account');
                                      else if (e.key === 'Escape') cancelInlineEdit();
                                    }}
                                    className={`${inlineInputClass} text-xs`}
                                  >
                                    {workspace.accounts.map((a) => (
                                      <option key={a.id} value={a.id}>
                                        {a.name}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => commitInlineEdit(tx, 'account')}
                                    aria-label={isVi ? 'Lưu tài khoản' : 'Save account'}
                                    className="h-7 w-7 shrink-0 rounded-md bg-[var(--app-accent)] text-[#042B1E] flex items-center justify-center cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <select
                                  autoFocus
                                  value={inlineDraft}
                                  onChange={(e) => {
                                    const next = e.target.value;
                                    setInlineDraft(next);
                                    commitInlineEdit(tx, 'account', next);
                                  }}
                                  onBlur={() => commitInlineEdit(tx, 'account')}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') cancelInlineEdit();
                                    else if (e.key === 'Tab') {
                                      e.preventDefault();
                                      commitInlineEdit(tx, 'account', undefined, true);
                                    }
                                  }}
                                  className={inlineInputClass}
                                >
                                  {workspace.accounts.map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.name}
                                    </option>
                                  ))}
                                </select>
                              )
                            ) : (
                              accountText
                            )}
                          </td>

                          {/* Note Cell */}
                          <td
                            onClick={() => !isEditing('note') && startInlineEdit(tx, 'note')}
                            className={`py-2 px-2.5 text-neutral-500 dark:text-neutral-400 align-middle max-w-[240px] ${
                              isEditing('note') ? 'py-1 min-w-[180px]' : `truncate ${editableCellClass}`
                            }`}
                          >
                            {isEditing('note') ? (
                              <input
                                type="text"
                                autoFocus
                                value={inlineDraft}
                                onChange={(e) => setInlineDraft(e.target.value)}
                                onBlur={() => commitInlineEdit(tx, 'note')}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitInlineEdit(tx, 'note');
                                  else if (e.key === 'Tab') {
                                    e.preventDefault();
                                    commitInlineEdit(tx, 'note', undefined, true);
                                  } else if (e.key === 'Escape') cancelInlineEdit();
                                }}
                                placeholder={isVi ? 'Thêm ghi chú...' : 'Add note...'}
                                className={inlineInputClass}
                              />
                            ) : (
                              noteText
                            )}
                          </td>

                          {/* Detail Eye Action (only clean detail viewer at row end) */}
                          <td className="py-2 pl-1 pr-3 text-right whitespace-nowrap align-middle">
                            <button
                              type="button"
                              onClick={() => setDetailTx(tx)}
                              title={isVi ? 'Xem chi tiết & chỉnh sửa đầy đủ' : 'View details'}
                              aria-label={isVi ? `Xem chi tiết ${tx.description}` : `View details for ${tx.description}`}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-[var(--app-surface-muted)] transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {filtered.length > visibleLimit && (
                <div className="p-3 border-t border-[var(--app-border-subtle)] flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
                  <span>
                    {isVi
                      ? `Đang hiển thị ${visibleLimit.toLocaleString('vi-VN')} / ${filtered.length.toLocaleString('vi-VN')} giao dịch`
                      : `Showing ${visibleLimit} of ${filtered.length} transactions`}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setVisibleLimit((prev) => prev + 200)}
                  >
                    {isVi ? 'Xem thêm 200 dòng' : 'Load 200 more'}
                  </Button>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {activeTab === 'recurring' && (
        <Card padding="none" className="overflow-hidden">
          <div className="p-4 border-b border-neutral-200 dark:border-neutral-800">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              {isVi ? 'Khoản thu chi định kỳ hằng tháng' : 'Recurring Monthly Rules'}
            </h2>
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-900">
            {workspace.recurringRules.map((rule) => (
              <div key={rule.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center shrink-0 text-neutral-600 dark:text-neutral-300">
                    <Repeat className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-neutral-950 dark:text-white">{rule.title}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {rule.category} · {rule.counterparty} · {isVi ? 'Kỳ kế tiếp:' : 'Next run:'} {rule.nextRunDate}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono tabular-nums text-sm font-semibold text-neutral-950 dark:text-white">
                    {formatCurrency(rule.amount, workspace.currency, numberFormat)}
                  </span>
                  <Button
                    variant={rule.active ? 'outline' : 'secondary'}
                    size="sm"
                    onClick={() => onToggleRecurring(rule.id)}
                  >
                    {rule.active ? (isVi ? 'Đang bật' : 'Active') : isVi ? 'Tạm dừng' : 'Paused'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {activeTab === 'import' && (
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center shrink-0 text-neutral-800 dark:text-neutral-200">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
                  {isVi ? 'Nhập dữ liệu CSV thông minh' : 'Smart CSV Import'}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  {isVi
                    ? 'Hỗ trợ chuẩn (date, type, amount, category, note, wallet, user_id) và sao kê (Date, Description, Amount, Type, Category). Tự tạo ví mới, tự chống trùng và đồng bộ lên Supabase.'
                    : 'Supports (date, type, amount, category, note, wallet, user_id) and standard bank statement CSV exports with automatic wallet creation and deduplication.'}
                </p>
              </div>
            </div>

            {!isCloudMode ? (
              <div
                role="status"
                className="rounded-xl border border-amber-300/80 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/35 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    {isVi
                      ? 'Đang ở chế độ lưu trên trình duyệt (CHƯA nối Supabase)'
                      : 'Browser-only mode (Supabase NOT connected)'}
                  </p>
                  <p className="opacity-90 leading-relaxed">
                    {cloudConfigNotice ||
                      (isVi
                        ? 'Dữ liệu nhập CSV tại đây chỉ hiển thị trên trình duyệt này và KHÔNG ghi vào database Supabase cho đến khi bản web được build kèm VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.'
                        : 'Imported CSV rows stay only in this browser until built with Supabase environment variables.')}
                  </p>
                </div>
              </div>
            ) : cloudSyncError ? (
              <div
                role="alert"
                className="rounded-xl border border-red-300/80 dark:border-red-900/70 bg-red-50 dark:bg-red-950/35 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-900 dark:text-red-200"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-semibold">
                      {isVi ? 'Chưa đồng bộ được lên Supabase' : 'Supabase sync error'}
                    </p>
                    <p className="opacity-90 break-words">{cloudSyncError}</p>
                  </div>
                </div>
                {onForcePushToCloud && workspace.transactions.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pushingCloud}
                    icon={<RefreshCw className={`w-3.5 h-3.5 ${pushingCloud ? 'animate-spin' : ''}`} />}
                    onClick={async () => {
                      setPushingCloud(true);
                      try {
                        const res = await onForcePushToCloud();
                        setCsvOutcome({
                          importedCount: 0,
                          duplicateCount: 0,
                          createdWalletsCount: 0,
                          syncedToCloud: res.ok,
                          syncedTxCount: res.syncedTxCount,
                          totalTxCount: res.totalTxCount,
                          syncError: res.ok ? undefined : res.error,
                          dateRange: null,
                        });
                      } finally {
                        setPushingCloud(false);
                      }
                    }}
                  >
                    {isVi ? 'Thử đẩy lại' : 'Retry push'}
                  </Button>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                <div className="flex items-center gap-2">
                  <Cloud className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {isVi
                      ? `Đã kết nối Supabase${cloudHost ? ` (${cloudHost})` : ''} — sẵn sàng ghi vào user_ledgers & transactions.`
                      : `Connected to Supabase${cloudHost ? ` (${cloudHost})` : ''}.`}
                  </span>
                </div>
                {onForcePushToCloud && workspace.transactions.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pushingCloud}
                    icon={<RefreshCw className={`w-3.5 h-3.5 ${pushingCloud ? 'animate-spin' : ''}`} />}
                    onClick={async () => {
                      setPushingCloud(true);
                      try {
                        const res = await onForcePushToCloud();
                        setCsvOutcome({
                          importedCount: 0,
                          duplicateCount: 0,
                          createdWalletsCount: 0,
                          syncedToCloud: res.ok,
                          syncedTxCount: res.syncedTxCount,
                          totalTxCount: res.totalTxCount,
                          syncError: res.ok ? undefined : res.error,
                          dateRange: null,
                        });
                      } finally {
                        setPushingCloud(false);
                      }
                    }}
                  >
                    {isVi
                      ? `Đẩy ${workspace.transactions.length.toLocaleString(numberFormat)} dòng hiện có lên Supabase`
                      : `Push ${workspace.transactions.length} rows`}
                  </Button>
                )}
              </div>
            )}

            <div className="border-2 border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 text-center space-y-3">
              <p className="text-sm font-medium text-neutral-700 dark:text-neutral-200">
                {csvFileName
                  ? isVi
                    ? `Đang chọn: ${csvFileName}`
                    : `Selected: ${csvFileName}`
                  : isVi
                  ? 'Chọn tệp .csv từ máy tính hoặc điện thoại'
                  : 'Choose a .csv file from your device'}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi
                  ? 'Hệ thống đọc trước, hiển thị ví & số dòng trùng lặp để bạn kiểm tra trước khi nhập.'
                  : 'Previews detected wallets and duplicates before importing.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <label className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-xl bg-[var(--app-accent)] text-[var(--app-accent-fg)] text-xs font-medium cursor-pointer hover:opacity-90 transition-opacity">
                  <Upload className="w-4 h-4" />
                  <span>{csvFileName ? (isVi ? 'Chọn tệp khác' : 'Choose another file') : isVi ? 'Chọn tệp CSV từ máy' : 'Choose CSV File'}</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const text = await file.text();
                      setCsvOutcome(null);
                      setCsvImportMsg('');
                      setCsvFileName(file.name);
                      setCsvRawText(text);
                      const check = parseSmartFinanceCsv(text, workspace.currency, {
                        treatInternalTransferPairs: treatInternalPairs,
                      });
                      if (check.rows.length === 0) {
                        setCsvImportMsg(
                          isVi
                            ? 'Không đọc được giao dịch hợp lệ trong tệp CSV. Vui lòng kiểm tra cột date/ngày, amount/số tiền.'
                            : 'No valid transactions found in CSV. Check date and amount columns.'
                        );
                      }
                    }}
                  />
                </label>
                {csvRawText && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCsvFileName('');
                      setCsvRawText('');
                      setCsvImportMsg('');
                      setCsvOutcome(null);
                    }}
                  >
                    {isVi ? 'Hủy tệp' : 'Clear'}
                  </Button>
                )}
              </div>
              {csvImportMsg && (
                <p className="text-xs font-medium text-amber-700 dark:text-amber-400 pt-1">{csvImportMsg}</p>
              )}
            </div>

            {csvPreview && csvPreview.rows.length > 0 && (() => {
              const dupCount = csvPreview.rows.filter((r) => existingTxIdSet.has(r.id)).length;
              const freshCount = csvPreview.rows.length - dupCount;
              const newWalletCount = csvPreview.wallets.filter((w) => {
                const k = w.name.trim().toLowerCase().replace(/\s+/g, ' ');
                return !existingWalletKeySet.has(k === 'tiền mặt' || k === 'tien mat' ? 'cash' : k);
              }).length;

              return (
                <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#121212] p-4 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl bg-[var(--app-surface)] dark:bg-[#0a0a0a] border border-[var(--app-border)] p-3">
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{isVi ? 'Dòng hợp lệ' : 'Valid rows'}</p>
                      <p className="text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
                        {csvPreview.rows.length.toLocaleString(numberFormat)}
                      </p>
                      {csvPreview.dateRange && (
                        <p className="text-[10px] font-mono text-neutral-400 mt-0.5">
                          {csvPreview.dateRange.min} → {csvPreview.dateRange.max}
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl bg-[var(--app-surface)] dark:bg-[#0a0a0a] border border-[var(--app-border)] p-3">
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{isVi ? 'Sẽ nhập mới' : 'New to import'}</p>
                      <p className="text-base font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {freshCount.toLocaleString(numberFormat)}
                      </p>
                      {dupCount > 0 && (
                        <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5">
                          {isVi ? `Bỏ qua ${dupCount.toLocaleString(numberFormat)} trùng` : `${dupCount} duplicates skipped`}
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl bg-[var(--app-surface)] dark:bg-[#0a0a0a] border border-[var(--app-border)] p-3">
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{isVi ? 'Tổng thu (lọc nội bộ)' : 'Net Income'}</p>
                      <p className="text-sm font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                        {formatCurrency(csvPreview.totalIncome, workspace.currency, numberFormat)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--app-surface)] dark:bg-[#0a0a0a] border border-[var(--app-border)] p-3">
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{isVi ? 'Tổng chi (lọc nội bộ)' : 'Net Expense'}</p>
                      <p className="text-sm font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
                        {formatCurrency(csvPreview.totalExpense, workspace.currency, numberFormat)}
                      </p>
                    </div>
                  </div>

                  {csvPreview.wallets.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                        <Wallet className="w-3.5 h-3.5" />
                        <span>
                          {isVi
                            ? `Ví phát hiện trong file (${csvPreview.wallets.length} ví · ${newWalletCount} ví sẽ tự tạo mới)`
                            : `Detected wallets (${csvPreview.wallets.length} · ${newWalletCount} new)`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {csvPreview.wallets.map((w) => {
                          const k = w.name.trim().toLowerCase().replace(/\s+/g, ' ');
                          const exists = existingWalletKeySet.has(k === 'tiền mặt' || k === 'tien mat' ? 'cash' : k);
                          return (
                            <span
                              key={w.name}
                              className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0a0a0a] text-neutral-700 dark:text-neutral-200"
                            >
                              <span className="font-medium">{w.name}</span>
                              <span className="text-neutral-400">· {accountTypeLabel(w.inferredType)} ({w.count})</span>
                              {!exists && (
                                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                  {isVi ? '+ Mới' : '+ New'}
                                </span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {csvPreview.internalTransferRowCount > 0 && (
                    <label className="flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={treatInternalPairs}
                        onChange={(e) => setTreatInternalPairs(e.target.checked)}
                        className="mt-0.5 rounded border-neutral-300 dark:border-neutral-700"
                      />
                      <span>
                        {isVi
                          ? `Nhận diện ${csvPreview.internalTransferRowCount} dòng "Chuyển khoản nội bộ" để cập nhật đúng số dư từng ví nhưng không cộng nhầm vào tổng Thu / Chi tháng.`
                          : `Treat ${csvPreview.internalTransferRowCount} "internal transfer" rows as balance shifts excluded from monthly Income/Expense KPIs.`}
                      </span>
                    </label>
                  )}

                  {csvPreview.refundLikeRowCount > 0 && (
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-start gap-1.5">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        {isVi
                          ? `Phát hiện ${csvPreview.refundLikeRowCount} dòng thu có ghi chú "Expenses - ..." (hoàn tiền / chia tiền) — vẫn giữ nguyên là thu nhập để khớp tổng bảng tính của bạn.`
                          : `Found ${csvPreview.refundLikeRowCount} income rows noting "Expenses - ..." (reimbursements) — kept as income to match your sheet totals.`}
                      </span>
                    </p>
                  )}

                  {csvPreview.ignoredUserIdColumn && (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-start gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        {isVi
                          ? 'Bảo mật RLS: cột user_id trong file được bỏ qua hoàn toàn — toàn bộ dữ liệu sẽ gắn với tài khoản đang đăng nhập của bạn.'
                          : 'RLS protection: CSV user_id column is ignored; rows are bound to your active signed-in account.'}
                      </span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-200/80 dark:border-neutral-800">
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {csvPreview.skippedCount > 0
                        ? isVi
                          ? `Đã bỏ qua ${csvPreview.skippedCount} dòng không hợp lệ / số tiền = 0.`
                          : `Skipped ${csvPreview.skippedCount} invalid or zero-amount rows.`
                        : isVi
                        ? 'Sẵn sàng ghi sổ và tự tạo định khoản Nợ/Có.'
                        : 'Ready to post with double-entry journals.'}
                    </span>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={csvImporting || freshCount === 0}
                      icon={<Upload className="w-3.5 h-3.5" />}
                      onClick={async () => {
                        setCsvImporting(true);
                        try {
                          if (onBulkImportCsv) {
                            const res = await onBulkImportCsv(csvPreview);
                            setCsvOutcome({ ...res, dateRange: csvPreview.dateRange });
                          } else {
                            const fallbackRows = parseBankStatementCsv(
                              csvRawText,
                              workspace.currency,
                              activeAccounts[0]?.id
                            );
                            if (onImportTransactions) {
                              onImportTransactions(fallbackRows);
                            } else {
                              fallbackRows.forEach((tx) => onAddTransaction(tx));
                            }
                            setCsvOutcome({
                              importedCount: fallbackRows.length,
                              duplicateCount: 0,
                              createdWalletsCount: 0,
                              syncedToCloud: false,
                              dateRange: csvPreview.dateRange,
                            });
                          }
                        } finally {
                          setCsvImporting(false);
                        }
                      }}
                    >
                      {csvImporting
                        ? isVi
                          ? 'Đang nhập & đồng bộ...'
                          : 'Importing...'
                        : freshCount === 0
                        ? isVi
                          ? 'Không có dòng mới để nhập'
                          : 'Already imported'
                        : isCloudMode
                        ? isVi
                          ? `Nhập ${freshCount.toLocaleString(numberFormat)} giao dịch & đồng bộ Database`
                          : `Import ${freshCount} & sync Database`
                        : isVi
                        ? `Nhập ${freshCount.toLocaleString(numberFormat)} giao dịch`
                        : `Import ${freshCount} transactions`}
                    </Button>
                  </div>
                </div>
              );
            })()}

            {csvOutcome && (() => {
              const hasSyncError = Boolean(csvOutcome.syncError);
              const isLocalOnlyOutcome = !isCloudMode && !csvOutcome.syncedToCloud;
              const toneClass = hasSyncError
                ? 'border-red-300 dark:border-red-900/70 bg-red-50 dark:bg-red-950/35 text-red-900 dark:text-red-200'
                : isLocalOnlyOutcome
                ? 'border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200'
                : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200';
              const iconColor = hasSyncError
                ? 'text-red-600 dark:text-red-400'
                : isLocalOnlyOutcome
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400';

              return (
                <div className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${toneClass}`}>
                  <div className="space-y-1 text-xs min-w-0">
                    <p className="font-semibold flex items-center gap-1.5">
                      {hasSyncError || isLocalOnlyOutcome ? (
                        <AlertTriangle className={`w-4 h-4 shrink-0 ${iconColor}`} />
                      ) : (
                        <CheckCircle2 className={`w-4 h-4 shrink-0 ${iconColor}`} />
                      )}
                      <span>
                        {csvOutcome.importedCount > 0
                          ? isVi
                            ? `Đã nhập ${csvOutcome.importedCount.toLocaleString(numberFormat)} giao dịch lên app${
                                csvOutcome.createdWalletsCount > 0
                                  ? ` · tự tạo ${csvOutcome.createdWalletsCount} ví mới`
                                  : ''
                              }${
                                csvOutcome.duplicateCount > 0
                                  ? ` · bỏ qua ${csvOutcome.duplicateCount.toLocaleString(numberFormat)} dòng trùng`
                                  : ''
                              }`
                            : `Imported ${csvOutcome.importedCount} rows (${csvOutcome.duplicateCount} duplicates skipped)`
                          : hasSyncError
                          ? isVi
                            ? 'Đồng bộ Supabase thất bại'
                            : 'Supabase sync failed'
                          : isVi
                          ? 'Đã kiểm tra & đồng bộ Supabase'
                          : 'Supabase sync complete'}
                      </span>
                    </p>
                    <p className="opacity-90 break-words">
                      {hasSyncError
                        ? isVi
                          ? `Lý do chưa vào Database: ${csvOutcome.syncError}`
                          : `Why it was not saved to DB: ${csvOutcome.syncError}`
                        : csvOutcome.syncedToCloud
                        ? isVi
                          ? `Đã ghi thành công ${(csvOutcome.syncedTxCount ?? csvOutcome.importedCount).toLocaleString(numberFormat)} dòng vào bảng public.transactions và user_ledgers trên Supabase.`
                          : `Written ${csvOutcome.syncedTxCount ?? csvOutcome.importedCount} rows to Supabase.`
                        : isVi
                        ? 'CHƯA ghi vào database Supabase vì bản web này chưa có biến môi trường Supabase (chỉ lưu cục bộ trên trình duyệt hiện tại).'
                        : 'NOT written to Supabase database (running in browser-only local mode).'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {hasSyncError && onForcePushToCloud && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pushingCloud}
                        icon={<RefreshCw className={`w-3.5 h-3.5 ${pushingCloud ? 'animate-spin' : ''}`} />}
                        onClick={async () => {
                          setPushingCloud(true);
                          try {
                            const res = await onForcePushToCloud();
                            setCsvOutcome((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    syncedToCloud: res.ok,
                                    syncedTxCount: res.syncedTxCount,
                                    totalTxCount: res.totalTxCount,
                                    syncError: res.ok ? undefined : res.error,
                                  }
                                : null
                            );
                          } finally {
                            setPushingCloud(false);
                          }
                        }}
                      >
                        {isVi ? 'Đẩy lại lên Supabase' : 'Retry push'}
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (csvOutcome.dateRange?.max && onChangeDateRange) {
                          onChangeDateRange(csvOutcome.dateRange.max.slice(0, 4));
                        }
                        setPeriodScope('all');
                        setActiveTab('all');
                      }}
                    >
                      {isVi ? 'Xem toàn bộ giao dịch →' : 'View all transactions →'}
                    </Button>
                  </div>
                </div>
              );
            })()}
          </Card>

          <details className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0a0a0a] p-4 text-xs text-neutral-600 dark:text-neutral-300 group">
            <summary className="font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer flex items-center justify-between list-none">
              <span>
                {isVi
                  ? 'Cách khác: tải CSV trực tiếp lên Supabase Table Editor / SQL Editor'
                  : 'Alternative: upload CSV directly in Supabase Dashboard'}
              </span>
              <ChevronDown className="w-4 h-4 text-neutral-400 group-open:rotate-180 transition-transform" />
            </summary>
            <div className="mt-3 space-y-2 leading-relaxed">
              <p>
                {isVi
                  ? 'App dùng bảng public.transactions có các cột chuẩn khác với file CSV cũ của bạn:'
                  : 'The app uses public.transactions with columns:'}
              </p>
              <div className="font-mono text-[11px] rounded-xl bg-neutral-50 dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 p-3 overflow-x-auto space-y-1">
                <div>date        → tx_date      (YYYY-MM-DD)</div>
                <div>type        → type         (CHỮ HOA: INCOME / EXPENSE / TRANSFER)</div>
                <div>amount      → amount       (số dương)</div>
                <div>category    → category</div>
                <div>note        → description</div>
                <div>wallet      → counterparty (app tự map lại đúng ví khi đồng bộ)</div>
                <div>user_id     → auth.users.id của tài khoản đang đăng nhập trên app</div>
              </div>
              <p className="text-neutral-500 dark:text-neutral-400">
                {isVi
                  ? 'Khuyên dùng nút "Chọn tệp CSV từ máy" ở trên vì app tự đổi tên cột, tự gán đúng user_id đang đăng nhập, tự tạo 7 ví và tự đẩy lên Supabase trong vài giây.'
                  : 'Using the in-app CSV importer above automatically maps columns, binds your active user_id, creates wallets, and syncs to Supabase.'}
              </p>
            </div>
          </details>
        </div>
      )}
        </>
      )}

      {/* Transaction Details & Accounting Trace Modal */}
      <Modal
        open={Boolean(detailTx)}
        onClose={() => setDetailTx(null)}
        title={detailTx?.description || ''}
        subtitle={detailTx ? `${detailTx.referenceNumber} · ${detailTx.date}` : ''}
        size="md"
        footer={
          detailTx && (
            <>
              {onUpdateTransaction && (
                <Button
                  variant="outline"
                  icon={<Edit3 className="w-4 h-4" />}
                  onClick={() => openEditDraft(detailTx)}
                >
                  {isVi ? 'Sửa' : 'Edit'}
                </Button>
              )}
              {detailTx.status === 'pending' && onApproveOrRejectTransaction && (
                <>
                  <Button
                    variant="danger"
                    icon={<XCircle className="w-4 h-4" />}
                    onClick={() => {
                      onApproveOrRejectTransaction(detailTx.id, 'rejected');
                      setDetailTx(null);
                    }}
                  >
                    {isVi ? 'Từ chối' : 'Reject'}
                  </Button>
                  <Button
                    variant="success"
                    icon={<CheckCircle2 className="w-4 h-4" />}
                    onClick={() => {
                      onApproveOrRejectTransaction(detailTx.id, 'posted');
                      setDetailTx(null);
                    }}
                  >
                    {isVi ? 'Duyệt' : 'Approve'}
                  </Button>
                </>
              )}
              {detailTx.status === 'posted' && (
                <Button
                  variant="outline"
                  icon={<RotateCcw className="w-4 h-4" />}
                  onClick={() => {
                    onReverseTransaction(detailTx.id);
                    setDetailTx(null);
                  }}
                >
                  {isVi ? 'Đảo bút toán' : 'Reverse'}
                </Button>
              )}
              {onDeleteTransactions && (
                <Button
                  variant="danger"
                  icon={<Trash2 className="w-4 h-4" />}
                  onClick={() =>
                    setDeleteConfirm({
                      mode: 'ids',
                      ids: [detailTx.id],
                      label: `"${detailTx.description}" (${formatCurrency(detailTx.amount, detailTx.currency, numberFormat)})`,
                    })
                  }
                >
                  {isVi ? 'Xóa' : 'Delete'}
                </Button>
              )}
              <Button variant="primary" onClick={() => setDetailTx(null)}>
                {isVi ? 'Đóng' : 'Close'}
              </Button>
            </>
          )
        }
      >
        {detailTx && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-neutral-500 dark:text-neutral-400">{isVi ? 'Số tiền' : 'Amount'}</p>
                <p className="font-mono tabular-nums text-base font-semibold text-neutral-950 dark:text-white mt-0.5">
                  {formatCurrency(detailTx.amount, detailTx.currency, numberFormat)}
                </p>
                {detailTx.originalCurrency && detailTx.originalAmount !== undefined && (
                  <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {formatCurrency(detailTx.originalAmount, detailTx.originalCurrency, numberFormat)}
                    {detailTx.targetCurrency && detailTx.convertedAmount !== undefined
                      ? ` → ${formatCurrency(detailTx.convertedAmount, detailTx.targetCurrency, numberFormat)}`
                      : ''}
                    {detailTx.exchangeRate ? ` (${isVi ? 'Tỷ giá' : 'Rate'}: ${detailTx.exchangeRate.toLocaleString(numberFormat)})` : ''}
                  </p>
                )}
              </div>
              <div>
                <p className="text-neutral-500 dark:text-neutral-400">{isVi ? 'Trạng thái' : 'Status'}</p>
                <div className="mt-1">
                  <StatusLabel tone={statusTone(detailTx.status)} label={statusText(detailTx.status)} />
                </div>
              </div>
              <div>
                <p className="text-neutral-500 dark:text-neutral-400">{isVi ? 'Đối tác' : 'Counterparty'}</p>
                <p className="font-medium text-neutral-800 dark:text-neutral-200 mt-0.5">{detailTx.counterparty}</p>
              </div>
              <div>
                <p className="text-neutral-500 dark:text-neutral-400">{isVi ? 'Phân loại' : 'Category'}</p>
                <p className="font-medium text-neutral-800 dark:text-neutral-200 mt-0.5">{detailTx.category}</p>
              </div>
              {detailTx.attachmentName && (
                <div className="col-span-2 flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300 pt-1">
                  <Paperclip className="w-3.5 h-3.5 text-neutral-500" />
                  <span>{detailTx.attachmentName}</span>
                </div>
              )}
            </div>

            {detailLinkedJournal && (
              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200 mb-2">
                  <BookOpen className="w-3.5 h-3.5 text-neutral-500" />
                  <span>
                    {isVi ? 'Truy xuất định khoản kế toán' : 'Linked Double-Entry Journal'} ({detailLinkedJournal.entryNumber})
                  </span>
                </div>
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-neutral-50 dark:bg-[#121212] text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                        <th className="py-2 px-3 text-left">{isVi ? 'Tài khoản' : 'Account'}</th>
                        <th className="py-2 px-3 text-right">{isVi ? 'Nợ' : 'Dr'}</th>
                        <th className="py-2 px-3 text-right">{isVi ? 'Có' : 'Cr'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900 font-mono tabular-nums">
                      {detailLinkedJournal.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="py-2 px-3 font-sans text-neutral-800 dark:text-neutral-200">
                            <span className="font-mono text-neutral-500 mr-1.5">{line.accountCode}</span>
                            {line.accountName}
                          </td>
                          <td className="py-2 px-3 text-right text-neutral-950 dark:text-white">
                            {line.debit > 0 ? formatCurrency(line.debit, line.currency, numberFormat) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right text-neutral-950 dark:text-white">
                            {line.credit > 0 ? formatCurrency(line.credit, line.currency, numberFormat) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Smart Transaction Form Modal */}
      <Modal
        open={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTx(null);
          setSaveFeedback(null);
        }}
        title={
          editingTx
            ? isVi
              ? 'Sửa giao dịch'
              : 'Edit Transaction'
            : isVi
            ? 'Ghi Thu / Chi'
            : 'Add Entry'
        }
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setIsModalOpen(false);
                setEditingTx(null);
                setSaveFeedback(null);
              }}
            >
              {isVi ? 'Đóng' : 'Close'}
            </Button>
            <Button variant="primary" type="submit" form="tx-form">
              {editingTx ? (isVi ? 'Lưu' : 'Save') : isVi ? 'Ghi sổ' : 'Post'}
            </Button>
          </>
        }
      >
        <form id="tx-form" onSubmit={handleSubmit} className="space-y-2.5">
          {saveFeedback && (
            <div
              role={saveFeedback.tone === 'error' ? 'alert' : 'status'}
              className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2.5 border ${
                saveFeedback.tone === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900/70 text-emerald-800 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-300'
              }`}
            >
              <span className="w-4 shrink-0" aria-hidden="true" />
              <div className="flex items-center justify-center gap-2 min-w-0 flex-1 text-center">
                {saveFeedback.tone === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                )}
                <span className="leading-relaxed font-medium">{saveFeedback.message}</span>
              </div>
              <button
                type="button"
                aria-label={isVi ? 'Ẩn thông báo' : 'Dismiss'}
                onClick={() => setSaveFeedback(null)}
                className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div className="flex flex-wrap sm:flex-nowrap gap-1.5">
            {(
              [
                { id: 'expense', label: isVi ? 'Chi' : 'Expense', mode: 'normal', icon: <ArrowUpRight className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'income', label: isVi ? 'Thu' : 'Income', mode: 'normal', icon: <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'loan', label: isVi ? 'Vay' : 'Loan', mode: 'loan', icon: <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'transfer', label: isVi ? 'Chuyển' : 'Transfer', mode: 'normal', icon: <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'fx_exchange', label: isVi ? 'Đổi tiền' : 'FX', mode: 'fx', icon: <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" /> },
              ] as const
            ).map((opt) => {
              const active =
                opt.mode === 'fx'
                  ? isFxMode
                  : opt.mode === 'loan'
                  ? isLoanMode
                  : !isFxMode && !isLoanMode && txType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (opt.mode === 'fx') {
                      setIsFxMode(true);
                      setIsLoanMode(false);
                      setTxType('transfer');
                      setCategory('Đổi tiền tệ (FX)');
                      const nextTarget: CurrencyCode = txCurrency === 'USD' ? 'VND' : 'USD';
                      setTargetCurrency(nextTarget);
                      setFxRate(String(getExchangeRate(txCurrency, nextTarget)));
                    } else if (opt.mode === 'loan') {
                      setIsFxMode(false);
                      setIsLoanMode(true);
                      const chosen = LOAN_FLOW_OPTIONS.find((o) => o.id === loanFlowKind) || LOAN_FLOW_OPTIONS[0];
                      setTxType(chosen.txType);
                      setCategory(chosen.category);
                    } else {
                      setIsFxMode(false);
                      setIsLoanMode(false);
                      setTxType(opt.id as TransactionType);
                      if (opt.id === 'expense') setCategory('Ăn uống & Thực phẩm');
                      if (opt.id === 'income') setCategory('Lương chính thức');
                      if (opt.id === 'transfer') setCategory('Chuyển khoản nội bộ');
                    }
                  }}
                  className={`flex-1 sm:flex-auto min-w-[calc(33.333%-0.25rem)] sm:min-w-0 h-9 px-2.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {opt.icon}
                  {opt.label}
                </button>
              );
            })}
          </div>

          {isLoanMode && (() => {
            const activeLoanOpt = LOAN_FLOW_OPTIONS.find((o) => o.id === loanFlowKind) || LOAN_FLOW_OPTIONS[0];
            const flowDescVi: Record<LoanFlowKind, string> = {
              lend: 'Tiền ra khỏi ví → tăng khoản phải thu.',
              collect_lend: 'Tiền vào ví → giảm khoản phải thu.',
              borrow: 'Tiền vào ví → tăng nợ phải trả.',
              repay_borrow: 'Tiền ra khỏi ví → giảm nợ phải trả.',
            };
            const flowDescEn: Record<LoanFlowKind, string> = {
              lend: 'Cash out → increases loan receivable.',
              collect_lend: 'Cash in → reduces loan receivable.',
              borrow: 'Cash in → increases loan liability.',
              repay_borrow: 'Cash out → reduces loan liability.',
            };
            return (
              <div className="space-y-2.5 p-3 rounded-xl bg-[var(--app-surface-muted)] dark:bg-white/[0.04] border border-[var(--app-border)]">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-neutral-500 dark:text-neutral-400">
                    {isVi ? 'Loại giao dịch' : 'Loan flow'}
                  </span>
                  <span className="font-semibold text-[var(--app-accent)]">
                    {isVi ? `Đang chọn: ${activeLoanOpt.labelVi}` : `Selected: ${activeLoanOpt.labelEn}`}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {LOAN_FLOW_OPTIONS.map((opt) => {
                    const selected = loanFlowKind === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setLoanFlowKind(opt.id);
                          setTxType(opt.txType);
                          setCategory(opt.category);
                        }}
                        aria-pressed={selected}
                        className={`h-9 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                          selected
                            ? 'border-2 border-[var(--app-accent)] bg-[var(--app-accent)]/10 text-[var(--app-accent)] font-semibold'
                            : 'bg-[var(--app-surface)] text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{isVi ? opt.labelVi : opt.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {isVi
                    ? `${flowDescVi[activeLoanOpt.id]} Không tính vào thu chi hay phân bổ lương tháng.`
                    : `${flowDescEn[activeLoanOpt.id]} Excluded from monthly salary allocation.`}
                </p>
              </div>
            );
          })()}

          {txType === 'transfer' && (
            <div className="p-3 rounded-xl bg-neutral-50 dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 flex items-start gap-2 text-xs text-neutral-700 dark:text-neutral-300">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-neutral-500" />
              <span>
                {isFxMode
                  ? isVi
                    ? 'Đổi tiền tệ cập nhật số dư theo đúng loại tiền của từng tài khoản và không tính là Thu nhập hay Chi tiêu tháng.'
                    : 'FX conversion updates balances across account currencies and does NOT count as Income or Expense.'
                  : isVi
                  ? 'Chuyển khoản nội bộ chỉ dịch chuyển tiền giữa các tài khoản cá nhân, không tính là Thu nhập hay Chi tiêu tháng.'
                  : 'Internal transfers move funds between your accounts and are NOT counted as Income or Expense.'}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="col-span-2 sm:col-span-1">
              <MoneyInput
                label={isVi ? `Số tiền *` : `Amount *`}
                value={amount}
                allowDecimal={txCurrency !== 'VND' && txCurrency !== 'JPY'}
                onValueChange={(val) => {
                  setAmount(val);
                  if (amountError) setAmountError('');
                }}
                placeholder={txCurrency === 'VND' ? '500,000' : '100'}
                suffix={txCurrency}
                error={amountError}
              />
            </div>
            <SelectField
              label={isVi ? 'Tiền tệ' : 'Currency'}
              value={txCurrency}
              onChange={(e) => {
                const nextCurr = e.target.value as CurrencyCode;
                setTxCurrency(nextCurr);
                const allowDec = nextCurr !== 'VND' && nextCurr !== 'JPY';
                setAmount((prev) => formatNumericInput(prev, { allowDecimal: allowDec }));
                const target = isFxMode ? targetCurrency : workspace.currency;
                setFxRate(numberToInputString(getExchangeRate(nextCurr, target), { allowDecimal: true }));
              }}
              options={SUPPORTED_CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
            />
            <InputField
              label={isVi ? 'Ngày *' : 'Date *'}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          {isFxMode && (
            <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#121212] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SelectField
                  label={isVi ? 'Đổi sang tiền tệ' : 'Target Currency'}
                  value={targetCurrency}
                  onChange={(e) => {
                    const nextTarget = e.target.value as CurrencyCode;
                    setTargetCurrency(nextTarget);
                    setFxRate(numberToInputString(getExchangeRate(txCurrency, nextTarget), { allowDecimal: true }));
                  }}
                  options={SUPPORTED_CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
                />
                <MoneyInput
                  label={isVi ? `Tỷ giá (1 ${txCurrency} → ${targetCurrency})` : `Rate (1 ${txCurrency} → ${targetCurrency})`}
                  value={fxRate}
                  allowDecimal
                  onValueChange={(val) => setFxRate(val)}
                />
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-[var(--app-border-subtle)]">
                <span className="text-neutral-500 dark:text-neutral-400">
                  {isVi ? 'Số tiền nhận được:' : 'Converted Receive:'}
                </span>
                <span className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums">
                  {formatCurrency(
                    convertCurrency(parseNumericInput(amount) || 0, txCurrency, targetCurrency, parseNumericInput(fxRate) || undefined),
                    targetCurrency,
                    numberFormat
                  )}
                </span>
              </div>
            </div>
          )}

          {!isFxMode && txCurrency !== workspace.currency && (
            <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#121212] grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <MoneyInput
                label={
                  isVi
                    ? `Tỷ giá (1 ${txCurrency} = ? ${workspace.currency})`
                    : `FX Rate (1 ${txCurrency} → ${workspace.currency})`
                }
                value={fxRate}
                allowDecimal
                onValueChange={(val) => setFxRate(val)}
              />
              <div className="pb-2 text-xs flex items-center justify-between sm:justify-end gap-2">
                <span className="text-neutral-500 dark:text-neutral-400">{isVi ? 'Quy đổi:' : 'Converted:'}</span>
                <span className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums">
                  {formatCurrency(
                    convertCurrency(parseNumericInput(amount) || 0, txCurrency, workspace.currency, parseNumericInput(fxRate) || undefined),
                    workspace.currency,
                    numberFormat
                  )}
                </span>
              </div>
            </div>
          )}

          {(txType === 'expense' || txType === 'transfer' || txType === 'adjustment') && (
            <div className="space-y-2 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[var(--app-surface-muted)]/35 dark:bg-white/[0.02]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-[var(--app-accent)]" />
                  {txType === 'transfer'
                    ? isVi
                      ? 'Từ ví / tài khoản nguồn *'
                      : 'From Wallet / Account *'
                    : isVi
                    ? 'Ví / Tài khoản thanh toán *'
                    : 'Payment Wallet / Account *'}
                </span>
                {onQuickCreateAccount && (
                  <button
                    type="button"
                    onClick={() => setQuickWalletOpen((v) => !v)}
                    className="text-xs font-medium text-[var(--app-accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    {isVi ? 'Thêm ví mới' : 'New Wallet'}
                  </button>
                )}
              </div>

              {(quickWalletOpen || activeAccounts.length === 0) && onQuickCreateAccount && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickWalletName}
                    onChange={(e) => setQuickWalletName(e.target.value)}
                    placeholder={isVi ? 'Tên ví (VD: Tiền mặt, Momo, VCB...)' : 'Wallet name (e.g. Cash, Bank...)'}
                    className="flex-1 h-9 px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-[var(--app-surface)] text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/40"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      const trimmed = quickWalletName.trim();
                      if (!trimmed) return;
                      const createdId = onQuickCreateAccount(trimmed);
                      if (createdId) {
                        setSourceId(createdId);
                        if (!destId) setDestId(createdId);
                      }
                      setQuickWalletName('');
                      setQuickWalletOpen(false);
                      if (accountError) setAccountError('');
                    }}
                  >
                    {isVi ? 'Tạo' : 'Add'}
                  </Button>
                </div>
              )}

              {activeAccounts.length > 0 ? (
                <SelectField
                  label=""
                  aria-label={isVi ? 'Chọn ví hoặc tài khoản thanh toán' : 'Select wallet or account'}
                  value={sourceId || activeAccounts[0].id}
                  onChange={(e) => {
                    setSourceId(e.target.value);
                    if (accountError) setAccountError('');
                  }}
                  options={activeAccounts.map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.currency}) · ${formatCurrency(a.currentBalance, a.currency, numberFormat)}`,
                  }))}
                />
              ) : (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  {isVi
                    ? 'Chưa có ví nào. Hãy nhập tên ví ở trên để tạo nhanh và chọn khi chi tiêu.'
                    : 'No wallets yet. Create one above to track balances.'}
                </p>
              )}
            </div>
          )}

          {(txType === 'income' || txType === 'refund' || txType === 'transfer') && (
            <div className="space-y-2 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[var(--app-surface-muted)]/35 dark:bg-white/[0.02]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  {txType === 'transfer'
                    ? isVi
                      ? 'Sang ví / tài khoản đích *'
                      : 'To Wallet / Account *'
                    : isVi
                    ? 'Nhận vào ví / tài khoản *'
                    : 'Deposit Wallet / Account *'}
                </span>
              </div>
              <SelectField
                label=""
                aria-label={isVi ? 'Chọn ví nhận tiền' : 'Select destination wallet'}
                value={destId || activeAccounts[0]?.id || ''}
                onChange={(e) => {
                  setDestId(e.target.value);
                  if (accountError) setAccountError('');
                }}
                error={accountError}
                options={activeAccounts.map((a) => ({
                  value: a.id,
                  label: `${a.name} (${a.currency}) · ${formatCurrency(a.currentBalance, a.currency, numberFormat)}`,
                }))}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {isLoanMode ? (
              <SelectField
                label={isVi ? 'Danh mục vay' : 'Loan Flow'}
                value={loanFlowKind}
                onChange={(e) => {
                  const nextKind = e.target.value as LoanFlowKind;
                  setLoanFlowKind(nextKind);
                  const opt = LOAN_FLOW_OPTIONS.find((o) => o.id === nextKind);
                  if (opt) {
                    setTxType(opt.txType);
                    setCategory(opt.category);
                  }
                }}
                options={LOAN_FLOW_OPTIONS.map((o) => ({
                  value: o.id,
                  label: isVi ? o.labelVi : o.labelEn,
                }))}
              />
            ) : txType === 'expense' ? (
              <SelectField
                label={isVi ? 'Danh mục' : 'Category'}
                value={expenseCategoryOptions.includes(category) ? category : expenseCategoryOptions[0]}
                onChange={(e) => setCategory(e.target.value)}
                options={expenseCategoryOptions.map((c) => ({
                  value: c,
                  label: c,
                }))}
              />
            ) : txType === 'income' ? (
              <SelectField
                label={isVi ? 'Danh mục' : 'Category'}
                value={PERSONAL_INCOME_CATEGORIES.includes(category) ? category : PERSONAL_INCOME_CATEGORIES[0]}
                onChange={(e) => setCategory(e.target.value)}
                options={PERSONAL_INCOME_CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
            ) : (
              <SelectField
                label={isVi ? 'Danh mục' : 'Category'}
                value={
                  [
                    'Chuyển khoản nội bộ',
                    'Gửi tiết kiệm',
                    'Tất toán tiết kiệm',
                    'Nạp vốn đầu tư',
                    'Rút vốn đầu tư',
                    'Đổi tiền tệ (FX)',
                    category,
                  ].includes(category)
                    ? category
                    : 'Chuyển khoản nội bộ'
                }
                onChange={(e) => setCategory(e.target.value)}
                options={Array.from(
                  new Set([
                    'Chuyển khoản nội bộ',
                    'Gửi tiết kiệm',
                    'Tất toán tiết kiệm',
                    'Nạp vốn đầu tư',
                    'Rút vốn đầu tư',
                    'Đổi tiền tệ (FX)',
                    ...(category ? [category] : []),
                  ])
                ).map((c) => ({ value: c, label: c }))}
              />
            )}

            <InputField
              label={isVi ? 'Đối tác' : 'Party'}
              value={counterparty}
              onChange={(e) => setCounterparty(e.target.value)}
              placeholder={isVi ? 'Tên...' : 'Name...'}
            />
          </div>

          <InputField
            label={isVi ? 'Ghi chú' : 'Note'}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (descError) setDescError('');
            }}
            placeholder={category}
            error={descError}
          />

          {workspace.type === 'business' && (
            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="Cost Center"
                value={costCenter}
                onChange={(e) => setCostCenter(e.target.value)}
                placeholder="CC-OPS-01"
              />
              <InputField
                label={isVi ? 'Dự án' : 'Project'}
                value={project}
                onChange={(e) => setProject(e.target.value)}
                placeholder="PRJ-2026"
              />
            </div>
          )}
        </form>
      </Modal>

      {/* Delete Confirmation Modal (syncs immediately with Supabase when connected) */}
      <Modal
        open={Boolean(deleteConfirm)}
        onClose={() => {
          if (!isDeleting) setDeleteConfirm(null);
        }}
        title={
          deleteConfirm?.mode === 'all'
            ? isVi
              ? 'Xóa toàn bộ giao dịch?'
              : 'Clear all transactions?'
            : isVi
            ? 'Xác nhận xóa giao dịch?'
            : 'Delete selected transactions?'
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" disabled={isDeleting} onClick={() => setDeleteConfirm(null)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button
              variant="danger"
              disabled={isDeleting}
              icon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => void executeConfirmedDelete()}
            >
              {isDeleting
                ? isVi
                  ? 'Đang xóa...'
                  : 'Deleting...'
                : deleteConfirm?.mode === 'all'
                ? isVi
                  ? 'Xóa toàn bộ'
                  : 'Clear all'
                : isVi
                ? 'Xóa ngay'
                : 'Delete now'}
            </Button>
          </>
        }
      >
        {deleteConfirm && (
          <div className="space-y-3 text-xs sm:text-sm text-neutral-700 dark:text-neutral-300">
            <p>
              {isVi
                ? `Bạn sắp xóa ${deleteConfirm.label}. Thao tác này không thể hoàn tác.`
                : `You are about to permanently delete ${deleteConfirm.label}. This cannot be undone.`}
            </p>
            <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] space-y-1 text-xs">
              <p>
                {deleteConfirm.mode === 'all'
                  ? isVi
                    ? '• Số dư các ví sẽ được đưa về số dư đầu kỳ (0 ₫ nếu tạo từ CSV) để bạn nhập lại sạch sẽ.'
                    : '• Account balances will reset to their opening balances.'
                  : isVi
                  ? '• Số dư các ví và ngân sách liên quan sẽ tự động được hoàn tác.'
                  : '• Related account balances and budget totals will be reversed automatically.'}
              </p>
              <p className={isCloudMode ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400'}>
                {isCloudMode
                  ? isVi
                    ? '• Đồng bộ tức thì: app sẽ gửi lệnh xóa ngay trên bảng public.transactions và user_ledgers ở Supabase.'
                    : '• Immediate cloud sync: rows will be deleted from Supabase right away.'
                  : isVi
                  ? '• Hiện đang ở chế độ trình duyệt cục bộ (chưa nối Supabase).'
                  : '• Currently in browser-only local mode.'}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
