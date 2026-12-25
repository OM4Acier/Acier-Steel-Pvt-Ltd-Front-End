// types/refunds.types.ts

export type RefundStatus =
  | 'Submitted'
  | 'Validated'
  | 'Approved'
  | 'Refunded'
  | 'Returned'
  | 'Rejected';

export type RefundAction =
  | 'validate'
  | 'return'
  | 'reject'
  | 'approve'
  | 'complete'
  | 'resubmit';

export type RefundPermission =
  | 'refunds:create'
  | 'refunds:edit'
  | 'refunds:validate'
  | 'refunds:approve'
  | 'refunds:complete';

export interface RefundPermissions {
  canCreate: boolean;
  canEdit: boolean;
  canValidate: boolean;
  canApprove: boolean;
  canComplete: boolean;
}

export interface RefundFile {
  fileId: string;
  filename: string;
}

export interface RefundRequest {
  id: string;
  customerName: string;
  reason: string;
  amountPaise: number;
  bankDetails: string;
  status: RefundStatus;
  files?: RefundFile[];
  refundFiles?: RefundFile[];
  version: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  finalStateAt?: Date;
  archivedAt?: Date;
  expireAt?: Date;
}

export interface RefundHistoryEntry {
  id: string;
  requestId: string;
  sequence: number;
  actorId: string;
  at: Date;
  action: 'create' | 'edit' | RefundAction;
  fromStatus: RefundStatus | null;
  toStatus: RefundStatus;
  reason?: string;
  changedFields?: string[];
  expireAt?: Date;
}

export interface CreateRefundInput {
  customerName: string;
  reason: string;
  amountPaise: number;
  bankDetails: string;
}

export interface EditRefundInput {
  customerName?: string;
  reason?: string;
  amountPaise?: number;
  bankDetails?: string;
}

export interface QueueQuery {
  status?: RefundStatus;
  createdBy?: string;
  page: number;
  limit: number;
}

export interface QueueCounts {
  needsValidation: number;
  needsApproval: number;
  awaitingRefund: number;
  myRequests: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
