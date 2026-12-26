import type {
  CurrencyCode,
  FinancialAccount,
  InvestmentAssetClass,
  InvestmentHolding,
  SavingsDepositItem,
} from '../types/finance';
import { addMonthsToIsoDate, convertCurrency } from './accounting';

export const SAVINGS_TERM_PRESETS = [
  { months: 0, labelVi: 'Không kỳ hạn', labelEn: 'Flexible' },
  { months: 1, labelVi: '1 tháng', labelEn: '1 month' },
  { months: 3, labelVi: '3 tháng', labelEn: '3 months' },
  { months: 6, labelVi: '6 tháng', labelEn: '6 months' },
  { months: 9, labelVi: '9 tháng', labelEn: '9 months' },
  { months: 12, labelVi: '12 tháng', labelEn: '12 months' },
  { months: 18, labelVi: '18 tháng', labelEn: '18 months' },
  { months: 24, labelVi: '24 tháng', labelEn: '24 months' },
  { months: 36, labelVi: '36 tháng', labelEn: '36 months' },
] as const;

export const INVESTMENT_CLASS_META: Record<
  InvestmentAssetClass,
  { labelVi: string; labelEn: string; color: string }
> = {
  stock: { labelVi: 'Cổ phiếu', labelEn: 'Stocks', color: '#2563EB' },
  fund: { labelVi: 'Chứng chỉ quỹ / ETF', labelEn: 'Funds / ETF', color: '#10B981' },
  bond: { labelVi: 'Trái phiếu', labelEn: 'Bonds', color: '#0EA5E9' },
  gold: { labelVi: 'Vàng', labelEn: 'Gold', color: '#F59E0B' },
  crypto: { labelVi: 'Tài sản số', labelEn: 'Crypto', color: '#8B5CF6' },
  other: { labelVi: 'Khác', labelEn: 'Other', color: '#64748B' },
};

