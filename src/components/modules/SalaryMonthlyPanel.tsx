import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, Transaction, WorkspaceData } from '../../types/finance';
import {
  buildMonthlyAllocationRows,
  computeSalaryMonthSnapshot,
  findPreviousConfiguredMonth,
  formatCurrency,
  getCurrentYearMonth,
  getTodayIsoDate,
  hasMonthAllocationConfig,
  isCountableExpense,
  isCountableIncome,
  isLoanFlowTransaction,
  matchesDateRange,
} from '../../utils/accounting';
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
  onAddExpense: (defaultCategory?: string) => void;
  onAddIncome: () => void;
  onDeleteTx?: (tx: Transaction) => void;
  accountNameById: (id?: string) => string;
}

function shiftMonth(monthPrefix: string, delta: number): string {
  const [yStr, mStr] = monthPrefix.slice(0, 7).split('-');
  const d = new Date(Number(yStr) || new Date().getFullYear(), (Number(mStr) || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthPrefix: string, isVi: boolean): string {
  const [y, m] = monthPrefix.slice(0, 7).split('-');
  if (!y || !m) return monthPrefix;
  return isVi ? `Tháng ${Number(m)}/${y}` : `${m}/${y}`;
}

function formatDateHeading(isoDate: string, todayIso: string, isVi: boolean): string {
  if (isoDate === todayIso) return isVi ? 'Hôm nay' : 'Today';
  const yParts = todayIso.split('-').map(Number);
  const yesterday = new Date(yParts[0], yParts[1] - 1, yParts[2] - 1);
  const yIso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(
    yesterday.getDate()
  ).padStart(2, '0')}`;
  if (isoDate === yIso) return isVi ? 'Hôm qua' : 'Yesterday';
  const [y, m, d] = isoDate.split('-');
  return d && m && y ? `${d}/${m}/${y}` : isoDate;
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
  onAddExpense,
  onAddIncome,
  onDeleteTx,
  accountNameById,
}) => {
  const isVi = language === 'vi';
  const todayIso = getTodayIsoDate();
  const currentMonth = getCurrentYearMonth();
  const normalizedMonth = monthPrefix.length >= 7 ? monthPrefix.slice(0, 7) : currentMonth;

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');

  const isMonthConfigured = useMemo(
    () => hasMonthAllocationConfig(workspace, normalizedMonth),
    [workspace, normalizedMonth]
  );
  const prevConfiguredMonth = useMemo(
    () => findPreviousConfiguredMonth(workspace, normalizedMonth),
    [workspace, normalizedMonth]
  );

  const snapshot = useMemo(
    () => computeSalaryMonthSnapshot(workspace, normalizedMonth, undefined, todayIso),
    [workspace, normalizedMonth, todayIso]
  );

  const allocationRows = useMemo(
    () => buildMonthlyAllocationRows(workspace, normalizedMonth, 'all'),
    [workspace, normalizedMonth]
  );

  const monthTransactions = useMemo(() => {
    return workspace.transactions
      .filter((tx) => {
        if (!matchesDateRange(tx.date, normalizedMonth)) return false;
        if (selectedCategory && tx.category.toLowerCase() !== selectedCategory.toLowerCase()) return false;
        if (typeFilter === 'expense' && !isCountableExpense(tx)) return false;
        if (typeFilter === 'income' && !isCountableIncome(tx)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [workspace.transactions, normalizedMonth, selectedCategory, typeFilter]);

  const groupedByDate = useMemo(() => {
    const groups: { date: string; items: Transaction[]; dayExpense: number; dayIncome: number }[] = [];
    const map = new Map<string, { date: string; items: Transaction[]; dayExpense: number; dayIncome: number }>();
    for (const tx of monthTransactions) {
      let g = map.get(tx.date);
      if (!g) {
        g = { date: tx.date, items: [], dayExpense: 0, dayIncome: 0 };
        map.set(tx.date, g);
        groups.push(g);
      }
      g.items.push(tx);
      if (tx.status === 'posted' || tx.status === 'approved') {
        if (isCountableExpense(tx)) g.dayExpense += tx.amount;
        if (isCountableIncome(tx)) g.dayIncome += tx.amount;
      }
    }
    return groups;
  }, [monthTransactions]);

  const groupMeta: Record<'essential' | 'lifestyle' | 'savings', { label: string; color: string }> = {
    essential: {
      label: isVi ? 'Thiết yếu' : 'Essential',
      color: 'bg-[#2563EB]',
    },
    lifestyle: {
      label: isVi ? 'Cá nhân' : 'Lifestyle',
      color: 'bg-[#F59E0B]',
    },
    savings: {
      label: isVi ? 'Tiết kiệm' : 'Savings',
      color: 'bg-[#10B981]',
    },
  };

  return (
    <div className="space-y-4">
      {/* Month Navigator */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-[10px] bg-[var(--app-surface)] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] p-1">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory(null);
              onChangeMonth(shiftMonth(normalizedMonth, -1));
            }}
            aria-label={isVi ? 'Tháng trước' : 'Previous month'}
            className="h-8 w-8 rounded-[6px] flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-[var(--app-surface-muted)] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2.5 text-sm font-semibold text-neutral-950 dark:text-white whitespace-nowrap">
            {formatMonthLabel(normalizedMonth, isVi)}
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory(null);
              onChangeMonth(shiftMonth(normalizedMonth, 1));
            }}
            aria-label={isVi ? 'Tháng sau' : 'Next month'}
            className="h-8 w-8 rounded-[6px] flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-[var(--app-surface-muted)] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {normalizedMonth !== currentMonth && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                onChangeMonth(currentMonth);
              }}
              className="px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-[var(--app-accent)] hover:bg-[var(--app-surface-muted)] cursor-pointer whitespace-nowrap"
            >
              {isVi ? 'Tháng này' : 'This month'}
            </button>
          )}
          {onCopyAllocationFromPreviousMonth && !isMonthConfigured && (
            <Button
              variant="outline"
              size="sm"
              icon={<Copy className="w-3.5 h-3.5" />}
              onClick={() => onCopyAllocationFromPreviousMonth(normalizedMonth)}
              title={
                prevConfiguredMonth
                  ? isVi
                    ? `Copy từ ${formatMonthLabel(prevConfiguredMonth, true)}`
                    : `Copy from ${prevConfiguredMonth}`
                  : isVi
                  ? 'Copy từ tháng gần nhất'
                  : 'Copy from previous month'
              }
            >
              {isVi ? 'Copy tháng trước' : 'Copy prev'}
            </Button>
          )}
          {onOpenBudgets && (
            <Button variant="outline" size="sm" onClick={onOpenBudgets}>
              {isVi ? 'Phân bổ' : 'Allocate'}
            </Button>
          )}
        </div>
      </div>

      {/* Unified Single Card: Lương / Chi / Còn lại + Thiết yếu / Cá nhân / Tiết kiệm */}
      <Card padding="sm" className="space-y-3">
        {/* Mobile (< sm): keep classic 3-col Lương | Chi | Còn lại on top */}
        <div className="sm:hidden grid grid-cols-3 gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Lương' : 'Salary'}
            </p>
            <p className="text-[13px] font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 truncate mt-0.5">
              {formatCurrency(snapshot.salaryBase, workspace.currency, numberFormat)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Chi' : 'Spent'}
            </p>
            <p className="text-[13px] font-bold font-mono tabular-nums text-[var(--app-chart-expense)] truncate mt-0.5">
              {formatCurrency(snapshot.actualExpenses, workspace.currency, numberFormat)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Còn lại' : 'Left'}
            </p>
            <p
              className={`text-[13px] font-bold font-mono tabular-nums truncate mt-0.5 ${
                snapshot.salaryBase > 0 && snapshot.remainingSpendable < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-neutral-950 dark:text-white'
              }`}
            >
              {snapshot.salaryBase > 0
                ? `${snapshot.remainingSpendable < 0 ? '-' : ''}${formatCurrency(
                    Math.abs(snapshot.remainingSpendable),
                    workspace.currency,
                    numberFormat
                  )}`
                : formatCurrency(0, workspace.currency, numberFormat)}
            </p>
          </div>
        </div>

        {/* Desktop (sm+): uniform horizontal bar rows for Lương, Chi, Còn lại */}
        <div className="hidden sm:block space-y-2.5">
          {[
            {
              key: 'salary',
              label: isVi ? 'Lương' : 'Salary',
              amount: snapshot.salaryBase,
              pct: snapshot.salaryBase > 0 ? 100 : 0,
              barColor: 'bg-emerald-500',
              textColor: 'text-emerald-600 dark:text-emerald-400',
              prefix: '',
            },
            {
              key: 'spent',
              label: isVi ? 'Chi' : 'Spent',
              amount: snapshot.actualExpenses,
              pct: snapshot.salaryBase > 0 ? Math.round((snapshot.actualExpenses / snapshot.salaryBase) * 100) : 0,
              barColor:
                snapshot.salaryBase > 0 && snapshot.actualExpenses > snapshot.salaryBase
                  ? 'bg-rose-500'
                  : 'bg-[var(--app-chart-expense)]',
              textColor:
                snapshot.salaryBase > 0 && snapshot.actualExpenses > snapshot.salaryBase
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-neutral-900 dark:text-white',
              prefix: '',
            },
            {
              key: 'remaining',
              label: isVi ? 'Còn lại' : 'Left',
              amount: snapshot.salaryBase > 0 ? Math.abs(snapshot.remainingSpendable) : 0,
              pct:
                snapshot.salaryBase > 0
                  ? Math.max(0, Math.round((snapshot.remainingSpendable / snapshot.salaryBase) * 100))
                  : 0,
              barColor:
                snapshot.salaryBase > 0 && snapshot.remainingSpendable < 0 ? 'bg-rose-500' : 'bg-[#2563EB]',
              textColor:
                snapshot.salaryBase > 0 && snapshot.remainingSpendable < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-neutral-950 dark:text-white',
              prefix: snapshot.salaryBase > 0 && snapshot.remainingSpendable < 0 ? '-' : '',
            },
          ].map((row) => (
            <div key={row.key} className="grid grid-cols-[96px_144px_46px_minmax(0,1fr)] items-center gap-4 min-w-0">
              <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200 truncate">
                {row.label}
              </span>
              <div className="h-2 w-full rounded-[4px] bg-[var(--app-surface-muted)] dark:bg-neutral-900 overflow-hidden">
                <div
                  className={`h-full rounded-[4px] transition-[width] duration-300 ${row.barColor}`}
                  style={{ width: `${Math.min(100, Math.max(0, row.pct))}%` }}
                />
              </div>
              <span className={`text-xs font-mono font-semibold tabular-nums text-right ${row.textColor}`}>
                {row.pct}%
              </span>
              <span className={`text-sm font-mono tabular-nums font-semibold text-right truncate ${row.textColor}`}>
                {row.prefix}
                {formatCurrency(row.amount, workspace.currency, numberFormat)}
              </span>
            </div>
          ))}
        </div>

        {/* Shared 50/30/20 Group Rows inside the same merged card */}
        {snapshot.salaryBase > 0 && (
          <div className="pt-2.5 border-t border-[var(--app-border-subtle)] space-y-2.5">
            {snapshot.groups.map((grp) => {
              const meta = groupMeta[grp.key];
              const ratio = grp.targetAmount > 0 ? Math.min(100, Math.round((grp.actualAmount / grp.targetAmount) * 100)) : 0;
              const isOver = grp.key !== 'savings' && grp.actualAmount > grp.targetAmount;
              return (
                <div
                  key={grp.key}
                  className="grid grid-cols-[78px_minmax(0,1fr)_40px_auto] sm:grid-cols-[96px_144px_46px_minmax(0,1fr)] items-center gap-2.5 sm:gap-4 min-w-0"
                >
                  <span className="text-xs sm:text-sm font-medium text-neutral-800 dark:text-neutral-200 truncate">
                    {meta.label}
                  </span>
                  <div className="h-2 w-full rounded-[4px] bg-[var(--app-surface-muted)] dark:bg-neutral-900 overflow-hidden">
                    <div
                      className={`h-full rounded-[4px] transition-[width] duration-300 ${isOver ? 'bg-rose-500' : meta.color}`}
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums text-right ${
                      isOver ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {Math.round(grp.pctOfSalary)}%
                  </span>
                  <span className="text-xs sm:text-sm font-mono tabular-nums font-medium text-neutral-600 dark:text-neutral-400 text-right whitespace-nowrap">
                    {formatCurrency(grp.actualAmount, workspace.currency, numberFormat)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Category Allocation — Read-only mirror of Bảng thiết lập tỷ lệ phân bổ (no % lương column) */}
      {allocationRows.length > 0 && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-2.5 bg-[var(--app-surface-muted)]/45 dark:bg-neutral-900/50 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              {isVi ? 'Phân bổ theo danh mục' : 'Allocation by Category'}
            </h2>
            <div className="flex items-center gap-3">
              {selectedCategory && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-accent)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  {isVi ? 'Tất cả' : 'All'}
                </button>
              )}
              {onOpenBudgets && (
                <button
                  type="button"
                  onClick={onOpenBudgets}
                  className="text-xs font-medium text-neutral-500 hover:text-[var(--app-accent)] dark:text-neutral-400 cursor-pointer whitespace-nowrap"
                >
                  {isVi ? 'Chỉnh sửa →' : 'Edit →'}
                </button>
              )}
            </div>
          </div>

          {/* Desktop header matching Bảng thiết lập tỷ lệ phân bổ (without % lương) */}
          <div className="hidden md:grid md:grid-cols-12 items-center gap-3 px-4 py-2 border-b border-[var(--app-border-subtle)] bg-[var(--app-chrome)]/70 dark:bg-transparent text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-500">
            <div className="col-span-4">{isVi ? 'Danh mục' : 'Category'}</div>
            <div className="col-span-2 text-right">{isVi ? 'Thực chi' : 'Spent'}</div>
            <div className="col-span-3 pl-2">{isVi ? '% hạn mức' : '% of Limit'}</div>
            <div className="col-span-3 text-right">{isVi ? `Hạn mức (${workspace.currency})` : `Limit (${workspace.currency})`}</div>
          </div>

          <div className="divide-y divide-neutral-100/80 dark:divide-neutral-900">
            {allocationRows.map((item) => {
              const { budget: b, actualSpentInMonth, allocatedAmount, utilizationPct, isOverBudget } = item;
              const active = selectedCategory?.toLowerCase() === b.category.toLowerCase();
              const barPct = allocatedAmount > 0 ? Math.min(100, Math.max(0, utilizationPct)) : 0;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedCategory(active ? null : b.category)}
                  className={`w-full px-3.5 sm:px-4 py-2.5 text-left transition-colors cursor-pointer min-w-0 ${
                    active
                      ? 'bg-[var(--app-surface-muted)]/75 dark:bg-white/[0.06]'
                      : 'hover:bg-neutral-50 dark:hover:bg-white/[0.03]'
                  }`}
                >
                  {/* Desktop 1-line grid */}
                  <div className="hidden md:grid md:grid-cols-12 items-center gap-3 min-w-0">
                    <span className="col-span-4 text-sm font-medium text-neutral-900 dark:text-white truncate">
                      {b.name}
                    </span>
                    <span
                      className={`col-span-2 text-sm font-semibold font-mono tabular-nums text-right whitespace-nowrap ${
                        isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-950 dark:text-white'
                      }`}
                    >
                      {formatCurrency(actualSpentInMonth, workspace.currency, numberFormat)}
                    </span>
                    <div className="col-span-3 flex items-center gap-2.5 pl-2 min-w-0">
                      <div className="h-2 w-24 shrink-0 rounded-[4px] bg-[var(--app-surface-muted)] dark:bg-neutral-900 overflow-hidden">
                        <div
                          className={`h-full rounded-[4px] transition-[width] duration-300 ${
                            isOverBudget
                              ? 'bg-rose-500'
                              : active
                              ? 'bg-[var(--app-accent)]'
                              : 'bg-[var(--app-chart-expense)]'
                          }`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums w-10 text-right shrink-0 ${
                          isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {Math.round(utilizationPct)}%
                      </span>
                    </div>
                    <span className="col-span-3 text-sm font-mono tabular-nums text-neutral-600 dark:text-neutral-300 text-right whitespace-nowrap">
                      {formatCurrency(allocatedAmount, workspace.currency, numberFormat)}
                    </span>
                  </div>

                  {/* Mobile stacked clean 2-line layout */}
                  <div className="md:hidden space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="text-sm font-medium text-neutral-900 dark:text-white truncate">
                        {b.name}
                      </span>
                      <span
                        className={`text-xs font-semibold font-mono tabular-nums whitespace-nowrap shrink-0 ${
                          isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-950 dark:text-white'
                        }`}
                      >
                        {formatCurrency(actualSpentInMonth, workspace.currency, numberFormat)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="h-1.5 w-20 shrink-0 rounded-[4px] bg-[var(--app-surface-muted)] dark:bg-neutral-900 overflow-hidden">
                          <div
                            className={`h-full rounded-[4px] transition-[width] duration-300 ${
                              isOverBudget
                                ? 'bg-rose-500'
                                : active
                                ? 'bg-[var(--app-accent)]'
                                : 'bg-[var(--app-chart-expense)]'
                            }`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                        <span
                          className={`text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
                            isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {Math.round(utilizationPct)}%
                        </span>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
                        {isVi ? 'Hạn mức:' : 'Limit:'} {formatCurrency(allocatedAmount, workspace.currency, numberFormat)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* Monthly Transactions Grouped by Date */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: isVi ? 'Tất cả' : 'All' },
                { id: 'expense', label: isVi ? 'Chỉ chi' : 'Expenses' },
                { id: 'income', label: isVi ? 'Chỉ thu' : 'Income' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1.5 rounded-[8px] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  typeFilter === opt.id
                    ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                    : 'bg-[var(--app-surface)] border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {groupedByDate.length === 0 ? (
          <Card className="py-7 text-center">
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Chưa có giao dịch trong tháng này.' : 'No transactions in this month.'}
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {groupedByDate.map((group) => (
              <div key={group.date} className="space-y-1.5">
                <div className="px-1 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                    {formatDateHeading(group.date, todayIso, isVi)}
                  </span>
                  <div className="flex items-center gap-2 font-mono tabular-nums text-[11px]">
                    {group.dayIncome > 0 && (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        +{formatCurrency(group.dayIncome, workspace.currency, numberFormat)}
                      </span>
                    )}
                    {group.dayExpense > 0 && (
                      <span>-{formatCurrency(group.dayExpense, workspace.currency, numberFormat)}</span>
                    )}
                  </div>
                </div>

                <Card padding="none" className="overflow-hidden divide-y divide-neutral-100 dark:divide-neutral-900">
                  {group.items.map((tx) => {
                    const isInc = tx.type === 'income' || tx.type === 'refund';
                    const isTransfer = tx.type === 'transfer';
                    return (
                      <div
                        key={tx.id}
                        onClick={() => onSelectTx(tx)}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-neutral-50 dark:hover:bg-white/[0.03] active:bg-neutral-100 dark:active:bg-white/[0.06] cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 ${
                              isInc
                                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                                : isTransfer
                                ? 'bg-neutral-100 dark:bg-neutral-900 text-neutral-500'
                                : 'bg-rose-500/10 text-[var(--app-chart-expense)]'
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
                              {tx.category} ·{' '}
                              {isTransfer
                                ? `${accountNameById(tx.sourceAccountId)} → ${accountNameById(tx.destinationAccountId)}`
                                : accountNameById(tx.sourceAccountId || tx.destinationAccountId)}
                              {isLoanFlowTransaction(tx) ? (isVi ? ' · Không tính lương tháng' : ' · Excl. salary') : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-sm font-semibold font-mono tabular-nums whitespace-nowrap ${
                              isInc
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isTransfer
                                ? 'text-neutral-500'
                                : 'text-neutral-950 dark:text-white'
                            }`}
                          >
                            {isInc ? '+' : isTransfer ? '⇄ ' : '-'}
                            {formatCurrency(tx.amount, tx.currency, numberFormat)}
                          </span>
                          {onDeleteTx && (
                            <button
                              type="button"
                              aria-label={isVi ? `Xóa ${tx.description}` : `Delete ${tx.description}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteTx(tx);
                              }}
                              className="p-1.5 rounded-[6px] text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </Card>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
