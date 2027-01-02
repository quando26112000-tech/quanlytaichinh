import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { ActiveModule, CurrencyCode, Language, WorkspaceData } from '../../types/finance';
import {
  ASSET_BREAKDOWN_META,
  computeAnnualComparison,
  computeAssetBreakdown,
  computeAssetBreakdownSeriesForYear,
  computeAssetBreakdownSeriesMultiYear,
  computeEffectiveLoans,
  computeExpenseBreakdownByCategory,
  computeMultiYearComparison,
  computeWorkspaceSummary,
  computeYearMonthlyNetWorthSeries,
  convertCurrency,
  formatCurrency,
  getAvailableYears,
  getCurrentYear,
  getCurrentYearMonth,
  isCountableExpense,
  isCountableIncome,
  matchesDateRange,
} from '../../utils/accounting';
import { BankBadge } from '../ui/BankBadge';
import { CashFlowChart, NetWorthSparkline, StackedAssetBreakdownChart } from '../ui/Charts';
import { Button, Card } from '../ui/Primitives';

interface AnnualReportViewProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  hideAmounts?: boolean;
  onToggleHideAmounts?: () => void;
  onExportData?: (kind: 'transactions' | 'multi_year', range?: string) => void;
  onSelectMonthInOverview: (monthKey: string) => void;
  onNavigate?: (module: ActiveModule) => void;
}

const BAR_COLORS = ['#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#E86A58', '#0EA5E9'];

