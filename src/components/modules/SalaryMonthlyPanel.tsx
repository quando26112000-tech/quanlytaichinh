import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, Transaction, WorkspaceData } from '../../types/finance';
import {
  findPreviousConfiguredMonth,
  formatCurrency,
  getCurrentYearMonth,
  hasMonthAllocationConfig,
  isCountableExpense,
  isCountableIncome,
  matchesDateRange,
} from '../../utils/accounting';
import { computeMonthlySpreadsheetSummary } from '../../utils/ledgerSync';
import { Button, Card } from '../ui/Primitives';

interface SalaryMonthlyPanelProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  monthPrefix: string;
  onChangeMonth: (nextMonth: string) => void;
  onCopyAllocationFromPreviousMonth?: (targetMonthKey: string) => void;
  onOpenBudgets?: () => void;
  onSelectTx: (tx: Transaction) => void;
  onEditTx?: (tx: Transaction) => void;
  onAddExpense: (defaultCategory?: string) => void;
  onAddIncome: () => void;
  onDeleteTx?: (tx: Transaction) => void;
  onToggleCompletedCategory?: (monthKey: string, category: string) => void;
  accountNameById: (id?: string) => string;
}

const EN_MONTHS = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

function shiftMonth(monthPrefix: string, delta: number): string {
  const [yStr, mStr] = monthPrefix.slice(0, 7).split('-');
  const d = new Date(Number(yStr) || new Date().getFullYear(), (Number(mStr) || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthHeading(monthPrefix: string, isVi: boolean): string {
  const [y, m] = monthPrefix.slice(0, 7).split('-');
  const mNum = Number(m) || 1;
  if (isVi) return `THÁNG ${mNum}`;
  return EN_MONTHS[mNum - 1] || monthPrefix;
}

function formatMonthLabel(monthPrefix: string, isVi: boolean): string {
  const [y, m] = monthPrefix.slice(0, 7).split('-');
  if (!y || !m) return monthPrefix;
  return isVi ? `Tháng ${Number(m)}/${y}` : `${m}/${y}`;
}

function formatShortCategoryLabel(label: string, maxLen = 14): string {
  const clean = (label || '').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export const SalaryMonthlyPanel: React.FC<SalaryMonthlyPanelProps> = ({
  workspace,
  language,
  numberFormat,
  monthPrefix,
  onChangeMonth,
  onCopyAllocationFromPreviousMonth,
  onOpenBudgets,
  onSelectTx,
  onEditTx,
  onDeleteTx,
  onToggleCompletedCategory,
  accountNameById,
}) => {
  const isVi = language === 'vi';
  const currentMonth = getCurrentYearMonth();
  const normalizedMonth = monthPrefix.length >= 7 ? monthPrefix.slice(0, 7) : currentMonth;

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [hoveredBarKey, setHoveredBarKey] = useState<string | null>(null);
  const [showAllTxList, setShowAllTxList] = useState(false);

  const isMonthConfigured = useMemo(
    () => hasMonthAllocationConfig(workspace, normalizedMonth),
    [workspace, normalizedMonth]
  );
  const prevConfiguredMonth = useMemo(
    () => findPreviousConfiguredMonth(workspace, normalizedMonth),
    [workspace, normalizedMonth]
  );

  const summary = useMemo(
    () => computeMonthlySpreadsheetSummary(workspace, normalizedMonth),
    [workspace, normalizedMonth]
  );

  const chartData = useMemo(() => {
    const rows = summary.categoryRows.filter((r) => r.actual > 0 || r.lastMonthActual > 0);
    const maxVal = Math.max(1, ...rows.map((r) => Math.max(r.actual, r.lastMonthActual)));
    // Round up to a clean 5-tick ceiling
    const magnitude = Math.pow(10, Math.max(3, Math.floor(Math.log10(maxVal)) - 1));
    const ceilVal = Math.ceil((maxVal * 1.08) / (magnitude * 5)) * magnitude * 5;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((p) => Math.round(ceilVal * p));
    return { rows, maxVal: Math.max(ceilVal, maxVal), ticks };
  }, [summary.categoryRows]);

  const filteredCategoryTxs = useMemo(() => {
    if (!selectedCategory && !showAllTxList) return [];
    return workspace.transactions
      .filter((tx) => {
        if (!matchesDateRange(tx.date, normalizedMonth)) return false;
        if (selectedCategory) {
          return (tx.category || '').trim().toLowerCase() === selectedCategory.trim().toLowerCase();
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [workspace.transactions, normalizedMonth, selectedCategory, showAllTxList]);

  const hoveredRow = useMemo(
    () => chartData.rows.find((r) => r.category === hoveredBarKey) || null,
    [chartData.rows, hoveredBarKey]
  );

  const fmt = (amt: number) => formatCurrency(amt, workspace.currency, numberFormat);
  const fmtPct = (pct: number) =>
    `${pct.toLocaleString(numberFormat, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

  const usedPct =
    summary.totalBudget > 0
      ? Math.round((summary.totalActual / summary.totalBudget) * 1000) / 10
      : 0;
  const savingsAmt = Math.max(0, summary.balance);

  return (
    <div className="space-y-4">
      {/* 3 Top KPI Cards — matches screenshots 01, 02, 03 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Card padding="md" className="space-y-1">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Tổng thu' : 'Total Income'}
          </p>
          <p className="text-lg sm:text-[22px] font-extrabold font-mono tabular-nums text-[#047857] dark:text-emerald-400 tracking-tight break-words leading-tight">
            {fmt(summary.totalIncome)}
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {summary.totalIncome > 0 ? (isVi ? '100% nguồn thu' : '100% of income') : '—'}
          </p>
        </Card>

        <Card padding="md" className="space-y-1">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Tổng chi' : 'Total Expenses'}
          </p>
          <p className="text-lg sm:text-[22px] font-extrabold font-mono tabular-nums text-[#DC2626] dark:text-rose-400 tracking-tight break-words leading-tight">
            {fmt(summary.totalExpenses)}
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {isVi ? `${fmtPct(summary.expensePct)} thu nhập` : `${fmtPct(summary.expensePct)} of income`}
          </p>
        </Card>

        <Card padding="md" className="col-span-2 sm:col-span-1 space-y-1">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Còn lại' : 'Remaining'}
          </p>
          <p
            className={`text-lg sm:text-[22px] font-extrabold font-mono tabular-nums tracking-tight break-words leading-tight ${
              summary.balance < 0
                ? 'text-[#DC2626] dark:text-rose-400'
                : 'text-neutral-950 dark:text-white'
            }`}
          >
            {fmt(summary.balance)}
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {isVi ? `Tỷ lệ tiết kiệm ${fmtPct(summary.balancePct)}` : `Savings rate ${fmtPct(summary.balancePct)}`}
          </p>
        </Card>
      </div>

      {/* Subtle Month Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-[12px] bg-[var(--app-surface)] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] p-1">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory(null);
              onChangeMonth(shiftMonth(normalizedMonth, -1));
            }}
            aria-label={isVi ? 'Tháng trước' : 'Previous month'}
            className="h-7 w-7 rounded-lg flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-[var(--app-surface-muted)] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2.5 text-xs sm:text-sm font-bold text-neutral-950 dark:text-white whitespace-nowrap">
            {formatMonthLabel(normalizedMonth, isVi)}
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory(null);
              onChangeMonth(shiftMonth(normalizedMonth, 1));
            }}
            aria-label={isVi ? 'Tháng sau' : 'Next month'}
            className="h-7 w-7 rounded-lg flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-[var(--app-surface-muted)] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {normalizedMonth !== currentMonth && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                onChangeMonth(currentMonth);
              }}
              className="font-semibold text-[var(--app-accent-soft-fg)] hover:underline cursor-pointer"
            >
              {isVi ? 'Về tháng này' : 'This month'}
            </button>
          )}
          {onCopyAllocationFromPreviousMonth && !isMonthConfigured && (
            <button
              type="button"
              onClick={() => onCopyAllocationFromPreviousMonth(normalizedMonth)}
              title={
                prevConfiguredMonth
                  ? isVi
                    ? `Sao chép ngân sách từ ${formatMonthLabel(prevConfiguredMonth, true)}`
                    : `Copy budget from ${prevConfiguredMonth}`
                  : undefined
              }
              className="inline-flex items-center gap-1 font-medium text-neutral-600 dark:text-neutral-300 hover:text-[var(--app-accent-soft-fg)] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {isVi ? 'Sao chép hạn mức' : 'Copy budget'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSelectedCategory(null);
              setShowAllTxList((v) => !v);
            }}
            className="font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
          >
            {showAllTxList
              ? isVi
                ? 'Ẩn giao dịch'
                : 'Hide ledger'
              : isVi
              ? 'Xem giao dịch tháng'
              : 'View month rows'}
          </button>
          {onOpenBudgets && (
            <button
              type="button"
              onClick={onOpenBudgets}
              className="font-semibold text-[var(--app-accent-soft-fg)] hover:underline cursor-pointer"
            >
              {isVi ? 'Cài đặt hạn mức →' : 'Budget settings →'}
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Dashboard: Left Budget Progress List + Right Income Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)] gap-4 items-start">
        {/* Left: Ngân sách theo danh mục */}
        <Card padding="md" className="flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 mb-1">
            <h3 className="text-base font-bold text-neutral-950 dark:text-white tracking-tight">
              {isVi ? 'Ngân sách theo danh mục' : 'Budget by Category'}
            </h3>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--app-surface-muted)] dark:bg-[#18231E] text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 whitespace-nowrap shrink-0 tabular-nums">
              {isVi ? `Đã dùng ${fmtPct(usedPct)}` : `Used ${fmtPct(usedPct)}`}
            </span>
          </div>

          {summary.categoryRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
              {isVi
                ? 'Chưa có danh mục chi tiêu trong tháng này. Hãy ghi chi tiêu hoặc cài đặt hạn mức trong Cài đặt.'
                : 'No expense categories recorded for this month yet.'}
            </div>
          ) : (
            <div className="divide-y divide-[var(--app-border-subtle)] flex-1">
              {summary.categoryRows.map((row) => {
                const hasBudget = row.budget > 0;
                const spentPct = hasBudget ? Math.min(100, Math.max(0, (row.actual / row.budget) * 100)) : 0;
                const isOver = hasBudget && row.actual > row.budget;
                const remaining = row.budget - row.actual;
                const remainingPct = hasBudget ? Math.round((remaining / row.budget) * 100) : 0;
                const isActive =
                  selectedCategory?.trim().toLowerCase() === row.category.trim().toLowerCase();
                const isChecked = Boolean(row.completedDate);

                return (
                  <div
                    key={row.category}
                    onClick={() => setSelectedCategory(isActive ? null : row.category)}
                    className={`py-3.5 px-2 -mx-2 rounded-xl transition-colors cursor-pointer space-y-2 ${
                      isActive
                        ? 'bg-[var(--app-accent-soft)]/55'
                        : 'hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-start sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isChecked}
                          aria-label={isVi ? `Đánh dấu hoàn tất ${row.name}` : `Mark ${row.name} completed`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleCompletedCategory?.(normalizedMonth, row.category);
                          }}
                          className={`h-4 w-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            isChecked
                              ? 'bg-[var(--app-accent)] border-[var(--app-accent)] text-[#042B1E]'
                              : 'border-neutral-300 dark:border-neutral-600 bg-transparent hover:border-[var(--app-accent)]'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                        <span className="text-[13.5px] font-bold text-neutral-950 dark:text-white leading-snug">
                          {row.name}
                        </span>
                      </div>
                      <span className="text-xs sm:text-[13px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400 text-right shrink-0">
                        <span className={row.actual > 0 ? 'font-semibold text-neutral-800 dark:text-neutral-100' : ''}>
                          {fmt(row.actual)}
                        </span>
                        <span className="mx-1">/</span>
                        <span>{fmt(row.budget)}</span>
                      </span>
                    </div>

                    {/* Thin rounded emerald progress track */}
                    <div className="h-[6px] w-full rounded-full bg-[var(--app-surface-muted)] dark:bg-[#1A2621] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${
                          isOver ? 'bg-[#EF4444]' : 'bg-[var(--app-accent)]'
                        }`}
                        style={{ width: `${row.actual > 0 ? Math.max(2, spentPct) : 0}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={
                          isOver
                            ? 'text-[#DC2626] dark:text-rose-400 font-medium'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }
                      >
                        {!hasBudget
                          ? isVi
                            ? 'Chưa đặt hạn mức'
                            : 'No budget set'
                          : isOver
                          ? isVi
                            ? `Vượt ${fmt(Math.abs(remaining))}`
                            : `Over by ${fmt(Math.abs(remaining))}`
                          : isVi
                          ? `Còn ${fmt(remaining)} (${remainingPct}%)`
                          : `Left ${fmt(remaining)} (${remainingPct}%)`}
                      </span>
                      {row.completedDate && (
                        <span className="text-[11px] font-mono text-[var(--app-accent-soft-fg)]">
                          {row.completedDate}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Right: Nguồn thu + Tiết kiệm / Chi tiêu mini cards */}
        <Card padding="md" className="flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <h3 className="text-base font-bold text-neutral-950 dark:text-white tracking-tight">
              {isVi ? 'Nguồn thu' : 'Income Sources'}
            </h3>

            {summary.incomeItems.length === 0 ? (
              <p className="py-6 text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Chưa có khoản thu trong tháng này.' : 'No income recorded this month.'}
              </p>
            ) : (
              <div className="divide-y divide-[var(--app-border-subtle)]">
                {summary.incomeItems.map((inc) => (
                  <div
                    key={inc.category}
                    onClick={() =>
                      setSelectedCategory(
                        selectedCategory?.trim().toLowerCase() === inc.category.trim().toLowerCase()
                          ? null
                          : inc.category
                      )
                    }
                    className="py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--app-surface-muted)]/40 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <span className="text-[13.5px] font-medium text-neutral-800 dark:text-neutral-200 truncate">
                      {inc.category}
                    </span>
                    <span className="text-[13.5px] font-mono font-bold tabular-nums text-[#047857] dark:text-emerald-400 whitespace-nowrap">
                      {fmt(inc.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-[12px] border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#141D19] p-3.5 space-y-1">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Tiết kiệm' : 'Savings'}
              </p>
              <p
                className={`text-sm sm:text-[15px] font-extrabold font-mono tabular-nums break-words leading-snug ${
                  summary.balance < 0
                    ? 'text-[#DC2626] dark:text-rose-400'
                    : 'text-neutral-950 dark:text-white'
                }`}
              >
                {fmt(savingsAmt)}
              </p>
            </div>
            <div className="rounded-[12px] border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#141D19] p-3.5 space-y-1">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Chi tiêu' : 'Expenses'}
              </p>
              <p className="text-sm sm:text-[15px] font-extrabold font-mono tabular-nums text-[#DC2626] dark:text-rose-400 break-words leading-snug">
                {fmt(summary.totalExpenses)}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Expandable detail rows when clicking a category or "Xem giao dịch tháng" */}
      {(selectedCategory || showAllTxList) && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[var(--app-border-subtle)] bg-[var(--app-chrome)]/60 dark:bg-white/[0.03] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              {selectedCategory
                ? isVi
                  ? `Giao dịch danh mục: ${selectedCategory} (${filteredCategoryTxs.length})`
                  : `Transactions: ${selectedCategory} (${filteredCategoryTxs.length})`
                : isVi
                ? `Toàn bộ giao dịch ${formatMonthLabel(normalizedMonth, true)} (${filteredCategoryTxs.length})`
                : `All transactions in ${formatMonthLabel(normalizedMonth, false)} (${filteredCategoryTxs.length})`}
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={<X className="w-3.5 h-3.5" />}
              onClick={() => {
                setSelectedCategory(null);
                setShowAllTxList(false);
              }}
            >
              {isVi ? 'Đóng' : 'Close'}
            </Button>
          </div>
          {filteredCategoryTxs.length === 0 ? (
            <p className="py-6 px-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Không có giao dịch nào trong kỳ này.' : 'No transactions found.'}
            </p>
          ) : (
            <div className="divide-y divide-[var(--app-border-subtle)]">
              {filteredCategoryTxs.map((tx) => {
                const isInc = isCountableIncome(tx) || tx.type === 'income' || tx.type === 'refund';
                const isExp = isCountableExpense(tx) || tx.type === 'expense';
                const isTransfer = tx.type === 'transfer';
                return (
                  <div
                    key={tx.id}
                    onClick={() => onSelectTx(tx)}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/60 dark:hover:bg-white/[0.04] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isInc
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : isTransfer
                            ? 'bg-neutral-200/70 dark:bg-neutral-800 text-neutral-500'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isInc ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : isTransfer ? (
                          <ArrowLeftRight className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                          {tx.description}
                        </p>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                          {tx.date} · {tx.category} ·{' '}
                          {isTransfer
                            ? `${accountNameById(tx.sourceAccountId)} → ${accountNameById(tx.destinationAccountId)}`
                            : accountNameById(tx.sourceAccountId || tx.destinationAccountId)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-sm font-mono font-semibold tabular-nums whitespace-nowrap ${
                          isInc
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isExp
                            ? 'text-neutral-950 dark:text-white'
                            : 'text-neutral-500'
                        }`}
                      >
                        {isInc ? '+' : isTransfer ? '⇄ ' : '-'}
                        {formatCurrency(tx.amount, tx.currency, numberFormat)}
                      </span>
                      {onEditTx && (
                        <button
                          type="button"
                          aria-label={isVi ? `Sửa ${tx.description}` : `Edit ${tx.description}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditTx(tx);
                          }}
                          className="p-1.5 rounded-md text-neutral-400 hover:text-[var(--app-accent)] hover:bg-[var(--app-accent-soft)]/60 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDeleteTx && (
                        <button
                          type="button"
                          aria-label={isVi ? `Xóa ${tx.description}` : `Delete ${tx.description}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteTx(tx);
                          }}
                          className="p-1.5 rounded-md text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Bottom Full-Width Grouped Bar Chart: Last Month vs This Month */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-5 text-xs font-semibold text-neutral-700 dark:text-neutral-200">
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-[2px] bg-[#0F766E] dark:bg-[#0D9488]" />
              {isVi ? `Tháng trước (${formatMonthLabel(summary.prevMonthKey, true)})` : 'Last Month'}
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-[2px] bg-[#65A30D] dark:bg-[#84CC16]" />
              {isVi ? `Tháng này (${formatMonthLabel(normalizedMonth, true)})` : 'This Month'}
            </span>
          </div>

          {hoveredRow ? (
            <div className="text-xs font-mono tabular-nums text-neutral-800 dark:text-neutral-200 flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="font-sans font-semibold">{hoveredRow.name}:</span>
              <span className="text-[#0F766E] dark:text-[#2DD4BF]">
                {isVi ? 'Tháng trước' : 'Last'}: {fmt(hoveredRow.lastMonthActual)}
              </span>
              <span className="text-[#4D7C0F] dark:text-[#A3E635]">
                {isVi ? 'Tháng này' : 'This'}: {fmt(hoveredRow.actual)}
              </span>
            </div>
          ) : (
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Di chuột vào cột để xem số tiền chi tiết' : 'Hover bars for exact amounts'}
            </span>
          )}
        </div>

        {chartData.rows.length === 0 ? (
          <div className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
            {isVi
              ? `Chưa có dữ liệu chi tiêu tháng ${summary.prevMonthKey} hoặc ${normalizedMonth} để so sánh.`
              : 'No expense data for comparison yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto pb-1">
            <div className="min-w-[640px] flex gap-2">
              {/* Y-Axis ticks */}
              <div className="w-24 shrink-0 h-[230px] flex flex-col justify-between items-end pr-2 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                {[...chartData.ticks].reverse().map((tick) => (
                  <span key={tick} className="leading-none whitespace-nowrap">
                    {fmt(tick)}
                  </span>
                ))}
              </div>

              {/* Plot area */}
              <div className="flex-1 min-w-0">
                <div className="relative h-[230px] border-l border-b border-[var(--app-border)] flex items-end justify-around px-2 gap-1.5">
                  {/* Horizontal gridlines */}
                  {chartData.ticks.slice(1).map((tick) => {
                    const pct = (tick / chartData.maxVal) * 100;
                    return (
                      <div
                        key={tick}
                        className="absolute left-0 right-0 border-t border-dashed border-[var(--app-border-subtle)] pointer-events-none"
                        style={{ bottom: `${pct}%` }}
                      />
                    );
                  })}

                  {chartData.rows.map((row) => {
                    const prevPct = row.lastMonthActual > 0 ? Math.max(2, (row.lastMonthActual / chartData.maxVal) * 100) : 0;
                    const currPct = row.actual > 0 ? Math.max(2, (row.actual / chartData.maxVal) * 100) : 0;
                    const isHovered = hoveredBarKey === row.category;
                    return (
                      <button
                        key={row.category}
                        type="button"
                        onMouseEnter={() => setHoveredBarKey(row.category)}
                        onMouseLeave={() => setHoveredBarKey((k) => (k === row.category ? null : k))}
                        onFocus={() => setHoveredBarKey(row.category)}
                        onClick={() =>
                          setSelectedCategory(
                            selectedCategory?.trim().toLowerCase() === row.category.trim().toLowerCase()
                              ? null
                              : row.category
                          )
                        }
                        aria-label={`${row.name}: ${isVi ? 'Tháng trước' : 'Last month'} ${fmt(row.lastMonthActual)}, ${
                          isVi ? 'Tháng này' : 'This month'
                        } ${fmt(row.actual)}`}
                        className={`relative z-10 flex-1 max-w-[68px] h-full flex items-end justify-center gap-1 px-0.5 cursor-pointer rounded-t transition-colors ${
                          isHovered ? 'bg-[var(--app-surface-muted)]/60 dark:bg-white/[0.06]' : ''
                        }`}
                      >
                        <div
                          className="w-[42%] max-w-[18px] rounded-t-[3px] bg-[#0F766E] dark:bg-[#0D9488] transition-[height] duration-300"
                          style={{ height: `${prevPct}%` }}
                        />
                        <div
                          className="w-[42%] max-w-[18px] rounded-t-[3px] bg-[#65A30D] dark:bg-[#84CC16] transition-[height] duration-300"
                          style={{ height: `${currPct}%` }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* X-Axis Labels */}
                <div className="flex justify-around px-2 gap-1.5 pt-2">
                  {chartData.rows.map((row) => (
                    <div
                      key={row.category}
                      title={row.name}
                      className="flex-1 max-w-[68px] text-center text-[10px] leading-tight text-neutral-600 dark:text-neutral-400 truncate"
                    >
                      {formatShortCategoryLabel(row.name, 10)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
