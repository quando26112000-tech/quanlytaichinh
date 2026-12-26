import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calculator,
  Copy,
  Delete,
  LayoutGrid,
  NotebookPen,
  Plus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ActiveModule, Language } from '../../types/finance';
import { evaluateQuickExpression } from '../../utils/calculator';
import { Button } from '../ui/Primitives';

interface MultitaskDockProps {
  open: boolean;
  language: Language;
  scratchpad: string;
  recentModules: ActiveModule[];
  isAdmin: boolean;
  onClose: () => void;
  onScratchpadChange: (text: string) => void;
  onNavigate: (module: ActiveModule) => void;
  onQuickAdd: (prefillAmount?: number) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

const MODULE_LABELS: Record<ActiveModule, { vi: string; en: string }> = {
  overview: { vi: 'Tổng quan', en: 'Overview' },
  accounts: { vi: 'Tài khoản & Ví', en: 'Accounts' },
  transactions: { vi: 'Giao dịch Thu / Chi', en: 'Transactions' },
  budgets: { vi: 'Ngân sách', en: 'Budgets' },
  shopping: { vi: 'Đi siêu thị', en: 'Grocery Calc' },
  annual_report: { vi: 'Báo cáo', en: 'Reports' },
  assets_liabilities: { vi: 'Tài sản & Nợ', en: 'Assets & Debt' },
  accounting: { vi: 'Kế toán kép', en: 'Accounting' },
  invoices: { vi: 'Hóa đơn', en: 'Invoices' },
  reports: { vi: 'Báo cáo', en: 'Reports' },
  approvals: { vi: 'Phê duyệt', en: 'Approvals' },
  team: { vi: 'Thành viên', en: 'Team' },
  documents: { vi: 'Chứng từ', en: 'Documents' },
  audit: { vi: 'Nhật ký sổ', en: 'Audit Trail' },
  security: { vi: 'Bảo mật', en: 'Security' },
  admin: { vi: 'Quản trị Admin', en: 'Admin Console' },
  settings: { vi: 'Cài đặt', en: 'Settings' },
};

const CALC_KEYS = [
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '-'],
  ['0', '000', '.', '+'],
];

