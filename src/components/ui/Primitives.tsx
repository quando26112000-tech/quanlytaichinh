import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Info,
  Loader2,
  Lock,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatNumericInput } from '../../utils/numberInput';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  className = '',
  disabled,
  type = 'button',
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-[10px] transition-[transform,background-color,color,opacity,border-color] duration-150 ease-out active:scale-[0.97] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#070B09] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer';

  const variants: Record<ButtonVariant, string> = {
    primary:
      'bg-[var(--app-accent)] text-[var(--app-accent-fg)] hover:bg-[var(--app-accent-hover)] shadow-[0_1px_2px_rgba(5,184,122,0.18)]',
    secondary:
      'bg-[var(--app-surface-muted)] text-neutral-900 hover:brightness-95 dark:bg-[#18231E] dark:text-neutral-100 dark:hover:bg-[#1F2E27] border border-[var(--app-border-subtle)] dark:border-transparent',
    outline:
      'border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#111815] text-neutral-800 dark:text-neutral-100 hover:bg-[var(--app-surface-muted)] dark:hover:bg-[#18231E]',
    ghost:
      'text-neutral-600 dark:text-neutral-400 hover:bg-[var(--app-surface-muted)] dark:hover:bg-[#18231E] hover:text-neutral-950 dark:hover:text-white',
    danger:
      'bg-[#DC2626] text-white hover:bg-[#B91C1C] active:bg-[#991B1B]',
    success:
      'bg-[#05B87A] text-white hover:bg-[#049E69] active:bg-[#047857]',
  };

  const sizes: Record<ButtonSize, string> = {
    sm: 'h-9 px-3.5 text-xs',
    md: 'h-10 px-4 text-sm',
    lg: 'h-11 px-5 text-sm',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
};

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Card: React.FC<CardProps> = ({ children, className = '', padding = 'md' }) => {
  const paddings = {
    none: '',
    sm: 'p-3.5',
    md: 'p-4',
    lg: 'p-5',
  };
  return (
    <div
      className={`bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[14px] shadow-[var(--app-card-shadow)] ${paddings[padding]} ${className}`}
    >
      {children}
    </div>
  );
};

export type SemanticTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'locked';

