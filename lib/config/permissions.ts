/**
 * config/permissions.ts
 *
 * System permission catalogue — the single source of truth for what can be
 * controlled. Shared byte-for-byte between the frontend and the backend.
 *
 * This file is intentionally SELF-CONTAINED: zero import statements, so the
 * same bytes typecheck in both repos. Do not add imports. Do not reference
 * app types. Pure data plus one pure function, nothing else.
 *
 * Canonical owner: backend repo (`backend/src/configs/permission/permissions.ts`).
 * Synced target:   frontend repo (`frontend/lib/config/permissions.ts`).
 *
 * HOW TO WORK ON THIS FILE (Backend & Frontend):
 *   1. Edit ONLY in the backend repo. Never edit the frontend copy directly.
 *   2. Bump the `Version:` header below on every change (CI/sync rejects unbumped edits).
 *   3. Run the local sync script so both repos stay byte-identical, then commit both.
 *   4. Zero imports, zero app types: pure data + pure functions only so the exact
 *      same bytes typecheck in both Next.js (frontend) and Node/Express (backend).
 *
 * HOW EACH SIDE USES IT:
 *   - Backend (security boundary): resolves authoritative role + per-user grants from
 *     the database/cache and enforces via `canRoleWithGrants(role, grants, need)`.
 *       Example (route):  router.put('/:deoNo', authMiddleware, casbinEnforce('orders', 'update', 'deoNo'), handler)
 *       Example (inline): canRoleWithGrants(user.role, user.permissions, 'orders:approve')
 *   - Frontend (UX only, static export): fetches effective role + grants from the
 *     backend identity endpoint (refreshes on focus, ~60s, and 403), gates UI
 *     fail-closed via `canRoleWithGrants`, and never checks role names directly.
 *       Example (UI):     if (!auth.loaded) return null;
 *                         const canCreate = canRoleWithGrants(auth.role, auth.grants, 'orders:create');
 *
 * Version: 3.2.0
 *
 * Naming convention: "<resource>:<action>"
 *   resource → the domain (orders, leads, reports, ...)
 *   action   → the verb (read, create, update, approve, export, ...)
 *
 * Check order (see canRoleWithGrants / canRole):
 *   1. no role or unknown role → deny
 *   2. effective permissions = (role === "super-admin" ? ["*"] : ROLE_PERMISSIONS[role]) ∪ grants
 *   3. effective permissions includes "*" or need → allow
 *   Otherwise → deny
 */

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

/**
 * Roles that can hold permissions in this catalogue.
 *
 * Deliberately NOT named `UserRole` — that name belongs to the Mongoose
 * entity in backend/src/types/entities/User.ts. Keeping the two separate lets
 * a role exist in the catalogue before the database accepts it.
 */
export type PermissionRole =
  | "super-admin"
  | "sales"
  | "accountant"
  | "operations"
  | "purchase-entry"
  | "viewer"
  | "admin"
  | "manager"
  | "editor";

/** All app-wide user roles (including unpersisted "public" fallback). */
export type UserRole = PermissionRole | "public";

/** Roles that can be persisted on a User document. */
export const PERSISTED_USER_ROLES: PermissionRole[] = [
  "super-admin",
  "sales",
  "accountant",
  "operations",
  "purchase-entry",
  "viewer",
];

// ---------------------------------------------------------------------------
// Single Source of Truth: RESOURCE_ACTIONS (RESOURCES × RESOURCE_ACTIONS)
// ---------------------------------------------------------------------------

/**
 * Every resource and the actions it supports.
 *
 * This is the ONLY hand-maintained catalogue in this file.
 * `Resource`, `RESOURCES`, `Permission`, `ALL_PERMISSIONS`, and
 * `LIFECYCLE_ACTIONS` are all derived from this object so they can never drift.
 */
