import { apiClient } from '@/lib/api/client';
import type {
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
    apiClient.post<{ request: RefundRequest }>(`/refunds/${id}/transition`, {
      action,
      version,
      reason,
    }),
};
