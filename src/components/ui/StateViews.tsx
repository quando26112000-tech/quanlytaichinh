import React from 'react';
import { AlertCircle, Inbox, Lock, RefreshCw, SearchX, WifiOff } from 'lucide-react';
import { Button, Card } from './Primitives';

export const TableSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <Card padding="none" className="overflow-hidden">
    <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
      <div className="h-4 w-40 bg-neutral-200 dark:bg-neutral-800 rounded animate-pulse" />
      <div className="h-8 w-24 bg-neutral-200 dark:bg-neutral-800 rounded animate-pulse" />
    </div>
    <div className="divide-y divide-neutral-100 dark:divide-neutral-900">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            <div className="h-3.5 w-48 bg-neutral-200 dark:bg-neutral-800 rounded animate-pulse" />
            <div className="h-3 w-32 bg-neutral-100 dark:bg-neutral-900 rounded animate-pulse" />
          </div>
          <div className="h-4 w-28 bg-neutral-200 dark:bg-neutral-800 rounded animate-pulse" />
        </div>
      ))}
    </div>
  </Card>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  variant?: 'empty' | 'search' | 'offline' | 'permission' | 'error';
}> = ({ title, description, actionLabel, onAction, variant = 'empty' }) => {
  const icons = {
    empty: <Inbox className="w-6 h-6 text-neutral-400" />,
    search: <SearchX className="w-6 h-6 text-neutral-400" />,
    offline: <WifiOff className="w-6 h-6 text-amber-500" />,
    permission: <Lock className="w-6 h-6 text-red-500" />,
    error: <AlertCircle className="w-6 h-6 text-red-500" />,
  };

  return (
    <Card className="py-12 px-6 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center mb-3">
        {icons[variant]}
      </div>
      <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">{title}</h3>
      <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mt-1.5 leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <div className="mt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={onAction}
            icon={variant === 'error' ? <RefreshCw className="w-3.5 h-3.5" /> : undefined}
          >
            {actionLabel}
          </Button>
        </div>
      )}
    </Card>
  );
};