export const RESOURCE_ACTIONS = {
  orders: [
    "read",
    "view",
    "create",
    "update",
    "edit",
    "delete",
    "approve",
    "dispatch",
    "complete",
    "cancel",
    "edit-invoice",
    "prioritize",
  ],
  purchases: ["read", "create", "update", "edit", "delete", "approve", "cancel"],
  tasks: ["read", "create", "update", "edit", "delete", "assign"],
  leads: ["read", "view", "create", "update", "edit", "delete", "convert", "export"],
  "leads-center": ["read", "claim"],
  customers: ["read", "create", "update", "edit", "delete"],
  attendance: ["read", "update"],
  visitors: ["read", "create", "update", "edit", "delete"],
  reports: ["read", "view", "export"],
  users: [
    "read",
    "manage",
  ],
  quotations: ["read", "create", "edit"],
  products: ["read", "create", "edit"],
  "sheet-history": ["read"],
  sheets: [
    "Master_List:view",
    "acierLeads:view",
    "nscLeads:view",
    "Master_List:write",
    "cache:refresh",
  ],
  refunds: ["create", "edit", "validate", "approve", "complete"],
  interakt: ["update", "create"],
} as const;

// ---------------------------------------------------------------------------
// Derived Types & Lists
// ---------------------------------------------------------------------------

/**
 * Every resource the permission system governs, derived from RESOURCE_ACTIONS.
 */
export type Resource = keyof typeof RESOURCE_ACTIONS;

/**
 * Ordered list of every resource, derived from RESOURCE_ACTIONS.
 */
export const RESOURCES = Object.keys(RESOURCE_ACTIONS) as readonly Resource[];

/**
 * Every permission string the system knows about, derived from RESOURCE_ACTIONS.
 */
export type Permission = {
  [R in Resource]: `${R}:${(typeof RESOURCE_ACTIONS)[R][number]}`;
}[Resource];

/**
 * Alias for `Permission` used by the role-axis gate layer
 * (RoleGate, useCanDo, routes, GrantsSection). Kept as a separate name so
 * the F2 type flip can replace `Permission` without touching call sites.
 */
export type NewPermission = Permission;

/**
 * Flat list of every permission, generated from RESOURCE_ACTIONS so the two
 * can never drift. Use it for the test matrix and for admin UIs.
 */
export const ALL_PERMISSIONS: Permission[] = RESOURCES.flatMap((resource) =>
  RESOURCE_ACTIONS[resource].map(
    (action) => `${resource}:${action}` as Permission,
  ),
);

/**
 * Actions that are not plain CRUD — the ones worth surfacing separately in an
 * admin UI, because they change state in a way `update` does not describe.
 *
 * Derived from RESOURCE_ACTIONS. Never hand-maintained.
 */
export const LIFECYCLE_ACTIONS: Record<Resource, readonly string[]> =
  Object.fromEntries(
    RESOURCES.map((resource) => [
      resource,
      RESOURCE_ACTIONS[resource].filter(
        (action) => !["read", "create", "update", "delete"].includes(action),
      ),
    ]),
  ) as unknown as Record<Resource, readonly string[]>;

// ---------------------------------------------------------------------------
// Role → permission grants
// ---------------------------------------------------------------------------

/**
 * Which permissions each role holds.
 *
 * Six keys, no dead keys. `super-admin` lists everything so generated matrix
 * tests see a real expectation for it — but canRole returns true for
 * super-admin before it ever reads this table, and the Casbin seeder skips
 * this row.
 *
 * Each entry is that role's COMPLETE grant set. There is no inheritance
 * between roles and no wildcards here.
 */
