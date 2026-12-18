import React from 'react';
import { Clock, CheckCircle, XCircle, Leaf, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

const ICON_MAP = {
  Clock,
  CheckCircle,
  XCircle,
  Leaf,
  RefreshCw,
} as const;

export interface RefundStatusBadgeProps {
  status: 'Submitted' | 'Validated' | 'Approved' | 'Refunded' | 'Returned' | 'Rejected';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const RefundStatusBadge: React.FC<RefundStatusBadgeProps> = ({
  status,
  size = 'md',
  className,
}) => {
  const sizeClass =
    size === 'sm'
      ? 'px-2.5 py-0.5 text-xs'
      : size === 'lg'
        ? 'px-3.5 py-1.5 text-sm'
        : 'px-3 py-1 text-xs';

  const statusMap: Record<string, { bg: string; text: string; icon: string; ecoIcon?: string }> = {
    Submitted: {
      bg: 'bg-emerald-50 dark:bg-emerald-950/30',
      text: 'text-emerald-700 dark:text-emerald-400',
      icon: 'Clock',
      ecoIcon: 'Leaf',
    },
    Validated: {
      bg: 'bg-teal-50 dark:bg-teal-950/30',
      text: 'text-teal-700 dark:text-teal-400',
      icon: 'CheckCircle',
      ecoIcon: 'Leaf',
    },
    Approved: {
      bg: 'bg-green-50 dark:bg-green-950/30',
      text: 'text-green-700 dark:text-green-400',
      icon: 'CheckCircle',
      ecoIcon: 'Leaf',
    },
    Refunded: {
      bg: 'bg-emerald-100 dark:bg-emerald-900/40',
      text: 'text-emerald-800 dark:text-emerald-300',
      icon: 'CheckCircle',
      ecoIcon: 'RefreshCw',
    },
    Returned: {
      bg: 'bg-amber-50 dark:bg-amber-950/30',
      text: 'text-amber-700 dark:text-amber-400',
      icon: 'RefreshCw',
      ecoIcon: 'Leaf',
    },
    Rejected: {
      bg: 'bg-red-50 dark:bg-red-950/30',
      text: 'text-red-700 dark:text-red-400',
      icon: 'XCircle',
    },
  };

  const { bg, text, icon, ecoIcon } = statusMap[status] || statusMap.Submitted;
  const IconComponent = ICON_MAP[icon as keyof typeof ICON_MAP] || Clock;
  const EcoIconComponent = ecoIcon ? ICON_MAP[ecoIcon as keyof typeof ICON_MAP] : null;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1',
        sizeClass,
        bg,
        text,
        'rounded-full border',
        size === 'sm' ? 'border-emerald-200/50 dark:border-emerald-800/50' : '',
        className,
      )}
    >
      <IconComponent className="h-3.5 w-3.5 flex-shrink-0" />
      {EcoIconComponent && <EcoIconComponent className="h-3 w-3 flex-shrink-0 opacity-80" />}
      <span className="text-xs font-medium">{status}</span>
    </span>
  );
};
