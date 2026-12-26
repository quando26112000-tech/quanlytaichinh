import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building,
  Calendar,
  Eye,
  Info,
  Landmark,
  Plus,
  Trash2,
} from 'lucide-react';
import type { AssetCategory, AssetItem, Language, LoanItem, WorkspaceData } from '../../types/finance';
import {
  type EffectiveLoanItem,
  addMonthsToIsoDate,
  computeEffectiveLoans,
  computeWorkspaceSummary,
  formatCurrency,
  generateLoanSchedule,
  getCurrentYearMonth,
  getTodayIsoDate,
  isLoanFlowTransaction,
} from '../../utils/accounting';
import { Button, Card, InputField, Modal, MoneyInput, SegmentedTabs, SelectField, StatusLabel } from '../ui/Primitives';
import { numberToInputString, parseNumericInput } from '../../utils/numberInput';

interface AssetsLiabilitiesViewProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  initialTab?: 'assets' | 'liabilities';
  embedded?: boolean;
  onAddAsset: (asset: Omit<AssetItem, 'id'>) => void;
  onUpdateAsset?: (asset: AssetItem) => void;
  onDisposeAsset: (assetId: string) => void;
  onAddLoan: (loan: Omit<LoanItem, 'id'>) => void;
  onMakeLoanPayment: (loanId: string) => void;
  onDeleteLoan?: (loanId: string) => void;
}

function daysUntil(isoDate?: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const today = getTodayIsoDate();
  const [ty, tm, td] = today.split('-').map(Number);
  const [dy, dm, dd] = isoDate.split('-').map(Number);
  const tMs = new Date(ty, tm - 1, td).getTime();
  const dMs = new Date(dy, dm - 1, dd).getTime();
  return Math.round((dMs - tMs) / 86_400_000);
}