export const MultitaskDock: React.FC<MultitaskDockProps> = ({
  open,
  language,
  scratchpad,
  recentModules,
  isAdmin,
  onClose,
  onScratchpadChange,
  onNavigate,
  onQuickAdd,
  onNotify,
}) => {
  const isVi = language === 'vi';
  const [tab, setTab] = useState<'calc' | 'notes' | 'jump'>('calc');
  const [expression, setExpression] = useState('');

  const result = useMemo(() => {
    if (!expression.trim()) return null;
    return evaluateQuickExpression(expression);
  }, [expression]);

  const appendKey = (key: string) => {
    setExpression((prev) => (prev.length >= 60 ? prev : prev + key));
  };

  const quickTargets: ActiveModule[] = Array.from(
    new Set<ActiveModule>([
      ...recentModules.filter((m) => m !== 'overview'),
      'transactions',
      'annual_report',
      'budgets',
      'shopping',
      'accounts',
      'security',
      ...(isAdmin ? (['admin'] as ActiveModule[]) : []),
    ])
  ).slice(0, 8);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="dock-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={isVi ? 'Bảng đa nhiệm nhanh' : 'Quick multitasking dock'}
        >
          <motion.aside
            key="dock-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm h-[100dvh] bg-[var(--app-surface)] dark:bg-[#0A0A0A] border-l border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col pt-safe pb-safe"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
              <div>
                <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
                  {isVi ? 'Đa nhiệm nhanh' : 'Quick Multitask'}
                </h2>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {isVi
                    ? 'Tính nhẩm, ghi chú & chuyển trang không mất dữ liệu đang xem.'
                    : 'Calculate, jot notes, and jump views without losing context.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={isVi ? 'Đóng đa nhiệm' : 'Close dock'}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-95 transition-[transform,background-color] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tool Switcher */}
            <div className="px-5 pt-4 shrink-0">
              <div className="grid grid-cols-3 p-[3px] h-10 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs">
                {[
                  { id: 'calc' as const, label: isVi ? 'Máy tính' : 'Calc', icon: Calculator },
                  { id: 'notes' as const, label: isVi ? 'Ghi chú' : 'Notes', icon: NotebookPen },
                  { id: 'jump' as const, label: isVi ? 'Chuyển nhanh' : 'Jump', icon: LayoutGrid },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`relative h-full rounded-lg font-medium flex items-center justify-center gap-1.5 cursor-pointer z-10 transition-colors ${
                        active
                          ? 'text-neutral-950 dark:text-white'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="dock-tab-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-lg bg-[var(--app-surface)] dark:bg-black shadow-xs -z-10"
                        />
                      )}
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto ios-scroll px-5 py-4 space-y-4">
              {tab === 'calc' && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[var(--app-bg)] dark:bg-black p-4 space-y-2">
                    <input
                      type="text"
                      value={expression}
                      onChange={(e) => setExpression(e.target.value)}
                      placeholder="VD: 1500000 * 30%"
                      aria-label={isVi ? 'Biểu thức tính toán' : 'Calculator expression'}
                      className="w-full bg-transparent text-right text-[16px] sm:text-sm font-mono text-neutral-600 dark:text-neutral-400 focus:outline-none"
                    />
                    <div className="text-right text-2xl font-semibold font-mono tabular-nums text-neutral-950 dark:text-white truncate">
                      {result !== null ? result.toLocaleString('vi-VN') : '0'}
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => setExpression('')}
                      className="h-11 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs font-semibold text-neutral-700 dark:text-neutral-300 active:scale-95 transition-transform cursor-pointer"
                    >
                      AC
                    </button>
                    <button
                      type="button"
                      onClick={() => appendKey('(')}
                      className="h-11 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-sm font-medium text-neutral-700 dark:text-neutral-300 active:scale-95 transition-transform cursor-pointer"
                    >
                      (
                    </button>
                    <button
                      type="button"
                      onClick={() => appendKey(')')}
                      className="h-11 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-sm font-medium text-neutral-700 dark:text-neutral-300 active:scale-95 transition-transform cursor-pointer"
                    >
                      )
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpression((p) => p.slice(0, -1))}
                      aria-label={isVi ? 'Xóa 1 ký tự' : 'Backspace'}
                      className="h-11 rounded-xl bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-700 dark:text-neutral-300 active:scale-95 transition-transform cursor-pointer"
                    >
                      <Delete className="w-4 h-4" />
                    </button>

                    {CALC_KEYS.flat().map((k) => {
                      const isOp = ['÷', '×', '-', '+'].includes(k);
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => appendKey(k)}
                          className={`h-12 rounded-xl text-sm font-semibold tabular-nums active:scale-95 transition-transform cursor-pointer ${
                            isOp
                              ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                              : 'bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-white'
                          }`}
                        >
                          {k}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={result === null}
                      icon={<Copy className="w-3.5 h-3.5" />}
                      onClick={() => {
                        if (result === null) return;
                        void navigator.clipboard?.writeText(String(result));
                        onNotify(isVi ? 'Đã sao chép kết quả tính toán.' : 'Result copied.', 'success');
                      }}
                    >
                      {isVi ? 'Sao chép số' : 'Copy'}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => {
                        onQuickAdd(result !== null && result > 0 ? Math.round(result) : undefined);
                        onClose();
                      }}
                    >
                      {isVi ? 'Ghi thu / chi' : 'Quick Add'}
                    </Button>
                  </div>
                </div>
              )}

              {tab === 'notes' && (
                <div className="space-y-3 h-full flex flex-col">
                  <textarea
                    value={scratchpad}
                    onChange={(e) => onScratchpadChange(e.target.value)}
                    rows={12}
                    placeholder={
                      isVi
                        ? 'Ghi nhanh kế hoạch chi tiêu, nhắc lịch trả thẻ, số tài khoản cần đối soát...'
                        : 'Jot down quick bills, spending reminders, or reconciliation notes...'
                    }
                    className="w-full flex-1 min-h-[260px] p-3.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[var(--app-bg)] dark:bg-black text-[16px] sm:text-sm text-neutral-950 dark:text-neutral-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white/60 resize-none"
                  />
                  <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span>{isVi ? 'Tự động lưu theo tài khoản' : 'Saved automatically'}</span>
                    <button
                      type="button"
                      onClick={() => onScratchpadChange('')}
                      className="hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      {isVi ? 'Xóa ghi chú' : 'Clear'}
                    </button>
                  </div>
                </div>
              )}

              {tab === 'jump' && (
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    {isVi ? 'Chuyển nhanh giữa các màn hình' : 'Switch screens quickly'}
                  </p>
                  {quickTargets.map((mod) => (
                    <button
                      key={mod}
                      type="button"
                      onClick={() => {
                        onNavigate(mod);
                        onClose();
                      }}
                      className="w-full px-3.5 py-3 rounded-xl border border-neutral-200/80 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900 active:scale-[0.985] transition-[transform,background-color] flex items-center justify-between text-sm font-medium text-neutral-900 dark:text-neutral-100 cursor-pointer"
                    >
                      <span>{isVi ? MODULE_LABELS[mod].vi : MODULE_LABELS[mod].en}</span>
                      <ArrowUpRight className="w-4 h-4 text-neutral-400" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
