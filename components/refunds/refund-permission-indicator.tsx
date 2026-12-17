import React from 'react';
import { Shield, Leaf, Recycle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RefundPermissions } from '@/types/refunds.types';

export interface RefundPermissionIndicatorProps {
  permissions: RefundPermissions;
}

export const RefundPermissionIndicator: React.FC<RefundPermissionIndicatorProps> = ({
  permissions,
}) => {
  const hasAllPerms =
    permissions.canCreate &&
    permissions.canEdit &&
    permissions.canValidate &&
    permissions.canApprove &&
    permissions.canComplete;

  const permCount = [
    permissions.canCreate,
    permissions.canEdit,
    permissions.canValidate,
    permissions.canApprove,
    permissions.canComplete,
  ].filter(Boolean).length;

  return (
    <div className={cn(
      'flex items-center gap-2',
      'px-3 py-1.5 glass rounded-full text-sm border border-border/30',
    )}>
      <div className="relative flex items-center">
        <Shield className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
        <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center">
          <Leaf className="w-2.5 h-2.5 text-white" />
        </span>
      </div>
      <span className={cn(
        'text-muted-foreground font-medium',
        hasAllPerms ? 'text-emerald-700 dark:text-emerald-400' : 'opacity-70',
      )}>
        {hasAllPerms ? 'Full Access' : `${permCount}/5 Permissions`}
      </span>
      {!hasAllPerms && permCount > 0 && (
        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-xs font-medium">
          <Recycle className="w-3 h-3" />
          Partial
        </span>
      )}
    </div>
  );
};
