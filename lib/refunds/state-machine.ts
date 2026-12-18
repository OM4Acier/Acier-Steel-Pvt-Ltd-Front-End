import type {
  RefundAction,
  RefundPermission,
  RefundPermissions,
  RefundStatus,
} from '@/types/refunds.types';

export interface TransitionRule {
  from: RefundStatus;
  action: RefundAction;
  to: RefundStatus;
  requiredPermission: RefundPermission;
  requiresReason: boolean;
}

export const TRANSITION_TABLE: readonly TransitionRule[] = [
  { from: 'Submitted', action: 'validate', to: 'Validated', requiredPermission: 'refunds:validate', requiresReason: false },
  { from: 'Submitted', action: 'return', to: 'Returned', requiredPermission: 'refunds:validate', requiresReason: true },
  { from: 'Submitted', action: 'reject', to: 'Rejected', requiredPermission: 'refunds:validate', requiresReason: true },
  { from: 'Validated', action: 'approve', to: 'Approved', requiredPermission: 'refunds:approve', requiresReason: false },
  { from: 'Validated', action: 'reject', to: 'Rejected', requiredPermission: 'refunds:approve', requiresReason: true },
  { from: 'Approved', action: 'complete', to: 'Refunded', requiredPermission: 'refunds:complete', requiresReason: false },
  { from: 'Returned', action: 'resubmit', to: 'Submitted', requiredPermission: 'refunds:edit', requiresReason: false },
] as const;

const EDITABLE_STATUSES: ReadonlySet<RefundStatus> = new Set(['Submitted', 'Returned']);

export function isEditableStatus(status: RefundStatus): boolean {
  return EDITABLE_STATUSES.has(status);
}

function hasPermission(permissions: RefundPermissions, perm: RefundPermission): boolean {
  switch (perm) {
    case 'refunds:create':
      return permissions.canCreate;
    case 'refunds:edit':
      return permissions.canEdit;
    case 'refunds:validate':
      return permissions.canValidate;
    case 'refunds:approve':
      return permissions.canApprove;
    case 'refunds:complete':
      return permissions.canComplete;
  }
}

export function getAllowedTransitionRules(
  status: RefundStatus,
  permissions: RefundPermissions,
): TransitionRule[] {
  return TRANSITION_TABLE.filter(
    (rule) => rule.from === status && hasPermission(permissions, rule.requiredPermission),
  );
}
