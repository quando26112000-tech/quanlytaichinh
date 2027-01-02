import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Language, Transaction, WorkspaceData } from '../../types/finance';
import {
  formatCurrency,
  getCurrentYearMonth,
  getTodayIsoDate,
  isCountableExpense,
  isCountableIncome,
  matchesDateRange,
} from '../../utils/accounting';
import { Button, Card } from '../ui/Primitives';

interface MonthlyCalendarPanelProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  monthPrefix: string;
  onChangeMonth: (nextMonth: string) => void;
  onSelectTx: (tx: Transaction) => void;
  onAddExpense: (defaultDate?: string) => void;
  onAddIncome: (defaultDate?: string) => void;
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

function formatFullDateLabel(isoDate: string, todayIso: string, isVi: boolean): string {
  const [y, m, d] = isoDate.split('-');
  const formatted = d && m && y ? `${d}/${m}/${y}` : isoDate;
  if (isoDate === todayIso) return isVi ? `Hôm nay · ${formatted}` : `Today · ${formatted}`;
  return formatted;
}

export const MonthlyCalendarPanel: React.FC<MonthlyCalendarPanelProps> = ({
  workspace,
  language,
  numberFormat,
  monthPrefix,
  onChangeMonth,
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

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    todayIso.startsWith(normalizedMonth) ? todayIso : `${normalizedMonth}-01`
  );

  // Keep selected date inside displayed month when month changes
  const effectiveSelectedDate = selectedDate.startsWith(normalizedMonth)
    ? selectedDate
    : todayIso.startsWith(normalizedMonth)
    ? todayIso
    : `${normalizedMonth}-01`;

  const dayStats = useMemo(() => {
    const map = new Map<
      string,
      { income: number; expense: number; count: number; items: Transaction[] }
    >();
    for (const tx of workspace.transactions) {
      if (!matchesDateRange(tx.date, normalizedMonth)) continue;
      let entry = map.get(tx.date);
      if (!entry) {
        entry = { income: 0, expense: 0, count: 0, items: [] };
        map.set(tx.date, entry);
      }
      entry.items.push(tx);
      entry.count += 1;
      if (tx.status === 'posted' || tx.status === 'approved') {
        if (isCountableIncome(tx)) entry.income += tx.amount;
        else if (isCountableExpense(tx)) entry.expense += tx.amount;
      }
    }
    return map;
  }, [workspace.transactions, normalizedMonth]);

  const calendarCells = useMemo(() => {
    const [yStr, mStr] = normalizedMonth.split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const monthIdx = (Number(mStr) || 1) - 1;
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const firstDow = new Date(year, monthIdx, 1).getDay(); // 0=Sun..6=Sat
    const mondayOffset = (firstDow + 6) % 7; // Mon=0..Sun=6

    const cells: ({ iso: string; day: number } | null)[] = [];
    for (let i = 0; i < mondayOffset; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        iso: `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        day: d,
      });
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [normalizedMonth]);

  const monthTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    dayStats.forEach((v) => {
      income += v.income;
      expense += v.expense;
    });
    return { income, expense };
  }, [dayStats]);

  const selectedEntry = dayStats.get(effectiveSelectedDate) || {
    income: 0,
    expense: 0,
    count: 0,
    items: [],
  };

  const weekdayLabels = isVi
    ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div className="space-y-4">
      {/* Month Navigator & Totals */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-[10px] bg-[var(--app-surface)] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] p-1">
          <button
            type="button"
            onClick={() => {
              const next = shiftMonth(normalizedMonth, -1);
              onChangeMonth(next);
              setSelectedDate(`${next}-01`);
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
              const next = shiftMonth(normalizedMonth, 1);
              onChangeMonth(next);
              setSelectedDate(`${next}-01`);
            }}
            aria-label={isVi ? 'Tháng sau' : 'Next month'}
            className="h-8 w-8 rounded-[6px] flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-[var(--app-surface-muted)] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
          <span className="text-emerald-600 dark:text-emerald-400">
            +{formatCurrency(monthTotals.income, workspace.currency, numberFormat)}
          </span>
          <span className="text-[var(--app-chart-expense)]">
            -{formatCurrency(monthTotals.expense, workspace.currency, numberFormat)}
          </span>
          {normalizedMonth !== currentMonth && (
            <button
              type="button"
              onClick={() => {
                onChangeMonth(currentMonth);
                setSelectedDate(todayIso);
              }}
              className="font-sans text-xs font-medium text-[var(--app-accent)] hover:underline cursor-pointer whitespace-nowrap"
            >
              {isVi ? 'Hôm nay' : 'Today'}
            </button>
          )}
        </div>
      </div>

      {/* 2-Column Split: Left Calendar Grid + Right Day Detail List — matches screenshot 04 */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] gap-4 items-start">
        {/* Calendar Grid */}
        <Card padding="md" className="space-y-3">
          <div className="grid grid-cols-7 gap-1 text-center">
            {weekdayLabels.map((lbl) => (
              <div
                key={lbl}
                className="py-1 text-xs font-semibold text-neutral-500 dark:text-neutral-400"
              >
                {lbl}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-12 sm:h-14" />;
              }
              const stat = dayStats.get(cell.iso);
              const isSelected = cell.iso === effectiveSelectedDate;
              const isToday = cell.iso === todayIso;
              const hasIncome = (stat?.income ?? 0) > 0;
              const hasExpense = (stat?.expense ?? 0) > 0;
              const hasAny = (stat?.count ?? 0) > 0;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso)}
                  aria-label={`${cell.iso}${hasAny ? ` (${stat?.count} ${isVi ? 'giao dịch' : 'txns'})` : ''}`}
                  aria-pressed={isSelected}
                  className={`h-12 sm:h-14 rounded-[12px] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer select-none ${
                    isSelected
                      ? 'bg-[var(--app-accent)] text-[#042B1E] dark:text-[#042117] shadow-xs font-bold'
                      : isToday
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-soft-fg)] font-bold'
                      : hasAny
                      ? 'text-neutral-950 dark:text-neutral-100 font-semibold hover:bg-[var(--app-surface-muted)]'
                      : 'text-neutral-700 dark:text-neutral-300 font-medium hover:bg-[var(--app-surface-muted)]/60 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="text-sm tabular-nums leading-none">{cell.day}</span>
                  <span className="flex items-center justify-center gap-1 h-2">
                    {hasIncome && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-[#044E36]' : 'bg-[#059669]'
                        }`}
                      />
                    )}
                    {hasExpense && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-[#DC2626]' : 'bg-[#EF4444]'
                        }`}
                      />
                    )}
                    {!hasIncome && !hasExpense && hasAny && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-[#042B1E]/60' : 'bg-blue-500'
                        }`}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 flex items-center justify-end gap-4 text-xs text-neutral-500 dark:text-neutral-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#059669]" />
              {isVi ? 'Thu' : 'Income'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
              {isVi ? 'Chi' : 'Expense'}
            </span>
          </div>
        </Card>

        {/* Selected Day Detail Section */}
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[var(--app-border-subtle)] flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <h2 className="text-[15px] font-bold text-neutral-950 dark:text-white tracking-tight">
                {isVi ? `Ngày ${formatFullDateLabel(effectiveSelectedDate, todayIso, true).replace('Hôm nay · ', '')}` : formatFullDateLabel(effectiveSelectedDate, todayIso, false)}
              </h2>
              {(selectedEntry.income > 0 || selectedEntry.expense > 0) && (
                <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums">
                  <span className="text-[#047857] dark:text-emerald-400">
                    +{formatCurrency(selectedEntry.income, workspace.currency, numberFormat)}
                  </span>
                  <span className="text-[#DC2626] dark:text-rose-400">
                    -{formatCurrency(selectedEntry.expense, workspace.currency, numberFormat)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onAddIncome(effectiveSelectedDate)}
              >
                {isVi ? '+ Thu' : '+ In'}
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => onAddExpense(effectiveSelectedDate)}
              >
                {isVi ? 'Thêm' : 'Add'}
              </Button>
            </div>
          </div>

          {selectedEntry.items.length === 0 ? (
            <p className="px-4 py-10 text-center text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Không có giao dịch nào trong ngày này.' : 'No transactions on this day.'}
            </p>
          ) : (
            <div className="divide-y divide-[var(--app-border-subtle)]">
              {selectedEntry.items.map((tx) => {
                const isInc = tx.type === 'income' || tx.type === 'refund';
                const isTransfer = tx.type === 'transfer';
                const isLoanLike = tx.tags?.some((tag) => tag.startsWith('loan-id:') || tag === 'loan-cashflow');
                const isAsset = isTransfer || isLoanLike;
                return (
                  <div
                    key={tx.id}
                    onClick={() => onSelectTx(tx)}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 text-white ${
                          isAsset
                            ? 'bg-[#2563EB]'
                            : isInc
                            ? 'bg-[#047857]'
                            : 'bg-[#DC2626]'
                        }`}
                      >
                        {isAsset ? (
                          <ArrowLeftRight className="w-4 h-4" />
                        ) : isInc ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold text-neutral-950 dark:text-white truncate">
                          {tx.category}
                        </p>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                          {isTransfer
                            ? `${accountNameById(tx.sourceAccountId)} → ${accountNameById(tx.destinationAccountId)}`
                            : accountNameById(tx.sourceAccountId || tx.destinationAccountId)}
                          {tx.description && tx.description !== tx.category ? ` · ${tx.description}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[13.5px] font-bold font-mono tabular-nums whitespace-nowrap ${
                          isTransfer
                            ? 'text-neutral-900 dark:text-neutral-100'
                            : isInc
                            ? 'text-[#047857] dark:text-emerald-400'
                            : 'text-[#DC2626] dark:text-rose-400'
                        }`}
                      >
                        {isInc ? '+' : '-'}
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
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-[#DC2626] hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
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
      </div>
    </div>
  );
};
