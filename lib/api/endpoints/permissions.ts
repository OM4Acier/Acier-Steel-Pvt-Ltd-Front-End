import { apiClient } from '../client';
import { PermissionsResponse, AvailablePermissionsResponse } from '@/types/permissions';

/**
 * lib/api/endpoints/permissions.ts
 * 
 * Permissions and RBAC manifests API
 */

export const permissionsApi = {
  /**
   * Fetch permission manifests and current role.
   * GET /api/permissions
   */
  getPermissions: async (): Promise<PermissionsResponse> => {
    const res = await apiClient.get<any>('/permissions');
    // If the backend wraps the response in a 'data' field, unwrap it.
    // Otherwise, return the response as is.
    return res?.data || res;
  },

  /**
   * Fetch the full permission catalogue: ALL_PERMISSIONS + the resource:action
   * model grouped by resource.
   * GET /api/permissions/available
   *
   * Returns { success, permissions: ALL_PERMISSIONS, resources: [...] }
   * where each resource lists its bare actions and full 'resource:action'
   * permission strings.
   */
  getAvailablePermissions: async (): Promise<AvailablePermissionsResponse> => {
    const res = await apiClient.get<AvailablePermissionsResponse>('/permissions/available');
    return res;
  },
};