export const AssetsLiabilitiesView: React.FC<AssetsLiabilitiesViewProps> = ({
  workspace,
  language,
  numberFormat,
  initialTab = 'liabilities',
  embedded = false,
  onAddAsset,
  onUpdateAsset,
  onDisposeAsset,
  onAddLoan,
  onMakeLoanPayment,
  onDeleteLoan,
}) => {
  const isVi = language === 'vi';
  const [tab, setTab] = useState<'assets' | 'liabilities'>(initialTab);
  const [loanFilter, setLoanFilter] = useState<'all' | 'borrow' | 'lend'>('all');
  const [assetModal, setAssetModal] = useState(false);
  const [loanModal, setLoanModal] = useState(false);
  const [scheduleLoan, setScheduleLoan] = useState<LoanItem | null>(null);
  const [confirmDeleteLoan, setConfirmDeleteLoan] = useState<LoanItem | null>(null);
  const [detailAsset, setDetailAsset] = useState<AssetItem | null>(null);
  const [marketInput, setMarketInput] = useState('');

  const [aName, setAName] = useState('');
  const [aCat, setACat] = useState<AssetCategory>('equipment');
  const [aCost, setACost] = useState('50,000,000');
  const [aMarket, setAMarket] = useState('50,000,000');
  const [aLife, setALife] = useState('36');
  const [assetError, setAssetError] = useState('');

  const todayIso = getTodayIsoDate();
  const [lDirection, setLDirection] = useState<'borrow' | 'lend'>('borrow');
  const [lName, setLName] = useState('');
  const [lLender, setLLender] = useState('');
  const [lPrincipal, setLPrincipal] = useState('10,000,000');
  const [lRate, setLRate] = useState('0');
  const [lTerm, setLTerm] = useState('12');
  const [lStartDate, setLStartDate] = useState(todayIso);
  const [lNextDueDate, setLNextDueDate] = useState(addMonthsToIsoDate(todayIso, 1));
  const [lDueDate, setLDueDate] = useState(addMonthsToIsoDate(todayIso, 12));
  const [lNotes, setLNotes] = useState('');
  const [loanError, setLoanError] = useState('');

  const summary = useMemo(
    () => computeWorkspaceSummary(workspace, getCurrentYearMonth()),
    [workspace]
  );

  const loanNet = summary.loanReceivables - summary.loanLiabilities;

  const effectiveLoans = useMemo(() => computeEffectiveLoans(workspace), [workspace]);

  const filteredLoans = useMemo(() => {
    return [...effectiveLoans]
      .filter((l) => {
        const dir = l.direction === 'lend' ? 'lend' : 'borrow';
        if (loanFilter === 'borrow' && dir !== 'borrow') return false;
        if (loanFilter === 'lend' && dir !== 'lend') return false;
        return true;
      })
      .sort((a, b) => {
        const aDone = a.principalRemaining <= 0 ? 1 : 0;
        const bDone = b.principalRemaining <= 0 ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return (a.nextDueDate || '').localeCompare(b.nextDueDate || '');
      });
  }, [effectiveLoans, loanFilter]);

  const loanTxSummary = useMemo(() => {
    // Only warn about legacy free-text "vay" transactions NOT tagged as structured loan-flow
    const matched = workspace.transactions.filter((t) => {
      if (isLoanFlowTransaction(t)) return false;
      const text = `${t.category} ${t.description}`.toLowerCase();
      return text.includes('vay') || text.includes('cho vay') || text.includes('loan');
    });
    const inflow = matched
      .filter((t) => t.type === 'income' || t.type === 'refund')
      .reduce((s, t) => s + t.amount, 0);
    const outflow = matched
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    return { count: matched.length, inflow, outflow };
  }, [workspace.transactions]);

  const categoryLabel: Record<AssetCategory, string> = {
    cash: isVi ? 'Tiền mặt' : 'Cash',
    real_estate: isVi ? 'Bất động sản' : 'Real Estate',
    vehicle: isVi ? 'Phương tiện' : 'Vehicles',
    investment: isVi ? 'Đầu tư' : 'Investments',
    equipment: isVi ? 'Thiết bị & Máy móc' : 'Equipment',
    other: isVi ? 'Tài sản khác' : 'Other Assets',
  };

  const openLoanModalWithDirection = (dir: 'borrow' | 'lend') => {
    const base = getTodayIsoDate();
    setLDirection(dir);
    setLName('');
    setLLender('');
    setLPrincipal(numberToInputString(10000000));
    setLRate(dir === 'borrow' ? '8.5' : '0');
    setLTerm('12');
    setLStartDate(base);
    setLNextDueDate(addMonthsToIsoDate(base, 1));
    setLDueDate(addMonthsToIsoDate(base, 12));
    setLNotes('');
    setLoanError('');
    setLoanModal(true);
  };

  const handleSaveAsset = (e: React.FormEvent) => {
    e.preventDefault();
    const cost = parseNumericInput(aCost) || 0;
    const market = parseNumericInput(aMarket) || cost;
    if (!aName.trim()) {
      setAssetError(isVi ? 'Vui lòng nhập tên tài sản.' : 'Asset name is required.');
      return;
    }
    if (cost <= 0) {
      setAssetError(isVi ? 'Nguyên giá tài sản phải lớn hơn 0.' : 'Acquisition cost must be greater than zero.');
      return;
    }

    onAddAsset({
      name: aName.trim(),
      category: aCat,
      acquisitionDate: getTodayIsoDate(),
      acquisitionCost: cost,
      carryingValue: cost,
      marketValue: market,
      accumulatedDepreciation: 0,
      depreciationMethod: aCat === 'equipment' || aCat === 'vehicle' ? 'straight_line' : 'none',
      usefulLifeMonths: Number(aLife) || 36,
      status: 'active',
    });
    setAssetModal(false);
    setAName('');
    setAssetError('');
  };

  const handleSaveLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const principal = parseNumericInput(lPrincipal) || 0;
    const rate = Math.max(0, Number(lRate) || 0);
    const term = Math.max(1, Number(lTerm) || 12);
    if (!lName.trim()) {
      setLoanError(
        lDirection === 'lend'
          ? isVi
            ? 'Vui lòng nhập tên khoản cho vay.'
            : 'Lending name is required.'
          : isVi
          ? 'Vui lòng nhập tên khoản vay.'
          : 'Loan name is required.'
      );
      return;
    }
    if (principal <= 0) {
      setLoanError(isVi ? 'Số tiền gốc phải lớn hơn 0.' : 'Principal must be greater than zero.');
      return;
    }

    const schedule = generateLoanSchedule(principal, rate, term, 0);
    onAddLoan({
      name: lName.trim(),
      lender:
        lLender.trim() ||
        (lDirection === 'lend'
          ? isVi
            ? 'Người mượn'
            : 'Borrower'
          : isVi
          ? 'Ngân hàng'
          : 'Lender'),
      direction: lDirection,
      loanType: 'personal',
      principalOriginal: principal,
      principalRemaining: principal,
      annualInterestRate: rate,
      termMonths: term,
      monthsPaid: 0,
      monthlyPayment: schedule[0]?.payment || Math.round(principal / term),
      startDate: lStartDate || getTodayIsoDate(),
      nextDueDate: lNextDueDate || addMonthsToIsoDate(lStartDate || getTodayIsoDate(), 1),
      dueDate: lDueDate || addMonthsToIsoDate(lStartDate || getTodayIsoDate(), term),
      notes: lNotes.trim() || undefined,
    });
    setLoanModal(false);
    setLName('');
    setLoanError('');
  };

  const scheduleRows = scheduleLoan
    ? generateLoanSchedule(
        scheduleLoan.principalOriginal,
        scheduleLoan.annualInterestRate,
        scheduleLoan.termMonths,
        scheduleLoan.monthsPaid
      )
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
            {tab === 'liabilities'
              ? isVi
                ? 'Vay & Cho vay'
                : 'Borrowing & Lending'
              : isVi
              ? 'Tài sản cố định'
              : 'Fixed Assets'}
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {tab === 'liabilities'
              ? isVi
                ? 'Tách bạch rõ khoản đi vay (nợ phải trả) và khoản cho vay (phải thu) kèm hạn trả'
                : 'Clearly separates borrowed debt from money lent out with due dates'
              : isVi
              ? 'Theo dõi giá trị ghi sổ và định giá thị trường tài sản'
              : 'Track carrying book value and estimated market value'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'liabilities' ? (
            <>
              <Button
                variant="outline"
                size="sm"
                icon={<ArrowUpRight className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                onClick={() => openLoanModalWithDirection('lend')}
              >
                {isVi ? 'Thêm cho vay' : 'Add Lending'}
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={<ArrowDownLeft className="w-3.5 h-3.5" />}
                onClick={() => openLoanModalWithDirection('borrow')}
              >
                {isVi ? 'Thêm đi vay' : 'Add Loan'}
              </Button>
            </>
          ) : (
            <Button variant="primary" size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => setAssetModal(true)}>
              {isVi ? 'Thêm tài sản' : 'Add Asset'}
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      {tab === 'liabilities' ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <Card>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Đang đi vay (Nợ phải trả)' : 'Borrowed (Liability)'}
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-red-600 dark:text-red-400 mt-1.5">
              {formatCurrency(summary.loanLiabilities, workspace.currency, numberFormat)}
            </p>
            <p className="text-[11px] text-neutral-400 mt-1">
              {effectiveLoans.filter((l) => l.direction !== 'lend' && l.principalRemaining > 0).length}{' '}
              {isVi ? 'khoản đang trả' : 'active'}
            </p>
          </Card>
          <Card>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Đang cho vay (Phải thu)' : 'Lent out (Receivable)'}
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
              {formatCurrency(summary.loanReceivables, workspace.currency, numberFormat)}
            </p>
            <p className="text-[11px] text-neutral-400 mt-1">
              {effectiveLoans.filter((l) => l.direction === 'lend' && l.principalRemaining > 0).length}{' '}
              {isVi ? 'khoản chờ thu' : 'active'}
            </p>
          </Card>
          <Card>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Ròng vay / cho vay' : 'Net Loan Position'}
            </p>
            <p
              className={`text-xl font-semibold font-mono tabular-nums mt-1.5 ${
                loanNet > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : loanNet < 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-neutral-950 dark:text-white'
              }`}
            >
              {loanNet > 0 ? '+' : ''}
              {formatCurrency(loanNet, workspace.currency, numberFormat)}
            </p>
            <p className="text-[11px] text-neutral-400 mt-1">
              {loanNet > 0
                ? isVi
                  ? 'Đang cho vay nhiều hơn đi vay'
                  : 'Net lender'
                : loanNet < 0
                ? isVi
                  ? 'Cần trả nhiều hơn phải thu'
                  : 'Net borrower'
                : isVi
                ? 'Cân bằng (Đi vay = Cho vay)'
                : 'Balanced position'}
            </p>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Tổng tài sản' : 'Total Assets'}
            </p>
            <p className="text-lg sm:text-xl font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1.5">
              {formatCurrency(summary.totalAssets, workspace.currency, numberFormat)}
            </p>
          </Card>
          <Card>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Tài sản cố định (Thị trường)' : 'Fixed Assets (Market)'}
            </p>
            <p className="text-lg sm:text-xl font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1.5">
              {formatCurrency(summary.physicalAssetsMarketValue, workspace.currency, numberFormat)}
            </p>
          </Card>
          <Card>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Tổng nợ phải trả' : 'Total Liabilities'}
            </p>
            <p className="text-lg sm:text-xl font-semibold font-mono tabular-nums text-red-600 dark:text-red-400 mt-1.5">
              {formatCurrency(summary.totalLiabilities, workspace.currency, numberFormat)}
            </p>
          </Card>
          <Card>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Tài sản ròng' : 'Net Worth'}
            </p>
            <p className="text-lg sm:text-xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
              {formatCurrency(summary.netWorth, workspace.currency, numberFormat)}
            </p>
          </Card>
        </div>
      )}

      {(!embedded || (tab === 'liabilities' && effectiveLoans.length > 0)) && (
        <div className={`flex flex-wrap items-center gap-3 ${embedded ? 'justify-end' : 'justify-between'}`}>
          {!embedded && (
            <SegmentedTabs
              activeId={tab}
              onChange={(id) => setTab(id as 'assets' | 'liabilities')}
              tabs={[
                { id: 'liabilities', label: isVi ? 'Vay & Cho vay' : 'Borrow & Lend', count: effectiveLoans.length },
                { id: 'assets', label: isVi ? 'Tài sản cố định' : 'Fixed Assets', count: workspace.assets.length },
              ]}
            />
          )}

          {tab === 'liabilities' && effectiveLoans.length > 0 && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
              {(
                [
                  { id: 'all', label: isVi ? 'Tất cả' : 'All' },
                  { id: 'borrow', label: isVi ? 'Đi vay' : 'Borrowed' },
                  { id: 'lend', label: isVi ? 'Cho vay' : 'Lent out' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLoanFilter(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    loanFilter === opt.id
                      ? 'bg-white dark:bg-[#0a0a0a] text-neutral-950 dark:text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'assets' && (
        <Card padding="none" className="overflow-hidden">
          {workspace.assets.length === 0 ? (
            <div className="p-8 text-center space-y-2 text-xs text-neutral-500 dark:text-neutral-400">
              <Building className="w-6 h-6 mx-auto text-neutral-300 dark:text-neutral-700" />
              <p className="font-medium text-neutral-900 dark:text-white">
                {isVi ? 'Chưa có tài sản cố định' : 'No fixed assets yet'}
              </p>
              <p>{isVi ? 'Thêm nhà cửa, xe cộ, thiết bị để tính vào tài sản ròng.' : 'Add property, vehicles, or equipment to track net worth.'}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#121212] text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                    <th className="py-3 px-4">{isVi ? 'Tên tài sản & Ngày mua' : 'Asset & Acquisition'}</th>
                    <th className="py-3 px-4">{isVi ? 'Phân loại' : 'Category'}</th>
                    <th className="py-3 px-4 text-right">{isVi ? 'Nguyên giá' : 'Cost'}</th>
                    <th className="py-3 px-4 text-right">{isVi ? 'Hao mòn lũy kế' : 'Depreciation'}</th>
                    <th className="py-3 px-4 text-right">{isVi ? 'Giá trị ghi sổ' : 'Carrying Value'}</th>
                    <th className="py-3 px-4 text-right">{isVi ? 'Giá thị trường' : 'Est. Market'}</th>
                    <th className="py-3 px-4">{isVi ? 'Thao tác' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 text-sm">
                  {workspace.assets.map((ast) => (
                    <tr key={ast.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <Building className="w-4 h-4 text-neutral-400 shrink-0" />
                          <div>
                            <p className="font-medium text-neutral-900 dark:text-white">{ast.name}</p>
                            <p className="text-xs text-neutral-500 dark:text-neutral-400">
                              {ast.acquisitionDate} · {ast.status === 'active' ? (isVi ? 'Đang nắm giữ' : 'Active') : isVi ? 'Đã thanh lý' : 'Disposed'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-neutral-600 dark:text-neutral-300">
                        {categoryLabel[ast.category]}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-300">
                        {formatCurrency(ast.acquisitionCost, workspace.currency, numberFormat)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-neutral-500 dark:text-neutral-400">
                        {formatCurrency(ast.accumulatedDepreciation, workspace.currency, numberFormat)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-neutral-900 dark:text-white">
                        {formatCurrency(ast.carryingValue, workspace.currency, numberFormat)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-neutral-950 dark:text-white">
                        {formatCurrency(ast.marketValue, workspace.currency, numberFormat)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailAsset(ast);
                              setMarketInput(numberToInputString(ast.marketValue));
                            }}
                            className="text-xs font-medium text-neutral-900 dark:text-white hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {isVi ? 'Chi tiết' : 'Details'}
                          </button>
                          {ast.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => onDisposeAsset(ast.id)}
                              className="text-xs font-medium text-neutral-600 hover:text-red-600 dark:text-neutral-400 dark:hover:text-red-400 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {isVi ? 'Thanh lý' : 'Dispose'}
                            </button>
                          ) : (
                            <StatusLabel tone="neutral" label={isVi ? 'Đã thanh lý' : 'Disposed'} />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'liabilities' && (
        <div className="space-y-4">
          {loanTxSummary.count > 0 && (
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-[#121212] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-300">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-neutral-500" />
                <span>
                  {isVi
                    ? `Phát hiện ${loanTxSummary.count} giao dịch "Vay & Cho vay" trong sổ Thu & Chi (Thu: +${formatCurrency(loanTxSummary.inflow, workspace.currency, numberFormat)} · Chi: -${formatCurrency(loanTxSummary.outflow, workspace.currency, numberFormat)}). Tạo khoản bên dưới để theo dõi rõ người vay, người cho vay và hạn trả.`
                    : `Found ${loanTxSummary.count} loan-tagged transactions in your ledger. Log structured entries below to track counterparties and due dates.`}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openLoanModalWithDirection('lend')}
                className="shrink-0"
              >
                {isVi ? 'Ghi nhận ngay' : 'Log entry'}
              </Button>
            </div>
          )}

          {filteredLoans.length === 0 ? (
            <Card className="p-8 text-center space-y-3">
              <Landmark className="w-7 h-7 mx-auto text-neutral-300 dark:text-neutral-700" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                  {isVi ? 'Chưa có khoản vay hoặc cho vay nào' : 'No loans or lending entries yet'}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {isVi
                    ? 'Thêm khoản đi vay hoặc cho vay kèm ngày bắt đầu và hạn trả để app nhắc lịch tự động.'
                    : 'Add borrowed debt or money lent out with start and due dates.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => openLoanModalWithDirection('lend')}>
                  {isVi ? '+ Thêm cho vay' : '+ Add Lending'}
                </Button>
                <Button variant="primary" size="sm" onClick={() => openLoanModalWithDirection('borrow')}>
                  {isVi ? '+ Thêm đi vay' : '+ Add Loan'}
                </Button>
              </div>
            </Card>
          ) : (() => {
            const renderLoanCard = (loan: EffectiveLoanItem) => {
              const isLend = loan.direction === 'lend';
              const isDerived = Boolean(loan.isDerivedFromTx);
              const isSettled = loan.principalRemaining <= 0;
              const paidPct = Math.min(
                100,
                Math.round(
                  ((loan.principalOriginal - loan.principalRemaining) /
                    Math.max(1, loan.principalOriginal)) *
                    100
                )
              );
              const dLeft = isSettled ? null : daysUntil(loan.nextDueDate);

              return (
                <Card key={loan.id} className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isLend
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'bg-red-500/10 text-red-600 dark:text-red-400'
                        }`}
                      >
                        {isLend ? (
                          <ArrowUpRight className="w-5 h-5" />
                        ) : (
                          <ArrowDownLeft className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span
                            className={`font-semibold ${
                              isLend
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {isLend
                              ? isVi
                                ? 'Cho vay (Phải thu)'
                                : 'Lending (Receivable)'
                              : isVi
                              ? 'Đi vay (Phải trả)'
                              : 'Borrowed (Liability)'}
                          </span>
                          <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                          <span className="text-neutral-500 dark:text-neutral-400 truncate">
                            {loan.lender}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-neutral-950 dark:text-white mt-0.5 truncate">
                          {loan.name}
                        </h3>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 font-mono tabular-nums">
                          {isDerived ? (
                            <span className="font-sans">
                              {isVi ? 'Đồng bộ từ Sổ Thu & Chi' : 'Synced from Ledger'}
                              {loan.walletTrail ? ` · ${loan.walletTrail}` : ''}
                            </span>
                          ) : (
                            <>
                              {loan.annualInterestRate}%/{isVi ? 'năm' : 'yr'} · {loan.monthsPaid}/{loan.termMonths}{' '}
                              {isVi ? 'kỳ' : 'mos'}
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <StatusLabel
                      tone={isSettled ? 'success' : dLeft !== null && dLeft < 0 ? 'danger' : dLeft !== null && dLeft <= 7 ? 'warning' : 'neutral'}
                      label={
                        isSettled
                          ? isVi
                            ? 'Đã tất toán'
                            : 'Settled'
                          : dLeft !== null && dLeft < 0
                          ? isVi
                            ? `Quá hạn ${Math.abs(dLeft)} ngày`
                            : `${Math.abs(dLeft)}d overdue`
                          : dLeft !== null && dLeft === 0
                          ? isVi
                            ? 'Đến hạn hôm nay'
                            : 'Due today'
                          : dLeft !== null
                          ? isVi
                            ? `Còn ${dLeft} ngày`
                            : `${dLeft}d left`
                          : isVi
                          ? 'Đang mở'
                          : 'Active'
                      }
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-3 border-t border-neutral-100 dark:border-neutral-900">
                    <div>
                      <p className="text-neutral-500 dark:text-neutral-400">
                        {isLend
                          ? isVi
                            ? 'Còn phải thu'
                            : 'Remaining Receivable'
                          : isVi
                          ? 'Dư nợ còn lại'
                          : 'Remaining Debt'}
                      </p>
                      <p
                        className={`font-mono tabular-nums font-semibold text-sm mt-0.5 ${
                          isLend
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatCurrency(loan.principalRemaining, workspace.currency, numberFormat)}
                      </p>
                      <p className="text-[10px] font-mono tabular-nums text-neutral-400 mt-0.5">
                        / {formatCurrency(loan.principalOriginal, workspace.currency, numberFormat)}
                      </p>
                    </div>
                    <div>
                      <p className="text-neutral-500 dark:text-neutral-400">
                        {isLend
                          ? isVi
                            ? 'Thu mỗi kỳ'
                            : 'Collection / mo'
                          : isVi
                          ? 'Trả mỗi kỳ'
                          : 'Payment / mo'}
                      </p>
                      <p className="font-mono tabular-nums font-semibold text-sm text-neutral-950 dark:text-white mt-0.5">
                        {formatCurrency(loan.monthlyPayment, workspace.currency, numberFormat)}
                      </p>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <p className="text-neutral-500 dark:text-neutral-400">
                        {isLend
                          ? isVi
                            ? 'Hạn thu kỳ tới'
                            : 'Next Collection'
                          : isVi
                          ? 'Hạn trả kỳ tới'
                          : 'Next Due Date'}
                      </p>
                      <p className="font-mono tabular-nums font-medium text-sm text-neutral-950 dark:text-white mt-0.5">
                        {loan.nextDueDate || '—'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                    {loan.startDate && (
                      <span>
                        <span className="font-sans">{isVi ? 'Bắt đầu:' : 'Start:'}</span> {loan.startDate}
                      </span>
                    )}
                    {loan.dueDate && (
                      <span>
                        <span className="font-sans">{isVi ? 'Tất toán:' : 'Final due:'}</span> {loan.dueDate}
                      </span>
                    )}
                    {loan.notes && <span className="font-sans truncate max-w-full">{loan.notes}</span>}
                  </div>

                  {/* Compact inline progress row matching Thu & Chi */}
                  <div className="flex items-center gap-2.5 text-xs text-neutral-500 dark:text-neutral-400">
                    <span className="shrink-0">
                      {isLend ? (isVi ? 'Tiến độ thu hồi' : 'Collected') : isVi ? 'Tiến độ trả gốc' : 'Repaid'}
                    </span>
                    <div className="h-2 w-20 sm:w-24 shrink-0 bg-neutral-100 dark:bg-neutral-800 rounded-[4px] overflow-hidden">
                      <div
                        className={`h-full rounded-[4px] transition-[width] duration-300 ${isLend ? 'bg-emerald-500' : 'bg-[var(--app-accent)]'}`}
                        style={{ width: `${paidPct}%` }}
                      />
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-neutral-900 dark:text-neutral-200 w-9 text-right shrink-0">
                      {paidPct}%
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {isDerived ? (
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {isVi
                          ? `${loan.termMonths} giao dịch · Chỉnh sửa hoặc xóa tại mục Thu & Chi`
                          : `${loan.termMonths} transactions · Edit or delete in Ledger`}
                      </p>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Calendar className="w-3.5 h-3.5" />}
                            onClick={() => setScheduleLoan(loan)}
                          >
                            {isLend ? (isVi ? 'Lịch thu' : 'Schedule') : isVi ? 'Lịch trả' : 'Schedule'}
                          </Button>
                          {!isSettled && (
                            <Button variant="primary" size="sm" onClick={() => onMakeLoanPayment(loan.id)}>
                              {isLend
                                ? isVi
                                  ? 'Đã thu 1 kỳ'
                                  : 'Collect 1'
                                : isVi
                                ? 'Đã trả 1 kỳ'
                                : 'Pay 1'}
                            </Button>
                          )}
                        </div>
                        {onDeleteLoan && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLoan(loan)}
                            aria-label={isVi ? `Xóa ${loan.name}` : `Delete ${loan.name}`}
                            className="p-2 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </Card>
              );
            };

            const lendItems = filteredLoans.filter((l) => l.direction === 'lend');
            const borrowItems = filteredLoans.filter((l) => l.direction !== 'lend');
            const lendSubtotal = lendItems.reduce((s, l) => s + l.principalRemaining, 0);
            const borrowSubtotal = borrowItems.reduce((s, l) => s + l.principalRemaining, 0);

            if (loanFilter === 'all' && lendItems.length > 0 && borrowItems.length > 0) {
              return (
                <div className="space-y-6">
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <h3 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                        {isVi ? 'Khoản Cho vay (Phải thu)' : 'Lending (Receivables)'} · {lendItems.length}
                      </h3>
                      <span className="text-xs sm:text-sm font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(lendSubtotal, workspace.currency, numberFormat)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {lendItems.map(renderLoanCard)}
                    </div>
                  </section>

                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">
                        {isVi ? 'Khoản Đi vay (Phải trả)' : 'Borrowed (Liabilities)'} · {borrowItems.length}
                      </h3>
                      <span className="text-xs sm:text-sm font-mono font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                        {formatCurrency(borrowSubtotal, workspace.currency, numberFormat)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {borrowItems.map(renderLoanCard)}
                    </div>
                  </section>
                </div>
              );
            }

            return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredLoans.map(renderLoanCard)}
              </div>
            );
          })()}
        </div>
      )}

      {/* Amortization Schedule Modal */}
      <Modal
        open={Boolean(scheduleLoan)}
        onClose={() => setScheduleLoan(null)}
        title={scheduleLoan?.name || ''}
        subtitle={
          scheduleLoan
            ? `${scheduleLoan.direction === 'lend' ? (isVi ? 'Cho vay' : 'Lending') : isVi ? 'Đi vay' : 'Borrowed'} · ${scheduleLoan.lender} · ${scheduleLoan.annualInterestRate}%/năm`
            : ''
        }
        size="lg"
        footer={
          <Button variant="primary" onClick={() => setScheduleLoan(null)}>
            {isVi ? 'Đóng' : 'Close'}
          </Button>
        }
      >
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
              <tr className="text-neutral-500 dark:text-neutral-400">
                <th className="py-2.5 px-3">{isVi ? 'Kỳ' : '#'}</th>
                <th className="py-2.5 px-3">{isVi ? 'Ngày dự kiến' : 'Due Date'}</th>
                <th className="py-2.5 px-3 text-right">{isVi ? 'Tổng kỳ' : 'Payment'}</th>
                <th className="py-2.5 px-3 text-right">{isVi ? 'Gốc' : 'Principal'}</th>
                <th className="py-2.5 px-3 text-right">{isVi ? 'Lãi' : 'Interest'}</th>
                <th className="py-2.5 px-3 text-right">{isVi ? 'Còn lại' : 'Ending'}</th>
                <th className="py-2.5 px-3">{isVi ? 'Trạng thái' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 font-mono tabular-nums">
              {scheduleRows.slice(0, 36).map((row) => {
                const startRef = scheduleLoan?.startDate || getTodayIsoDate();
                const estDate = addMonthsToIsoDate(startRef, row.monthIndex);
                return (
                  <tr key={row.monthIndex}>
                    <td className="py-2 px-3">{row.monthIndex}</td>
                    <td className="py-2 px-3 text-neutral-500">{estDate}</td>
                    <td className="py-2 px-3 text-right">{formatCurrency(row.payment, workspace.currency, numberFormat)}</td>
                    <td className="py-2 px-3 text-right text-neutral-900 dark:text-neutral-100">{formatCurrency(row.principalPortion, workspace.currency, numberFormat)}</td>
                    <td className="py-2 px-3 text-right text-neutral-500">{formatCurrency(row.interestPortion, workspace.currency, numberFormat)}</td>
                    <td className="py-2 px-3 text-right font-semibold">{formatCurrency(row.endingBalance, workspace.currency, numberFormat)}</td>
                    <td className="py-2 px-3 font-sans">
                      <StatusLabel
                        tone={row.status === 'paid' ? 'success' : 'neutral'}
                        label={
                          row.status === 'paid'
                            ? scheduleLoan?.direction === 'lend'
                              ? isVi
                                ? 'Đã thu'
                                : 'Collected'
                              : isVi
                              ? 'Đã trả'
                              : 'Paid'
                            : isVi
                            ? 'Chưa đến hạn'
                            : 'Upcoming'
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Modal>

      {/* Asset Details Modal */}
      <Modal
        open={Boolean(detailAsset)}
        onClose={() => setDetailAsset(null)}
        title={detailAsset?.name || ''}
        subtitle={detailAsset ? `${categoryLabel[detailAsset.category]} · ${detailAsset.acquisitionDate}` : ''}
        size="md"
        footer={
          <Button variant="primary" onClick={() => setDetailAsset(null)}>
            {isVi ? 'Đóng' : 'Close'}
          </Button>
        }
      >
        {detailAsset && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800">
                <p className="text-neutral-500">{isVi ? 'Nguyên giá' : 'Cost'}</p>
                <p className="font-mono font-semibold text-sm mt-1">
                  {formatCurrency(detailAsset.acquisitionCost, workspace.currency, numberFormat)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800">
                <p className="text-neutral-500">{isVi ? 'Hao mòn' : 'Depreciation'}</p>
                <p className="font-mono font-semibold text-sm mt-1">
                  {formatCurrency(detailAsset.accumulatedDepreciation, workspace.currency, numberFormat)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800">
                <p className="text-neutral-500">{isVi ? 'Ghi sổ' : 'Carrying Value'}</p>
                <p className="font-mono font-semibold text-sm mt-1">
                  {formatCurrency(detailAsset.carryingValue, workspace.currency, numberFormat)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800">
                <p className="text-neutral-500">{isVi ? 'Thị trường' : 'Market Value'}</p>
                <p className="font-mono font-semibold text-sm text-neutral-900 dark:text-white mt-1">
                  {formatCurrency(detailAsset.marketValue, workspace.currency, numberFormat)}
                </p>
              </div>
            </div>

            {onUpdateAsset && detailAsset.status === 'active' && (
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
                <p className="font-semibold text-neutral-900 dark:text-white">
                  {isVi ? 'Cập nhật định giá & Khấu hao' : 'Valuation & Depreciation'}
                </p>
                <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                  <div className="flex-1">
                    <MoneyInput
                      label={isVi ? 'Giá thị trường mới' : 'Updated Market Value'}
                      value={marketInput}
                      onValueChange={(val) => setMarketInput(val)}
                      suffix={workspace.currency}
                    />
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => {
                      const nextVal = parseNumericInput(marketInput);
                      if (nextVal > 0) {
                        const updated = { ...detailAsset, marketValue: nextVal };
                        onUpdateAsset(updated);
                        setDetailAsset(updated);
                      }
                    }}
                  >
                    {isVi ? 'Cập nhật' : 'Update'}
                  </Button>
                </div>

                {detailAsset.depreciationMethod === 'straight_line' && detailAsset.carryingValue > 0 && (
                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                    <span className="text-neutral-500">
                      {isVi ? `Khấu hao (${detailAsset.usefulLifeMonths || 36} tháng)` : `Straight-line (${detailAsset.usefulLifeMonths || 36} mos)`}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const monthlyDep = Math.min(
                          detailAsset.carryingValue,
                          Math.round(detailAsset.acquisitionCost / Math.max(1, detailAsset.usefulLifeMonths || 36))
                        );
                        const updated: AssetItem = {
                          ...detailAsset,
                          accumulatedDepreciation: detailAsset.accumulatedDepreciation + monthlyDep,
                          carryingValue: Math.max(0, detailAsset.carryingValue - monthlyDep),
                        };
                        onUpdateAsset(updated);
                        setDetailAsset(updated);
                      }}
                    >
                      {isVi ? 'Trích khấu hao 1 tháng' : 'Depreciate 1 mo'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Add Asset Modal */}
      <Modal
        open={assetModal}
        onClose={() => setAssetModal(false)}
        title={isVi ? 'Ghi nhận tài sản mới' : 'Add New Asset'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setAssetModal(false)}>{isVi ? 'Hủy' : 'Cancel'}</Button>
            <Button variant="primary" type="submit" form="asset-form">{isVi ? 'Lưu tài sản' : 'Save Asset'}</Button>
          </>
        }
      >
        <form id="asset-form" onSubmit={handleSaveAsset} className="space-y-4">
          <InputField
            label={isVi ? 'Tên tài sản *' : 'Asset Name *'}
            value={aName}
            onChange={(e) => {
              setAName(e.target.value);
              if (assetError) setAssetError('');
            }}
            error={assetError}
          />
          <SelectField
            label={isVi ? 'Nhóm tài sản' : 'Category'}
            value={aCat}
            onChange={(e) => setACat(e.target.value as AssetCategory)}
            options={Object.entries(categoryLabel).map(([v, l]) => ({ value: v, label: l }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MoneyInput
              label={isVi ? 'Nguyên giá' : 'Acquisition Cost'}
              value={aCost}
              onValueChange={(val) => setACost(val)}
              suffix={workspace.currency}
            />
            <MoneyInput
              label={isVi ? 'Giá thị trường' : 'Est. Market Value'}
              value={aMarket}
              onValueChange={(val) => setAMarket(val)}
              suffix={workspace.currency}
            />
          </div>
          <InputField label={isVi ? 'Thời gian khấu hao (tháng)' : 'Useful Life (Months)'} type="number" inputMode="numeric" value={aLife} onChange={(e) => setALife(e.target.value)} />
        </form>
      </Modal>

      {/* Add Loan / Lending Modal */}
      <Modal
        open={loanModal}
        onClose={() => setLoanModal(false)}
        title={
          lDirection === 'lend'
            ? isVi
              ? 'Thêm khoản cho vay (Phải thu)'
              : 'Add Lending Entry'
            : isVi
            ? 'Thêm khoản đi vay (Nợ phải trả)'
            : 'Add Borrowed Loan'
        }
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setLoanModal(false)}>{isVi ? 'Hủy' : 'Cancel'}</Button>
            <Button variant="primary" type="submit" form="loan-form">
              {lDirection === 'lend'
                ? isVi
                  ? 'Lưu khoản cho vay'
                  : 'Save Lending'
                : isVi
                ? 'Lưu khoản vay'
                : 'Save Loan'}
            </Button>
          </>
        }
      >
        <form id="loan-form" onSubmit={handleSaveLoan} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setLDirection('borrow');
                if (lRate === '0') setLRate('8.5');
              }}
              className={`h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                lDirection === 'borrow'
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              {isVi ? 'Đi vay (Phải trả)' : 'Borrow (Debt)'}
            </button>
            <button
              type="button"
              onClick={() => {
                setLDirection('lend');
                setLRate('0');
              }}
              className={`h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                lDirection === 'lend'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              {isVi ? 'Cho vay (Phải thu)' : 'Lend (Receivable)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label={
                lDirection === 'lend'
                  ? isVi
                    ? 'Tên khoản cho vay *'
                    : 'Lending Title *'
                  : isVi
                  ? 'Tên khoản vay *'
                  : 'Loan Name *'
              }
              value={lName}
              onChange={(e) => {
                setLName(e.target.value);
                if (loanError) setLoanError('');
              }}
              placeholder={lDirection === 'lend' ? 'VD: Cho Minh mượn mua xe' : 'VD: Vay mua laptop'}
              error={loanError}
            />
            <InputField
              label={
                lDirection === 'lend'
                  ? isVi
                    ? 'Người mượn'
                    : 'Borrower'
                  : isVi
                  ? 'Ngân hàng / Người cho vay'
                  : 'Lender'
              }
              value={lLender}
              onChange={(e) => setLLender(e.target.value)}
              placeholder={lDirection === 'lend' ? 'Nguyễn Văn A...' : 'Vietcombank, Bạn bè...'}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <MoneyInput
              label={isVi ? 'Số tiền gốc' : 'Principal'}
              value={lPrincipal}
              onValueChange={(val) => setLPrincipal(val)}
              suffix={workspace.currency}
            />
            <InputField
              label={isVi ? 'Lãi (%/năm)' : 'APR (%)'}
              type="number"
              step="0.1"
              value={lRate}
              onChange={(e) => setLRate(e.target.value)}
            />
            <InputField
              label={isVi ? 'Kỳ hạn (tháng)' : 'Term (mos)'}
              type="number"
              min={1}
              value={lTerm}
              onChange={(e) => {
                const nextTerm = e.target.value;
                setLTerm(nextTerm);
                const m = Math.max(1, Number(nextTerm) || 1);
                if (lStartDate) setLDueDate(addMonthsToIsoDate(lStartDate, m));
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <InputField
              label={isVi ? 'Ngày bắt đầu' : 'Start Date'}
              type="date"
              value={lStartDate}
              onChange={(e) => {
                const nextStart = e.target.value;
                setLStartDate(nextStart);
                if (nextStart) {
                  setLNextDueDate(addMonthsToIsoDate(nextStart, 1));
                  setLDueDate(addMonthsToIsoDate(nextStart, Math.max(1, Number(lTerm) || 1)));
                }
              }}
            />
            <InputField
              label={lDirection === 'lend' ? (isVi ? 'Hạn thu kỳ tới' : 'Next Collection') : isVi ? 'Hạn trả kỳ tới' : 'Next Due'}
              type="date"
              value={lNextDueDate}
              onChange={(e) => setLNextDueDate(e.target.value)}
            />
            <InputField
              label={isVi ? 'Ngày tất toán' : 'Final Due Date'}
              type="date"
              value={lDueDate}
              onChange={(e) => setLDueDate(e.target.value)}
            />
          </div>

          <InputField
            label={isVi ? 'Ghi chú (tùy chọn)' : 'Notes (optional)'}
            value={lNotes}
            onChange={(e) => setLNotes(e.target.value)}
            placeholder={isVi ? 'Ví dụ: trả vào ngày 5 hàng tháng...' : 'Optional repayment note...'}
          />
        </form>
      </Modal>

      {/* Delete Loan Confirmation Modal */}
      <Modal
        open={Boolean(confirmDeleteLoan)}
        onClose={() => setConfirmDeleteLoan(null)}
        title={isVi ? 'Xóa khoản này?' : 'Delete entry?'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmDeleteLoan(null)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button
              variant="danger"
              icon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => {
                if (confirmDeleteLoan && onDeleteLoan) onDeleteLoan(confirmDeleteLoan.id);
                setConfirmDeleteLoan(null);
              }}
            >
              {isVi ? 'Xóa ngay' : 'Delete'}
            </Button>
          </>
        }
      >
        {confirmDeleteLoan && (
          <p className="text-xs sm:text-sm text-neutral-700 dark:text-neutral-300">
            {isVi
              ? `Bạn muốn xóa "${confirmDeleteLoan.name}" (${formatCurrency(confirmDeleteLoan.principalRemaining, workspace.currency, numberFormat)}) khỏi danh sách theo dõi?`
              : `Remove "${confirmDeleteLoan.name}" from tracking?`}
          </p>
        )}
      </Modal>
    </div>
  );
};
