import { apiClient } from '@/lib/api/client';
import type {
  CreateRefundInput,
  EditRefundInput,
  PaginatedResult,
  QueueCounts,
  RefundAction,
  RefundRequest,
} from '@/types/refunds.types';

export const refundsApi = {
  getQueues: () =>
    apiClient.get<{
      success: boolean;
      data: { items: PaginatedResult<RefundRequest>; counts: QueueCounts };
    }>('/refunds/queues'),

  transition: (id: string, action: RefundAction, version: number, reason?: string) =>
    apiClient.post<{ success: boolean; data: { request: RefundRequest } }>(
      `/refunds/${id}/transition`,
      {
        action,
        version,
        reason,
      },
    ),

  create: (payload: CreateRefundInput) =>
    apiClient.post<{ success: boolean; data: { request: RefundRequest } }>('/refunds', payload),

  update: (id: string, payload: EditRefundInput & { version: number }) =>
    apiClient.patch<{ success: boolean; data: { request: RefundRequest } }>(
      `/refunds/${id}`,
      payload,
    ),
};
