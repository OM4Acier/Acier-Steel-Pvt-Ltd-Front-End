import { apiClient } from '../client';
import { UserRole } from '@/types/rbac.types';
import {
  Order,
  UserProfile,
  EditHistoryEntry,
  DeoNumbersByPrefix,
  TriggerCompletedResponse,
  EffectivePriorityResponse,
  EditablePlanResponse,
  SavePlanRequest,
  SavePlanResponse,
} from '@/app/orders/types';

/**
 * lib/api/endpoints/ordersApi.ts
 *
 * Centralized API endpoints for Orders.
 */
export const ordersApi = {
  // User Management
  registerUser: async (
    email: string,
    password: string,
    role: UserRole = 'sales',
    name?: string,
    contactNo?: string,
    organization?: string
  ) => {
    return apiClient.post('/register', { email, password, role, name, contactNo, organization });
  },

  loginUser: async (email: string, password: string) => {
    return apiClient.post('/login', { email, password });
  },

  logoutUser: async () => {
    return apiClient.post('/logout');
  },

  fetchUsers: async (): Promise<UserProfile[]> => {
    return apiClient.get<UserProfile[]>('/users');
  },

  updateUser: async (
    userId: string,
    updatedFields: Partial<Omit<UserProfile, 'id' | 'accessToken'>>
  ): Promise<UserProfile> => {
    const updatedUser = await apiClient.put<any>(`/users/${userId}`, updatedFields);
    return { ...updatedUser, id: updatedUser._id };
  },

  deleteUser: async (userId: string): Promise<void> => {
    await apiClient.delete(`/users/${userId}`);
  },

  // Order Management
  /**
   * Fetch all orders
   */
  fetchOrders: async (): Promise<Order[]> => {
    const orders = await apiClient.get<any[]>('/orders');
    if (!orders) return [];
    if (!Array.isArray(orders)) {
      console.error('[ordersApi] Expected array but got:', orders);
      return [];
    }
    return orders.map((order: any) => ({ ...order, id: order._id }));
  },

  /**
   * Fetch a single order by deoNo
   */
  fetchOrder: async (deoNo: string): Promise<Order> => {
    const response = await apiClient.get<any>(`/orders/${encodeURIComponent(deoNo)}`);
    if (!response) throw new Error('Request cancelled');
    const order = response.order;
    if (!order) {
      throw new Error("Invalid server response: missing order field");
    }
    return {
      ...order,
      id: order._id,
    };
  },

  addOrder: async (
    orderData: Omit<Order, 'id' | 'status' | 'editHistory'> & { organizationContact: string }
  ): Promise<Order> => {
    const newOrder = await apiClient.post<any>('/orders', orderData);
    if (!newOrder) throw new Error('Request cancelled');
    const order = newOrder.order;
    return { ...order, id: order._id };
  },

  updateOrder: async (
    deoNo: string,
    updatedFields: Partial<Omit<Order, 'id' | 'editHistory'>>,
    editHistory: EditHistoryEntry
  ): Promise<Order> => {
    const updatedOrder = await apiClient.put<any>(`/orders/${deoNo}`, { ...updatedFields, editHistory });
    if (!updatedOrder) throw new Error('Request cancelled');
    return { ...updatedOrder, id: updatedOrder._id };
  },

  updateOrderStatus: async (
    deoNo: string,
    newStatus: string,
    editHistory: EditHistoryEntry,
    extra?: Record<string, unknown>
  ): Promise<Order> => {
    const updatedOrder = await apiClient.put<any>(`/orders/${deoNo}`, { status: newStatus, editHistory, ...extra });
    if (!updatedOrder) throw new Error('Request cancelled');
    return { ...updatedOrder, id: updatedOrder._id };
  },

  deleteOrder: async (deoNo: string): Promise<void> => {
    await apiClient.delete(`/orders/${deoNo}`);
  },

  // File Management
  uploadFile: async (
    deoNo: string,
    uploadStage: 'product' | 'vehicle' | 'invoice' | 'productVoiceNote' | 'invoiceVoiceNote',
    files: { filename: string; mimeType: string; fileBase64: string }[]
  ) => {
    return apiClient.post('/files/upload', { deoNo, uploadStage, files });
  },

  deleteFile: async (fileId: string) => {
    return apiClient.post('/files/delete', { fileId });
  },

  // Edit History
  fetchEditHistory: async (deoNo: string): Promise<EditHistoryEntry[]> => {
    const response = await apiClient.get<any>(`/orders/${deoNo}/history`);
    if (!response) throw new Error('Request cancelled');
    return response.history;
  },

  // DEO Numbers
  fetchRecentOrderNumbers: async (): Promise<DeoNumbersByPrefix> => {
    const res = await apiClient.get<DeoNumbersByPrefix>('/recent-numbers/ORDER');
    if (!res) throw new Error('Request cancelled');
    return res;
  },

  /**
   * POST /api/orders/:deoNo/trigger-review
   *
   * Triggers the OrderStatus.COMPLETED notification template without mutating the order in the database.
   *
   * @param deoNo - DEO number of the order to trigger completion notification for.
   * @param target - Recipient target: 'client' (default) or 'all'.
   */
  triggerCompletedNotification: async (
    deoNo: string,
    target: 'client' | 'all' = 'client'
  ): Promise<TriggerCompletedResponse> => {
    const res = await apiClient.post<TriggerCompletedResponse>(
      `/orders/${encodeURIComponent(deoNo)}/trigger-review`,
      { target }
    );
    if (!res) throw new Error('Request cancelled');
    return res;
  },

  /**
   * GET /orders/priority
   * Fetch the effective priority list for a date (defaults to active day).
   */
  getEffectivePriority: async (date?: string): Promise<EffectivePriorityResponse> => {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    const raw = await apiClient.get<any>(`/orders/priority${query}`);
    if (!raw) throw new Error('Request cancelled');
    const payload = raw?.data ?? raw;
    const toDeoList = (arr: any[] | undefined): string[] =>
      Array.isArray(arr)
        ? arr.map((item) => (typeof item === 'string' ? item : item?.deoNo)).filter(Boolean)
        : [];

    const activeDate = payload.activeDay ?? payload.activeDate ?? date ?? '';
    const planAheadDays = payload.limits?.planAheadDays ?? 7;
    const maxDate =
      payload.limits?.maxDate ??
      (activeDate
        ? new Date(new Date(`${activeDate}T00:00:00Z`).getTime() + planAheadDays * 86400000)
            .toISOString()
            .slice(0, 10)
        : '');

    return {
      activeDate,
      version: typeof payload.version === 'number' ? payload.version : 0,
      buckets: {
        created: toDeoList(payload.buckets?.orderCreated ?? payload.buckets?.created),
        approved: toDeoList(payload.buckets?.approvedForProduction ?? payload.buckets?.approved),
      },
      limits: {
        minDate: payload.limits?.minDate ?? activeDate,
        maxDate,
        maxItems: payload.limits?.maxItems ?? 50,
        lookbackDays: payload.limits?.lookbackDays ?? 14,
      },
    };
  },

  /**
   * GET /orders/priority/plan
   * Fetch the editable priority plan draft for a given date.
   */
  getEditablePlan: async (date: string): Promise<EditablePlanResponse> => {
    const raw = await apiClient.get<any>(
      `/orders/priority/plan?date=${encodeURIComponent(date)}`
    );
    if (!raw) throw new Error('Request cancelled');
    const payload = raw?.data ?? raw;

    const toEntries = (arr: any[] | undefined) =>
      Array.isArray(arr)
        ? arr
            .map((item) =>
              typeof item === 'string'
                ? { deoNo: item, isCarriedOver: false }
                : {
                    deoNo: item?.deoNo,
                    isCarriedOver: Boolean(item?.isCarriedOver ?? item?.carriedOver),
                  }
            )
            .filter((e) => Boolean(e.deoNo))
        : [];

    const entries = Array.isArray(payload.entries)
      ? toEntries(payload.entries)
      : [
          ...toEntries(payload.buckets?.orderCreated),
          ...toEntries(payload.buckets?.approvedForProduction),
        ];

    const activeDay = payload.activeDay ?? date;
    const targetDate = payload.targetDate ?? payload.date ?? date;
    const planAheadDays = payload.limits?.planAheadDays ?? 7;
    const maxDate =
      payload.limits?.maxDate ??
      new Date(new Date(`${activeDay}T00:00:00Z`).getTime() + planAheadDays * 86400000)
        .toISOString()
        .slice(0, 10);

    return {
      date: targetDate,
      version: typeof payload.version === 'number' ? payload.version : 0,
      isReadOnly: Boolean(
        payload.isReadOnly ?? (targetDate && activeDay && targetDate < activeDay)
      ),
      entries,
      limits: {
        minDate: payload.limits?.minDate ?? activeDay,
        maxDate,
        maxItems: payload.limits?.maxItems ?? 50,
        lookbackDays: payload.limits?.lookbackDays ?? 14,
      },
    };
  },

  /**
   * PUT /orders/priority/plan
   * Save the full ordered list of deoNos for a date with optimistic locking.
   */
  savePriorityPlan: async (
    date: string,
    payload: SavePlanRequest
  ): Promise<SavePlanResponse> => {
    const res = await apiClient.put<SavePlanResponse>(
      `/orders/priority/plan?date=${encodeURIComponent(date)}`,
      payload
    );
    if (!res) throw new Error('Request cancelled');
    return res;
  },
};