export const AnnualReportView: React.FC<AnnualReportViewProps> = ({
  workspace,
  language,
  numberFormat,
  hideAmounts = false,
  onToggleHideAmounts,
  onExportData,
  onSelectMonthInOverview,
  onNavigate,
}) => {
  const isVi = language === 'vi';
  const currentYear = getCurrentYear();
  const availableYears = useMemo(() => getAvailableYears(workspace), [workspace]);

  // Unified flexible period mode: either a specific year ('2026', '2025', ...) or 'years' (multi-year)
  const [periodMode, setPeriodMode] = useState<string>(() =>
    availableYears.includes(currentYear) ? currentYear : availableYears[0] || currentYear
  );

  const isMultiYear = periodMode === 'years';
  const selectedYear = isMultiYear ? availableYears[0] || currentYear : periodMode;

  const summary = useMemo(
    () => computeWorkspaceSummary(workspace, selectedYear),
    [workspace, selectedYear]
  );

  const annualData = useMemo(
    () => computeAnnualComparison(workspace, selectedYear),
    [workspace, selectedYear]
  );

  const multiYearData = useMemo(() => computeMultiYearComparison(workspace), [workspace]);

  const expenseBreakdown = useMemo(
    () => computeExpenseBreakdownByCategory(workspace, isMultiYear ? selectedYear : periodMode),
    [workspace, isMultiYear, selectedYear, periodMode]
  );

  const assetBreakdown = useMemo(
    () => computeAssetBreakdown(workspace, getCurrentYearMonth()),
    [workspace]
  );
  const assetSeries = useMemo(
    () =>
      isMultiYear
        ? computeAssetBreakdownSeriesMultiYear(workspace)
        : computeAssetBreakdownSeriesForYear(workspace, selectedYear),
    [workspace, isMultiYear, selectedYear]
  );
  const [hoveredAssetKey, setHoveredAssetKey] = useState<string | null>(null);
  const [selectedAssetKey, setSelectedAssetKey] = useState<string | null>(null);
  const activeAssetKey = hoveredAssetKey ?? selectedAssetKey;
  const activeAssetSegment = useMemo(
    () => assetBreakdown.segments.find((s) => s.key === activeAssetKey) || null,
    [assetBreakdown.segments, activeAssetKey]
  );

  const walletRows = useMemo(() => {
    const active = workspace.accounts
      .filter((a) => a.status === 'active')
      .map((a) => ({
        id: a.id,
        name: a.name,
        institution: a.institution,
        type: a.type,
        value:
          a.currency === workspace.currency
            ? a.currentBalance
            : convertCurrency(a.currentBalance, a.currency, workspace.currency),
      }))
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    const maxAbs = Math.max(1, ...active.map((a) => Math.abs(a.value)));
    return active.slice(0, 8).map((a) => ({
      ...a,
      widthPct: Math.min(100, Math.round((Math.abs(a.value) / maxAbs) * 100)),
    }));
  }, [workspace.accounts, workspace.currency]);

  const effectiveLoans = useMemo(() => computeEffectiveLoans(workspace), [workspace]);

  const activeLoans = useMemo(() => {
    return [...effectiveLoans]
      .filter((l) => l.principalRemaining > 0)
      .sort((a, b) => (a.nextDueDate || '9999').localeCompare(b.nextDueDate || '9999'));
  }, [effectiveLoans]);

  const borrowTotal = activeLoans
    .filter((l) => l.direction !== 'lend')
    .reduce((s, l) => s + l.principalRemaining, 0);
  const lendTotal = activeLoans
    .filter((l) => l.direction === 'lend')
    .reduce((s, l) => s + l.principalRemaining, 0);

  const recentTransactions = useMemo(() => {
    return [...workspace.transactions]
      .filter((t) => isMultiYear || matchesDateRange(t.date, selectedYear))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 6);
  }, [workspace.transactions, isMultiYear, selectedYear]);

  const netWorthSeries = useMemo(() => {
    if (isMultiYear) {
      return multiYearData.years.map((y) => ({
        label: y.year,
        monthKey: y.year,
        value: y.netWorth,
      }));
    }
    return computeYearMonthlyNetWorthSeries(workspace, selectedYear).map((pt) => ({
      label: `T${Number(pt.monthKey.split('-')[1] || 1)}`,
      monthKey: pt.monthKey,
      value: pt.netWorth,
    }));
  }, [isMultiYear, multiYearData.years, workspace, selectedYear]);

  const chartData = useMemo(() => {
    if (isMultiYear) {
      return multiYearData.years.map((y) => ({
        month: y.year,
        monthKey: y.year,
        income: y.income,
        expense: y.expense,
        net: y.net,
        netWorth: y.netWorth,
      }));
    }
    return annualData.months.map((m) => ({
      month: `T${Number(m.monthKey.split('-')[1] || 1)}`,
      monthKey: m.monthKey,
      income: m.income,
      expense: m.expense,
      net: m.net,
      netWorth: m.netWorth,
    }));
  }, [isMultiYear, multiYearData.years, annualData.months]);

  const totalIncome = isMultiYear ? multiYearData.totalIncomeAllYears : annualData.totalIncome;
  const totalExpense = isMultiYear ? multiYearData.totalExpenseAllYears : annualData.totalExpense;
  const totalNet = totalIncome - totalExpense;
  const savingsRatePct = totalIncome > 0 ? Math.round((totalNet / totalIncome) * 100) : 0;
  const activeMonthAvgExpense = isMultiYear
    ? multiYearData.years.length > 0
      ? Math.round(
          multiYearData.years.reduce((s, y) => s + y.avgMonthlyExpense, 0) /
            multiYearData.years.length
        )
      : 0
    : annualData.avgMonthlyExpense;

  const fmtFull = (val: number, curr: CurrencyCode = workspace.currency) =>
    hideAmounts ? '•••••• ₫' : formatCurrency(val, curr, numberFormat);

  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const toggleStatementRow = (key: string) =>
    setExpandedRows((prev) => ({ ...prev, [key]: !prev[key] }));

  // Period-accurate category breakdowns for expandable rows 4 & 5 (supports both single year and multi-year)
  const statementIncomeBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of workspace.transactions) {
      if (tx.status !== 'posted' && tx.status !== 'approved') continue;
      if (!isCountableIncome(tx)) continue;
      if (!isMultiYear && !matchesDateRange(tx.date, selectedYear)) continue;
      const cat = tx.category || (isVi ? 'Thu nhập khác' : 'Other Income');
      const amt = tx.currency === workspace.currency ? tx.amount : convertCurrency(tx.amount, tx.currency, workspace.currency);
      map.set(cat, (map.get(cat) ?? 0) + amt);
    }
    const total = Array.from(map.values()).reduce((s, v) => s + v, 0);
    return Array.from(map.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        pct: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [workspace.transactions, workspace.currency, isMultiYear, selectedYear, isVi]);

  const statementExpenseBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of workspace.transactions) {
      if (tx.status !== 'posted' && tx.status !== 'approved') continue;
      if (!isCountableExpense(tx)) continue;
      if (!isMultiYear && !matchesDateRange(tx.date, selectedYear)) continue;
      const cat = tx.category || (isVi ? 'Chi tiêu khác' : 'Other Expense');
      const amt = tx.currency === workspace.currency ? tx.amount : convertCurrency(tx.amount, tx.currency, workspace.currency);
      map.set(cat, (map.get(cat) ?? 0) + amt);
    }
    const total = Array.from(map.values()).reduce((s, v) => s + v, 0);
    return Array.from(map.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        pct: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [workspace.transactions, workspace.currency, isMultiYear, selectedYear, isVi]);

  const lendingPositions = useMemo(
    () => activeLoans.filter((l) => l.direction === 'lend' && l.principalRemaining > 0),
    [activeLoans]
  );
  const borrowingPositions = useMemo(
    () => activeLoans.filter((l) => l.direction !== 'lend' && l.principalRemaining > 0),
    [activeLoans]
  );
  const creditLiabilityAccounts = useMemo(
    () =>
      workspace.accounts
        .filter((a) => a.status === 'active' && a.currentBalance < 0)
        .map((a) => ({
          id: a.id,
          name: a.name,
          isOverdraft: a.type !== 'credit_card' && a.type !== 'loan',
          amount: Math.abs(
            a.currency === workspace.currency
              ? a.currentBalance
              : convertCurrency(a.currentBalance, a.currency, workspace.currency)
          ),
        })),
    [workspace.accounts, workspace.currency]
  );

  const maxExpenseCat = Math.max(1, ...expenseBreakdown.slice(0, 8).map((c) => c.amount));
  const maxIncomeCat = Math.max(1, ...annualData.incomeBreakdown.slice(0, 6).map((c) => c.amount));

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] sm:text-[26px] font-bold text-neutral-950 dark:text-white tracking-tight leading-tight">
            {isVi ? 'Báo cáo tài chính' : 'Financial Reports'}
          </h1>
          <p className="text-[13px] text-neutral-500 dark:text-neutral-400 mt-1">
            {isMultiYear
              ? isVi
                ? 'Tổng quan tài sản, nợ và dòng tiền qua nhiều năm'
                : 'Net worth, debt, and multi-year cash flow overview'
              : isVi
              ? `Tổng quan tài sản, nợ và dòng tiền 12 tháng năm ${selectedYear}`
              : `Assets, debt, and 12-month cash flow for ${selectedYear}`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onToggleHideAmounts && (
            <button
              type="button"
              onClick={onToggleHideAmounts}
              aria-label={
                hideAmounts
                  ? isVi ? 'Hiện số tiền' : 'Show amounts'
                  : isVi ? 'Ẩn số tiền' : 'Hide amounts'
              }
              className="h-9 w-9 rounded-[10px] border border-[var(--app-border)] bg-[var(--app-surface)] flex items-center justify-center text-neutral-700 dark:text-neutral-300 hover:bg-[var(--app-surface-muted)] cursor-pointer shadow-[var(--app-card-shadow)] transition-colors"
            >
              {hideAmounts ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>
          )}

          {onExportData && (
            <Button
              variant="outline"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={() => onExportData(isMultiYear ? 'multi_year' : 'transactions', selectedYear)}
            >
              <span className="hidden sm:inline">{isVi ? 'Xuất CSV' : 'Export CSV'}</span>
              <span className="sm:hidden">CSV</span>
            </Button>
          )}
        </div>
      </div>

      {/* Unified Year + Multi-Year Selector Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-[12px] bg-[var(--app-surface-muted)] dark:bg-neutral-900 overflow-x-auto no-scrollbar max-w-full">
          {availableYears.map((yr) => {
            const active = periodMode === yr;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => setPeriodMode(yr)}
                className={`px-3.5 py-1.5 rounded-[9px] text-[13px] font-semibold font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                  active
                    ? 'bg-[var(--app-surface)] dark:bg-[#111815] text-neutral-950 dark:text-white shadow-[0_1px_2px_rgba(15,23,20,0.06)]'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {isVi ? `Năm ${yr}` : yr}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setPeriodMode('years')}
            className={`px-3.5 py-1.5 rounded-[9px] text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              isMultiYear
                ? 'bg-[var(--app-surface)] dark:bg-[#111815] text-neutral-950 dark:text-white shadow-[0_1px_2px_rgba(15,23,20,0.06)]'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            {isVi ? 'Nhiều năm' : 'Multi-Year'}
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[14px] bg-[var(--app-surface)] p-4 space-y-1 border border-[var(--app-border)] shadow-[var(--app-card-shadow)]">
          <p className="text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Tài sản ròng' : 'Net Worth'}
          </p>
          <p className="text-[21px] sm:text-[22px] font-bold font-mono tabular-nums tracking-tight text-neutral-950 dark:text-white break-words leading-tight">
            {fmtFull(summary.netWorth)}
          </p>
          <p className="text-[11.5px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400 pt-0.5">
            {isVi ? 'Tài sản:' : 'Assets:'} {fmtFull(summary.totalAssets)}
          </p>
        </div>

        <div className="rounded-[14px] bg-[var(--app-surface)] p-4 space-y-1 border border-[var(--app-border)] shadow-[var(--app-card-shadow)]">
          <p className="text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
            {isMultiYear ? (isVi ? 'Tổng thu' : 'Total Income') : isVi ? `Tổng thu ${selectedYear}` : `Income ${selectedYear}`}
          </p>
          <p className="text-[21px] sm:text-[22px] font-bold font-mono tabular-nums tracking-tight text-[var(--app-accent-soft-fg)] dark:text-emerald-400 break-words leading-tight">
            +{fmtFull(totalIncome)}
          </p>
          <p className="text-[11.5px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400 pt-0.5">
            {isVi ? 'TB/tháng:' : 'Avg/mo:'}{' '}
            {fmtFull(
              Math.round(
                totalIncome /
                  Math.max(
                    1,
                    isMultiYear
                      ? multiYearData.years.length * 12
                      : Math.max(1, annualData.months.filter((m) => m.income > 0 || m.expense > 0).length)
                  )
              )
            )}
          </p>
        </div>

        <div className="rounded-[14px] bg-[var(--app-surface)] p-4 space-y-1 border border-[var(--app-border)] shadow-[var(--app-card-shadow)]">
          <p className="text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
            {isMultiYear ? (isVi ? 'Tổng chi' : 'Total Expense') : isVi ? `Tổng chi ${selectedYear}` : `Expense ${selectedYear}`}
          </p>
          <p className="text-[21px] sm:text-[22px] font-bold font-mono tabular-nums tracking-tight text-red-600 dark:text-red-400 break-words leading-tight">
            {totalExpense > 0 ? '-' : ''}
            {fmtFull(totalExpense)}
          </p>
          <p className="text-[11.5px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400 pt-0.5">
            {isVi ? 'TB/tháng:' : 'Avg/mo:'} {fmtFull(activeMonthAvgExpense)}
          </p>
        </div>

        <div className="rounded-[14px] bg-[var(--app-surface)] p-4 space-y-1 border border-[var(--app-border)] shadow-[var(--app-card-shadow)]">
          <p className="text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Tích lũy ròng' : 'Net Savings'}
          </p>
          <p
            className={`text-[21px] sm:text-[22px] font-bold font-mono tabular-nums tracking-tight break-words leading-tight ${
              totalNet >= 0
                ? 'text-[var(--app-accent-soft-fg)] dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {totalNet >= 0 ? '+' : ''}
            {fmtFull(totalNet)}
          </p>
          <p className="text-[11.5px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400 pt-0.5">
            {isVi ? `Tỷ lệ tích lũy: ${savingsRatePct}%` : `Savings rate: ${savingsRatePct}%`}
          </p>
        </div>
      </div>

      {/* 2-Column Statement Summary + Financial Health Panel */}
      {(() => {
        const expenseRatioPct =
          totalIncome > 0 ? Math.round((totalExpense / totalIncome) * 1000) / 10 : totalExpense > 0 ? 100 : 0;
        const debtToAssetPct =
          summary.totalAssets > 0
            ? Math.round((summary.totalLiabilities / summary.totalAssets) * 1000) / 10
            : 0;
        const emergencyMonths =
          activeMonthAvgExpense > 0
            ? Math.round((summary.cashBalance / activeMonthAvgExpense) * 10) / 10
            : summary.cashBalance > 0
            ? 12
            : 0;

        const healthMetrics = [
          {
            label: isVi ? 'Tỷ lệ tiết kiệm' : 'Savings Rate',
            status:
              savingsRatePct >= 50
                ? isVi ? 'Rất tốt' : 'Excellent'
                : savingsRatePct >= 20
                ? isVi ? 'Tốt' : 'Good'
                : isVi ? 'Cần cải thiện' : 'Needs work',
            tone:
              savingsRatePct >= 20
                ? 'emerald'
                : savingsRatePct > 0
                ? 'amber'
                : 'rose',
            pct: Math.max(0, Math.min(100, savingsRatePct)),
          },
          {
            label: isVi ? 'Chi / Thu' : 'Expense / Income',
            status:
              expenseRatioPct <= 50
                ? isVi ? 'Thấp' : 'Low'
                : expenseRatioPct <= 80
                ? isVi ? 'Vừa' : 'Moderate'
                : isVi ? 'Cao' : 'High',
            tone:
              expenseRatioPct <= 50
                ? 'emerald'
                : expenseRatioPct <= 80
                ? 'amber'
                : 'rose',
            pct: Math.max(0, Math.min(100, expenseRatioPct)),
          },
          {
            label: isVi ? 'Nợ / Tài sản' : 'Debt / Assets',
            status:
              debtToAssetPct <= 20
                ? isVi ? 'An toàn' : 'Safe'
                : debtToAssetPct <= 50
                ? isVi ? 'Vừa' : 'Moderate'
                : isVi ? 'Cao' : 'High',
            tone:
              debtToAssetPct <= 20
                ? 'emerald'
                : debtToAssetPct <= 50
                ? 'amber'
                : 'rose',
            pct: Math.max(0, Math.min(100, debtToAssetPct)),
          },
          {
            label: isVi ? 'Quỹ khẩn cấp (tháng)' : 'Emergency Fund (mos)',
            status:
              emergencyMonths >= 6
                ? isVi ? 'Đạt' : 'Met'
                : emergencyMonths >= 3
                ? isVi ? 'Đang tích lũy' : 'Building'
                : isVi ? 'Thấp' : 'Low',
            tone:
              emergencyMonths >= 6
                ? 'amber'
                : emergencyMonths >= 3
                ? 'emerald'
                : 'rose',
            pct: Math.max(0, Math.min(100, (emergencyMonths / 6) * 100)),
          },
        ] as const;

        const toneBadge = {
          emerald: 'bg-[var(--app-accent-soft)] text-[var(--app-accent-soft-fg)] dark:bg-emerald-500/15 dark:text-emerald-300',
          amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
          rose: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
        };
        const toneBar = {
          emerald: 'bg-[var(--app-accent)]',
          amber: 'bg-amber-500',
          rose: 'bg-red-500',
        };

        return (
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)] gap-4 items-stretch">
            <Card padding="none" className="overflow-hidden rounded-[14px]">
              <div className="px-5 py-4 bg-[var(--app-surface)] border-b border-[var(--app-border-subtle)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[16px] font-bold text-neutral-950 dark:text-white tracking-tight">
                    {isVi ? 'Báo cáo tổng hợp' : 'Summary Statement'}
                  </h2>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const allKeys = ['assets', 'liabilities', 'netWorth', 'income', 'expense', 'surplus'];
                      const allOpen = allKeys.every((k) => expandedRows[k]);
                      const next: Record<string, boolean> = {};
                      if (!allOpen) allKeys.forEach((k) => { next[k] = true; });
                      setExpandedRows(next);
                    }}
                    className="text-[12px] font-semibold text-[var(--app-accent-soft-fg)] dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {['assets', 'liabilities', 'netWorth', 'income', 'expense', 'surplus'].every((k) => expandedRows[k])
                      ? isVi ? 'Thu gọn' : 'Collapse'
                      : isVi ? 'Mở chi tiết' : 'Expand'}
                  </button>
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--app-surface-muted)] text-[11.5px] font-semibold font-mono text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                    {isMultiYear ? (isVi ? 'Tất cả năm' : 'All years') : isVi ? `Năm ${selectedYear}` : selectedYear}
                  </span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[460px]">
                  <thead>
                    <tr className="border-b border-[var(--app-border-subtle)] text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      <th className="py-2.5 px-5 font-semibold">{isVi ? 'Chỉ tiêu' : 'Line Item'}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{isVi ? 'Giá trị' : 'Amount'}</th>
                      <th className="py-2.5 px-5 font-semibold text-right">{isVi ? 'Tỷ trọng' : 'Ratio'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--app-border-subtle)] text-[13px]">
                    {/* SECTION I: Balance Sheet */}
                    <tr className="bg-[var(--app-surface-muted)]/60 dark:bg-white/[0.03]">
                      <td colSpan={3} className="py-2 px-5 text-[11px] uppercase tracking-wider font-bold text-neutral-500 dark:text-neutral-400">
                        {isVi ? 'I. Bảng cân đối tài sản' : 'I. Balance Sheet'}
                      </td>
                    </tr>

                    {/* 1. Total Assets */}
                    <tr
                      onClick={() => toggleStatementRow('assets')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleStatementRow('assets'); } }}
                      aria-expanded={Boolean(expandedRows.assets)}
                      className="cursor-pointer hover:bg-[var(--app-surface-muted)]/40 transition-colors"
                    >
                      <td className="py-3 px-5 text-neutral-900 dark:text-neutral-100 font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          {expandedRows.assets ? (
                            <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                          )}
                          {isVi ? '1. Tổng tài sản' : '1. Total Assets'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-neutral-950 dark:text-white whitespace-nowrap">
                        {fmtFull(summary.totalAssets)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400">100%</td>
                    </tr>
                    {expandedRows.assets && (
                      <>
                        {assetBreakdown.segments
                          .filter((seg) => seg.amount > 0)
                          .map((seg) => (
                            <React.Fragment key={`stmt-asset-${seg.key}`}>
                              <tr className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs">
                                <td className="py-2 px-5 pl-11 text-neutral-700 dark:text-neutral-300">
                                  <span className="inline-flex items-center gap-2">
                                    <span
                                      className="w-2 h-2 rounded-[2px] shrink-0"
                                      style={{ backgroundColor: seg.color }}
                                    />
                                    <span className="font-medium">{isVi ? seg.labelVi : seg.labelEn}</span>
                                    {seg.count > 0 && (
                                      <span className="text-[11px] text-neutral-400">({seg.count})</span>
                                    )}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                                  {fmtFull(seg.amount)}
                                </td>
                                <td className="py-2 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                                  {seg.pct}%
                                </td>
                              </tr>
                              {seg.key === 'savings' &&
                                (workspace.savingsDeposits ?? [])
                                  .filter((d) => d.status === 'active' && d.principal > 0)
                                  .map((dep) => {
                                    const depAmt =
                                      dep.currency === workspace.currency
                                        ? dep.principal
                                        : convertCurrency(dep.principal, dep.currency, workspace.currency);
                                    return (
                                      <tr
                                        key={`stmt-sav-${dep.id}`}
                                        className="bg-[var(--app-surface-muted)]/10 dark:bg-white/[0.01] text-[11px] text-neutral-500 dark:text-neutral-400"
                                      >
                                        <td className="py-1.5 px-5 pl-16">
                                          └ {dep.name} ({dep.annualInterestRate}%/năm)
                                        </td>
                                        <td className="py-1.5 px-3 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400 whitespace-nowrap">
                                          {fmtFull(depAmt)}
                                        </td>
                                        <td className="py-1.5 px-5 text-right font-mono tabular-nums">
                                          {summary.totalAssets > 0
                                            ? `${Math.round((depAmt / summary.totalAssets) * 1000) / 10}%`
                                            : '0%'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                              {seg.key === 'lending' &&
                                lendingPositions.map((loan) => (
                                  <tr
                                    key={`stmt-lend-${loan.id}`}
                                    className="bg-[var(--app-surface-muted)]/10 dark:bg-white/[0.01] text-[11px] text-neutral-500 dark:text-neutral-400"
                                  >
                                    <td className="py-1.5 px-5 pl-16">
                                      └ {loan.name}
                                    </td>
                                    <td className="py-1.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                      {fmtFull(loan.principalRemaining)}
                                    </td>
                                    <td className="py-1.5 px-5 text-right font-mono tabular-nums">
                                      {summary.totalAssets > 0
                                        ? `${Math.round((loan.principalRemaining / summary.totalAssets) * 1000) / 10}%`
                                        : '0%'}
                                    </td>
                                  </tr>
                                ))}
                            </React.Fragment>
                          ))}
                        {assetBreakdown.totalAssets === 0 && (
                          <tr className="bg-[var(--app-surface-muted)]/15 text-xs text-neutral-400">
                            <td colSpan={3} className="py-2 px-5 pl-11">
                              {isVi ? 'Chưa có tài sản nào được ghi nhận.' : 'No assets recorded.'}
                            </td>
                          </tr>
                        )}
                      </>
                    )}

                    {/* 2. Total Liabilities */}
                    <tr
                      onClick={() => toggleStatementRow('liabilities')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleStatementRow('liabilities'); } }}
                      aria-expanded={Boolean(expandedRows.liabilities)}
                      className="cursor-pointer hover:bg-[var(--app-surface-muted)]/40 transition-colors"
                    >
                      <td className="py-3 px-5 text-neutral-900 dark:text-neutral-100 font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          {expandedRows.liabilities ? (
                            <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                          )}
                          {isVi ? '2. Tổng nợ phải trả' : '2. Total Liabilities'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-red-600 dark:text-red-400 whitespace-nowrap">
                        {summary.totalLiabilities > 0 ? '-' : ''}{fmtFull(summary.totalLiabilities)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                        {summary.totalAssets > 0 ? `${Math.round((summary.totalLiabilities / summary.totalAssets) * 100)}%` : '0%'}
                      </td>
                    </tr>
                    {expandedRows.liabilities && (
                      <>
                        {creditLiabilityAccounts.map((card) => (
                          <tr
                            key={`stmt-cc-${card.id}`}
                            className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs"
                          >
                            <td className="py-2 px-5 pl-11 text-neutral-700 dark:text-neutral-300">
                              {card.isOverdraft
                                ? isVi
                                  ? `Âm số dư ví · ${card.name}`
                                  : `Overdraft · ${card.name}`
                                : isVi
                                ? `Thẻ / Khoản vay âm · ${card.name}`
                                : `Card / Loan · ${card.name}`}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-red-600 dark:text-red-400 whitespace-nowrap">
                              -{fmtFull(card.amount)}
                            </td>
                            <td className="py-2 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                              {summary.totalLiabilities > 0
                                ? `${Math.round((card.amount / summary.totalLiabilities) * 100)}%`
                                : '0%'}
                            </td>
                          </tr>
                        ))}
                        {borrowingPositions.length > 0 && (
                          <>
                            <tr className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs">
                              <td className="py-2 px-5 pl-11 text-neutral-700 dark:text-neutral-300 font-medium">
                                {isVi ? `Đi vay (phải trả) (${borrowingPositions.length})` : `Borrowed Loans (${borrowingPositions.length})`}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-red-600 dark:text-red-400 whitespace-nowrap">
                                -{fmtFull(summary.loanLiabilities)}
                              </td>
                              <td className="py-2 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                                {summary.totalLiabilities > 0
                                  ? `${Math.round((summary.loanLiabilities / summary.totalLiabilities) * 100)}%`
                                  : '0%'}
                              </td>
                            </tr>
                            {borrowingPositions.map((loan) => (
                              <tr
                                key={`stmt-borrow-${loan.id}`}
                                className="bg-[var(--app-surface-muted)]/10 dark:bg-white/[0.01] text-[11px] text-neutral-500 dark:text-neutral-400"
                              >
                                <td className="py-1.5 px-5 pl-16">
                                  └ {loan.name}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-red-600 dark:text-red-400 whitespace-nowrap">
                                  -{fmtFull(loan.principalRemaining)}
                                </td>
                                <td className="py-1.5 px-5 text-right font-mono tabular-nums">
                                  {summary.totalLiabilities > 0
                                    ? `${Math.round((loan.principalRemaining / summary.totalLiabilities) * 100)}%`
                                    : '0%'}
                                </td>
                              </tr>
                            ))}
                          </>
                        )}
                        {summary.totalLiabilities === 0 && (
                          <tr className="bg-[var(--app-surface-muted)]/15 text-xs text-neutral-400">
                            <td colSpan={3} className="py-2 px-5 pl-11">
                              {isVi ? 'Không có khoản nợ phải trả.' : 'No active liabilities.'}
                            </td>
                          </tr>
                        )}
                      </>
                    )}

                    {/* 3. Net Worth — soft-mint highlight */}
                    <tr
                      onClick={() => toggleStatementRow('netWorth')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleStatementRow('netWorth'); } }}
                      aria-expanded={Boolean(expandedRows.netWorth)}
                      className="bg-[var(--app-accent-soft)]/70 dark:bg-emerald-500/[0.1] cursor-pointer hover:bg-[var(--app-accent-soft)] transition-colors"
                    >
                      <td className="py-3 px-5 font-semibold text-neutral-950 dark:text-white">
                        <span className="inline-flex items-center gap-1.5">
                          {expandedRows.netWorth ? (
                            <ChevronDown className="w-3.5 h-3.5 text-[var(--app-accent-soft-fg)] dark:text-emerald-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[var(--app-accent-soft-fg)] dark:text-emerald-400 shrink-0" />
                          )}
                          {isVi ? '3. Tài sản ròng (Vốn tự có)' : '3. Net Worth'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[var(--app-accent-soft-fg)] dark:text-emerald-400 whitespace-nowrap">
                        {fmtFull(summary.netWorth)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-[var(--app-accent-soft-fg)] dark:text-emerald-400 font-semibold">
                        {summary.totalAssets > 0 ? `${Math.round((summary.netWorth / summary.totalAssets) * 100)}%` : '0%'}
                      </td>
                    </tr>
                    {expandedRows.netWorth && (
                      <>
                        <tr className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs text-neutral-600 dark:text-neutral-300">
                          <td className="py-1.5 px-5 pl-11">{isVi ? 'Tổng Tài sản (gồm tiền & cho vay)' : 'Total Assets'}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">{fmtFull(summary.totalAssets)}</td>
                          <td className="py-1.5 px-5 text-right font-mono tabular-nums text-neutral-400">100%</td>
                        </tr>
                        <tr className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs text-neutral-600 dark:text-neutral-300">
                          <td className="py-1.5 px-5 pl-11">{isVi ? 'Trừ: Tổng Nợ phải trả (đi vay & thẻ)' : 'Less: Total Liabilities'}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-red-600 dark:text-red-400 whitespace-nowrap">
                            {summary.totalLiabilities > 0 ? '-' : ''}{fmtFull(summary.totalLiabilities)}
                          </td>
                          <td className="py-1.5 px-5 text-right font-mono tabular-nums text-neutral-400">
                            {summary.totalAssets > 0 ? `${Math.round((summary.totalLiabilities / summary.totalAssets) * 100)}%` : '0%'}
                          </td>
                        </tr>
                        <tr className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs text-neutral-600 dark:text-neutral-300">
                          <td className="py-1.5 px-5 pl-11">{isVi ? 'Cân bằng vay / cho vay ròng' : 'Net Loan Balance'}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {summary.loanReceivables - summary.loanLiabilities >= 0 ? '+' : ''}
                            {fmtFull(summary.loanReceivables - summary.loanLiabilities)}
                          </td>
                          <td className="py-1.5 px-5 text-right text-[11px] text-neutral-400">
                            {isVi ? 'Phải thu − Phải trả' : 'Receivables − Debt'}
                          </td>
                        </tr>
                      </>
                    )}

                    {/* SECTION II: Income Statement */}
                    <tr className="bg-[var(--app-surface-muted)]/60 dark:bg-white/[0.03]">
                      <td colSpan={3} className="py-2 px-5 text-[11px] uppercase tracking-wider font-bold text-neutral-500 dark:text-neutral-400">
                        {isVi ? 'II. Kết quả thu - chi' : 'II. Income Statement'}
                      </td>
                    </tr>

                    {/* 4. Total Income */}
                    <tr
                      onClick={() => toggleStatementRow('income')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleStatementRow('income'); } }}
                      aria-expanded={Boolean(expandedRows.income)}
                      className="cursor-pointer hover:bg-[var(--app-surface-muted)]/40 transition-colors"
                    >
                      <td className="py-3 px-5 text-neutral-900 dark:text-neutral-100 font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          {expandedRows.income ? (
                            <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                          )}
                          {isVi ? '4. Tổng thu nhập' : '4. Total Income'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[var(--app-accent-soft-fg)] dark:text-emerald-400 whitespace-nowrap">
                        +{fmtFull(totalIncome)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                        100%
                      </td>
                    </tr>
                    {expandedRows.income && (
                      statementIncomeBreakdown.length > 0 ? (
                        statementIncomeBreakdown.map((row) => (
                          <tr
                            key={`stmt-inc-${row.category}`}
                            className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs"
                          >
                            <td className="py-2 px-5 pl-11 text-neutral-700 dark:text-neutral-300">{row.category}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-[var(--app-accent-soft-fg)] dark:text-emerald-400 whitespace-nowrap">
                              +{fmtFull(row.amount)}
                            </td>
                            <td className="py-2 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                              {row.pct}%
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr className="bg-[var(--app-surface-muted)]/15 text-xs text-neutral-400">
                          <td colSpan={3} className="py-2 px-5 pl-11">
                            {isVi ? 'Chưa có khoản thu trong kỳ này.' : 'No income recorded in this period.'}
                          </td>
                        </tr>
                      )
                    )}

                    {/* 5. Total Expenses */}
                    <tr
                      onClick={() => toggleStatementRow('expense')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleStatementRow('expense'); } }}
                      aria-expanded={Boolean(expandedRows.expense)}
                      className="cursor-pointer hover:bg-[var(--app-surface-muted)]/40 transition-colors"
                    >
                      <td className="py-3 px-5 text-neutral-900 dark:text-neutral-100 font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          {expandedRows.expense ? (
                            <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                          )}
                          {isVi ? '5. Tổng chi phí' : '5. Total Expenses'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-red-600 dark:text-red-400 whitespace-nowrap">
                        {totalExpense > 0 ? '-' : ''}{fmtFull(totalExpense)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                        {totalIncome > 0
                          ? `${expenseRatioPct}% ${isVi ? 'thu nhập' : 'of inc.'}`
                          : '0%'}
                      </td>
                    </tr>
                    {expandedRows.expense && (
                      statementExpenseBreakdown.length > 0 ? (
                        statementExpenseBreakdown.map((row) => (
                          <tr
                            key={`stmt-exp-${row.category}`}
                            className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs"
                          >
                            <td className="py-2 px-5 pl-11 text-neutral-700 dark:text-neutral-300">{row.category}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-red-600 dark:text-red-400 whitespace-nowrap">
                              -{fmtFull(row.amount)}
                            </td>
                            <td className="py-2 px-5 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                              {row.pct}%
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr className="bg-[var(--app-surface-muted)]/15 text-xs text-neutral-400">
                          <td colSpan={3} className="py-2 px-5 pl-11">
                            {isVi ? 'Chưa có khoản chi trong kỳ này.' : 'No expenses recorded in this period.'}
                          </td>
                        </tr>
                      )
                    )}

                    {/* 6. Net Surplus — soft-mint highlight */}
                    <tr
                      onClick={() => toggleStatementRow('surplus')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleStatementRow('surplus'); } }}
                      aria-expanded={Boolean(expandedRows.surplus)}
                      className="bg-[var(--app-accent-soft)]/70 dark:bg-emerald-500/[0.1] cursor-pointer hover:bg-[var(--app-accent-soft)] transition-colors"
                    >
                      <td className="py-3 px-5 font-semibold text-neutral-950 dark:text-white">
                        <span className="inline-flex items-center gap-1.5">
                          {expandedRows.surplus ? (
                            <ChevronDown className="w-3.5 h-3.5 text-[var(--app-accent-soft-fg)] dark:text-emerald-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[var(--app-accent-soft-fg)] dark:text-emerald-400 shrink-0" />
                          )}
                          {isVi ? '6. Thặng dư ròng' : '6. Net Surplus'}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                          totalNet >= 0 ? 'text-[var(--app-accent-soft-fg)] dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {totalNet >= 0 ? '+' : ''}{fmtFull(totalNet)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-neutral-700 dark:text-neutral-200">
                        {savingsRatePct}%
                      </td>
                    </tr>
                    {expandedRows.surplus && (
                      <>
                        <tr className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs text-neutral-600 dark:text-neutral-300">
                          <td className="py-1.5 px-5 pl-11">{isVi ? 'Tổng Thu nhập' : 'Total Income'}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-[var(--app-accent-soft-fg)] dark:text-emerald-400 whitespace-nowrap">+{fmtFull(totalIncome)}</td>
                          <td className="py-1.5 px-5 text-right font-mono tabular-nums text-neutral-400">100%</td>
                        </tr>
                        <tr className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs text-neutral-600 dark:text-neutral-300">
                          <td className="py-1.5 px-5 pl-11">{isVi ? 'Trừ: Tổng Chi phí' : 'Less: Total Expenses'}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">{totalExpense > 0 ? '-' : ''}{fmtFull(totalExpense)}</td>
                          <td className="py-1.5 px-5 text-right font-mono tabular-nums text-neutral-400">
                            {totalIncome > 0 ? `${expenseRatioPct}%` : '0%'}
                          </td>
                        </tr>
                        <tr className="bg-[var(--app-surface-muted)]/20 dark:bg-white/[0.015] text-xs text-neutral-600 dark:text-neutral-300">
                          <td className="py-1.5 px-5 pl-11">{isVi ? 'Lưu ý dòng tiền vay / cho vay' : 'Note on Loan Flows'}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {fmtFull(summary.loanReceivables)} / -{fmtFull(summary.loanLiabilities)}
                          </td>
                          <td className="py-1.5 px-5 text-right text-[11px] text-neutral-400">
                            {isVi ? 'Ghi nhận ở Mục I (Cân đối)' : 'Shown in Balance Sheet'}
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Financial Health Card matching reference screenshot 06 */}
            <Card padding="none" className="rounded-[14px] p-5 flex flex-col gap-5">
              <h2 className="text-[16px] font-bold text-neutral-950 dark:text-white tracking-tight">
                {isVi ? 'Sức khoẻ tài chính' : 'Financial Health'}
              </h2>
              <div className="space-y-4">
                {healthMetrics.map((m) => (
                  <div key={m.label} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-neutral-700 dark:text-neutral-200">
                        {m.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${toneBadge[m.tone]}`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <div className="h-[6px] w-full rounded-full bg-[var(--app-surface-muted)] dark:bg-neutral-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${toneBar[m.tone]}`}
                        style={{ width: `${Math.max(m.pct > 0 ? 1.5 : 0, m.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        );
      })()}

      {/* Detailed Total Assets Breakdown — Stacked Vertical Columns + Right-Side Legend */}
      <Card padding="sm" className="space-y-3 relative">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-white">
              {isMultiYear
                ? isVi
                  ? 'Cơ cấu Tổng tài sản qua các năm'
                  : 'Total Assets Structure by Year'
                : isVi
                ? `Cơ cấu Tổng tài sản · Năm ${selectedYear}`
                : `Total Assets Structure · ${selectedYear}`}
            </h2>
          </div>
          <span className="text-xs sm:text-sm font-mono font-bold tabular-nums text-neutral-950 dark:text-white">
            {fmtFull(assetBreakdown.totalAssets)}
          </span>
        </div>

        <StackedAssetBreakdownChart
          series={assetSeries}
          meta={ASSET_BREAKDOWN_META.map((m) => ({
            key: m.key,
            label: isVi ? m.labelVi : m.labelEn,
            color: m.color,
            description: isVi ? m.descriptionVi : m.descriptionEn,
          }))}
          currency={workspace.currency}
          numberFormat={numberFormat}
          hideAmounts={hideAmounts}
          language={language}
          activeKey={activeAssetKey}
          onHoverKey={setHoveredAssetKey}
          onSelectKey={(key) => setSelectedAssetKey((prev) => (prev === key ? null : key))}
        />

        {activeAssetSegment && (
          <div
            role="tooltip"
            className="rounded-[8px] bg-neutral-950 text-white dark:bg-[#1C1C1E] border border-neutral-800 px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
          >
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 font-semibold">
                <span
                  className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: activeAssetSegment.color }}
                />
                <span>{isVi ? activeAssetSegment.labelVi : activeAssetSegment.labelEn}</span>
                <span className="text-neutral-400 font-normal">
                  · {activeAssetSegment.count} {isVi ? 'khoản' : 'items'}
                </span>
              </div>
              <p className="text-[11px] text-neutral-300">
                {isVi ? activeAssetSegment.descriptionVi : activeAssetSegment.descriptionEn}
              </p>
            </div>
            <div className="font-mono tabular-nums text-left sm:text-right shrink-0">
              <p className="text-sm font-bold">{fmtFull(activeAssetSegment.amount)}</p>
              <p className="text-[11px] text-emerald-400 font-semibold">
                {activeAssetSegment.pct}% {isVi ? 'tổng tài sản hiện tại' : 'of current total'}
              </p>
            </div>
          </div>
        )}
      </Card>

      {/* Main Chart Card */}
      <Card padding="sm" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-white">
            {isMultiYear
              ? isVi ? 'Biểu đồ dòng tiền qua các năm' : 'Multi-Year Cash Flow'
              : isVi ? `Dòng tiền 12 tháng · Năm ${selectedYear}` : `12-Month Cash Flow · ${selectedYear}`}
          </h2>
          <span className="text-xs font-mono text-neutral-400 tabular-nums">
            {isVi ? 'Thu vs Chi' : 'In vs Out'}
          </span>
        </div>

        <CashFlowChart
          data={chartData}
          currency={workspace.currency}
          language={language}
          hideAmounts={hideAmounts}
          scrollable={!isMultiYear}
          showNetWorthLine
          onSelectMonth={
            isMultiYear
              ? (yr) => setPeriodMode(yr)
              : (mk) => {
                  if (/^\d{4}-\d{2}$/.test(mk)) onSelectMonthInOverview(mk);
                }
          }
        />

        <div className="bg-[var(--app-chrome)] dark:bg-neutral-900/40 border border-[var(--app-border-subtle)] rounded-[8px] p-3">
          <div className="flex items-center justify-between mb-1 gap-2">
            <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
              {isMultiYear
                ? isVi ? 'Tài sản ròng cuối từng năm' : 'Year-End Net Worth'
                : isVi ? `Biến động tài sản ròng năm ${selectedYear}` : `Net Worth Trend ${selectedYear}`}
            </span>
            {netWorthSeries.length > 0 && (
              <span className="text-xs font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                {fmtFull(netWorthSeries[netWorthSeries.length - 1].value)}
              </span>
            )}
          </div>
          <NetWorthSparkline
            points={netWorthSeries}
            currency={workspace.currency}
            language={language}
            hideAmounts={hideAmounts}
          />
        </div>
      </Card>

      {/* Wallets Balances & Loans / Lending Overview (merged from DashboardView) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <section className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0D0E12] p-4 border border-[var(--app-border)] shadow-[var(--app-card-shadow)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-white">
              {isVi ? 'Số dư các ví & tài khoản' : 'Wallets & Accounts'}
            </h2>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="text-xs font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
              >
                {isVi ? 'Quản lý ví' : 'Manage'}
              </button>
            )}
          </div>

          {walletRows.length === 0 ? (
            <p className="text-sm text-neutral-400 py-5 text-center">
              {isVi ? 'Chưa có ví nào.' : 'No active wallets.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {walletRows.map((w) => (
                <div key={w.id} className="flex items-center gap-2.5 min-w-0">
                  <BankBadge name={w.name} institution={w.institution} type={w.type} size="sm" />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                      <span className="truncate font-medium text-neutral-900 dark:text-white">{w.name}</span>
                      <span
                        className={`font-mono tabular-nums font-semibold shrink-0 ${
                          w.value < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-900 dark:text-neutral-100'
                        }`}
                      >
                        {fmtFull(w.value)}
                      </span>
                    </div>
                    {w.value !== 0 && (
                      <div className="h-1.5 w-full rounded-[4px] bg-[var(--app-surface-muted)] dark:bg-neutral-800 overflow-hidden">
                        <div
                          className={`h-full rounded-[4px] ${w.value < 0 ? 'bg-rose-500' : 'bg-[var(--app-accent)]'}`}
                          style={{ width: `${Math.max(2, w.widthPct)}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0D0E12] p-4 space-y-3 border border-[var(--app-border)] shadow-[var(--app-card-shadow)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-white">
              {isVi ? 'Khoản vay & Cho vay' : 'Loans & Lending'}
            </h2>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('assets_liabilities')}
                className="text-xs font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
              >
                {isVi ? 'Xem chi tiết' : 'View all'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[8px] bg-[var(--app-surface)] dark:bg-black/60 p-3">
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Đang nợ (Đi vay)' : 'Borrowed'}
              </p>
              <p className="text-sm sm:text-base font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-0.5 break-words">
                {fmtFull(borrowTotal)}
              </p>
            </div>
            <div className="rounded-[8px] bg-[var(--app-surface)] dark:bg-black/60 p-3">
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Cần thu (Cho vay)' : 'Lent out'}
              </p>
              <p className="text-sm sm:text-base font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5 break-words">
                {fmtFull(lendTotal)}
              </p>
            </div>
          </div>

          {activeLoans.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
              {isVi ? 'Không có khoản vay hoặc cho vay đang mở.' : 'No active loans or lending entries.'}
            </p>
          ) : (
            <div className="space-y-1.5">
              {activeLoans.slice(0, 4).map((l) => (
                <div
                  key={l.id}
                  className="rounded-[8px] bg-[var(--app-surface)] dark:bg-black/40 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900 dark:text-white truncate">{l.name}</p>
                    <p className="text-[11px] text-neutral-500">
                      {l.direction === 'lend' ? (isVi ? 'Cho vay' : 'Lent') : isVi ? 'Đi vay' : 'Borrowed'}
                      {l.nextDueDate ? ` · ${isVi ? 'Hạn:' : 'Due:'} ${l.nextDueDate}` : ''}
                    </p>
                  </div>
                  <span
                    className={`font-mono tabular-nums font-semibold shrink-0 ${
                      l.direction === 'lend'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {fmtFull(l.principalRemaining)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Breakdown Table: Either Multi-Year Comparison OR 12-Month Detail */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-3 bg-[var(--app-chrome)] dark:bg-neutral-900/50 border-b border-[var(--app-border-subtle)] flex items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-white">
            {isMultiYear
              ? isVi ? 'Bảng so sánh từng năm' : 'Year-by-Year Comparison'
              : isVi ? `Chi tiết 12 tháng · Năm ${selectedYear}` : `Monthly Breakdown · ${selectedYear}`}
          </h2>
          {isMultiYear && multiYearData.bestSavingsYear && (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {isVi
                ? `Tốt nhất: ${multiYearData.bestSavingsYear.year} (${multiYearData.bestSavingsYear.savingsRatePct}%)`
                : `Best: ${multiYearData.bestSavingsYear.year}`}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          {isMultiYear ? (
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-neutral-100 dark:border-neutral-900 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  <th className="py-2.5 px-4 font-semibold">{isVi ? 'Năm' : 'Year'}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{isVi ? 'Thu nhập' : 'Income'}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{isVi ? 'Chi tiêu' : 'Expense'}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{isVi ? 'Còn lại' : 'Net'}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{isVi ? 'Tỷ lệ TK' : 'Saved'}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{isVi ? 'Tài sản ròng' : 'Net Worth'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900 text-xs sm:text-sm">
                {[...multiYearData.years].reverse().map((row) => (
                  <tr
                    key={row.year}
                    onClick={() => setPeriodMode(row.year)}
                    className="hover:bg-[var(--app-surface-muted)]/60 dark:hover:bg-white/[0.03] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                      <span>{row.year}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400" />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      <div>+{fmtFull(row.income)}</div>
                      {row.incomeDeltaPct !== null && (
                        <div className="text-[11px] text-neutral-400 inline-flex items-center gap-0.5">
                          {row.incomeDeltaPct >= 0 ? (
                            <TrendingUp className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <TrendingDown className="w-3 h-3 text-rose-500" />
                          )}
                          {row.incomeDeltaPct >= 0 ? '+' : ''}
                          {row.incomeDeltaPct}%
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                      <div>{fmtFull(row.expense)}</div>
                      {row.expenseDeltaPct !== null && (
                        <div className="text-[11px] text-neutral-400">
                          {row.expenseDeltaPct >= 0 ? '+' : ''}
                          {row.expenseDeltaPct}%
                        </div>
                      )}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        row.net >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {row.net >= 0 ? '+' : ''}
                      {fmtFull(row.net)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                      {row.savingsRatePct}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-neutral-900 dark:text-white whitespace-nowrap">
                      {fmtFull(row.netWorth)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-neutral-100 dark:border-neutral-900 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  <th className="py-2.5 px-4 font-semibold">{isVi ? 'Tháng' : 'Month'}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{isVi ? 'Thu nhập' : 'Income'}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{isVi ? 'Chi tiêu' : 'Expense'}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{isVi ? 'Dòng tiền ròng' : 'Net'}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{isVi ? 'Tỷ lệ TK' : 'Saved'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900 text-xs sm:text-sm">
                {annualData.months.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-sm text-neutral-400">
                      {isVi ? `Chưa có giao dịch trong năm ${selectedYear}.` : `No transactions in ${selectedYear}.`}
                    </td>
                  </tr>
                )}
                {annualData.months.map((m) => {
                  const hasData = m.income > 0 || m.expense > 0;
                  return (
                    <tr
                      key={m.monthKey}
                      onClick={() => onSelectMonthInOverview(m.monthKey)}
                      className={`hover:bg-[var(--app-surface-muted)]/60 dark:hover:bg-white/[0.03] cursor-pointer transition-colors ${
                        hasData ? '' : 'opacity-55'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono font-medium text-neutral-900 dark:text-white flex items-center gap-1.5">
                        <span>{`T${Number(m.monthKey.split('-')[1] || 1)}/${selectedYear}`}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400" />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {m.income > 0 ? `+${fmtFull(m.income)}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                        {m.expense > 0 ? `-${fmtFull(m.expense)}` : '—'}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          !hasData
                            ? 'text-neutral-400'
                            : m.net >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {hasData ? `${m.net >= 0 ? '+' : ''}${fmtFull(m.net)}` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                        {m.income > 0 ? `${m.savingsRatePct}%` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Annual Category Breakdown: Expenses & Income */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <Card padding="sm" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-white">
              {isVi ? `Cơ cấu chi tiêu năm ${selectedYear}` : `Expense Breakdown (${selectedYear})`}
            </h2>
            <span className="text-xs font-mono text-neutral-500 tabular-nums shrink-0">
              {fmtFull(annualData.totalExpense)}
            </span>
          </div>

          {expenseBreakdown.length === 0 ? (
            <p className="text-sm text-neutral-400 py-6 text-center">
              {isVi ? 'Chưa có chi tiêu trong năm này.' : 'No spending recorded.'}
            </p>
          ) : (
            <div className="space-y-2">
              {expenseBreakdown.slice(0, 8).map((row, idx) => (
                <div key={row.category} className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <span className="truncate text-xs sm:text-sm font-medium text-neutral-800 dark:text-neutral-200 flex-1 min-w-0">
                    {row.category}
                  </span>
                  <span className="text-xs sm:text-sm font-mono font-semibold tabular-nums shrink-0 text-neutral-900 dark:text-white whitespace-nowrap">
                    {fmtFull(row.amount)}
                  </span>
                  <div className="h-2 w-14 sm:w-24 shrink-0 rounded-[4px] bg-[var(--app-surface-muted)] dark:bg-neutral-900 overflow-hidden">
                    <div
                      className="h-full rounded-[4px] transition-all duration-300"
                      style={{
                        width: `${Math.max(4, Math.round((row.amount / maxExpenseCat) * 100))}%`,
                        backgroundColor: BAR_COLORS[idx % BAR_COLORS.length],
                      }}
                    />
                  </div>
                  <span className="text-[11px] sm:text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400 w-10 text-right shrink-0">
                    {row.pctOfExpenses}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="sm" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-white">
              {isVi ? `Nguồn thu nhập năm ${selectedYear}` : `Income Sources (${selectedYear})`}
            </h2>
            <span className="text-xs font-mono text-neutral-500 tabular-nums shrink-0">
              {fmtFull(annualData.totalIncome)}
            </span>
          </div>

          {annualData.incomeBreakdown.length === 0 ? (
            <p className="text-sm text-neutral-400 py-6 text-center">
              {isVi ? 'Chưa có thu nhập trong năm này.' : 'No income recorded.'}
            </p>
          ) : (
            <div className="space-y-2">
              {annualData.incomeBreakdown.slice(0, 6).map((row) => (
                <div key={row.category} className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <span className="truncate text-xs sm:text-sm font-medium text-neutral-800 dark:text-neutral-200 flex-1 min-w-0">
                    {row.category}
                  </span>
                  <span className="text-xs sm:text-sm font-mono font-semibold tabular-nums shrink-0 text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    +{fmtFull(row.amount)}
                  </span>
                  <div className="h-2 w-14 sm:w-24 shrink-0 rounded-[4px] bg-[var(--app-surface-muted)] dark:bg-neutral-900 overflow-hidden">
                    <div
                      className="h-full rounded-[4px] bg-emerald-500 transition-all duration-300"
                      style={{
                        width: `${Math.max(4, Math.round((row.amount / maxIncomeCat) * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="text-[11px] sm:text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400 w-10 text-right shrink-0">
                    {row.pct}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Transactions (merged from Overview) */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-3 bg-[var(--app-chrome)] dark:bg-neutral-900/50 border-b border-[var(--app-border-subtle)] flex items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-white">
            {isVi ? 'Giao dịch gần đây' : 'Recent Transactions'}
          </h2>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
            >
              {isVi ? 'Mở sổ Thu & Chi' : 'Open Ledger'}
            </button>
          )}
        </div>
        {recentTransactions.length === 0 ? (
          <p className="py-8 px-4 text-center text-sm text-neutral-400">
            {isVi ? 'Chưa có giao dịch.' : 'No recent transactions.'}
          </p>
        ) : (
          <div className="divide-y divide-neutral-100/80 dark:divide-neutral-900">
            {recentTransactions.map((tx) => {
              const isInc = tx.type === 'income';
              const isTransfer = tx.type === 'transfer';
              return (
                <div
                  key={tx.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-[6px] flex items-center justify-center shrink-0 ${
                        isInc
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : isTransfer
                          ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                          : 'bg-[var(--app-surface-muted)] dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      {isInc ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : isTransfer ? (
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-neutral-950 dark:text-white truncate">
                        {tx.description || tx.category}
                      </p>
                      <p className="text-[11px] text-neutral-500 truncate">
                        {tx.date} · {tx.category}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono tabular-nums font-semibold shrink-0 whitespace-nowrap ${
                      isInc
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : isTransfer
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-neutral-900 dark:text-white'
                    }`}
                  >
                    {isTransfer ? '⇄ ' : isInc ? '+' : '-'}
                    {fmtFull(tx.amount, tx.currency)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
