import React from 'react';
import { AlertTriangle, PlusCircle, RefreshCw } from 'lucide-react';
import type { Language } from '../../types/finance';
import type { AccountDiscrepancy } from '../../utils/ledgerSync';
import { formatCurrency } from '../../utils/accounting';
import { Button } from './Primitives';

interface DiscrepancyBannerProps {
  discrepancies: AccountDiscrepancy[];
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  onRecordAdjustment?: (item: AccountDiscrepancy) => void;
  onReconcileOpening?: (item: AccountDiscrepancy) => void;
}

export const DiscrepancyBanner: React.FC<DiscrepancyBannerProps> = ({
  discrepancies,
  language,
  numberFormat,
  onRecordAdjustment,
  onReconcileOpening,
}) => {
  if (!discrepancies || discrepancies.length === 0) return null;
  const isVi = language === 'vi';

  return (
    <div
      role="alert"
      className="rounded-xl border border-amber-400/70 dark:border-amber-600/60 bg-amber-50/90 dark:bg-amber-950/35 p-3.5 sm:p-4 space-y-2.5 text-amber-950 dark:text-amber-100"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-sm font-semibold">
            {isVi
              ? `Phát hiện ${discrepancies.length} ví bị lệch số dư so với sổ ghi chú thu chi`
              : `${discrepancies.length} wallet(s) out of sync with the transaction ledger`}
          </p>
          <p className="text-xs text-amber-800/90 dark:text-amber-200/85 leading-relaxed">
            {isVi
              ? 'Có khoản tiền được thêm/trừ trong ví nhưng chưa có dòng giao dịch tương ứng trong sổ ghi chú. Hãy ghi giao dịch bù hoặc cập nhật số dư ban đầu để đồng bộ.'
              : 'Money changed in the wallet without a matching ledger entry. Record a balancing transaction or adjust the opening balance to reconcile.'}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {discrepancies.map((item) => {
          const isExtra = item.diff > 0;
          return (
            <div
              key={item.accountId}
              className="rounded-lg border border-amber-300/70 dark:border-amber-700/50 bg-white/75 dark:bg-black/25 px-3 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
            >
              <div className="min-w-0 space-y-0.5 text-xs">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-semibold text-neutral-950 dark:text-white">{item.accountName}</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      isExtra ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {isExtra ? '+' : ''}
                    {formatCurrency(item.diff, item.currency, numberFormat)}
                  </span>
                </div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-300 font-mono tabular-nums">
                  {isVi ? 'Thực tế trong ví:' : 'Actual:'}{' '}
                  {formatCurrency(item.actualBalance, item.currency, numberFormat)} ·{' '}
                  {isVi ? 'Theo sổ ghi chú:' : 'Expected:'}{' '}
                  {formatCurrency(item.expectedBalance, item.currency, numberFormat)}
                </p>
                {item.explainedByLegacySavings && (
                  <p className="text-[11px] text-amber-800 dark:text-amber-300">
                    {isVi
                      ? 'Gợi ý: Khoản lệch trùng khớp với sổ tiết kiệm cũ được trừ tiền trước khi bật đồng bộ tự động.'
                      : 'Hint: Matches a legacy savings deposit created before automatic ledger linking.'}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {onRecordAdjustment && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={<PlusCircle className="w-3.5 h-3.5" />}
                    onClick={() => onRecordAdjustment(item)}
                  >
                    {isVi ? 'Ghi giao dịch bù' : 'Record adjustment'}
                  </Button>
                )}
                {onReconcileOpening && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={<RefreshCw className="w-3.5 h-3.5" />}
                    onClick={() => onReconcileOpening(item)}
                  >
                    {isVi ? 'Cập nhật số dư ban đầu' : 'Update opening balance'}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
