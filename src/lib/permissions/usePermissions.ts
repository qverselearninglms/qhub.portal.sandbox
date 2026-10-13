"use client"

import { useAppStore } from "@/store"
import { UserRole } from "@/config/nav.config"

// Matches your actual Permission object shape from types/roles
export interface PermissionCheck {
  resource: string
  action: string
}

// The fee module's gates speak a vocabulary the backend has never used, and
// the mismatch made every one of them false.
//
// The API serves permissions as flat "resource.action" names — a bursary holds
// `fees.manage` and `fees.read` (PermissionSeeder) — and the store's
// resolvePermissionsByKeys splits each on the first dot, so what a bursary
// actually holds is {resource: "fees", action: "read"}. Every fee surface,
// though, asks for {resource: "fee-management", action: "view" | "manage"}.
// "fee-management" is the web's own module folder name and appears nowhere in
// the API; "view" is the web's word for the API's "read". Both terms missed,
// and can() compares both with ===, so the gates were open only to the
// super-admin bypass below — which is exactly the role the fee surfaces were
// NOT built for, and exactly why this went unseen. A bursary, whose nav home
// IS /admin/finance/fees and who holds both grants, was shown the
// no-permission fallback; so was a tenant admin.
//
// So the two vocabularies are reconciled here, at the one place can()
// resolves, rather than in two dozen call sites.
const RESOURCE_ALIASES: Record<string, string> = {
  "fee-management": "fees",
}

// Action aliases, keyed by the already-resolved (backend) resource name so one
// module's wording cannot bleed into another's.
//
// `waive` is the odd one: there is no `fees.waive` permission anywhere in the
// API. POST /fees/invoices/{invoice}/waive runs through
// InvoiceController::waive -> AuthorizesFee::requireAdmin, which checks
// `fees.manage`. Left untranslated, the Waive control would stay dead for
// every role while the endpoint behind it accepted the call, so it resolves to
// the permission the API genuinely enforces.
const ACTION_ALIASES: Record<string, Record<string, string>> = {
  fees: { view: "read", waive: "manage" },
}

/**
 * Translates a gate's requested tuple into the backend's permission
 * vocabulary. Identity for every resource and action that already matches —
 * only a name listed above is rewritten.
 *
 * Exported for the gate-resolution test, which asserts real grants against
 * real gates.
 */
export const resolvePermissionCheck = ({
  resource,
  action,
}: PermissionCheck): PermissionCheck => {
  const resolvedResource = RESOURCE_ALIASES[resource] ?? resource

  return {
    resource: resolvedResource,
    action: ACTION_ALIASES[resolvedResource]?.[action] ?? action,
  }
}

export function usePermissions() {
  const user = useAppStore((s) => s.user)
  const role = useAppStore((s) => s.activeRole)
  const permissions = user?.permissions ?? []

  // Super admin always passes every check, regardless of what's in the
  // assigned permission list — new resources (like a freshly-built module)
  // never need a catalog update just to keep working for this role.
  const isSuperAdmin = role === UserRole.SUPER_ADMIN

  const can = (check: PermissionCheck): boolean => {
    if (isSuperAdmin) return true

    const { resource, action } = resolvePermissionCheck(check)

    return permissions.some(
      (p) => p.resource === resource && p.action === action
    )
  }

  const canAll = (...checks: PermissionCheck[]): boolean =>
    isSuperAdmin || checks.every((check) => can(check))

  const canAny = (...checks: PermissionCheck[]): boolean =>
    isSuperAdmin || checks.some((check) => can(check))

  const canAccessModule = (module: string): boolean =>
    isSuperAdmin ||
    permissions.some((p) => p.module === (RESOURCE_ALIASES[module] ?? module))

  return { can, canAll, canAny, canAccessModule, role, permissions }
}
