/**
 * types/permissions.ts
 * 
 * Single source of truth for permission-related types.
 * Used by permission-store, usePermissions hook, and PermissionGate component.
 */

import { Resource, NewPermission } from '@/lib/config/permissions';

export type AppModule =
  | 'leads' 
  | 'orders' 
  | 'users' 
  | 'reports'
  | 'customers' 
  | 'attendance' 
  | 'tasks' 
  | 'purchases' 
  | 'visitors'
  | 'leads-center';

export interface FieldPermission {
  fieldId:   string;
  visible:   boolean;
  editable:  boolean;
  deletable: boolean;
}

export interface SectionPermission {
  sectionId: string;
  label:     string;
  visible:   boolean;
}

export interface PermissionManifest {
  userId:   string;
  module:   AppModule;
  fields:   FieldPermission[];
  sections: SectionPermission[];
}

export interface PermissionsResponse {
  version:      string;
  role:         string;
  permissions:  string[];
  manifests?:   PermissionManifest[];
}

/**
 * GET /api/permissions/available response shape.
 *
 * The backend owns this catalogue (ALL_PERMISSIONS + the resource:action
 * model). The frontend only consumes it — see
 * lib/api/endpoints/permissions.ts `getAvailablePermissions`.
 */
export interface AvailablePermissionResource {
  resource:    Resource;
  actions:     string[];        // bare action names, e.g. 'read', 'create', 'edit-invoice'
  permissions: NewPermission[]; // full 'resource:action' strings, e.g. 'orders:read'
}

export interface AvailablePermissionsResponse {
  success:    boolean;
  permissions: NewPermission[]; // ALL_PERMISSIONS
  resources:  AvailablePermissionResource[];
}
