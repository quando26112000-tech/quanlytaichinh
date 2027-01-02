import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CurrencyCode, Language } from '../../types/finance';
import { formatCurrency } from '../../utils/accounting';

export interface CashFlowMonthPoint {
  month: string;
  monthKey?: string;
  income: number;
  expense: number;
  net: number;
  netWorth?: number;
}

export const CashFlowChart: React.FC<{
  data: CashFlowMonthPoint[];
  currency: CurrencyCode;
  language: Language;
  hideAmounts?: boolean;
  showNetLine?: boolean;
  showNetWorthLine?: boolean;
  scrollable?: boolean;
  onSelectMonth?: (monthKey: string) => void;
}> = ({
  data,
  currency,
  language,
  hideAmounts = false,
  showNetLine = true,
  showNetWorthLine = false,
  scrollable = false,
  onSelectMonth,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{ active: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const canScroll = scrollable && data.length > 6;

  useEffect(() => {
    if (canScroll && scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [canScroll, data.length]);

  const rawMax = Math.max(...data.flatMap((d) => [d.income, d.expense]), 0);
  const hasAnyCashFlowData = rawMax > 0;
  const maxVal = hasAnyCashFlowData ? rawMax : 1;
  const nwValues = data
    .map((d) => d.netWorth)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const hasNetWorthSeries = showNetWorthLine && nwValues.length > 0;
  const rawNwMin = hasNetWorthSeries ? Math.min(...nwValues) : 0;
  const rawNwMax = hasNetWorthSeries ? Math.max(...nwValues) : 1;
  const nwSpan = rawNwMax - rawNwMin;
  const nwMin = hasNetWorthSeries
    ? nwSpan > 0
      ? Math.max(0, rawNwMin - nwSpan * 0.25)
      : Math.max(0, rawNwMin * 0.9)
    : 0;
  const nwMax = hasNetWorthSeries
    ? nwSpan > 0
      ? rawNwMax + nwSpan * 0.2
      : Math.max(1, rawNwMax * 1.1)
    : 1;
  const nwRange = Math.max(1, nwMax - nwMin);

  const colSpacing = canScroll ? 82 : data.length > 8 ? 54 : 88;
  const padL = canScroll ? 12 : 98;
  const padR = hasNetWorthSeries ? 96 : 16;
  const padT = 16;
  const padB = 30;
  const width = canScroll ? Math.max(520, padL + padR + data.length * colSpacing) : data.length > 8 ? 780 : 680;
  const height = 205;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const groupW = chartW / Math.max(1, data.length);
  const barW = canScroll ? 18 : data.length > 8 ? Math.min(13, groupW * 0.3) : Math.min(20, groupW * 0.28);

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const getNwY = (val: number) => {
    const clamped = Math.min(nwMax, Math.max(nwMin, val));
    return padT + chartH - ((clamped - nwMin) / nwRange) * chartH;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canScroll || !scrollRef.current) return;
    if (e.pointerType === 'touch') return; // let native touch scrolling glide on iOS/Android
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      scrollLeft: scrollRef.current.scrollLeft,
      moved: false,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !scrollRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 4) dragStateRef.current.moved = true;
    scrollRef.current.scrollLeft = dragStateRef.current.scrollLeft - dx;
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
    setIsDragging(false);
  };

  const nudgeScroll = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const renderSvgChart = (isScrollMode: boolean) => (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={isScrollMode ? { width: `${width}px`, minWidth: `${width}px`, height: `${height}px` } : undefined}
      className={isScrollMode ? 'block select-none' : 'w-full h-auto overflow-visible'}
      role="img"
      aria-label={
        hasNetWorthSeries
          ? language === 'vi'
            ? 'Biểu đồ cột thu chi và đường tài sản ròng theo tháng'
            : 'Monthly income, expense, and net worth chart'
          : language === 'vi'
          ? 'Biểu đồ cột thu chi theo tháng'
          : 'Monthly income vs expense column chart'
      }
    >
      {yTicks.map((t) => {
        const y = padT + chartH * (1 - t);
        const rightVal = nwMin + nwRange * t;
        return (
          <g key={t}>
            <line
              x1={padL}
              x2={width - padR}
              y1={y}
              y2={y}
              stroke="currentColor"
              className="text-neutral-200 dark:text-neutral-800"
              strokeDasharray={t === 0 ? undefined : '3 3'}
            />
            {!isScrollMode && (hasAnyCashFlowData || t === 0) && (
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-neutral-400 dark:fill-neutral-500 text-[10px] font-mono tabular-nums"
              >
                {hideAmounts
                  ? '••••••'
                  : formatCurrency(hasAnyCashFlowData ? Math.round(maxVal * t) : 0, currency, language === 'vi' ? 'vi-VN' : 'en-US')}
              </text>
            )}
            {hasNetWorthSeries && (t === 0 || t === 0.5 || t === 1) && (
              <text
                x={width - padR + 8}
                y={y + 4}
                textAnchor="start"
                className="fill-[#648DA3] dark:fill-[#8FB4C7] text-[10px] font-mono tabular-nums"
              >
                {hideAmounts ? '••••••' : formatCurrency(Math.round(rightVal), currency, language === 'vi' ? 'vi-VN' : 'en-US')}
              </text>
            )}
          </g>
        );
      })}

      {data.map((pt, idx) => {
        const cx = padL + groupW * idx + groupW / 2;
        const incH = pt.income > 0 ? Math.max(3, (pt.income / maxVal) * chartH) : 0;
        const expH = pt.expense > 0 ? Math.max(3, (pt.expense / maxVal) * chartH) : 0;
        const hasData = pt.income > 0 || pt.expense > 0;
        const isHover = hoverIdx === idx;
        const clickable = Boolean(onSelectMonth && pt.monthKey && hasData);

        return (
          <g
            key={pt.monthKey || pt.month}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            onClick={() => {
              if (dragStateRef.current.moved) return;
              if (clickable && pt.monthKey) {
                onSelectMonth?.(pt.monthKey);
              }
            }}
            className={clickable ? 'cursor-pointer' : isScrollMode ? 'cursor-grab' : 'cursor-default'}
          >
            {isHover && (
              <rect
                x={padL + groupW * idx + 4}
                y={padT}
                width={Math.max(4, groupW - 8)}
                height={chartH}
                rx={6}
                className="fill-neutral-100/90 dark:fill-neutral-900/90"
              />
            )}
            {incH > 0 ? (
              <rect
                x={cx - barW - 2}
                y={padT + chartH - incH}
                width={barW}
                height={incH}
                rx={4}
                fill="var(--app-chart-income, #10B981)"
              />
            ) : (
              <rect
                x={cx - barW - 2}
                y={padT + chartH - 2}
                width={barW}
                height={2}
                rx={1}
                className="fill-neutral-200/80 dark:fill-neutral-800/80"
              />
            )}
            {expH > 0 ? (
              <rect
                x={cx + 2}
                y={padT + chartH - expH}
                width={barW}
                height={expH}
                rx={4}
                fill="var(--app-chart-expense, #E86A58)"
              />
            ) : (
              <rect
                x={cx + 2}
                y={padT + chartH - 2}
                width={barW}
                height={2}
                rx={1}
                className="fill-neutral-200/80 dark:fill-neutral-800/80"
              />
            )}
            <text
              x={cx}
              y={height - 9}
              textAnchor="middle"
              className={`text-[12px] ${
                hasData
                  ? 'fill-neutral-700 dark:fill-neutral-300 font-medium'
                  : 'fill-neutral-400 dark:fill-neutral-600'
              }`}
            >
              {pt.month}
            </text>
          </g>
        );
      })}

      {showNetLine && (
        <>
          <polyline
            fill="none"
            stroke="#2563EB"
            strokeWidth={2.2}
            points={data
              .map((pt, idx) => {
                const cx = padL + groupW * idx + groupW / 2;
                const y = padT + chartH - (Math.max(0, pt.net) / maxVal) * chartH;
                return `${cx},${y}`;
              })
              .join(' ')}
          />
          {data.map((pt, idx) => {
            const cx = padL + groupW * idx + groupW / 2;
            const y = padT + chartH - (Math.max(0, pt.net) / maxVal) * chartH;
            return (
              <circle
                key={`dot-${pt.monthKey || pt.month}`}
                cx={cx}
                cy={y}
                r={hoverIdx === idx ? 4.5 : 3.2}
                fill="#2563EB"
                className="stroke-white dark:stroke-black"
                strokeWidth={1.5}
              />
            );
          })}
        </>
      )}

      {hasNetWorthSeries && (
        <>
          <polyline
            fill="none"
            stroke="#7C3AED"
            strokeWidth={2}
            strokeDasharray="4 2"
            points={data
              .map((pt, idx) => {
                const cx = padL + groupW * idx + groupW / 2;
                const y = getNwY(pt.netWorth ?? nwMin);
                return `${cx},${y}`;
              })
              .join(' ')}
          />
          {data.map((pt, idx) => {
            const cx = padL + groupW * idx + groupW / 2;
            const y = getNwY(pt.netWorth ?? nwMin);
            return (
              <circle
                key={`nw-dot-${pt.monthKey || pt.month}`}
                cx={cx}
                cy={y}
                r={hoverIdx === idx ? 4.5 : 3.2}
                fill="#7C3AED"
                className="stroke-white dark:stroke-black"
                strokeWidth={1.5}
              />
            );
          })}
        </>
      )}
    </svg>
  );

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex flex-wrap items-center gap-3.5 text-xs text-neutral-600 dark:text-neutral-400">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs inline-block"
              style={{ backgroundColor: 'var(--app-chart-income, #10B981)' }}
            />
            {language === 'vi' ? 'Thu nhập' : 'Income'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs inline-block"
              style={{ backgroundColor: 'var(--app-chart-expense, #E86A58)' }}
            />
            {language === 'vi' ? 'Chi tiêu' : 'Expenses'}
          </span>
          {showNetLine && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#2563EB] inline-block" />
              {language === 'vi' ? 'Tích lũy ròng' : 'Net Savings'}
            </span>
          )}
          {hasNetWorthSeries && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#7C3AED] inline-block" />
              {language === 'vi' ? 'Tài sản ròng' : 'Net Worth'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hoverIdx !== null && data[hoverIdx] && (
            <div className="text-xs font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
              {data[hoverIdx].month}:{' '}
              {hideAmounts
                ? '•••• / ••••'
                : `+${formatCurrency(data[hoverIdx].income, currency, language === 'vi' ? 'vi-VN' : 'en-US')} / -${formatCurrency(data[hoverIdx].expense, currency, language === 'vi' ? 'vi-VN' : 'en-US')}`}
            </div>
          )}
          {canScroll && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => nudgeScroll(-220)}
                aria-label={language === 'vi' ? 'Xem tháng trước' : 'Previous months'}
                className="w-7 h-7 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => nudgeScroll(220)}
                aria-label={language === 'vi' ? 'Xem tháng sau' : 'Next months'}
                className="w-7 h-7 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {canScroll ? (
        <div className="flex items-stretch">
          {/* Sticky Y-axis */}
          <div className="w-[7.25rem] shrink-0 flex flex-col justify-between pt-[12px] pb-[28px] pr-2 text-right text-[10px] font-mono tabular-nums text-neutral-400 dark:text-neutral-500 select-none whitespace-nowrap">
            {[1, 0.75, 0.5, 0.25, 0].map((t) => (
              <span key={t} className="leading-none whitespace-nowrap">
                {!hasAnyCashFlowData && t !== 0
                  ? ''
                  : hideAmounts
                  ? '••••••'
                  : formatCurrency(hasAnyCashFlowData ? Math.round(maxVal * t) : 0, currency, language === 'vi' ? 'vi-VN' : 'en-US')}
              </span>
            ))}
          </div>
          {/* Horizontally draggable chart viewport */}
          <div
            ref={scrollRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className={`flex-1 overflow-x-auto ios-scroll no-scrollbar select-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {renderSvgChart(true)}
          </div>
        </div>
      ) : (
        renderSvgChart(false)
      )}

      {canScroll && (
        <p className="text-[11px] text-neutral-400 dark:text-neutral-500 text-right mt-1">
          {language === 'vi' ? '← Kéo ngang để xem các tháng khác →' : '← Drag horizontally for other months →'}
        </p>
      )}
    </div>
  );
};

export interface AllocationSlice {
  label: string;
  value: number;
  color: string;
}

export const AllocationDonutChart: React.FC<{
  slices: AllocationSlice[];
  currency: CurrencyCode;
  language: Language;
  numberFormat?: 'vi-VN' | 'en-US';
  centerLabel: string;
}> = ({ slices, currency, language, numberFormat = 'vi-VN', centerLabel }) => {
  const total = slices.reduce((s, item) => s + Math.max(0, item.value), 0) || 1;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 148 148" className="w-full h-full -rotate-90">
          <circle
            cx="74"
            cy="74"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="16"
            className="text-neutral-100 dark:text-neutral-900"
          />
          {slices.map((slice) => {
            const pct = Math.max(0, slice.value) / total;
            const dash = pct * circumference;
            const offset = -accumulated * circumference;
            accumulated += pct;
            return (
              <circle
                key={slice.label}
                cx="74"
                cy="74"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth="16"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">{centerLabel}</span>
          <span className="text-[11px] font-semibold tabular-nums text-neutral-950 dark:text-neutral-100 mt-0.5 leading-tight break-words">
            {formatCurrency(total, currency, numberFormat)}
          </span>
        </div>
      </div>

      <div className="w-full space-y-2.5">
        {slices.map((slice) => {
          const pct = Math.round((slice.value / total) * 100);
          return (
            <div key={slice.label} className="flex items-center justify-between gap-2 text-xs min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="text-neutral-700 dark:text-neutral-300 truncate">{slice.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                <span className="text-neutral-500 dark:text-neutral-400">{pct}%</span>
                <span className="font-semibold text-neutral-950 dark:text-neutral-100">
                  {formatCurrency(slice.value, currency, numberFormat)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export interface AssetColumnItem {
  key: string;
  label: string;
  amount: number;
  pct: number;
  color: string;
}

export const AssetBreakdownBarChart: React.FC<{
  items: AssetColumnItem[];
  currency: CurrencyCode;
  numberFormat?: 'vi-VN' | 'en-US';
  hideAmounts?: boolean;
  activeKey?: string | null;
  onHover?: (key: string | null) => void;
  onSelect?: (key: string) => void;
}> = ({
  items,
  currency,
  numberFormat = 'vi-VN',
  hideAmounts = false,
  activeKey = null,
  onHover,
  onSelect,
}) => {
  const maxVal = Math.max(1, ...items.map((i) => i.amount));
  const fmt = (n: number) => (hideAmounts ? '••••••' : formatCurrency(n, currency, numberFormat));

  return (
    <div className="w-full overflow-x-auto pb-1">
      <div className="min-w-[420px] grid gap-2 sm:gap-3 items-end pt-5" style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const isActive = activeKey === item.key;
          const heightPct = item.amount > 0 ? Math.max(8, Math.round((item.amount / maxVal) * 100)) : 2;
          return (
            <button
              key={item.key}
              type="button"
              onMouseEnter={() => onHover?.(item.key)}
              onMouseLeave={() => onHover?.(null)}
              onFocus={() => onHover?.(item.key)}
              onBlur={() => onHover?.(null)}
              onClick={() => onSelect?.(item.key)}
              aria-label={`${item.label}: ${fmt(item.amount)} (${item.pct}%)`}
              className="group flex flex-col items-center gap-1.5 cursor-pointer focus:outline-none min-w-0"
            >
              <span
                className={`text-[10px] sm:text-[11px] font-mono font-semibold tabular-nums whitespace-nowrap transition-colors ${
                  isActive ? 'text-neutral-950 dark:text-white' : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {item.pct}%
              </span>
              <div className="w-full h-32 sm:h-36 flex items-end justify-center border-b border-neutral-200 dark:border-neutral-800 pb-0.5">
                <div
                  className={`w-full max-w-[44px] rounded-t-[6px] transition-all duration-300 ${
                    activeKey && !isActive ? 'opacity-45' : 'opacity-100'
                  }`}
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: item.amount > 0 ? item.color : 'rgba(148,163,184,0.25)',
                  }}
                />
              </div>
              <span className="text-[10px] sm:text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight line-clamp-2 min-h-[28px] w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const StackedAssetBreakdownChart: React.FC<{
  series: {
    periodKey: string;
    label: string;
    totalAssets: number;
    segments: Record<string, number>;
  }[];
  meta: {
    key: string;
    label: string;
    color: string;
    description?: string;
  }[];
  currency: CurrencyCode;
  numberFormat?: 'vi-VN' | 'en-US';
  hideAmounts?: boolean;
  language: Language;
  activeKey?: string | null;
  onHoverKey?: (key: string | null) => void;
  onSelectKey?: (key: string) => void;
}> = ({
  series,
  meta,
  currency,
  numberFormat = 'vi-VN',
  hideAmounts = false,
  language,
  activeKey = null,
  onHoverKey,
  onSelectKey,
}) => {
  const isVi = language === 'vi';
  const [hoveredPeriodIdx, setHoveredPeriodIdx] = useState<number | null>(null);
  const [selectedPeriodIdx, setSelectedPeriodIdx] = useState<number | null>(null);

  const defaultIdx = Math.max(0, series.length - 1);
  const focusedIdx =
    hoveredPeriodIdx !== null
      ? hoveredPeriodIdx
      : selectedPeriodIdx !== null && selectedPeriodIdx < series.length
      ? selectedPeriodIdx
      : defaultIdx;
  const focusedPoint = series[focusedIdx] ?? null;

  const maxTotal = Math.max(1, ...series.map((p) => p.totalAssets));
  const fmt = (n: number) => (hideAmounts ? '••••••' : formatCurrency(n, currency, numberFormat));

  // Reverse stack visual order so foundational assets (cash, bank) anchor bottom and lending/other stack on top
  const stackOrder = meta;

  const hasAnyAsset = series.some((p) => p.totalAssets > 0);
  const minChartWidth = series.length > 6 ? 500 : 280;

  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:gap-6 items-stretch">
      {/* Left: Vertical Stacked Columns (T1..T12 or Year..Year) */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
        {/* Focused period summary bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-neutral-600 dark:text-neutral-300">
            <span className="font-semibold text-neutral-950 dark:text-white">
              {focusedPoint
                ? focusedPoint.periodKey.includes('-')
                  ? isVi
                    ? `Tháng ${Number(focusedPoint.periodKey.split('-')[1])}/${focusedPoint.periodKey.split('-')[0]}`
                    : focusedPoint.periodKey
                  : isVi
                  ? `Năm ${focusedPoint.label}`
                  : focusedPoint.label
                : ''}
            </span>
            {focusedPoint && (
              <span className="font-mono font-semibold tabular-nums text-neutral-950 dark:text-white">
                {fmt(focusedPoint.totalAssets)}
              </span>
            )}
          </div>
          <span className="text-[11px] text-neutral-400">
            {isVi ? 'Chạm / di chuột vào cột để xem từng kỳ' : 'Hover or click a column to inspect'}
          </span>
        </div>

        <div className="w-full overflow-x-auto ios-scroll pb-1">
          <div
            className="flex items-end gap-1.5 sm:gap-2.5 pt-2"
            style={{ minWidth: `${minChartWidth}px` }}
          >
            {/* Y-axis scale ticks */}
            <div className="w-[82px] sm:w-[96px] shrink-0 h-[210px] sm:h-[232px] flex flex-col justify-between pr-2 text-right font-mono tabular-nums text-[10px] text-neutral-400 dark:text-neutral-500 select-none pb-6">
              {[1, 0.75, 0.5, 0.25, 0].map((tick) => (
                <span key={tick} className="leading-none whitespace-nowrap">
                  {!hasAnyAsset && tick > 0 ? '' : fmt(Math.round(maxTotal * tick))}
                </span>
              ))}
            </div>

            {/* Columns */}
            <div className="relative flex-1 h-[210px] sm:h-[232px] flex items-end gap-1.5 sm:gap-2.5 pb-6">
              {/* Subtle horizontal gridlines */}
              <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className={`w-full ${
                      i === 4
                        ? 'border-b border-neutral-300 dark:border-neutral-700'
                        : 'border-b border-dashed border-neutral-200/70 dark:border-neutral-800/80'
                    }`}
                  />
                ))}
              </div>

              {series.map((pt, idx) => {
                const isFocused = idx === focusedIdx;
                const colHeightPct =
                  pt.totalAssets > 0 ? Math.max(4, (pt.totalAssets / maxTotal) * 100) : 0;

                const visibleSegments = stackOrder.filter((m) => (pt.segments[m.key] ?? 0) > 0);
                const topVisibleKey = visibleSegments[visibleSegments.length - 1]?.key;

                return (
                  <button
                    key={pt.periodKey}
                    type="button"
                    data-period-key={pt.periodKey}
                    onMouseEnter={() => setHoveredPeriodIdx(idx)}
                    onMouseLeave={() => setHoveredPeriodIdx(null)}
                    onFocus={() => setHoveredPeriodIdx(idx)}
                    onBlur={() => setHoveredPeriodIdx(null)}
                    onClick={() => setSelectedPeriodIdx((prev) => (prev === idx ? null : idx))}
                    aria-label={`${pt.label}: ${fmt(pt.totalAssets)}`}
                    className={`group relative z-10 flex-1 min-w-[24px] h-full flex flex-col justify-end items-center rounded-[6px] transition-colors cursor-pointer focus:outline-none ${
                      isFocused ? 'bg-neutral-100/75 dark:bg-white/[0.05]' : 'hover:bg-neutral-50/70 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div
                      className="w-full max-w-[44px] flex flex-col-reverse overflow-hidden rounded-t-[4px] transition-all duration-300"
                      style={{ height: `${colHeightPct}%` }}
                    >
                      {visibleSegments.map((m) => {
                        const val = pt.segments[m.key] ?? 0;
                        const segSharePct = pt.totalAssets > 0 ? (val / pt.totalAssets) * 100 : 0;
                        const dimmed = Boolean(activeKey && activeKey !== m.key);
                        const isTop = m.key === topVisibleKey;
                        return (
                          <div
                            key={m.key}
                            title={`${pt.label} · ${m.label}: ${fmt(val)}`}
                            className={`w-full transition-opacity duration-200 ${isTop ? 'rounded-t-[4px]' : ''} ${
                              dimmed ? 'opacity-25' : 'opacity-100'
                            }`}
                            style={{
                              height: `${segSharePct}%`,
                              minHeight: '2px',
                              backgroundColor: m.color,
                            }}
                          />
                        );
                      })}
                    </div>

                    <span
                      className={`absolute -bottom-5 text-[10px] sm:text-[11px] font-mono tabular-nums whitespace-nowrap ${
                        isFocused
                          ? 'font-bold text-neutral-950 dark:text-white'
                          : 'font-medium text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {pt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Asset Legend (chú thích của từng tài sản) */}
      <div className="lg:w-[308px] shrink-0 rounded-[10px] bg-[var(--app-surface-muted)]/45 dark:bg-neutral-900/55 border border-neutral-200/70 dark:border-neutral-800/80 p-3 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 pb-1.5 mb-0.5 border-b border-neutral-200/70 dark:border-neutral-800">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Chú thích tài sản' : 'Asset Legend'}
          </span>
          {focusedPoint && (
            <span className="text-[11px] font-mono font-semibold text-neutral-700 dark:text-neutral-200">
              {focusedPoint.label}
            </span>
          )}
        </div>

        <div className="space-y-0.5">
          {[...meta].reverse().map((m) => {
            const val = focusedPoint ? focusedPoint.segments[m.key] ?? 0 : 0;
            const total = focusedPoint?.totalAssets ?? 0;
            const pct = total > 0 ? Math.round((val / total) * 1000) / 10 : 0;
            const isActive = activeKey === m.key;
            const dimmed = Boolean(activeKey && !isActive);

            return (
              <button
                key={m.key}
                type="button"
                onMouseEnter={() => onHoverKey?.(m.key)}
                onMouseLeave={() => onHoverKey?.(null)}
                onFocus={() => onHoverKey?.(m.key)}
                onBlur={() => onHoverKey?.(null)}
                onClick={() => onSelectKey?.(m.key)}
                className={`w-full px-2 py-1.5 rounded-[6px] flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white dark:bg-white/[0.08] shadow-xs'
                    : 'hover:bg-white/70 dark:hover:bg-white/[0.04]'
                } ${dimmed ? 'opacity-50' : 'opacity-100'}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                    style={{ backgroundColor: m.color }}
                  />
                  <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200 truncate">
                    {m.label}
                  </span>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0 leading-tight">
                  <div className="text-[11px] font-semibold text-neutral-950 dark:text-white whitespace-nowrap">
                    {fmt(val)}
                  </div>
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                    {pct}%
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {focusedPoint && (
          <div className="pt-1.5 mt-auto border-t border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between text-xs">
            <span className="font-semibold text-neutral-700 dark:text-neutral-300">
              {isVi ? 'Tổng tài sản' : 'Total Assets'}
            </span>
            <span className="font-mono font-bold tabular-nums text-neutral-950 dark:text-white">
              {fmt(focusedPoint.totalAssets)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const NetWorthSparkline: React.FC<{
  points: { label: string; value: number }[];
  currency: CurrencyCode;
  language: Language;
  hideAmounts?: boolean;
}> = ({ points, currency, language, hideAmounts = false }) => {
  const min = Math.min(...points.map((p) => p.value));
  const max = Math.max(...points.map((p) => p.value));
  const range = max - min || 1;
  const w = 340;
  const h = 90;
  const pad = 8;

  const coords = points.map((pt, idx) => {
    const x = pad + (idx / Math.max(1, points.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (pt.value - min) / range) * (h - pad * 2);
    return { x, y, ...pt };
  });

  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const areaPoints = `${pad},${h - pad} ${linePoints} ${w - pad},${h - pad}`;

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-24 overflow-visible">
        <defs>
          <linearGradient id="netWorthGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={areaPoints} fill="url(#netWorthGrad)" />
        <polyline fill="none" stroke="#10B981" strokeWidth="2.2" points={linePoints} />
        {coords.map((c) => (
          <circle key={c.label} cx={c.x} cy={c.y} r="3" fill="#10B981" />
        ))}
      </svg>
      <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums mt-1">
        <span>
          {points[0]?.label}:{' '}
          {hideAmounts ? '••••••' : formatCurrency(points[0]?.value ?? 0, currency, language === 'vi' ? 'vi-VN' : 'en-US')}
        </span>
        <span>
          {points[points.length - 1]?.label}:{' '}
          {hideAmounts ? '••••••' : formatCurrency(points[points.length - 1]?.value ?? 0, currency, language === 'vi' ? 'vi-VN' : 'en-US')}
        </span>
      </div>
    </div>
  );
};
