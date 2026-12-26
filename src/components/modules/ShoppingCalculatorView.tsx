import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightCircle,
  Check,
  Minus,
  Plus,
  RotateCcw,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import type { CurrencyCode, Language } from '../../types/finance';
import { formatCurrency } from '../../utils/accounting';
import { formatNumericInput, parseNumericInput } from '../../utils/numberInput';
import {
  computeShoppingSummary,
  createQuickShoppingItem,
  sanitizeShoppingState,
  type ShoppingCartItem,
} from '../../utils/shoppingCalc';
import { Button, Card, ConfirmDialog, MoneyInput } from '../ui/Primitives';

interface ShoppingCalculatorViewProps {
  workspaceId: string;
  currency: CurrencyCode;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  onApplyToExpense: (amount: number, noteSummary: string) => void;
}

const STORAGE_KEY_PREFIX = 'qltc_shopping_calc_v1_';

const QUICK_AMOUNTS = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000];

export const ShoppingCalculatorView: React.FC<ShoppingCalculatorViewProps> = ({
  workspaceId,
  currency,
  language,
  numberFormat,
  onApplyToExpense,
}) => {
  const isVi = language === 'vi';
  const storageKey = `${STORAGE_KEY_PREFIX}${workspaceId || 'default'}`;
  const amountInputRef = useRef<HTMLDivElement>(null);

  const [items, setItems] = useState<ShoppingCartItem[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return [];
      return sanitizeShoppingState(JSON.parse(raw)).items;
    } catch {
      return [];
    }
  });

  const [budgetInput, setBudgetInput] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return '';
      const b = sanitizeShoppingState(JSON.parse(raw)).budget;
      return b > 0 ? formatNumericInput(String(b)) : '';
    } catch {
      return '';
    }
  });

  const [itemPrice, setItemPrice] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [showOptionalName, setShowOptionalName] = useState(false);
  const [showBudgetInput, setShowBudgetInput] = useState(false);
  const [formError, setFormError] = useState('');
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const budgetValue = useMemo(() => {
    const parsed = parseNumericInput(budgetInput);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
  }, [budgetInput]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ items, budget: budgetValue }));
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, items, budgetValue]);

  const summary = useMemo(() => computeShoppingSummary(items, budgetValue), [items, budgetValue]);

  const fmt = (val: number) => formatCurrency(val, currency, numberFormat);

  const focusPriceInput = () => {
    const input = amountInputRef.current?.querySelector('input');
    input?.focus();
  };

  const addQuickAmount = (amount: number, optionalName?: string, qty = 1) => {
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError(isVi ? 'Nhập số tiền lớn hơn 0.' : 'Enter an amount greater than 0.');
      return;
    }
    setItems((prev) => {
      const created = createQuickShoppingItem(amount, prev.length, {
        name: optionalName,
        quantity: qty,
        isVi,
      });
      return [created, ...prev];
    });
    setItemPrice('');
    setItemName('');
    setItemQty(1);
    setFormError('');
    focusPriceInput();
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseNumericInput(itemPrice);
    addQuickAmount(price, itemName, itemQty);
  };

  const updateQty = (id: string, delta: number) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, quantity: Math.max(1, Math.min(999, item.quantity + delta)) } : item
      )
    );
  };

  const updatePrice = (id: string, formatted: string) => {
    const val = parseNumericInput(formatted);
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, unitPrice: Number.isFinite(val) && val >= 0 ? Math.round(val) : 0 } : item
      )
    );
  };

  const updateName = (id: string, name: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, name } : item)));
  };

  const toggleChecked = (id: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold text-neutral-900 dark:text-white tracking-tight flex items-center gap-2">
            <span className="w-8 h-8 rounded-[6px] bg-[var(--app-surface-muted)] dark:bg-neutral-900 flex items-center justify-center text-[var(--app-accent)] shrink-0">
              <ShoppingCart className="w-4 h-4" />
            </span>
            <span className="truncate">{isVi ? 'Tính nháp đi siêu thị' : 'Quick Grocery Tally'}</span>
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            {isVi
              ? 'Chỉ cần nhập nhanh số tiền để cộng dồn tạm tính — không bắt buộc đặt tên từng món.'
              : 'Enter amounts quickly for a running estimate — item names are optional.'}
          </p>
        </div>

        {items.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            aria-label={isVi ? 'Xóa toàn bộ bảng tính tạm' : 'Clear tally list'}
            icon={<RotateCcw className="w-3.5 h-3.5" />}
            onClick={() => setClearConfirmOpen(true)}
          >
            <span className="hidden sm:inline">{isVi ? 'Xóa hết' : 'Clear'}</span>
          </Button>
        )}
      </div>

      {/* Live Sticky Running Total Banner — soft tonal separation */}
      <div className="sticky top-[56px] md:top-16 z-20 rounded-[10px] bg-[var(--app-surface)]/95 dark:bg-[#0D0E12]/95 backdrop-blur-md shadow-[var(--app-card-shadow)] p-3.5 sm:p-4 space-y-2.5 border border-[var(--app-border)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Tổng tạm tính' : 'Running Total'} · {summary.itemCount}{' '}
              {isVi ? 'khoản' : 'entries'}
            </p>
            <p
              className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight ${
                summary.isOverBudget
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-neutral-950 dark:text-white'
              }`}
            >
              {fmt(summary.totalAmount)}
            </p>
          </div>

          <Button
            variant="primary"
            size="md"
            disabled={summary.totalAmount <= 0}
            icon={<ArrowRightCircle className="w-4 h-4" />}
            onClick={() => onApplyToExpense(summary.totalAmount, summary.noteSummary)}
          >
            {isVi ? 'Chuyển sang chi tiêu' : 'Log as Expense'}
          </Button>
        </div>

        {/* Budget Progress */}
        {summary.budget > 0 && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  summary.isOverBudget
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                {summary.isOverBudget && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                {summary.isOverBudget
                  ? isVi
                    ? `Vượt mức ${fmt(Math.abs(summary.remainingAmount))}`
                    : `Over limit by ${fmt(Math.abs(summary.remainingAmount))}`
                  : isVi
                  ? `Còn lại ${fmt(summary.remainingAmount)}`
                  : `${fmt(summary.remainingAmount)} left`}
              </span>
              <span className="font-mono tabular-nums text-neutral-500">
                {summary.budgetUsedPct}% / {fmt(summary.budget)}
              </span>
            </div>
            <div className="h-2 w-full rounded-[4px] bg-[var(--app-surface-muted)] dark:bg-neutral-800 overflow-hidden">
              <div
                className={`h-full rounded-[4px] transition-all duration-300 ${
                  summary.isOverBudget
                    ? 'bg-rose-500'
                    : summary.budgetUsedPct >= 80
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, summary.budgetUsedPct))}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Rapid Amount-Only Tally Pad */}
      <section className="rounded-[10px] bg-[var(--app-surface-muted)]/60 dark:bg-[#0D0E12] p-4 space-y-3">
        <form onSubmit={handleAddItem} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div ref={amountInputRef} className="sm:col-span-6">
              <MoneyInput
                id="shop-item-price"
                label={isVi ? 'Nhập nhanh số tiền (Enter để cộng ngay)' : 'Quick amount (Enter to add)'}
                value={itemPrice}
                onValueChange={(v) => {
                  setItemPrice(v);
                  if (formError) setFormError('');
                }}
                placeholder="0"
                suffix="₫"
                autoFocus
                className="!text-lg font-semibold"
              />
            </div>

            <div className="sm:col-span-3 space-y-1.5">
              <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                {isVi ? 'Số lượng' : 'Qty'}
              </span>
              <div className="h-[44px] sm:h-[42px] rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212] flex items-center justify-between px-1">
                <button
                  type="button"
                  aria-label={isVi ? 'Giảm số lượng' : 'Decrease quantity'}
                  onClick={() => setItemQty((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 rounded-md flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-sm font-mono font-semibold tabular-nums text-neutral-950 dark:text-white">
                  {itemQty}
                </span>
                <button
                  type="button"
                  aria-label={isVi ? 'Tăng số lượng' : 'Increase quantity'}
                  onClick={() => setItemQty((q) => Math.min(999, q + 1))}
                  className="w-8 h-8 rounded-md flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="sm:col-span-3">
              <Button
                type="submit"
                variant="primary"
                size="md"
                className="w-full h-[44px] sm:h-[42px]"
                icon={<Plus className="w-4 h-4" />}
              >
                {isVi ? 'Cộng vào' : 'Add'}
              </Button>
            </div>
          </div>

          {/* One-tap quick amount chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {QUICK_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => addQuickAmount(amt, undefined, 1)}
                className="px-2.5 py-1.5 rounded-[6px] bg-[var(--app-surface)] dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800 text-xs font-mono font-medium text-neutral-800 dark:text-neutral-200 hover:border-[var(--app-accent)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                +{fmt(amt)}
              </button>
            ))}
          </div>

          {/* Optional inline accordion toggles for Note & Trip Budget */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowOptionalName((v) => !v)}
                className="text-xs font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
              >
                {showOptionalName
                  ? isVi ? 'Ẩn ghi chú tên món' : 'Hide item label'
                  : isVi ? '+ Ghi chú tên (tùy chọn)' : '+ Optional label'}
              </button>
              <button
                type="button"
                onClick={() => setShowBudgetInput((v) => !v)}
                className="text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                {summary.budget > 0
                  ? `${isVi ? 'Hạn mức:' : 'Limit:'} ${fmt(summary.budget)}`
                  : isVi ? '+ Đặt hạn mức chi' : '+ Set trip limit'}
              </button>
            </div>

            {formError ? (
              <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
                {formError}
              </p>
            ) : itemPrice && parseNumericInput(itemPrice) > 0 ? (
              <p className="text-xs text-neutral-700 dark:text-neutral-200 font-mono tabular-nums">
                {`${isVi ? 'Sẽ cộng:' : 'Adding:'} ${fmt(Math.round(parseNumericInput(itemPrice) * itemQty))}`}
              </p>
            ) : (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Tự động lưu trên thiết bị' : 'Saved automatically'}
              </p>
            )}
          </div>

          {showOptionalName && (
            <div className="pt-1">
              <input
                id="shop-item-name"
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder={isVi ? 'Tên món (để trống sẽ tự đặt Khoản #1, #2...)' : 'Optional note (auto-labeled if blank)'}
                className="w-full min-h-[42px] px-3.5 py-2 text-[16px] sm:text-sm rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212] text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/50"
              />
            </div>
          )}

          {showBudgetInput && (
            <div className="pt-1 max-w-xs">
              <MoneyInput
                label={isVi ? 'Hạn mức dự kiến cho chuyến mua' : 'Planned trip spending limit'}
                value={budgetInput}
                onValueChange={setBudgetInput}
                placeholder="0"
                suffix="₫"
              />
            </div>
          )}
        </form>
      </section>

      {/* Tally Entries List */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-3 bg-[var(--app-surface-muted)]/45 dark:bg-neutral-900/50 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
            {isVi ? 'Danh sách cộng dồn tạm' : 'Tally Entries'}
          </h2>
          {summary.checkedCount > 0 && (
            <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
              {isVi ? `Đã đánh dấu ${summary.checkedCount}/${summary.itemCount}` : `${summary.checkedCount}/${summary.itemCount} checked`}
            </span>
          )}
        </div>

        {items.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <ShoppingCart className="w-8 h-8 mx-auto text-neutral-300 dark:text-neutral-700" />
            <p className="text-sm font-medium text-neutral-600 dark:text-neutral-300">
              {isVi ? 'Chưa có khoản nào được cộng' : 'No amounts tallied yet'}
            </p>
            <p className="text-xs text-neutral-400">
              {isVi
                ? 'Nhập số tiền ở ô trên rồi nhấn Enter hoặc bấm nút mệnh giá nhanh để cộng ngay.'
                : 'Type an amount above and press Enter, or tap a quick amount button.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-100/90 dark:divide-neutral-900">
            {items.map((item) => {
              const lineTotal = item.quantity * item.unitPrice;
              return (
                <div
                  key={item.id}
                  className={`px-3.5 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                    item.checked ? 'bg-emerald-50/40 dark:bg-emerald-950/15' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleChecked(item.id)}
                      aria-label={
                        item.checked
                          ? isVi ? `Bỏ đánh dấu ${item.name}` : `Uncheck ${item.name}`
                          : isVi ? `Đánh dấu ${item.name}` : `Check ${item.name}`
                      }
                      className={`w-6 h-6 rounded-[6px] border-2 flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        item.checked
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-neutral-300 dark:border-neutral-700 hover:border-emerald-500'
                      }`}
                    >
                      {item.checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        value={item.name}
                        aria-label={isVi ? 'Ghi chú khoản' : 'Entry note'}
                        onChange={(e) => updateName(item.id, e.target.value)}
                        className={`w-full bg-transparent text-sm font-medium focus:outline-none focus:bg-[var(--app-surface-muted)]/60 rounded px-1 -ml-1 truncate ${
                          item.checked
                            ? 'line-through text-neutral-400 dark:text-neutral-500'
                            : 'text-neutral-950 dark:text-white'
                        }`}
                      />
                      <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                        {fmt(item.unitPrice)} × {item.quantity}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 pl-9 sm:pl-0">
                    <div className="w-28 hidden md:block">
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label={`${isVi ? 'Đơn giá' : 'Price'} ${item.name}`}
                        value={formatNumericInput(String(item.unitPrice))}
                        onChange={(e) => updatePrice(item.id, e.target.value)}
                        className="w-full h-8 px-2 text-xs font-mono tabular-nums text-right rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-[var(--app-accent)]"
                      />
                    </div>

                    <div className="flex items-center rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212]">
                      <button
                        type="button"
                        aria-label={`${isVi ? 'Giảm SL' : 'Decrease'} ${item.name}`}
                        onClick={() => updateQty(item.id, -1)}
                        className="w-7 h-7 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-l-md cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-mono font-semibold tabular-nums text-neutral-950 dark:text-white">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`${isVi ? 'Tăng SL' : 'Increase'} ${item.name}`}
                        onClick={() => updateQty(item.id, 1)}
                        className="w-7 h-7 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-r-md cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="min-w-[100px] text-right text-sm font-mono font-semibold tabular-nums text-neutral-950 dark:text-white">
                      {fmt(lineTotal)}
                    </span>

                    <button
                      type="button"
                      aria-label={`${isVi ? 'Xóa' : 'Delete'} ${item.name}`}
                      onClick={() => removeItem(item.id)}
                      className="w-8 h-8 rounded-md flex items-center justify-center text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={() => setItems([])}
        title={isVi ? 'Xóa toàn bộ bảng tính tạm?' : 'Clear all tally entries?'}
        description={
          isVi
            ? 'Tất cả các khoản đang cộng dồn trong bảng tạm này sẽ bị xóa.'
            : 'All amounts in this temporary tally pad will be removed.'
        }
        confirmLabel={isVi ? 'Xóa hết' : 'Clear All'}
        destructive
      />
    </div>
  );
};
