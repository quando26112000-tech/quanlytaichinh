import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  CurrencyCode,
  FinancialAccount,
  InvestmentAssetClass,
  InvestmentHolding,
  Language,
  WorkspaceData,
} from '../../types/finance';
import {
  formatCurrency,
  getTodayIsoDate,
} from '../../utils/accounting';
import {
  computeHoldingMetrics,
  computePortfolioSummary,
  INVESTMENT_CLASS_META,
} from '../../utils/savingsInvestments';
import { numberToInputString, parseNumericInput } from '../../utils/numberInput';
import { BankBadge } from '../ui/BankBadge';
import {
  Button,
  Card,
  ConfirmDialog,
  InputField,
  Modal,
  MoneyInput,
  SelectField,
} from '../ui/Primitives';
import { EmptyState } from '../ui/StateViews';

interface InvestmentsPanelProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  onCreateInvestmentWallet: () => void;
  onAddHolding: (holding: Omit<InvestmentHolding, 'id'>) => void;
  onUpdateHolding: (holding: InvestmentHolding) => void;
  onDeleteHolding: (holdingId: string) => void;
  onSyncWalletBalance: (accountId: string, newBalance: number) => void;
  onTransferCash: (
    direction: 'deposit' | 'withdraw',
    bankAccountId: string,
    investmentAccountId: string,
    amount: number,
    note: string
  ) => void;
}

