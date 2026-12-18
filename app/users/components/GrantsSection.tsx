'use client';

/**
 * app/users/components/GrantsSection.tsx
 *
 * Per-user permission GRANTS, layered on top of whatever the role already
 * grants. Role is the unit — changing it changes everything at once. This
 * section only adds or removes the EXTRAS.
 *
 * ── Why "extras only" is a correctness rule, not a UI convention ────────────
 *
 * Grants are stored as a strict subset of what the role does NOT already grant.
 * If role defaults were sent as grants too, then demoting someone from `sales`
 * to `viewer` would leave a stale `orders:create` grant behind and they would
 * keep a permission their new role should never have had.
 *
 * So: a permission the role already grants is shown CHECKED and DISABLED — it
 * cannot be unchecked here because removing it means changing the ROLE, which
 * is the dropdown above.
 *
 * ── Role defaults are resolved with canRole(), not ROLE_PERMISSIONS[role] ────
 *
 * canRole() short-circuits `super-admin` to true for every permission. A direct
 * `ROLE_PERMISSIONS[role]` lookup would find nothing for super-admin (it is
 * deliberately not a key in that map) and render a super-admin target as having
 * zero defaults — offering to grant permissions they already hold in full.
 * canRole is the same resolver the guard and RoleGate use, so what this dialog
 * shows always matches what the app will actually enforce.
 *
 * The permission catalogue (resources → permissions) now comes from
 * GET /api/permissions/available, falling back to the local ALL_PERMISSIONS
 * when the endpoint is unavailable, so this UI never breaks if the backend
 * hasn't shipped the route yet.
 */

import { useEffect, useMemo, useState } from 'react';
import { ALL_PERMISSIONS, canRole, type NewPermission, type Resource } from '@/lib/config/permissions';
import { permissionsApi } from '@/lib/api/endpoints/permissions';
import type { UserRole } from '@/types/user.types';
import type { AvailablePermissionResource } from '@/types/permissions';

interface GrantsSectionProps {
  /** Role of the user being edited. Decides which boxes are locked. */
  role: UserRole;
  /** Current grants — EXTRAS ONLY. */
  grants: string[];
  /** Editing your own grants would let you self-escalate. */
  disabled: boolean;
  onChange: (next: string[]) => void;
}

/** Local catalogue → {resource, actions, permissions} grouped by resource. */
function catalogueToResources(perms: readonly NewPermission[]): AvailablePermissionResource[] {
  const byResource = new Map<string, NewPermission[]>();
  for (const p of perms) {
    const [resource] = p.split(':');
    const bucket = byResource.get(resource);
    if (bucket) bucket.push(p);
    else byResource.set(resource, [p]);
  }
  return [...byResource.entries()].map(([resource, perms]) => ({
    resource: resource as Resource,
    actions: perms.map((p) => p.slice(resource.length + 1)),
    permissions: [...perms],
  }));
}

export function GrantsSection({ role, grants, disabled, onChange }: GrantsSectionProps) {
  const [resources, setResources] = useState<AvailablePermissionResource[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    permissionsApi.getAvailablePermissions()
      .then((res) => {
        if (cancelled) return;
        setResources(res.resources ?? null);
        setIsLoading(false);
      })
      .catch(() => {
        // Backend route not yet shipped (or request failed): fall back to the
        // local catalogue so the grants UI keeps working.
        setResources(catalogueToResources(ALL_PERMISSIONS));
        setIsLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const byResource = useMemo(() => resources ?? catalogueToResources(ALL_PERMISSIONS), [resources]);

  // Role defaults — what the target already has without any grant.
  const roleDefaults = useMemo(
    () => new Set(ALL_PERMISSIONS.filter((p) => canRole(role, p))),
    [role],
  );

  const toggle = (perm: NewPermission, checked: boolean) => {
    if (roleDefaults.has(perm)) return; // role-owned, not grant-owned
    onChange(
      checked ? [...grants, perm] : grants.filter((g) => g !== perm),
    );
  };

  if (isLoading) {
    return (
      <div className="col-span-2 space-y-3 pt-2 border-t border-gray-100 dark:border-gray-700">
        <div>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Extra Permissions
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Loading available permissions...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="col-span-2 space-y-3 pt-2 border-t border-gray-100 dark:border-gray-700">
      <div>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          Extra Permissions
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Grants on top of what <span className="font-medium capitalize">{role.replace('-', ' ')}</span>{' '}
          already has. Anything already granted by the role is locked — change the
          role above to alter it.
        </p>
      </div>

      <div className="max-h-[260px] overflow-y-auto pr-2 space-y-3 dialog-custom-scrollbar">
        {byResource.map(({ resource, permissions: perms }) => (
          <fieldset key={resource} className="space-y-1">
            <legend className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              {resource}
            </legend>
            {perms.map((perm) => {
              const fromRole = roleDefaults.has(perm);
              const extra = grants.includes(perm);
              const locked = fromRole || disabled;
              const action = perm.slice(resource.length + 1);
              return (
                <label
                  key={perm}
                  className={`flex items-center gap-2 text-xs ${disabled ? 'opacity-50' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={fromRole || extra}
                    disabled={locked}
                    onChange={(e) => toggle(perm, e.target.checked)}
                    className="rounded border-gray-300 disabled:cursor-not-allowed"
                  />
                  <span className={fromRole ? 'text-gray-400 dark:text-gray-500' : ''}>
                    {action}
                  </span>
                  {fromRole && (
                    <span className="text-[10px] text-gray-400 dark:text-gray-500">(role)</span>
                  )}
                </label>
              );
            })}
          </fieldset>
        ))}
      </div>

      <p className="text-[10px] text-gray-400 dark:text-gray-500">
        {grants.length} extra grant{grants.length === 1 ? '' : 's'} saved for this user.
      </p>
    </div>
  );
}
