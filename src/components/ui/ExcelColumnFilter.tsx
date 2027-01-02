import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownAZ, ArrowUpAZ, Filter, Search, X } from 'lucide-react';
import type { DistinctColumnOption, ExcelColumnKey, ExcelSortDir } from '../../utils/excelLedger';

interface ExcelColumnFilterProps {
  column: ExcelColumnKey;
  label: string;
  align?: 'left' | 'right';
  options: DistinctColumnOption[];
  selectedValues: string[] | undefined;
  sortDir: ExcelSortDir | null;
  isVi: boolean;
  onApplyFilter: (col: ExcelColumnKey, values: string[] | undefined) => void;
  onSort: (col: ExcelColumnKey, dir: ExcelSortDir) => void;
  formatOption?: (value: string) => string;
}

export const ExcelColumnFilter: React.FC<ExcelColumnFilterProps> = ({
  column,
  label,
  align = 'left',
  options,
  selectedValues,
  sortDir,
  isVi,
  onApplyFilter,
  onSort,
  formatOption,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [draftSet, setDraftSet] = useState<Set<string>>(new Set());
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 248,
  });

  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const isFiltered = Array.isArray(selectedValues);

  const openPopover = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    const popWidth = 252;
    if (rect) {
      const preferredLeft = align === 'right' ? rect.right - popWidth : rect.left;
      const clampedLeft = Math.max(8, Math.min(preferredLeft, window.innerWidth - popWidth - 8));
      const estimatedHeight = 330;
      const showAbove = rect.bottom + estimatedHeight > window.innerHeight && rect.top > estimatedHeight;
      setCoords({
        top: showAbove ? Math.max(8, rect.top - estimatedHeight - 4) : rect.bottom + 4,
        left: clampedLeft,
        width: popWidth,
      });
    }
    setQuery('');
    if (Array.isArray(selectedValues)) {
      setDraftSet(new Set(selectedValues));
    } else {
      setDraftSet(new Set(options.map((o) => o.value)));
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleScroll = () => setOpen(false);
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  const visibleOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => {
      const display = (formatOption ? formatOption(o.value) : o.value).toLowerCase();
      return o.value.toLowerCase().includes(q) || display.includes(q);
    });
  }, [options, query, formatOption]);

  const allVisibleChecked =
    visibleOptions.length > 0 && visibleOptions.every((o) => draftSet.has(o.value));

  const toggleAllVisible = () => {
    setDraftSet((prev) => {
      const next = new Set(prev);
      if (allVisibleChecked) {
        for (const o of visibleOptions) next.delete(o.value);
      } else {
        for (const o of visibleOptions) next.add(o.value);
      }
      return next;
    });
  };

  const toggleOne = (val: string) => {
    setDraftSet((prev) => {
      const next = new Set(prev);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });
  };

  const handleApply = () => {
    if (draftSet.size === options.length && options.every((o) => draftSet.has(o.value))) {
      onApplyFilter(column, undefined);
    } else {
      onApplyFilter(column, Array.from(draftSet));
    }
    setOpen(false);
  };

  const handleClear = () => {
    onApplyFilter(column, undefined);
    setOpen(false);
  };

  return (
    <div
      className={`inline-flex items-center gap-1 max-w-full ${
        align === 'right' ? 'justify-end' : 'justify-start'
      }`}
    >
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (open) setOpen(false);
          else openPopover();
        }}
        aria-label={isVi ? `Lọc và sắp xếp cột ${label}` : `Filter and sort ${label}`}
        aria-expanded={open}
        className={`inline-flex items-center gap-1 px-1.5 py-1 -mx-1.5 rounded-md transition-colors cursor-pointer uppercase tracking-wider text-[11px] font-bold whitespace-nowrap ${
          isFiltered || sortDir
            ? 'text-[#047857] dark:text-emerald-400 bg-[var(--app-accent-soft)]/70'
            : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-[var(--app-surface-muted)]'
        }`}
      >
        <span>{label}</span>
        {sortDir === 'asc' ? (
          <ArrowUpAZ className="w-3 h-3 shrink-0" />
        ) : sortDir === 'desc' ? (
          <ArrowDownAZ className="w-3 h-3 shrink-0" />
        ) : (
          <Filter className={`w-3 h-3 shrink-0 ${isFiltered ? 'fill-current' : 'opacity-65'}`} />
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={popRef}
            onClick={(e) => e.stopPropagation()}
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="fixed z-[110] rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#111815] shadow-[0_14px_38px_-10px_rgba(15,23,42,0.22)] p-2.5 space-y-2 text-xs text-neutral-800 dark:text-neutral-100"
          >
            {/* Sort actions */}
            <div className="flex items-center gap-1 pb-2 border-b border-[var(--app-border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  onSort(column, 'asc');
                  setOpen(false);
                }}
                className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg font-medium cursor-pointer transition-colors ${
                  sortDir === 'asc'
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-soft-fg)] font-semibold'
                    : 'hover:bg-[var(--app-surface-muted)] text-neutral-700 dark:text-neutral-300'
                }`}
              >
                <ArrowUpAZ className="w-3.5 h-3.5" />
                <span>{column === 'amount' ? (isVi ? 'Nhỏ → Lớn' : 'Low → High') : isVi ? 'A → Z' : 'Asc'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSort(column, 'desc');
                  setOpen(false);
                }}
                className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg font-medium cursor-pointer transition-colors ${
                  sortDir === 'desc'
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-soft-fg)] font-semibold'
                    : 'hover:bg-[var(--app-surface-muted)] text-neutral-700 dark:text-neutral-300'
                }`}
              >
                <ArrowDownAZ className="w-3.5 h-3.5" />
                <span>{column === 'amount' ? (isVi ? 'Lớn → Nhỏ' : 'High → Low') : isVi ? 'Z → A' : 'Desc'}</span>
              </button>
            </div>

            {/* Search distinct values */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isVi ? 'Tìm giá trị...' : 'Search values...'}
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] dark:bg-[#0B110E] text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/40"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Checklist */}
            <div className="max-h-44 overflow-y-auto ios-scroll space-y-0.5 pr-0.5">
              {visibleOptions.length > 0 && (
                <label className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[var(--app-surface-muted)]/60 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={allVisibleChecked}
                    onChange={toggleAllVisible}
                    className="rounded border-neutral-300 dark:border-neutral-600 accent-[var(--app-accent)]"
                  />
                  <span className="flex-1 truncate">
                    {isVi ? '(Chọn tất cả)' : '(Select All)'}
                  </span>
                </label>
              )}
              {visibleOptions.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-neutral-400">
                  {isVi ? 'Không có giá trị phù hợp' : 'No matching values'}
                </p>
              ) : (
                visibleOptions.map((opt) => {
                  const display = formatOption ? formatOption(opt.value) : opt.value;
                  return (
                    <label
                      key={opt.value}
                      className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-[var(--app-surface-muted)]/60 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={draftSet.has(opt.value)}
                        onChange={() => toggleOne(opt.value)}
                        className="rounded border-neutral-300 dark:border-neutral-600 accent-[var(--app-accent)] shrink-0"
                      />
                      <span className="flex-1 truncate text-neutral-800 dark:text-neutral-200">
                        {display}
                      </span>
                      <span className="text-[10.5px] font-mono text-neutral-400 shrink-0">
                        {opt.count}
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            {/* Footer actions */}
            <div className="pt-2 border-t border-[var(--app-border-subtle)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleClear}
                className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                {isVi ? 'Xóa lọc cột' : 'Clear'}
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="h-7 px-3 rounded-lg bg-[var(--app-accent)] text-[#042B1E] dark:text-[#042117] font-bold text-[11px] hover:bg-[var(--app-accent-hover)] cursor-pointer"
              >
                {isVi ? 'Áp dụng' : 'Apply'}
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