export const InvestmentsPanel: React.FC<InvestmentsPanelProps> = ({
  workspace,
  language,
  numberFormat,
  onCreateInvestmentWallet,
  onAddHolding,
  onUpdateHolding,
  onDeleteHolding,
  onSyncWalletBalance,
  onTransferCash,
}) => {
  const isVi = language === 'vi';
  const holdings = workspace.investmentHoldings ?? [];

  const investmentAccounts = useMemo(
    () => workspace.accounts.filter((a) => a.status === 'active' && a.type === 'investment'),
    [workspace.accounts]
  );
  const bankAccounts = useMemo(
    () =>
      workspace.accounts.filter(
        (a) =>
          a.status === 'active' &&
          (a.type === 'bank' || a.type === 'cash' || a.type === 'ewallet')
      ),
    [workspace.accounts]
  );

  const [selectedWalletId, setSelectedWalletId] = useState<string>('all');
  const [holdingModalOpen, setHoldingModalOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState<InvestmentHolding | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InvestmentHolding | null>(null);

  // Holding form state
  const [hAccountId, setHAccountId] = useState('');
  const [hClass, setHClass] = useState<InvestmentAssetClass>('stock');
  const [hSymbol, setHSymbol] = useState('');
  const [hName, setHName] = useState('');
  const [hQty, setHQty] = useState('100');
  const [hAvgCost, setHAvgCost] = useState('0');
  const [hPrice, setHPrice] = useState('0');
  const [hNotes, setHNotes] = useState('');
  const [hError, setHError] = useState('');

  // Cash transfer modal state
  const [transferModal, setTransferModal] = useState<{
    direction: 'deposit' | 'withdraw';
    account: FinancialAccount;
  } | null>(null);
  const [tBankId, setTBankId] = useState('');
  const [tAmount, setTAmount] = useState('5000000');
  const [tNote, setTNote] = useState('');
  const [tError, setTError] = useState('');

  const summary = useMemo(
    () => computePortfolioSummary(workspace.accounts, holdings, workspace.currency),
    [workspace.accounts, holdings, workspace.currency]
  );

  const accountById = useMemo(() => {
    const map = new Map<string, FinancialAccount>();
    for (const acc of workspace.accounts) map.set(acc.id, acc);
    return map;
  }, [workspace.accounts]);

  const filteredHoldings = useMemo(() => {
    return holdings
      .filter((h) => selectedWalletId === 'all' || h.accountId === selectedWalletId)
      .sort((a, b) => computeHoldingMetrics(b).marketValue - computeHoldingMetrics(a).marketValue);
  }, [holdings, selectedWalletId]);

  const walletMarketMap = useMemo(() => {
    const map = new Map<string, { market: number; cost: number; count: number }>();
    for (const h of holdings) {
      const m = computeHoldingMetrics(h);
      const prev = map.get(h.accountId) ?? { market: 0, cost: 0, count: 0 };
      map.set(h.accountId, {
        market: prev.market + m.marketValue,
        cost: prev.cost + m.costBasis,
        count: prev.count + 1,
      });
    }
    return map;
  }, [holdings]);

  const openAddHolding = (presetAccountId?: string) => {
    const fallback = presetAccountId || (selectedWalletId !== 'all' ? selectedWalletId : investmentAccounts[0]?.id || '');
    setEditingHolding(null);
    setHAccountId(fallback);
    setHClass('stock');
    setHSymbol('');
    setHName('');
    setHQty('100');
    setHAvgCost('0');
    setHPrice('0');
    setHNotes('');
    setHError('');
    setHoldingModalOpen(true);
  };

  const openEditHolding = (h: InvestmentHolding) => {
    setEditingHolding(h);
    setHAccountId(h.accountId);
    setHClass(h.assetClass);
    setHSymbol(h.symbol);
    setHName(h.name);
    setHQty(String(h.quantity));
    setHAvgCost(numberToInputString(h.avgCost));
    setHPrice(numberToInputString(h.currentPrice));
    setHNotes(h.notes || '');
    setHError('');
    setHoldingModalOpen(true);
  };

  const handleSaveHolding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hAccountId) {
      setHError(isVi ? 'Vui lòng chọn ví đầu tư.' : 'Please choose an investment wallet.');
      return;
    }
    if (!hSymbol.trim()) {
      setHError(isVi ? 'Vui lòng nhập mã / ký hiệu (VD: FPT, SJC, E1VFVN30).' : 'Symbol is required.');
      return;
    }
    const qty = Number(String(hQty).replace(',', '.'));
    const avg = parseNumericInput(hAvgCost);
    const price = parseNumericInput(hPrice);
    if (!Number.isFinite(qty) || qty <= 0) {
      setHError(isVi ? 'Số lượng phải lớn hơn 0.' : 'Quantity must be greater than 0.');
      return;
    }
    if (!Number.isFinite(avg) || avg < 0 || !Number.isFinite(price) || price < 0) {
      setHError(isVi ? 'Giá vốn / giá thị trường không hợp lệ.' : 'Invalid price.');
      return;
    }
    const acc = accountById.get(hAccountId);
    const curr: CurrencyCode = acc?.currency || workspace.currency;

    if (editingHolding) {
      onUpdateHolding({
        ...editingHolding,
        accountId: hAccountId,
        assetClass: hClass,
        symbol: hSymbol.trim().toUpperCase(),
        name: hName.trim() || hSymbol.trim().toUpperCase(),
        quantity: qty,
        avgCost: Math.round(avg),
        currentPrice: Math.round(price),
        currency: curr,
        updatedAt: getTodayIsoDate(),
        notes: hNotes.trim() || undefined,
      });
    } else {
      onAddHolding({
        accountId: hAccountId,
        assetClass: hClass,
        symbol: hSymbol.trim().toUpperCase(),
        name: hName.trim() || hSymbol.trim().toUpperCase(),
        quantity: qty,
        avgCost: Math.round(avg),
        currentPrice: Math.round(price),
        currency: curr,
        updatedAt: getTodayIsoDate(),
        notes: hNotes.trim() || undefined,
      });
    }
    setHoldingModalOpen(false);
  };

  const openTransferModal = (direction: 'deposit' | 'withdraw', account: FinancialAccount) => {
    setTransferModal({ direction, account });
    setTBankId(bankAccounts[0]?.id || '');
    setTAmount('5000000');
    setTNote(
      direction === 'deposit'
        ? isVi
          ? `Nạp vốn đầu tư vào ${account.name}`
          : `Deposit to ${account.name}`
        : isVi
        ? `Rút vốn từ ${account.name}`
        : `Withdraw from ${account.name}`
    );
    setTError('');
  };

  const handleConfirmTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferModal) return;
    if (!tBankId) {
      setTError(isVi ? 'Vui lòng chọn ví ngân hàng.' : 'Select a bank wallet.');
      return;
    }
    const amt = parseNumericInput(tAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setTError(isVi ? 'Số tiền phải lớn hơn 0.' : 'Amount must be greater than 0.');
      return;
    }
    onTransferCash(
      transferModal.direction,
      tBankId,
      transferModal.account.id,
      Math.round(amt),
      tNote.trim()
    );
    setTransferModal(null);
  };

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <Card padding="sm">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Tổng số dư ví đầu tư' : 'Total Wallet Balance'}
          </p>
          <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1 truncate">
            {formatCurrency(summary.totalWalletBalance, workspace.currency, numberFormat)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Giá trị danh mục (Thị trường)' : 'Holdings Market Value'}
          </p>
          <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1 truncate">
            {formatCurrency(summary.totalMarketValue, workspace.currency, numberFormat)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Tổng vốn mua' : 'Total Cost Basis'}
          </p>
          <p className="text-base sm:text-lg font-semibold font-mono tabular-nums text-neutral-700 dark:text-neutral-200 mt-1 truncate">
            {formatCurrency(summary.totalCostBasis, workspace.currency, numberFormat)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Lời / Lỗ tạm tính' : 'Unrealized P&L'}
          </p>
          <p
            className={`text-base sm:text-lg font-semibold font-mono tabular-nums mt-1 truncate ${
              summary.unrealizedPnL > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : summary.unrealizedPnL < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-neutral-950 dark:text-white'
            }`}
          >
            {summary.unrealizedPnL > 0 ? '+' : ''}
            {formatCurrency(summary.unrealizedPnL, workspace.currency, numberFormat)}{' '}
            {summary.totalCostBasis > 0 && (
              <span className="text-xs font-medium">
                ({summary.unrealizedPnLPct > 0 ? '+' : ''}
                {summary.unrealizedPnLPct}%)
              </span>
            )}
          </p>
        </Card>
      </div>

      {/* Investment Wallets Section */}
      {investmentAccounts.length === 0 ? (
        <EmptyState
          variant="empty"
          title={isVi ? 'Chưa có ví đầu tư nào' : 'No investment wallets yet'}
          description={
            isVi
              ? 'Tạo ví chứng khoán, quỹ ETF, vàng hoặc tài sản số (TCBS, SSI, VPS, DNSE, Binance...) để nạp/rút vốn và theo dõi lời lỗ.'
              : 'Create a brokerage, ETF, gold, or crypto wallet to deposit funds and track P&L.'
          }
          actionLabel={isVi ? 'Tạo ví đầu tư mới' : 'Create Investment Wallet'}
          onAction={onCreateInvestmentWallet}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              {isVi ? 'Ví đầu tư của bạn' : 'Your Investment Wallets'} ({investmentAccounts.length})
            </h2>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={onCreateInvestmentWallet}>
                {isVi ? 'Thêm ví đầu tư' : 'New Wallet'}
              </Button>
              <Button variant="primary" size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => openAddHolding()}>
                {isVi ? 'Thêm mã đầu tư' : 'Add Holding'}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {investmentAccounts.map((acc) => {
              const stat = walletMarketMap.get(acc.id) ?? { market: 0, cost: 0, count: 0 };
              const pnl = stat.market - stat.cost;
              const isSelected = selectedWalletId === acc.id;
              const canSync = stat.count > 0 && Math.abs(stat.market - acc.currentBalance) >= 1;
              return (
                <Card
                  key={acc.id}
                  className={`flex flex-col justify-between gap-3 transition-colors ${
                    isSelected ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]/20' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedWalletId(isSelected ? 'all' : acc.id)}
                    className="flex items-start justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <BankBadge name={acc.name} institution={acc.institution} type="investment" size="md" />
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                          {acc.name}
                        </h3>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                          {acc.institution} · {stat.count} {isVi ? 'mã nắm giữ' : 'holdings'}
                        </p>
                      </div>
                    </div>
                  </button>

                  <div className="pt-2.5 border-t border-[var(--app-border-subtle)] dark:border-neutral-800/80 space-y-1 text-xs">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-neutral-500">{isVi ? 'Số dư ví' : 'Wallet Balance'}</span>
                      <span className="text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-white">
                        {formatCurrency(acc.currentBalance, acc.currency, numberFormat)}
                      </span>
                    </div>
                    {stat.count > 0 && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-neutral-500">{isVi ? 'Giá trị danh mục' : 'Holdings Value'}</span>
                          <span className="font-mono tabular-nums font-medium text-neutral-800 dark:text-neutral-200">
                            {formatCurrency(stat.market, acc.currency, numberFormat)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-neutral-500">{isVi ? 'Lời / Lỗ tạm tính' : 'Unrealized P&L'}</span>
                          <span
                            className={`font-mono tabular-nums font-medium ${
                              pnl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {pnl > 0 ? '+' : ''}
                            {formatCurrency(pnl, acc.currency, numberFormat)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--app-border-subtle)] dark:border-neutral-800/80">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      icon={<ArrowDownLeft className="w-3.5 h-3.5" />}
                      onClick={() => openTransferModal('deposit', acc)}
                    >
                      {isVi ? 'Nạp vốn' : 'Deposit'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      icon={<ArrowUpRight className="w-3.5 h-3.5" />}
                      onClick={() => openTransferModal('withdraw', acc)}
                    >
                      {isVi ? 'Rút vốn' : 'Withdraw'}
                    </Button>
                    {canSync && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full mt-0.5 text-[var(--app-accent)]"
                        icon={<RefreshCw className="w-3.5 h-3.5" />}
                        onClick={() => onSyncWalletBalance(acc.id, stat.market)}
                      >
                        {isVi ? 'Đồng bộ số dư ví theo thị trường' : 'Sync balance to market value'}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Asset Class Allocation Bar */}
          {summary.byAssetClass.length > 0 && summary.totalMarketValue > 0 && (
            <Card padding="sm" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                  {isVi ? 'Phân bổ theo nhóm tài sản đầu tư' : 'Allocation by Asset Class'}
                </h3>
                <span className="text-xs font-mono tabular-nums font-semibold text-neutral-900 dark:text-white">
                  {formatCurrency(summary.totalMarketValue, workspace.currency, numberFormat)}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[var(--app-surface-muted)] dark:bg-neutral-800">
                {summary.byAssetClass.map((item) => (
                  <div
                    key={item.assetClass}
                    style={{
                      width: `${Math.max(item.pct, 1.5)}%`,
                      backgroundColor: INVESTMENT_CLASS_META[item.assetClass].color,
                    }}
                    title={`${isVi ? INVESTMENT_CLASS_META[item.assetClass].labelVi : INVESTMENT_CLASS_META[item.assetClass].labelEn}: ${item.pct}%`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                {summary.byAssetClass.map((item) => {
                  const meta = INVESTMENT_CLASS_META[item.assetClass];
                  return (
                    <div key={item.assetClass} className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: meta.color }} />
                      <span className="text-neutral-700 dark:text-neutral-300 font-medium">
                        {isVi ? meta.labelVi : meta.labelEn}
                      </span>
                      <span className="font-mono tabular-nums text-neutral-500">
                        {formatCurrency(item.marketValue, workspace.currency, numberFormat)} ({item.pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Holdings List */}
          <Card padding="none" className="overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--app-border-subtle)] dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                {isVi ? 'Danh sách mã đang nắm giữ' : 'Holdings'} ({filteredHoldings.length})
              </h3>
              {selectedWalletId !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedWalletId('all')}
                  className="text-xs font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
                >
                  {isVi ? 'Xem tất cả ví' : 'Show all wallets'}
                </button>
              )}
            </div>

            {filteredHoldings.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
                  {isVi ? 'Chưa có mã cổ phiếu, quỹ hoặc vàng nào' : 'No holdings recorded yet'}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {isVi
                    ? 'Thêm mã để theo dõi giá vốn, giá thị trường và lời lỗ tạm tính.'
                    : 'Add holdings to track cost basis, market value, and P&L.'}
                </p>
                <Button variant="outline" size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => openAddHolding()}>
                  {isVi ? 'Thêm mã đầu tiên' : 'Add First Holding'}
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--app-border-subtle)] dark:divide-neutral-800/80">
                {filteredHoldings.map((h) => {
                  const m = computeHoldingMetrics(h);
                  const meta = INVESTMENT_CLASS_META[h.assetClass];
                  const wallet = accountById.get(h.accountId);
                  return (
                    <div
                      key={h.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/35 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                          style={{ backgroundColor: meta.color }}
                        >
                          {h.symbol.slice(0, 4)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-neutral-950 dark:text-white">
                              {h.symbol}
                            </span>
                            <span className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                              {h.name}
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                            {isVi ? meta.labelVi : meta.labelEn} · {wallet?.name || '—'} · SL:{' '}
                            <span className="font-mono tabular-nums">{h.quantity.toLocaleString(numberFormat)}</span> ·{' '}
                            {isVi ? 'Giá vốn' : 'Avg'}:{' '}
                            <span className="font-mono tabular-nums">
                              {formatCurrency(h.avgCost, h.currency, numberFormat)}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                        <div className="text-left sm:text-right">
                          <p className="text-sm font-semibold font-mono tabular-nums text-neutral-950 dark:text-white">
                            {formatCurrency(m.marketValue, h.currency, numberFormat)}
                          </p>
                          <p
                            className={`text-[11px] font-mono tabular-nums font-medium ${
                              m.unrealizedPnL > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : m.unrealizedPnL < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-neutral-500'
                            }`}
                          >
                            {m.unrealizedPnL > 0 ? '+' : ''}
                            {formatCurrency(m.unrealizedPnL, h.currency, numberFormat)} ({m.unrealizedPnLPct > 0 ? '+' : ''}
                            {m.unrealizedPnLPct}%)
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditHolding(h)}
                            aria-label={`${isVi ? 'Cập nhật' : 'Edit'} ${h.symbol}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[var(--app-border)] dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-[var(--app-surface-muted)] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(h)}
                            aria-label={`${isVi ? 'Xóa' : 'Delete'} ${h.symbol}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[var(--app-border)] dark:border-neutral-800 text-neutral-500 hover:text-red-600 hover:border-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      )}

      {/* Add / Edit Holding Modal */}
      <Modal
        open={holdingModalOpen}
        onClose={() => setHoldingModalOpen(false)}
        title={
          editingHolding
            ? isVi
              ? `Cập nhật ${editingHolding.symbol}`
              : `Update ${editingHolding.symbol}`
            : isVi
            ? 'Thêm mã đầu tư mới'
            : 'Add Investment Holding'
        }
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setHoldingModalOpen(false)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button variant="primary" type="submit" form="holding-form">
              {isVi ? 'Lưu mã' : 'Save Holding'}
            </Button>
          </>
        }
      >
        <form id="holding-form" onSubmit={handleSaveHolding} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label={isVi ? 'Ví đầu tư' : 'Investment Wallet'}
              value={hAccountId}
              onChange={(e) => setHAccountId(e.target.value)}
              options={investmentAccounts.map((a) => ({ value: a.id, label: a.name }))}
            />
            <SelectField
              label={isVi ? 'Nhóm tài sản' : 'Asset Class'}
              value={hClass}
              onChange={(e) => setHClass(e.target.value as InvestmentAssetClass)}
              options={(Object.keys(INVESTMENT_CLASS_META) as InvestmentAssetClass[]).map((k) => ({
                value: k,
                label: isVi ? INVESTMENT_CLASS_META[k].labelVi : INVESTMENT_CLASS_META[k].labelEn,
              }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label={isVi ? 'Mã / Ký hiệu *' : 'Symbol *'}
              value={hSymbol}
              onChange={(e) => setHSymbol(e.target.value)}
              placeholder="FPT, VCB, E1VFVN30, SJC..."
              error={hError}
            />
            <InputField
              label={isVi ? 'Tên tài sản' : 'Name'}
              value={hName}
              onChange={(e) => setHName(e.target.value)}
              placeholder={isVi ? 'CTCP FPT, Vàng miếng SJC...' : 'FPT Corporation...'}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <InputField
              label={isVi ? 'Số lượng' : 'Quantity'}
              type="number"
              step="any"
              min="0"
              value={hQty}
              onChange={(e) => setHQty(e.target.value)}
            />
            <MoneyInput
              label={isVi ? 'Giá vốn TB / đv' : 'Avg Cost'}
              value={hAvgCost}
              onValueChange={setHAvgCost}
              suffix={workspace.currency}
            />
            <MoneyInput
              label={isVi ? 'Giá hiện tại / đv' : 'Market Price'}
              value={hPrice}
              onValueChange={setHPrice}
              suffix={workspace.currency}
            />
          </div>
          <InputField
            label={isVi ? 'Ghi chú' : 'Notes'}
            value={hNotes}
            onChange={(e) => setHNotes(e.target.value)}
            placeholder={isVi ? 'Chiến lược nắm giữ, mục tiêu giá...' : 'Notes...'}
          />
        </form>
      </Modal>

      {/* Deposit / Withdraw Cash Modal */}
      <Modal
        open={Boolean(transferModal)}
        onClose={() => setTransferModal(null)}
        title={
          transferModal?.direction === 'deposit'
            ? isVi
              ? `Nạp vốn vào ${transferModal.account.name}`
              : `Deposit to ${transferModal.account.name}`
            : isVi
            ? `Rút vốn từ ${transferModal?.account.name || ''}`
            : `Withdraw from ${transferModal?.account.name || ''}`
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setTransferModal(null)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button variant="primary" type="submit" form="inv-transfer-form">
              {isVi ? 'Xác nhận chuyển' : 'Confirm Transfer'}
            </Button>
          </>
        }
      >
        <form id="inv-transfer-form" onSubmit={handleConfirmTransfer} className="space-y-4">
          <SelectField
            label={
              transferModal?.direction === 'deposit'
                ? isVi
                  ? 'Từ ví ngân hàng / tiền mặt'
                  : 'From Bank Wallet'
                : isVi
                ? 'Về ví ngân hàng / tiền mặt'
                : 'To Bank Wallet'
            }
            value={tBankId}
            onChange={(e) => setTBankId(e.target.value)}
            options={bankAccounts.map((a) => ({
              value: a.id,
              label: `${a.name} (${formatCurrency(a.currentBalance, a.currency, numberFormat)})`,
            }))}
          />
          <MoneyInput
            label={isVi ? 'Số tiền' : 'Amount'}
            value={tAmount}
            onValueChange={setTAmount}
            suffix={transferModal?.account.currency || workspace.currency}
            error={tError}
          />
          <InputField
            label={isVi ? 'Nội dung chuyển' : 'Description'}
            value={tNote}
            onChange={(e) => setTNote(e.target.value)}
          />
        </form>
      </Modal>

      {/* Delete Holding Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteHolding(deleteTarget.id);
          setDeleteTarget(null);
        }}
        title={isVi ? 'Xóa mã đầu tư?' : 'Delete Holding?'}
        description={
          deleteTarget
            ? isVi
              ? `Xóa mã ${deleteTarget.symbol} (${deleteTarget.name}) khỏi danh mục theo dõi?`
              : `Remove ${deleteTarget.symbol} from your holdings?`
            : ''
        }
        confirmLabel={isVi ? 'Xóa' : 'Delete'}
        cancelLabel={isVi ? 'Hủy' : 'Cancel'}
        destructive
      />
    </div>
  );
};
