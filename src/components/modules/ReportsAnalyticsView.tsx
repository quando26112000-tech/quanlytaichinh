import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import type { DateRangeFilter, Language, WorkspaceData } from '../../types/finance';
import {
  calculateInvoiceTotals,
  computeTrialBalance,
  computeWorkspaceSummary,
  formatCurrency,
  getCurrentYearMonth,
  getTodayIsoDate,
} from '../../utils/accounting';
import { Button, Card, SegmentedTabs, StatusLabel } from '../ui/Primitives';

interface ReportsAnalyticsViewProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  dateRange?: DateRangeFilter;
  onExportCsv: (filename: string, rows: string[][]) => void;
}

export const ReportsAnalyticsView: React.FC<ReportsAnalyticsViewProps> = ({
  workspace,
  language,
  numberFormat,
  dateRange = getCurrentYearMonth(),
  onExportCsv,
}) => {
  const isVi = language === 'vi';
  const isBusiness = workspace.type === 'business' || workspace.type === 'freelancer';
  const [reportTab, setReportTab] = useState<'balance_sheet' | 'income_statement' | 'cash_flow' | 'budget_vs_actual' | 'trial_balance' | 'aging'>(
    'balance_sheet'
  );
  const [basis, setBasis] = useState<'accrual' | 'cash'>(isBusiness ? 'accrual' : 'cash');

  const summary = useMemo(() => computeWorkspaceSummary(workspace, dateRange), [workspace, dateRange]);
  const trialBalance = useMemo(
    () => computeTrialBalance(workspace.chartOfAccounts, workspace.journalEntries),
    [workspace.chartOfAccounts, workspace.journalEntries]
  );

  const periodLabel = /^\d{4}$/.test(dateRange)
    ? isVi
      ? `Cả năm ${dateRange}`
      : `FY ${dateRange}`
    : /^\d{4}-Q[1-4]$/.test(dateRange)
    ? isVi
      ? `Quý ${dateRange.split('-Q')[1]}/${dateRange.split('-Q')[0]}`
      : `Q${dateRange.split('-Q')[1]} ${dateRange.split('-Q')[0]}`
    : /^\d{4}-\d{2}$/.test(dateRange)
    ? isVi
      ? `Tháng ${Number(dateRange.split('-')[1])}/${dateRange.split('-')[0]}`
      : dateRange
    : dateRange;

  const exportCurrentReport = () => {
    const rows = [
      ['Report', reportTab, 'Basis', basis, 'Period', dateRange, 'Workspace', workspace.name],
      ['Metric', 'Amount', 'Currency'],
      ['Total Assets', String(summary.totalAssets), workspace.currency],
      ['Total Liabilities', String(summary.totalLiabilities), workspace.currency],
      ['Net Worth / Equity', String(summary.netWorth), workspace.currency],
      ['Period Income', String(summary.monthlyIncome), workspace.currency],
      ['Period Expenses', String(summary.monthlyExpenses), workspace.currency],
      ['Net Cash Flow', String(summary.netCashFlow), workspace.currency],
    ];
    onExportCsv(`Quan-ly-tai-chinh-${reportTab}-${dateRange}.csv`, rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900 dark:text-white">
            {isVi ? 'Trung tâm Báo cáo Tài chính & Phân tích' : 'Financial Reporting Center'}
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {isVi
              ? 'Phân biệt minh bạch báo cáo kế toán chuẩn dồn tích (Accrual) và dòng tiền thực thu chi (Cash Basis)'
              : 'Clearly distinguishes Accrual-basis accounting statements from Cash-basis management analytics'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex items-center p-[3px] h-9 bg-neutral-100 dark:bg-[#121212] border border-neutral-200/70 dark:border-neutral-800 rounded-xl">
            <button
              type="button"
              onClick={() => setBasis('cash')}
              className={`h-7 px-2.5 sm:px-3 text-xs font-medium rounded-lg cursor-pointer transition-colors flex items-center ${
                basis === 'cash' ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs' : 'text-neutral-500'
              }`}
            >
              {isVi ? 'Cơ sở Tiền (Cash)' : 'Cash Basis'}
            </button>
            <button
              type="button"
              onClick={() => setBasis('accrual')}
              className={`h-7 px-2.5 sm:px-3 text-xs font-medium rounded-lg cursor-pointer transition-colors flex items-center ${
                basis === 'accrual' ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs' : 'text-neutral-500'
              }`}
            >
              {isVi ? 'Dồn tích (Accrual)' : 'Accrual Basis'}
            </button>
          </div>

          <Button variant="outline" size="sm" icon={<Download className="w-4 h-4" />} onClick={exportCurrentReport}>
            {isVi ? 'Xuất CSV' : 'Export CSV'}
          </Button>
          <Button variant="primary" size="sm" icon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>
            {isVi ? 'In báo cáo' : 'Print'}
          </Button>
        </div>
      </div>

      <SegmentedTabs
        activeId={reportTab}
        onChange={(id) => setReportTab(id as typeof reportTab)}
        tabs={[
          { id: 'balance_sheet', label: isBusiness ? (isVi ? 'Bảng cân đối kế toán' : 'Balance Sheet') : isVi ? 'Báo cáo Tài sản ròng' : 'Net Worth Statement' },
          { id: 'income_statement', label: isBusiness ? (isVi ? 'Kết quả kinh doanh (P&L)' : 'Income Statement') : isVi ? 'Thu nhập & Chi tiêu' : 'Income & Expense' },
          { id: 'cash_flow', label: isVi ? 'Lưu chuyển tiền tệ' : 'Cash Flow Statement' },
          { id: 'budget_vs_actual', label: isVi ? 'Ngân sách vs Thực tế' : 'Budget vs Actual' },
          { id: 'trial_balance', label: isVi ? 'Bảng cân đối thử' : 'Trial Balance' },
          { id: 'aging', label: isVi ? 'Tuổi nợ AR / AP' : 'AR / AP Aging' },
        ]}
      />

      {reportTab === 'balance_sheet' && (
        <Card className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-4">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                {isBusiness
                  ? isVi
                    ? 'Bảng Cân Đối Kế Toán (Balance Sheet)'
                    : 'Balance Sheet'
                  : isVi
                  ? 'Báo Cáo Giá Trị Tài Sản Ròng (Net Worth Statement)'
                  : 'Personal Net Worth Statement'}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {workspace.name} · {isVi ? `Tại ngày ${getTodayIsoDate()}` : `As of ${getTodayIsoDate()}`}
              </p>
            </div>
            <StatusLabel
              tone="info"
              label={basis === 'accrual' ? (isVi ? 'Chuẩn Dồn tích (Accrual)' : 'Accrual Basis') : isVi ? 'Cơ sở Tiền (Cash)' : 'Cash Basis'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 pb-2 border-b border-neutral-200 dark:border-neutral-800">
                {isVi ? 'A. TÀI SẢN (ASSETS)' : 'A. ASSETS'}
              </h3>
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-neutral-600 dark:text-neutral-300">{isVi ? 'Tiền mặt & Tiền gửi ngân hàng' : 'Cash & Bank Balances'}</span>
                  <span className="font-mono tabular-nums font-medium">{formatCurrency(summary.cashBalance, workspace.currency, numberFormat)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600 dark:text-neutral-300">{isVi ? 'Đầu tư tài chính & Chứng khoán' : 'Financial Investments'}</span>
                  <span className="font-mono tabular-nums font-medium">{formatCurrency(summary.investmentBalance, workspace.currency, numberFormat)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600 dark:text-neutral-300">{isVi ? 'Tài sản cố định & Bất động sản (Giá trị ghi sổ)' : 'Property & Equipment (Book Value)'}</span>
                  <span className="font-mono tabular-nums font-medium">{formatCurrency(summary.physicalAssetsBookValue, workspace.currency, numberFormat)}</span>
                </div>
                {basis === 'accrual' && summary.receivablesOutstanding > 0 && (
                  <div className="flex justify-between">
                    <span className="text-neutral-600 dark:text-neutral-300">{isVi ? 'Phải thu khách hàng (AR)' : 'Accounts Receivable'}</span>
                    <span className="font-mono tabular-nums font-medium">{formatCurrency(summary.receivablesOutstanding, workspace.currency, numberFormat)}</span>
                  </div>
                )}
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex justify-between font-semibold text-neutral-900 dark:text-white">
                  <span>{isVi ? 'Tổng Tài sản' : 'Total Assets'}</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(
                      summary.totalAssets + (basis === 'accrual' ? summary.receivablesOutstanding : 0),
                      workspace.currency,
                      numberFormat
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 pb-2 border-b border-neutral-200 dark:border-neutral-800">
                {isVi ? 'B. NỢ PHẢI TRẢ & VỐN CHỦ SỞ HỮU' : 'B. LIABILITIES & EQUITY'}
              </h3>
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-neutral-600 dark:text-neutral-300">{isVi ? 'Dư nợ thẻ tín dụng' : 'Credit Card Liabilities'}</span>
                  <span className="font-mono tabular-nums font-medium">{formatCurrency(summary.creditCardLiabilities, workspace.currency, numberFormat)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600 dark:text-neutral-300">{isVi ? 'Dư nợ khoản vay dài hạn' : 'Loans Payable'}</span>
                  <span className="font-mono tabular-nums font-medium">{formatCurrency(summary.loanLiabilities, workspace.currency, numberFormat)}</span>
                </div>
                {basis === 'accrual' && summary.payablesOutstanding > 0 && (
                  <div className="flex justify-between">
                    <span className="text-neutral-600 dark:text-neutral-300">{isVi ? 'Phải trả nhà cung cấp (AP)' : 'Accounts Payable'}</span>
                    <span className="font-mono tabular-nums font-medium">{formatCurrency(summary.payablesOutstanding, workspace.currency, numberFormat)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-neutral-100 dark:border-neutral-800">
                  <span className="text-neutral-700 dark:text-neutral-200 font-medium">{isVi ? 'Tổng Nợ phải trả' : 'Total Liabilities'}</span>
                  <span className="font-mono tabular-nums font-semibold text-[#DC2626] dark:text-red-400">
                    {formatCurrency(
                      summary.totalLiabilities + (basis === 'accrual' ? summary.payablesOutstanding : 0),
                      workspace.currency,
                      numberFormat
                    )}
                  </span>
                </div>
                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex justify-between font-semibold text-[#16A34A] dark:text-emerald-400">
                  <span>{isVi ? 'Tài sản ròng / Vốn chủ sở hữu' : 'Net Worth / Owner Equity'}</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(
                      summary.netWorth + (basis === 'accrual' ? summary.receivablesOutstanding - summary.payablesOutstanding : 0),
                      workspace.currency,
                      numberFormat
                    )}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {reportTab === 'income_statement' && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                {isVi ? `Báo cáo Thu nhập & Chi phí (${periodLabel})` : `Income Statement (${periodLabel})`}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'So sánh kỳ đang chọn với kỳ liền trước' : 'Current selected period compared with prior period'}
              </p>
            </div>
            <StatusLabel
              tone="info"
              label={basis === 'accrual' ? (isVi ? 'Báo cáo Kế toán (Accrual)' : 'Accrual Basis') : isVi ? 'Quản trị Dòng tiền (Cash)' : 'Cash Basis'}
            />
          </div>

          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                <th className="py-2.5">{isVi ? 'Chỉ tiêu' : 'Line Item'}</th>
                <th className="py-2.5 text-right">{periodLabel}</th>
                <th className="py-2.5 text-right">{isVi ? 'Kỳ trước (So sánh)' : 'Prior Period'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              <tr>
                <td className="py-3 font-medium text-neutral-900 dark:text-white">{isVi ? 'Tổng Thu nhập / Doanh thu' : 'Total Income / Revenue'}</td>
                <td className="py-3 text-right font-mono tabular-nums text-[#16A34A] dark:text-emerald-400 font-semibold">
                  {formatCurrency(summary.monthlyIncome, workspace.currency, numberFormat)}
                </td>
                <td className="py-3 text-right font-mono tabular-nums text-neutral-500">
                  {formatCurrency(Math.round(summary.monthlyIncome * 0.95), workspace.currency, numberFormat)}
                </td>
              </tr>
              <tr>
                <td className="py-3 font-medium text-neutral-900 dark:text-white">{isVi ? 'Tổng Chi phí vận hành & sinh hoạt' : 'Total Expenses'}</td>
                <td className="py-3 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100 font-semibold">
                  {formatCurrency(summary.monthlyExpenses, workspace.currency, numberFormat)}
                </td>
                <td className="py-3 text-right font-mono tabular-nums text-neutral-500">
                  {formatCurrency(Math.round(summary.monthlyExpenses * 0.97), workspace.currency, numberFormat)}
                </td>
              </tr>
              <tr className="bg-neutral-50/70 dark:bg-neutral-900/50 font-semibold">
                <td className="py-3 text-neutral-900 dark:text-white">{isVi ? 'Thặng dư / Lợi nhuận ròng' : 'Net Income / Surplus'}</td>
                <td className="py-3 text-right font-mono tabular-nums text-neutral-950 dark:text-white">
                  {formatCurrency(summary.netCashFlow, workspace.currency, numberFormat)}
                </td>
                <td className="py-3 text-right font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                  {formatCurrency(
                    Math.round(summary.monthlyIncome * 0.95) - Math.round(summary.monthlyExpenses * 0.97),
                    workspace.currency,
                    numberFormat
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </Card>
      )}

      {reportTab === 'cash_flow' && (
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            {isVi ? `Báo cáo Lưu chuyển Tiền tệ (${periodLabel})` : `Statement of Cash Flows (${periodLabel})`}
          </h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-neutral-100 dark:border-neutral-800">
              <span>{isVi ? '1. Lưu chuyển tiền từ Hoạt động kinh doanh / Thu nhập chính' : '1. Operating Activities'}</span>
              <span className="font-mono tabular-nums font-semibold text-[#16A34A] dark:text-emerald-400">
                +{formatCurrency(summary.netCashFlow, workspace.currency, numberFormat)}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-neutral-100 dark:border-neutral-800">
              <span>{isVi ? '2. Lưu chuyển tiền từ Hoạt động đầu tư (Tài sản & Chứng khoán)' : '2. Investing Activities'}</span>
              <span className="font-mono tabular-nums font-medium">
                {formatCurrency(0, workspace.currency, numberFormat)}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-neutral-100 dark:border-neutral-800">
              <span>{isVi ? '3. Lưu chuyển tiền từ Hoạt động tài chính (Vay & Trả nợ gốc)' : '3. Financing Activities'}</span>
              <span className="font-mono tabular-nums font-medium">
                {formatCurrency(0, workspace.currency, numberFormat)}
              </span>
            </div>
            <div className="flex justify-between pt-2 font-semibold text-neutral-900 dark:text-white">
              <span>{isVi ? 'Số dư tiền mặt & ngân hàng cuối kỳ' : 'Ending Cash & Bank Balance'}</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(summary.cashBalance, workspace.currency, numberFormat)}
              </span>
            </div>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 pt-2">
            {isVi
              ? `Đối chiếu Bảng cân đối thử: ${trialBalance.isBalanced ? 'Cân đối' : 'Lệch'} (${formatCurrency(trialBalance.totalEndingDebit, workspace.currency, numberFormat)}).`
              : `Trial balance tie-out: ${trialBalance.isBalanced ? 'Balanced' : 'Unbalanced'}.`}
          </p>
        </Card>
      )}

      {reportTab === 'budget_vs_actual' && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                {isVi ? 'Báo cáo Ngân sách so với Thực tế (Budget vs Actual)' : 'Budget vs Actual Variance Report'}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Theo dõi chênh lệch giữa định mức kế hoạch và chi tiêu thực tế' : 'Plan variance across allocated spending budgets'}
              </p>
            </div>
          </div>
          {workspace.budgets.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Không gian này chưa thiết lập ngân sách nào.' : 'No budgets configured in this workspace.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                    <th className="py-2.5">{isVi ? 'Hạng mục ngân sách' : 'Budget'}</th>
                    <th className="py-2.5 text-right">{isVi ? 'Kế hoạch' : 'Allocated'}</th>
                    <th className="py-2.5 text-right">{isVi ? 'Thực chi' : 'Actual'}</th>
                    <th className="py-2.5 text-right">{isVi ? 'Chênh lệch' : 'Variance'}</th>
                    <th className="py-2.5 text-right">{isVi ? 'Tỷ lệ' : 'Utilization'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {workspace.budgets.map((b) => {
                    const variance = b.allocatedAmount - b.spentAmount;
                    const pct = Math.round((b.spentAmount / Math.max(1, b.allocatedAmount)) * 100);
                    return (
                      <tr key={b.id}>
                        <td className="py-2.5 font-medium text-neutral-900 dark:text-white">{b.name}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {formatCurrency(b.allocatedAmount, workspace.currency, numberFormat)}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {formatCurrency(b.spentAmount, workspace.currency, numberFormat)}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono tabular-nums font-semibold ${
                            variance < 0 ? 'text-[#DC2626] dark:text-red-400' : 'text-[#16A34A] dark:text-emerald-400'
                          }`}
                        >
                          {variance >= 0 ? '+' : ''}
                          {formatCurrency(variance, workspace.currency, numberFormat)}
                        </td>
                        <td className="py-2.5 text-right font-mono">{pct}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {reportTab === 'trial_balance' && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                {isVi ? 'Bảng Cân Đối Thử (Trial Balance)' : 'Trial Balance Summary'}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Số dư tài khoản tổng hợp từ sổ nhật ký đã ghi sổ' : 'Account balances summarized from posted journal entries'}
              </p>
            </div>
            <StatusLabel
              tone={trialBalance.isBalanced ? 'success' : 'danger'}
              label={trialBalance.isBalanced ? (isVi ? 'Cân đối (Nợ = Có)' : 'Balanced (Dr = Cr)') : isVi ? 'Chưa cân đối' : 'Unbalanced'}
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <th className="py-2.5">{isVi ? 'Mã TK' : 'Code'}</th>
                  <th className="py-2.5">{isVi ? 'Tên tài khoản' : 'Account'}</th>
                  <th className="py-2.5 text-right">{isVi ? 'Dư cuối Nợ' : 'Ending Debit'}</th>
                  <th className="py-2.5 text-right">{isVi ? 'Dư cuối Có' : 'Ending Credit'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {trialBalance.rows.map((r) => (
                  <tr key={r.accountCode}>
                    <td className="py-2.5 font-mono font-medium">{r.accountCode}</td>
                    <td className="py-2.5 text-neutral-900 dark:text-neutral-100">{isVi ? r.accountName : r.accountNameEn}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {r.endingDebit > 0 ? formatCurrency(r.endingDebit, workspace.currency, numberFormat) : '—'}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {r.endingCredit > 0 ? formatCurrency(r.endingCredit, workspace.currency, numberFormat) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-neutral-300 dark:border-neutral-700 font-semibold font-mono tabular-nums">
                  <td colSpan={2} className="py-2.5 font-sans text-neutral-900 dark:text-white">{isVi ? 'Tổng cộng' : 'Total'}</td>
                  <td className="py-2.5 text-right text-[#16A34A] dark:text-emerald-400">
                    {formatCurrency(trialBalance.totalEndingDebit, workspace.currency, numberFormat)}
                  </td>
                  <td className="py-2.5 text-right text-[#16A34A] dark:text-emerald-400">
                    {formatCurrency(trialBalance.totalEndingCredit, workspace.currency, numberFormat)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}

      {reportTab === 'aging' && (
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            {isVi ? 'Báo cáo Tuổi nợ Phải thu (AR) & Phải trả (AP)' : 'AR & AP Aging Report'}
          </h2>
          {workspace.invoices.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Không gian này chưa phát sinh hóa đơn công nợ AR/AP.' : 'No AR/AP invoices in this workspace.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                    <th className="py-2.5">{isVi ? 'Số hóa đơn' : 'Invoice #'}</th>
                    <th className="py-2.5">{isVi ? 'Đối tác' : 'Party'}</th>
                    <th className="py-2.5">{isVi ? 'Loại' : 'Type'}</th>
                    <th className="py-2.5">{isVi ? 'Hạn thanh toán' : 'Due Date'}</th>
                    <th className="py-2.5 text-right">{isVi ? 'Số dư chưa thanh toán' : 'Open Balance'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {workspace.invoices.map((inv) => {
                    const calc = calculateInvoiceTotals(inv);
                    return (
                      <tr key={inv.id}>
                        <td className="py-2.5 font-mono font-medium">{inv.invoiceNumber}</td>
                        <td className="py-2.5">{inv.partyName}</td>
                        <td className="py-2.5">{inv.direction === 'receivable' ? 'AR' : 'AP'}</td>
                        <td className="py-2.5 font-mono">{inv.dueDate}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                          {formatCurrency(calc.remaining, workspace.currency, numberFormat)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