function parseIsoDay(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((iso || '').trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function diffDaysBetween(fromIso: string, toIso: string): number {
  const start = parseIsoDay(fromIso);
  const end = parseIsoDay(toIso);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

export function computeSavingsMaturityDate(startDate: string, termMonths: number): string | undefined {
  if (!termMonths || termMonths <= 0) return undefined;
  return addMonthsToIsoDate(startDate, termMonths);
}

/**
 * Expected interest earned at full maturity (Vietnamese bank 365-day basis).
 */
export function computeSavingsMaturityInterest(
  principal: number,
  annualInterestRatePct: number,
  termMonths: number,
  startDate?: string
): number {
  if (principal <= 0 || annualInterestRatePct <= 0 || termMonths <= 0) return 0;
  const rate = annualInterestRatePct / 100;
  if (startDate) {
    const maturityDate = computeSavingsMaturityDate(startDate, termMonths);
    if (maturityDate) {
      const days = Math.max(0, diffDaysBetween(startDate, maturityDate));
      return Math.round((principal * rate * days) / 365);
    }
  }
  return Math.round((principal * rate * termMonths) / 12);
}

/**
 * Accrued interest up to `asOfDate`.
 * If deposit has matured, returns full maturity interest; for flexible deposits or
 * ongoing terms, accrues linearly using actual days elapsed / 365.
 */
export function computeSavingsAccruedInterest(
  deposit: Pick<
    SavingsDepositItem,
    'principal' | 'annualInterestRate' | 'termMonths' | 'startDate' | 'maturityDate' | 'status' | 'settledInterest'
  >,
  asOfDate: string
): number {
  if (deposit.status === 'settled') {
    return Math.max(0, Math.round(deposit.settledInterest ?? 0));
  }
  if (deposit.principal <= 0 || deposit.annualInterestRate <= 0) return 0;

  const elapsedDays = Math.max(0, diffDaysBetween(deposit.startDate, asOfDate));
  if (deposit.termMonths > 0) {
    const maturityDate = deposit.maturityDate || computeSavingsMaturityDate(deposit.startDate, deposit.termMonths);
    if (maturityDate) {
      const totalDays = Math.max(1, diffDaysBetween(deposit.startDate, maturityDate));
      const cappedDays = Math.min(elapsedDays, totalDays);
      return Math.round((deposit.principal * (deposit.annualInterestRate / 100) * cappedDays) / 365);
    }
  }
  return Math.round((deposit.principal * (deposit.annualInterestRate / 100) * elapsedDays) / 365);
}

export function computeSavingsEarlyWithdrawInterest(
  deposit: Pick<SavingsDepositItem, 'principal' | 'startDate' | 'earlyWithdrawRate'>,
  asOfDate: string
): number {
  const rate = (deposit.earlyWithdrawRate ?? 0.1) / 100;
  const elapsedDays = Math.max(0, diffDaysBetween(deposit.startDate, asOfDate));
  return Math.round((deposit.principal * rate * elapsedDays) / 365);
}

export function computeDaysToMaturity(
  deposit: Pick<SavingsDepositItem, 'termMonths' | 'startDate' | 'maturityDate'>,
  asOfDate: string
): number | null {
  if (!deposit.termMonths || deposit.termMonths <= 0) return null;
  const maturityDate = deposit.maturityDate || computeSavingsMaturityDate(deposit.startDate, deposit.termMonths);
  if (!maturityDate) return null;
  return diffDaysBetween(asOfDate, maturityDate);
}

export function computeSavingsProgressPct(
  deposit: Pick<SavingsDepositItem, 'termMonths' | 'startDate' | 'maturityDate'>,
  asOfDate: string
): number {
  if (!deposit.termMonths || deposit.termMonths <= 0) return 100;
  const maturityDate = deposit.maturityDate || computeSavingsMaturityDate(deposit.startDate, deposit.termMonths);
  if (!maturityDate) return 0;
  const totalDays = Math.max(1, diffDaysBetween(deposit.startDate, maturityDate));
  const elapsedDays = Math.max(0, diffDaysBetween(deposit.startDate, asOfDate));
  return Math.min(100, Math.round((elapsedDays / totalDays) * 100));
}

export interface SavingsPortfolioSummary {
  activeCount: number;
  settledCount: number;
  totalPrincipal: number;
  totalAccruedInterest: number;
  totalMaturityInterest: number;
  maturingSoonCount: number; // within 30 days
  weightedAvgRate: number;
}

export function computeSavingsPortfolioSummary(
  deposits: SavingsDepositItem[] | undefined,
  workspaceCurrency: CurrencyCode,
  asOfDate: string
): SavingsPortfolioSummary {
  const list = deposits ?? [];
  const toWs = (amt: number, curr: CurrencyCode) =>
    curr === workspaceCurrency ? amt : convertCurrency(amt, curr, workspaceCurrency);

  const active = list.filter((d) => d.status === 'active');
  const settled = list.filter((d) => d.status === 'settled');

  let totalPrincipal = 0;
  let totalAccruedInterest = 0;
  let totalMaturityInterest = 0;
  let weightedRateNumerator = 0;
  let maturingSoonCount = 0;

  for (const d of active) {
    const p = Math.max(0, toWs(d.principal, d.currency));
    totalPrincipal += p;
    totalAccruedInterest += toWs(computeSavingsAccruedInterest(d, asOfDate), d.currency);
    totalMaturityInterest += toWs(
      computeSavingsMaturityInterest(d.principal, d.annualInterestRate, d.termMonths, d.startDate),
      d.currency
    );
    weightedRateNumerator += p * (d.annualInterestRate || 0);
    const daysLeft = computeDaysToMaturity(d, asOfDate);
    if (daysLeft !== null && daysLeft <= 30) {
      maturingSoonCount += 1;
    }
  }

  return {
    activeCount: active.length,
    settledCount: settled.length,
    totalPrincipal,
    totalAccruedInterest,
    totalMaturityInterest,
    maturingSoonCount,
    weightedAvgRate:
      totalPrincipal > 0 ? Math.round((weightedRateNumerator / totalPrincipal) * 100) / 100 : 0,
  };
}

export function computeBankLinkedSavingsTotal(
  deposits: SavingsDepositItem[] | undefined,
  bankAccountId: string,
  targetCurrency: CurrencyCode
): number {
  return (deposits ?? [])
    .filter((d) => d.status === 'active' && d.bankAccountId === bankAccountId)
    .reduce(
      (sum, d) =>
        sum + (d.currency === targetCurrency ? d.principal : convertCurrency(d.principal, d.currency, targetCurrency)),
      0
    );
}

export interface HoldingMetrics {
  costBasis: number;
  marketValue: number;
  unrealizedPnL: number;
  unrealizedPnLPct: number;
}

export function computeHoldingMetrics(
  holding: Pick<InvestmentHolding, 'quantity' | 'avgCost' | 'currentPrice'>
): HoldingMetrics {
  const qty = Math.max(0, Number(holding.quantity) || 0);
  const avg = Math.max(0, Number(holding.avgCost) || 0);
  const price = Math.max(0, Number(holding.currentPrice) || 0);
  const costBasis = Math.round(qty * avg);
  const marketValue = Math.round(qty * price);
  const unrealizedPnL = marketValue - costBasis;
  const unrealizedPnLPct =
    costBasis > 0 ? Math.round((unrealizedPnL / costBasis) * 1000) / 10 : 0;
  return { costBasis, marketValue, unrealizedPnL, unrealizedPnLPct };
}

export interface PortfolioSummary {
  holdingCount: number;
  totalWalletBalance: number;
  totalCostBasis: number;
  totalMarketValue: number;
  unrealizedPnL: number;
  unrealizedPnLPct: number;
  byAssetClass: {
    assetClass: InvestmentAssetClass;
    marketValue: number;
    pct: number;
    count: number;
  }[];
}

export function computePortfolioSummary(
  accounts: FinancialAccount[],
  holdings: InvestmentHolding[] | undefined,
  workspaceCurrency: CurrencyCode
): PortfolioSummary {
  const toWs = (amt: number, curr: CurrencyCode) =>
    curr === workspaceCurrency ? amt : convertCurrency(amt, curr, workspaceCurrency);

  const investmentAccounts = accounts.filter((a) => a.status === 'active' && a.type === 'investment');
  const totalWalletBalance = investmentAccounts.reduce(
    (s, a) => s + Math.max(0, toWs(a.currentBalance, a.currency)),
    0
  );

  const list = holdings ?? [];
  let totalCostBasis = 0;
  let totalMarketValue = 0;
  const classMap = new Map<InvestmentAssetClass, { marketValue: number; count: number }>();

  for (const h of list) {
    const m = computeHoldingMetrics(h);
    const cost = toWs(m.costBasis, h.currency);
    const mkt = toWs(m.marketValue, h.currency);
    totalCostBasis += cost;
    totalMarketValue += mkt;
    const prev = classMap.get(h.assetClass) ?? { marketValue: 0, count: 0 };
    classMap.set(h.assetClass, { marketValue: prev.marketValue + mkt, count: prev.count + 1 });
  }

  const unrealizedPnL = totalMarketValue - totalCostBasis;
  const unrealizedPnLPct =
    totalCostBasis > 0 ? Math.round((unrealizedPnL / totalCostBasis) * 1000) / 10 : 0;

  const byAssetClass = Array.from(classMap.entries())
    .map(([assetClass, info]) => ({
      assetClass,
      marketValue: info.marketValue,
      count: info.count,
      pct: totalMarketValue > 0 ? Math.round((info.marketValue / totalMarketValue) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);

  return {
    holdingCount: list.length,
    totalWalletBalance,
    totalCostBasis,
    totalMarketValue,
    unrealizedPnL,
    unrealizedPnLPct,
    byAssetClass,
  };
}
