import React from 'react';
import {
  Building2,
  CreditCard,
  Landmark,
  PiggyBank,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { AccountType } from '../../types/finance';
import { resolveBankBrand } from '../../utils/bankLogos';

interface BankBadgeProps {
  name?: string;
  institution?: string;
  type?: AccountType;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const BankBadge: React.FC<BankBadgeProps> = ({
  name,
  institution,
  type = 'bank',
  size = 'md',
  className = '',
}) => {
  const brand = resolveBankBrand(name, institution, type);

  const dims =
    size === 'xs'
      ? 'w-6 h-6 rounded-[4px] text-[8px]'
      : size === 'sm'
      ? 'w-8 h-8 rounded-[6px] text-[9px]'
      : size === 'lg'
      ? 'w-11 h-11 rounded-[8px] text-[11px]'
      : 'w-9 h-9 rounded-[6px] text-[10px]';

  const iconSize =
    size === 'xs' ? 'w-3.5 h-3.5' : size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';

  if (brand && brand.id !== 'savings_default') {
    return (
      <div
        title={brand.label}
        aria-label={brand.label}
        style={{ backgroundColor: brand.bgHex, color: brand.fgHex }}
        className={`${dims} relative flex items-center justify-center font-bold tracking-tight shrink-0 shadow-xs select-none overflow-hidden ${className}`}
      >
        {brand.accentHex && (
          <span
            aria-hidden="true"
            style={{ backgroundColor: brand.accentHex }}
            className="absolute top-0 right-0 w-2.5 h-2.5 rounded-bl-md opacity-95"
          />
        )}
        <span className="relative z-10 leading-none">{brand.shortCode}</span>
      </div>
    );
  }

  if (type === 'savings') {
    return (
      <div
        className={`${dims} bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs ${className}`}
      >
        <PiggyBank className={iconSize} />
      </div>
    );
  }

  const fallbackBg =
    type === 'cash'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
      : type === 'ewallet'
      ? 'bg-pink-500/15 text-pink-700 dark:text-pink-400'
      : type === 'credit_card'
      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
      : type === 'investment'
      ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-400'
      : type === 'loan'
      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200';

  return (
    <div className={`${dims} ${fallbackBg} flex items-center justify-center shrink-0 ${className}`}>
      {type === 'cash' ? (
        <Wallet className={iconSize} />
      ) : type === 'bank' ? (
        <Landmark className={iconSize} />
      ) : type === 'credit_card' ? (
        <CreditCard className={iconSize} />
      ) : type === 'investment' ? (
        <TrendingUp className={iconSize} />
      ) : (
        <Building2 className={iconSize} />
      )}
    </div>
  );
};