export const StatusLabel: React.FC<{
  tone: SemanticTone;
  label: string;
}> = ({ tone, label }) => {
  const config: Record<SemanticTone, { text: string; icon: React.ReactNode }> = {
    success: {
      text: 'text-emerald-700 dark:text-emerald-400',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    warning: {
      text: 'text-amber-700 dark:text-amber-400',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    danger: {
      text: 'text-red-600 dark:text-red-400',
      icon: <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    info: {
      text: 'text-neutral-700 dark:text-neutral-300',
      icon: <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    locked: {
      text: 'text-neutral-600 dark:text-neutral-300',
      icon: <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    neutral: {
      text: 'text-neutral-500 dark:text-neutral-400',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
  };

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${config[tone].text}`}>
      {config[tone].icon}
      <span>{label}</span>
    </span>
  );
};

export const ReversedLabel: React.FC<{ label: string }> = ({ label }) => (
  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
    <span>{label}</span>
  </span>
);

interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
}

export const InputField: React.FC<InputFieldProps> = ({
  label,
  helperText,
  error,
  id,
  className = '',
  ...props
}) => {
  const inputId = id || `input-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
        {label}
      </label>
      <input
        id={inputId}
        className={`w-full min-h-[44px] sm:min-h-[42px] px-3.5 py-2 text-[16px] sm:text-sm rounded-lg border bg-[var(--app-surface)] dark:bg-[#121212] text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-600 focus:outline-none focus:ring-2 transition-[border-color,box-shadow,background-color] duration-150 ${
          error
            ? 'border-[#DC2626] focus:ring-[#DC2626]/35'
            : 'border-[var(--app-border)] focus:border-[var(--app-accent)] focus:ring-[var(--app-accent)]/25 dark:focus:ring-white/35'
        } ${className}`}
        {...props}
      />
      {error && (
        <p className="text-xs text-[#DC2626] dark:text-red-400 flex items-center gap-1" role="alert">
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      {!error && helperText && (
        <p className="text-xs text-neutral-500 dark:text-neutral-400">{helperText}</p>
      )}
    </div>
  );
};

interface MoneyInputProps {
  label: string;
  value: string;
  onValueChange: (formattedValue: string) => void;
  placeholder?: string;
  helperText?: string;
  error?: string;
  id?: string;
  suffix?: string;
  allowNegative?: boolean;
  allowDecimal?: boolean;
  disabled?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  className?: string;
}

export const MoneyInput: React.FC<MoneyInputProps> = ({
  label,
  value,
  onValueChange,
  placeholder = '0',
  helperText,
  error,
  id,
  suffix,
  allowNegative = false,
  allowDecimal = false,
  disabled = false,
  required = false,
  autoFocus = false,
  className = '',
}) => {
  const generatedId = useId();
  const inputId = id || `money-${generatedId}`;
  const formatted = formatNumericInput(value, { allowNegative, allowDecimal });

  return (
    <div className="space-y-1">
      <label htmlFor={inputId} className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={inputId}
          type="text"
          inputMode={allowDecimal ? 'decimal' : 'numeric'}
          pattern={allowDecimal ? '[0-9.,\\-]*' : allowNegative ? '[0-9,\\-]*' : '[0-9,]*'}
          autoComplete="off"
          autoFocus={autoFocus}
          required={required}
          disabled={disabled}
          value={formatted}
          placeholder={placeholder}
          onChange={(e) => {
            const next = formatNumericInput(e.target.value, { allowNegative, allowDecimal });
            onValueChange(next);
          }}
          className={`w-full min-h-[40px] sm:min-h-[38px] px-3 py-1.5 ${
            suffix ? 'pr-12' : ''
          } text-[16px] sm:text-sm font-mono tabular-nums rounded-lg border bg-[var(--app-surface)] dark:bg-[#121212] text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-600 focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/50 transition-[border-color,box-shadow,background-color] duration-150 ${
            error
              ? 'border-[#DC2626] focus:ring-[#DC2626]'
              : 'border-[var(--app-border)]'
          } ${className}`}
        />
        {suffix && (
          <span className="absolute right-3.5 text-xs font-mono text-neutral-400 dark:text-neutral-500 pointer-events-none select-none">
            {suffix}
          </span>
        )}
      </div>
      {error && (
        <p className="text-xs text-[#DC2626] dark:text-red-400 flex items-center gap-1" role="alert">
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      {!error && helperText && (
        <p className="text-xs text-neutral-500 dark:text-neutral-400">{helperText}</p>
      )}
    </div>
  );
};

export interface DropdownOption {
  value: string;
  label: string;
}

interface DropdownSelectProps {
  id?: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  align?: 'left' | 'right';
  ariaLabel?: string;
  className?: string;
}

export const DropdownSelect: React.FC<DropdownSelectProps> = ({
  id,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  error,
  size = 'md',
  fullWidth = false,
  align = 'left',
  ariaLabel,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    minWidth: number;
    maxWidth: number;
    maxHeight: number;
    openUpward: boolean;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;

  const selected = options.find((opt) => opt.value === value) || options[0];

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const spaceBelow = vh - rect.bottom - gap - 12;
    const spaceAbove = rect.top - gap - 12;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(260, openUpward ? spaceAbove : spaceBelow));
    const minWidth = Math.max(rect.width, size === 'sm' ? 148 : rect.width);
    const maxWidth = Math.min(360, vw - 16);
    const desiredLeft = align === 'right' ? rect.right - minWidth : rect.left;
    const left = Math.max(8, Math.min(desiredLeft, vw - minWidth - 8));
    const top = openUpward ? rect.top - gap : rect.bottom + gap;

    setCoords({
      top,
      left,
      minWidth,
      maxWidth,
      maxHeight,
      openUpward,
    });
  }, [align, size]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition, options.length]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleViewportChange = (e: Event) => {
      if (e.target && menuRef.current?.contains(e.target as Node)) return;
      updatePosition();
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, updatePosition]);

  const sizeClasses =
    size === 'sm'
      ? 'h-9 px-3.5 text-xs rounded-lg'
      : 'min-h-[44px] sm:min-h-[42px] px-3.5 py-2 text-[16px] sm:text-sm rounded-lg';

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={`${fullWidth ? 'w-full' : ''} inline-flex items-center justify-between gap-2.5 border bg-[var(--app-surface)] dark:bg-[#121212] text-neutral-950 dark:text-neutral-100 font-medium text-left transition-[transform,border-color,background-color] duration-150 active:scale-[0.985] focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white/60 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
          error
            ? 'border-[#DC2626]'
            : open
            ? 'border-[var(--app-accent)]'
            : 'border-[var(--app-border)] hover:border-neutral-400 dark:hover:border-neutral-700'
        } ${sizeClasses} ${className}`}
      >
        <span className="truncate">{selected?.label ?? placeholder ?? ''}</span>
        <ChevronDown
          aria-hidden="true"
          className={`w-3.5 h-3.5 shrink-0 text-neutral-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-neutral-700 dark:text-neutral-200' : ''
          }`}
        />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              top: coords.openUpward ? undefined : coords.top,
              bottom: coords.openUpward ? window.innerHeight - coords.top : undefined,
              left: coords.left,
              minWidth: coords.minWidth,
              maxWidth: coords.maxWidth,
              maxHeight: coords.maxHeight,
            }}
            className="z-[90] overflow-y-auto ios-scroll animate-qltc-fade rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#0A0A0A] shadow-xl p-1.5 space-y-0.5"
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={`w-full px-3 py-2 rounded-lg text-left text-xs sm:text-[13px] flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-neutral-100 dark:bg-neutral-900 font-semibold text-neutral-950 dark:text-white'
                      : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100/80 dark:hover:bg-neutral-900/70 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-neutral-950 dark:text-white shrink-0" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
};

interface SelectFieldProps {
  label: string;
  options: DropdownOption[];
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onValueChange?: (value: string) => void;
  helperText?: string;
  error?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

export const SelectField: React.FC<SelectFieldProps> = ({
  label,
  options,
  value,
  defaultValue,
  onChange,
  onValueChange,
  helperText,
  error,
  id,
  disabled,
  className = '',
  'aria-label': ariaLabel,
}) => {
  const generatedId = useId();
  const selectId = id || `select-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${generatedId}`;
  const currentValue = String(value ?? defaultValue ?? options[0]?.value ?? '');

  const handleSelect = (nextValue: string) => {
    onValueChange?.(nextValue);
    if (onChange) {
      onChange({
        target: { value: nextValue },
        currentTarget: { value: nextValue },
      } as React.ChangeEvent<HTMLSelectElement>);
    }
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
          {label}
        </label>
      )}
      <DropdownSelect
        id={selectId}
        value={currentValue}
        options={options}
        onChange={handleSelect}
        disabled={disabled}
        error={error}
        fullWidth
        ariaLabel={ariaLabel || label}
        className={className}
      />
      {error && (
        <p className="text-xs text-[#DC2626] dark:text-red-400">{error}</p>
      )}
      {!error && helperText && (
        <p className="text-xs text-neutral-500 dark:text-neutral-400">{helperText}</p>
      )}
    </div>
  );
};

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
  footer,
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.overscrollBehavior = prevOverscroll;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const widths = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[3px] p-0 sm:p-4 overflow-hidden overscroll-none"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
        >
          <motion.div
            key="modal-panel"
            initial={{ opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.985 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${widths[size]} max-w-full bg-[var(--app-surface)] dark:bg-[#0A0A0A] border border-[var(--app-border)] rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[96dvh] sm:max-h-[92vh] flex flex-col overflow-hidden`}
          >
            <div className="sm:hidden w-8 h-1 bg-neutral-300 dark:bg-neutral-700 rounded-full mx-auto mt-1.5 shrink-0" />
            <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-1.5 sm:py-2 border-b border-[var(--app-border-subtle)] bg-[var(--app-chrome)]/60 dark:bg-transparent shrink-0">
              <div className="min-w-0">
                <h2 id="modal-title" className="text-[14px] font-semibold leading-tight text-neutral-950 dark:text-neutral-100 truncate">
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-[11px] leading-tight text-neutral-500 dark:text-neutral-400 truncate">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng hộp thoại"
                className="h-7 w-7 flex items-center justify-center rounded-md text-neutral-500 hover:bg-[var(--app-surface-muted)] dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-white active:scale-95 transition-[transform,background-color,color] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 overflow-y-auto overflow-x-hidden ios-scroll overscroll-contain flex-1">{children}</div>
            {footer && (
              <div className="px-3.5 sm:px-4 py-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] sm:py-2 border-t border-[var(--app-border-subtle)] bg-[var(--app-chrome)] dark:bg-[#050505] flex flex-wrap items-center justify-end gap-1.5 shrink-0 [&_button]:h-8 [&_button]:min-h-0 [&_button]:px-3 [&_button]:py-0 [&_button]:text-xs [&_button]:rounded-lg">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  destructive = false,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    size="sm"
    footer={
      <>
        <Button size="sm" variant="outline" onClick={onClose}>
          {cancelLabel}
        </Button>
        <Button
          size="sm"
          variant={destructive ? 'danger' : 'primary'}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </>
    }
  >
    <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">{description}</p>
  </Modal>
);

export const SegmentedTabs: React.FC<{
  tabs: { id: string; label: string; count?: number }[];
  activeId: string;
  onChange: (id: string) => void;
}> = ({ tabs, activeId, onChange }) => {
  const layoutKey = useId();
  return (
    <div className="inline-flex items-center gap-1 p-1 h-10 bg-[var(--app-surface-muted)] dark:bg-[#141D19] rounded-[12px] overflow-x-auto no-scrollbar max-w-full">
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative h-8 px-3.5 text-xs sm:text-[13px] font-semibold rounded-[9px] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center active:scale-[0.97] ${
              active
                ? 'text-neutral-950 dark:text-white'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`seg-active-${layoutKey}`}
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-[9px] bg-[var(--app-surface)] dark:bg-[#1F2C26] shadow-[0_1px_3px_rgba(15,23,42,0.08)]"
              />
            )}
            <span className="relative z-10 flex items-center">
              {tab.label}
              {typeof tab.count === 'number' && (
                <span className="ml-1.5 text-[11px] font-semibold opacity-75">
                  ({tab.count})
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export const ToastBanner: React.FC<{
  toast: { id: string; message: string; tone: 'success' | 'error' | 'info' } | null;
  onDismiss: () => void;
}> = ({ toast, onDismiss }) => {
  const styles = {
    success: 'bg-neutral-950/95 text-white border-emerald-500/60 ring-1 ring-emerald-500/25 dark:bg-[#141A16]/95',
    error: 'bg-[#7F1D1D]/95 text-white border-red-400/60 ring-1 ring-red-400/25',
    info: 'bg-neutral-900/95 text-white border-neutral-600/70 ring-1 ring-white/10',
  };
  return (
    <AnimatePresence>
      {toast && (
        <div
          key={`toast-wrap-${toast.id}`}
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 pointer-events-none"
        >
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.94 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            role="status"
            aria-live="polite"
            className={`pointer-events-auto max-w-[min(26rem,calc(100vw-2rem))] w-fit px-5 py-3.5 rounded-2xl border shadow-2xl backdrop-blur-md flex items-center gap-3 text-sm font-medium ${styles[toast.tone]}`}
          >
            {toast.tone === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
            {toast.tone === 'error' && <AlertTriangle className="w-5 h-5 text-red-200 shrink-0" />}
            {toast.tone === 'info' && <Info className="w-5 h-5 text-neutral-300 shrink-0" />}
            <span className="flex-1 leading-snug text-center">{toast.message}</span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Đóng thông báo"
              className="text-white/70 hover:text-white p-1 -mr-1.5 rounded-lg active:scale-90 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export const InfoHint: React.FC<{
  text: string;
  align?: 'left' | 'right' | 'center';
  label?: string;
}> = ({ text, align = 'center', label = 'Giải thích' }) => {
  const [pinned, setPinned] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const wrapRef = React.useRef<HTMLSpanElement>(null);
  const visible = pinned || hovered;

  useEffect(() => {
    if (!pinned) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPinned(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPinned(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [pinned]);

  const alignClasses =
    align === 'left'
      ? 'left-0'
      : align === 'right'
      ? 'right-0'
      : 'left-1/2 -translate-x-1/2';

  return (
    <span
      ref={wrapRef}
      className="relative inline-flex items-center align-middle"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => !prev);
        }}
        aria-label={label}
        aria-expanded={visible}
        className={`inline-flex items-center justify-center w-4 h-4 rounded-full transition-colors cursor-pointer ${
          visible
            ? 'text-neutral-950 dark:text-white bg-neutral-200 dark:bg-neutral-800'
            : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'
        }`}
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {visible && (
        <span
          role="tooltip"
          className={`absolute bottom-full mb-2 ${alignClasses} z-40 w-60 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-950 text-white dark:bg-neutral-900 dark:text-neutral-100 text-[11px] font-normal leading-relaxed shadow-xl pointer-events-none`}
        >
          {text}
        </span>
      )}
    </span>
  );
};