export const ROLE_PERMISSIONS: Record<PermissionRole, Permission[]> = {
  "super-admin": ALL_PERMISSIONS,

  sales: [
    // orders
    "orders:read",
    "orders:create",
    "orders:update",
    // purchases
    "purchases:read",
    // tasks
    "tasks:read",
    "tasks:create",
    // leads
    "leads:read",
    "leads:create",
    "leads:update",
    "leads:convert",
    "leads:export",
    // leads-center
    "leads-center:read",
    "leads-center:claim",
    // customers
    "customers:read",
    "customers:create",
    "customers:update",
    "customers:delete",
    // attendance
    "attendance:read",
    // visitors
    "visitors:read",
    "visitors:create",
    "visitors:update",
    // sheet-history
    "sheet-history:read",
    // sheets
    "sheets:Master_List:view",
    "sheets:acierLeads:view",
    "sheets:nscLeads:view",
  ],

  accountant: [
    // orders
    "orders:read",
    "orders:edit-invoice",
    "orders:complete",
    // purchases
    "purchases:read",
    "purchases:create",
    "purchases:update",
    "purchases:approve",
    // customers
    "customers:read",
    "customers:delete",
    // attendance
    "attendance:read",
    // visitors
    "visitors:read",
    "visitors:create",
    // reports
    "reports:read",
    // sheet-history
    "sheet-history:read",
    // sheets
    "sheets:Master_List:view",
    "sheets:acierLeads:view",
    "sheets:nscLeads:view",
  ],

  operations: [
    // orders
    "orders:read",
    "orders:dispatch",
    // purchases
    "purchases:read",
    "purchases:create",
    "purchases:update",
    // tasks
    "tasks:read",
    "tasks:create",
    "tasks:update",
    "tasks:assign",
    // attendance
    "attendance:read",
    "attendance:update",
    // visitors
    "visitors:read",
    "visitors:create",
    // sheet-history
    "sheet-history:read",
    // sheets
    "sheets:Master_List:view",
    "sheets:acierLeads:view",
    "sheets:nscLeads:view",
  ],

  "purchase-entry": [
    // purchases
    "purchases:read",
    "purchases:create",
    "purchases:update",
    // attendance
    "attendance:read",
    // visitors
    "visitors:read",
    "visitors:create",
  ],

  // Read-only across every resource it can see. No write verbs at all.
  viewer: [
    "orders:read",
    "purchases:read",
    "tasks:read",
    "leads:read",
    "leads-center:read",
    "customers:read",
    "attendance:read",
    "visitors:read",
    "reports:read",
    "sheet-history:read",
    // sheets
    "sheets:Master_List:view",
    "sheets:acierLeads:view",
    "sheets:nscLeads:view",
  ],
  admin: [],
  manager: [],
  editor: [],
};

// ---------------------------------------------------------------------------
// Check
// ---------------------------------------------------------------------------

/**
 * Can this role perform this permission?
 *
 * Pure — no I/O, no clock, no randomness. Safe in a hot path and trivially
 * testable. This is the reference implementation; the backend's Casbin
 * enforcer must agree with it, and the matrix test asserts that.
 *
 * Takes `string | null` rather than PermissionRole on purpose: the value
 * arrives from a Clerk session claim, which is untrusted at runtime and may
 * name a role this catalogue has never heard of. Unknown role → false.
 */
export const WILDCARD_PERMISSION = "*" as const;

/**
 * Compute effective permissions for a role + additive per-user grants.
 * Super-admin receives the explicit wildcard ("*") through the same path.
 * Unknown or null roles receive an empty set (fail-closed).
 */
export function getEffectivePermissions(
  role: string | null | undefined,
  grants: readonly string[] | null | undefined = []
): Set<string> {
  if (!role || !(role in ROLE_PERMISSIONS)) {
    return new Set();
  }
  const base: readonly string[] =
    role === "super-admin"
      ? [WILDCARD_PERMISSION]
      : ROLE_PERMISSIONS[role as PermissionRole];
  const effective = new Set<string>(base);
  if (grants) {
    for (const g of grants) {
      if (g) effective.add(g);
    }
  }
  return effective;
}

/**
 * Can this role + per-user grants perform this permission?
 * Pure — no I/O, no clock, no randomness.
 */
export function canRoleWithGrants(
  role: string | null | undefined,
  grants: readonly string[] | null | undefined,
  need: Permission
): boolean {
  const effective = getEffectivePermissions(role, grants);
  return effective.has(WILDCARD_PERMISSION) || effective.has(need);
}

/**
 * Can this role perform this permission (without per-user grants)?
 *
 * Pure — no I/O, no clock, no randomness. Safe in a hot path and trivially
 * testable.
 */
export function canRole(role: string | null | undefined, need: Permission): boolean {
  return canRoleWithGrants(role, [], need);
}
