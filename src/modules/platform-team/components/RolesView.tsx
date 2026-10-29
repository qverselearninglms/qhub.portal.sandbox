"use client"

import { useEffect, useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import apiClient from "@/lib/clients/apiClient"
import { errorMessage } from "@/lib/api-error"
import { usePlatformPermissions as useMyPermissions } from "@/lib/auth/platform-permissions"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import { relDayTimeWat } from "@/lib/datetime"
import {
  useCreateRole,
  useDeleteRole,
  usePlatformPermissions,
  usePlatformRoles,
  useUpdatePlatformUser,
  usePlatformUsers,
  useUpdateRolePermissions,
} from "@/modules/platform-team/hooks/use-platform-team"
import {
  platformTeamKeys,
  platformTeamService,
  type PlatformInvitationState,
  type PlatformTeamMember,
} from "@/modules/platform-team/services/platform-team.service"
import type {
  PlatformPermission,
  PlatformRole,
  PlatformUser,
} from "@/modules/platform-team/types"
import { useInstitutions } from "@/modules/institutions/hooks/use-institutions"
import { CompareRoles } from "@/modules/platform-team/components/CompareRoles"
import {
  MissingPermissionBanner,
  clearRefusal,
  missingPermission,
  raiseRefusal,
  reportRefusal,
  useRefusal,
} from "@/modules/platform-shared/MissingPermissionBanner"
import {
  useConfirm,
  type ConfirmRequest,
} from "@/modules/platform-shared/ConfirmProvider"
import { InviteUserDialog } from "@/modules/platform-team/components/InviteUserDialog"

type Tab = "roles" | "matrix" | "people"

/** Whose permissions the console is acting with (MI:6790). */
export type ViewAs = "you" | "ro"

/**
 * The read-only simulation's two options, verbatim (MI:6790).
 *
 * Ruling 29 (README:1522-1523) ships it as a product feature — diagnosing a
 * colleague's access is the use case — reversing D-11, which had read the
 * segment as canvas chrome and left it unbuilt.
 */
export const viewAsOptions: Array<[ViewAs, string]> = [
  ["you", "You · owner"],
  ["ro", "View as read_only"],
]

/**
 * Whether the read-only simulation is the selected option (MI:6791).
 *
 * A simulation, never a grant: the flag only ever takes a capability away
 * (`can(…) && !readOnly`), so it cannot hand anybody a write they did not
 * already hold. Nothing here touches the request path either — no call is
 * suppressed, spoofed or replayed, and the API keeps enforcing the session's
 * real permissions independently. The simulation answers "what would
 * read_only see here", and the only way it can be wrong is by refusing
 * something the API would have allowed.
 */
export function viewingAsReadOnly(viewAs: ViewAs): boolean {
  return viewAs === "ro"
}

/**
 * What the view says it is for (MI:6611-6613, platform tier).
 *
 * The counts are computed from the live permission set either way; the draft
 * spends the line on saying whose permissions these are instead, because the
 * same screen answers the same question for a tenant's own staff.
 */
export function rolesHeadline(
  roleCount: number,
  permissionCount: number,
  moduleCount: number
): string {
  return `Who on the QHub team can do what · ${roleCount} roles · ${permissionCount} permissions across ${moduleCount} modules`
}

/**
 * The same screen asked about a school's own staff (MI:6843-6844).
 *
 * Ruling 28 (README:1519-1521) makes the institution tier a read of ONE named
 * institution's own roles, out of its own database — not a shared template
 * registry, which is what D-10 had assumed. The sentence says whose
 * permissions these are for the same reason the platform one does: the two
 * tiers are segments of one screen (MI:6846), and the counts alone cannot
 * tell you which of them you are reading.
 */
export function institutionRolesHeadline(
  roleCount: number,
  permissionCount: number,
  moduleCount: number
): string {
  return `Institution-tier roles — what a tenant's own staff can do · ${roleCount} roles · ${permissionCount} permissions across ${moduleCount} modules`
}

/** Which tier of roles the console is reading (MI:6846, ruling 28). */
export type Tier = "platform" | "institution"

/**
 * The tier segment's two options, verbatim (MI:6846).
 *
 * Drawn as the first control in the header's right-hand group, ahead of the
 * read-only segment (MI:1183-1192) and so above the roles/matrix/people tabs
 * the screen is otherwise organised by: the tier says WHOSE roles are being
 * read, which is a question asked before "which view of them".
 */
export const tierOptions: Array<[Tier, string]> = [
  ["platform", "Platform tier"],
  ["institution", "Institution tier"],
]

/** The three counts a tier's headline is told with. */
export type TenantRoleCounts = {
  roles: number
  permissions: number
  modules: number
}

/**
 * The headline for the tier being read, or nothing yet.
 *
 * Null until there are counts: the drawn sentence has the three numbers baked
 * into it (MI:6843-6844), so there is no truthful way to say it before the
 * institution's own read has answered. An institution tier with no tenant
 * chosen says nothing rather than saying it about nobody.
 */
export function tierHeadline(
  tier: Tier,
  counts: TenantRoleCounts | null
): string | null {
  if (counts === null) return null

  return tier === "institution"
    ? institutionRolesHeadline(counts.roles, counts.permissions, counts.modules)
    : rolesHeadline(counts.roles, counts.permissions, counts.modules)
}

/**
 * Which tenant the institution tier is reading, or none.
 *
 * Ruling 28: the tier reads the tenant OPENED IN THE DRAWER. Entered from the
 * nav there is no tenant context, and the picker's answer is the only other
 * source — never a hand-picked default, which would quietly show one school's
 * access-control arrangement to somebody who asked about no school at all.
 */
export function resolveTenant(
  drawerTenantId: number | null,
  picked: number | null
): number | null {
  return drawerTenantId ?? picked
}

/**
 * Whether the picker row is drawn (ruling 28: "from the nav (no tenant
 * context) it shows a tenant picker first").
 *
 * Opened from the drawer the tenant is already resolved, and a picker there
 * would offer to change the subject out from under the drawer that framed it.
 */
export function showsTenantPicker(drawerTenantId: number | null): boolean {
  return drawerTenantId === null
}

/**
 * The option that means no institution has been chosen yet.
 *
 * Ruling 28 names the control and writes no string for it, and MI draws no
 * picker on this surface at all, so the string is resolved by precedence from
 * the console's own shipped required-institution select — LogTicketDialog's
 * `<option value="">Choose an institution…</option>`, with the ellipsis as one
 * character. The audit panel's "All institutions" is the other shipped
 * institution select and is the wrong one to reuse: this picker narrows
 * nothing, it names the single school being read, and "all" is not an answer
 * this read can be given.
 */
export const CHOOSE_INSTITUTION = "Choose an institution…"

/**
 * B144 §G2 — the never-set role description.
 *
 * "yet" IS THE RULING. §G2 approves the console's empty states "with 'yet'
 * where it's a never-set state", and a role that has never been described is
 * exactly that: the old "No description." read as a finding about the role
 * rather than a gap waiting to be filled.
 *
 * ONE CONSTANT FOR FOUR SITES. The sentence was inline at four places in this
 * file, which is how the four drifted apart in the first place — hoisting it
 * while touching them is what `platform-structure/drawn.ts` does for its copy.
 */
export const NO_DESCRIPTION = "No description yet."

/**
 * The tabs the tier can honestly answer (MI:6783).
 *
 * All three on the platform tier, as drawn. The institution tier withholds
 * People: this read ships member COUNTS and no member names, deliberately
 * (PlatformTenantRolesController::roles), so there is no table to draw and an
 * empty People tab would say a school has no staff. Withheld rather than
 * drawn-and-empty, and recorded as a design gap rather than filled in with a
 * sentence nobody drew.
 */
export function tierTabs(tier: Tier): Array<[Tab, string]> {
  const tabs: Array<[Tab, string]> = [
    ["roles", "Roles"],
    ["matrix", "Permission matrix"],
    ["people", "People"],
  ]

  return tier === "institution"
    ? tabs.filter(([value]) => value !== "people")
    : tabs
}

/**
 * The tab actually shown on this tier.
 *
 * Standing on People and switching tier lands on the tier's first tab rather
 * than on a blank screen. The drawn tier handler (MI:6849) resets the
 * selection and the drafts and leaves the view alone, which is exactly right
 * for the two tabs both tiers have.
 */
export function tierTab(tier: Tier, tab: Tab): Tab {
  return tierTabs(tier).some(([value]) => value === tab) ? tab : "roles"
}

/** One institution's own role, as the tier read answers it. */
export type TenantRole = {
  id: number
  name: string
  description: string | null
  memberCount: number
  permissions: string[]
  permissionIds: number[]

  /**
   * The role's `self_scoped` column (bundle 67 ruling 42, README:1564-1566),
   * when the read carries it.
   *
   * Optional, and optional on purpose: the tier read ships tenant, counts,
   * modules and roles and does NOT ship this column yet
   * (PlatformTenantRolesController::roles()). Typing it as required would make
   * every role arrive `undefined` while claiming a boolean, and the control
   * below would print one of two ruled words over nothing. Absent, the reach
   * is WITHHELD rather than guessed — except on the floor, where the two names
   * are self-scoped whatever any column says and the word is true without the
   * read. See showsSelfScope().
   */
  selfScoped?: boolean
}

/** The permission catalogue, in the module groups the matrix is drawn in. */
export type TenantRoleModule = {
  module: string | null
  permissions: PlatformPermission[]
}

/** GET /platform/tenants/{tenant}/roles, unwrapped. */
export type TenantRoles = {
  tenant: { id: number; slug: string; name: string }
  counts: TenantRoleCounts
  modules: TenantRoleModule[]
  roles: TenantRole[]
}

/**
 * A module group's heading.
 *
 * The identifiers are shown raw, the way role names are shown raw across this
 * console — they are the module names this system actually has, not the
 * title-cased sample the canvas draws over mock data. A permission with no
 * module at all sorts last and carries the console's own unmeasured dash
 * rather than an invented heading; an empty-string module is a name like any
 * other and is left to show as one.
 */
export function tenantModuleLabel(module: string | null): string {
  return module === null ? "—" : module
}

/**
 * What a read on the institution tier said went wrong, or null when it is not
 * this line's to tell.
 *
 * A refusal raises the banner that names the permission and nothing else —
 * the same division `invitationRowFailure` makes. Everything else surfaces
 * the API's own words: the 409 a still-provisioning school answers with is an
 * operator sentence the server writes, and repeating it is not copy this
 * console invented.
 *
 * BOTH of the tier's reads make this division: the roles themselves, and the
 * picker's list of schools — which is gated on a third permission again
 * (institutions.read), so the two can fail independently.
 */
export function tenantRolesFailure(error: unknown): string | null {
  if (error === null || error === undefined) return null
  if (missingPermission(error) !== null) return null

  return failureWords(error)
}

/**
 * What a failure says on this screen: the API's own words, and our own fault
 * claimed in the ONE place this file claims it.
 *
 * Two readers hand it the same error — a failed invitation row and a failed
 * tier read — and both want the same division: the backend has spent a lot of
 * care on refusals that say what to do next, and RECOVERY_LINES.FAILED is for
 * the errors that carried no words at all. One expression, so a second reader
 * cannot quietly start claiming a fault over a sentence the server did send.
 */
function failureWords(error: unknown): string {
  return errorMessage(error, RECOVERY_LINES.FAILED)
}

/**
 * One institution's own roles, read out of its own database.
 *
 * Keyed under the team module's own namespace with the tenant in the key, so
 * two institutions cannot answer each other's rows from cache. Fetched only
 * once a tenant is resolved — the read writes a TENANT_ROLES_VIEWED row to
 * the platform trail, so a fetch per keystroke would be the console
 * generating its own audit noise.
 */
function useTenantRoles(tenantId: number | null) {
  return useQuery({
    queryKey: [...platformTeamKeys.all, "tenant-roles", tenantId],
    queryFn: async () =>
      (
        await apiClient.get<{ data: TenantRoles }>(
          `/platform/tenants/${tenantId}/roles`,
          { access_token: true }
        )
      ).data,
    enabled: tenantId !== null,
    staleTime: 5 * 60 * 1000,
  })
}

/**
 * The identifier a new role gets, derived from the name as it is typed
 * (MI:5773).
 *
 * A role's name IS its identifier here — the backend enforces
 * `^[a-z][a-z0-9_]*$` — and it turns up in refusal messages and audit lines,
 * which is why the modal shows it while the name is still being typed rather
 * than rejecting the label afterwards.
 */
export function roleIdentifier(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
}

/** The identifier line under the name field, before there is one (MI:6724). */
export function roleIdentifierPreview(name: string): string {
  return roleIdentifier(name) || "—"
}

/**
 * Whether "Create and open matrix" is live (MI:5774).
 *
 * The draft's rule is: long enough, and not a role that already exists. The
 * leading-letter test is the same rule the API applies
 * (PlatformTeamController::storeRole) — offering a button that is certain to
 * come back 422 is offering something we cannot do.
 */
export function canCreateRole(name: string, roles: PlatformRole[]): boolean {
  const id = roleIdentifier(name)

  return (
    id.length > 2 &&
    /^[a-z][a-z0-9_]*$/.test(id) &&
    !roles.some((r) => r.name === id)
  )
}

/** The description a role is created with when none was typed (MI:6732). */
export function newRoleDescription(description: string): string {
  return description.trim() || "Custom role."
}

/** Whether this role can be deleted at all (MI:6569). */
export function roleDeletable(role: PlatformRole, holders: number): boolean {
  return !role.isSystem && holders === 0
}

/**
 * Why the Delete control is live or greyed, stated *under* it (MI:6584).
 *
 * The rule is said before anybody clicks, and the greyed control is still
 * drawn — a rule you can only discover by trying the thing is not a rule the
 * screen has told you.
 */
export function roleDeleteReason(role: PlatformRole, holders: number): string {
  if (role.isSystem) {
    return "Built-in · code refers to it by name — cannot be renamed or deleted"
  }

  if (holders > 0) {
    return `${holders} ${holders === 1 ? "member holds" : "members hold"} this role — remove them first`
  }

  return "No members — safe to delete"
}

/** How much a role grants, as the card puts it (MI:6577). */
export function rolePermissionCount(
  role: PlatformRole,
  permissionCount: number
): string {
  return role.isSuperuser
    ? "All permissions"
    : `${role.permissions.length} of ${permissionCount} permissions`
}

/** Who holds it, or that nobody does (MI:6579). */
export function roleHolderNames(names: string[]): string {
  return names.join(", ") || "Nobody holds this role"
}

/**
 * Deleting a role goes through the shared confirm (MI:6587-6591).
 *
 * The body answers the two things a reader fears: that somebody loses access
 * now, and that the record of what this role once granted goes with it.
 */
export function deleteRoleConfirm(roleName: string): ConfirmRequest {
  return {
    title: `Delete the ${roleName} role?`,
    body: "No one holds it, so nobody loses access. The role and its permission set are removed; grants it made in the past remain in the audit history.",
    label: "Delete role",
    danger: true,
  }
}

/**
 * Roles and permissions, lifted from the draft.
 *
 * Three views over one set of data: the roles as cards, the permission matrix
 * with an explicit save, and the people holding them.
 *
 * Refusals name the exact permission that is missing rather than saying "not
 * allowed" — somebody who knows which box to tick can get unblocked without
 * asking anybody.
 *
 * "View as read_only" (MI:6790-6798) is a SIMULATION, never a grant. It drops
 * this session's write capabilities on this screen so the refusals an actual
 * read_only account would hit are the ones drawn back — it never adds one,
 * never suppresses or rewrites a request, and the API keeps enforcing the
 * session's real permissions whatever the segment says.
 */
export function RolesView({
  tenantId: drawerTenantId = null,
}: {
  /**
   * The institution the drawer has open, when this view is opened from inside
   * one (ruling 28). From the nav there is none, and the institution tier
   * asks for one with the picker instead.
   */
  tenantId?: number | null
} = {}) {
  const { can } = useMyPermissions()
  // Held rather than fetched: the simulation is a local lens over what this
  // session already holds, so switching it sends nothing.
  const [viewAs, setViewAs] = useState<ViewAs>("you")
  const readOnly = viewingAsReadOnly(viewAs)
  const canManage = can("roles.manage") && !readOnly
  // The people table writes through POST/PATCH /platform/team, which the API
  // gates on team.manage — a different permission from the one the roles and
  // the matrix need, and held by different people.
  const canManageTeam = can(peoplePermission) && !readOnly

  const [heldTab, setTab] = useState<Tab>("roles")
  // Which tier's roles are being read (MI:6846). Held, never fetched: the
  // platform tier and one school's tier are two different reads, and the
  // segment chooses between them rather than filtering one of them.
  const [tier, setTier] = useState<Tier>("platform")
  const tab = tierTab(tier, heldTab)
  const [openRoleId, setOpenRoleId] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  // Held here rather than inside People: the invitation opens from the page
  // header (MI:1080-1083), which is drawn above all three tabs.
  const [inviting, setInviting] = useState(false)

  // Read from the shared store rather than held here: a refusal can come from
  // any mutation on this view, and one banner should answer all of them.
  const refused = useRefusal()

  const { data: roles, isPending } = usePlatformRoles()
  const { data: catalog } = usePlatformPermissions()
  const { data: users } = usePlatformUsers()

  const permissionCount = useMemo(
    () => Object.values(catalog ?? {}).flat().length,
    [catalog]
  )
  const moduleCount = Object.keys(catalog ?? {}).length

  // The institution tier's tenant: the drawer's, or the one the picker names.
  // Held per-tier rather than per-view so a round trip to the platform tier
  // and back does not throw away the school that was being read.
  const [pickedTenantId, setPickedTenantId] = useState<number | null>(null)
  const tenantId = resolveTenant(drawerTenantId, pickedTenantId)
  const tierTenantId = tier === "institution" ? tenantId : null

  const tenantRoles = useTenantRoles(tierTenantId)

  // A refusal on this read raises the same banner every other refusal on this
  // screen raises, naming the permission the API named — team.read when the
  // surface itself is shut, tenant_data.read when it is the school's own
  // records that are. reportRefusal ignores anything that is not a refusal.
  useEffect(() => {
    if (tenantRoles.error) reportRefusal(tenantRoles.error)
  }, [tenantRoles.error])

  const tenantFailure = tenantRolesFailure(tenantRoles.error)

  // The counts the headline is told with: computed from the live permission
  // set on the platform tier, and server-computed on the institution tier so
  // the sentence and the matrix under it cannot disagree.
  const counts: TenantRoleCounts | null =
    tier === "institution"
      ? (tenantRoles.data?.counts ?? null)
      : {
          roles: roles?.length ?? 0,
          permissions: permissionCount,
          modules: moduleCount,
        }

  const headline = tierHeadline(tier, counts)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h1
            style={{
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: "-0.015em",
              color: "var(--txt)",
              margin: 0,
            }}
          >
            Roles &amp; Permissions
          </h1>
          {headline !== null && (
            <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
              {headline}
            </div>
          )}
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          {/* The tier segment, first of the header's right-hand controls as
              drawn (MI:1183-1186) and so above the tabs: whose roles these
              are is asked before which view of them. Its own drawn metrics,
              not the tab segment's. */}
          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 11,
              padding: 3,
              width: "fit-content",
            }}
          >
            {tierOptions.map(([value, label]) => {
              const active = tier === value

              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setTier(value)
                    // The drawn handler (MI:6849) clears the selected role
                    // and every draft on the switch. It has to: a role id
                    // from one tier names a different role on the other —
                    // the platform's roles live in QHub's database and a
                    // school's live in its own.
                    setOpenRoleId(null)
                  }}
                  style={{
                    fontSize: 12.5,
                    fontWeight: active ? 600 : 400,
                    color: active ? "var(--txt)" : "var(--txt3)",
                    background: active ? "var(--card)" : "transparent",
                    boxShadow: active ? "var(--shadow-sm)" : "none",
                    padding: "8px 15px",
                    borderRadius: 9,
                    border: "none",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    fontFamily: "inherit",
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>

          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 12,
              padding: 3,
              width: "fit-content",
            }}
          >
            {tierTabs(tier).map(([value, label]) => (
              <Segment
                key={value}
                label={label}
                active={tab === value}
                onClick={() => setTab(value)}
              />
            ))}
          </div>

          {/* The read-only simulation, drawn in the header beside the write
              controls it takes away (MI:1188-1192). Its own smaller segment,
              as drawn — not the tab segment's size. */}
          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 10,
              padding: 3,
              width: "fit-content",
            }}
          >
            {viewAsOptions.map(([value, label]) => {
              const active = viewAs === value

              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setViewAs(value)
                    // The draft clears the refusal on the switch (MI:6792):
                    // it answered a press made as somebody else.
                    clearRefusal()

                    // Neither dialog survives the switch into the simulation.
                    // Both are live write paths, and a simulation that leaves
                    // one open is a grant — decided by precedence from the
                    // ruling itself ("everything visible, nothing editable",
                    // README:267-269), which the draft's own handler does not
                    // reach because it opens no dialog.
                    if (viewingAsReadOnly(value)) {
                      setCreating(false)
                      setInviting(false)
                    }
                  }}
                  style={{
                    fontSize: 12,
                    fontWeight: active ? 600 : 400,
                    color: active ? "var(--txt)" : "var(--txt3)",
                    background: active ? "var(--card)" : "transparent",
                    boxShadow: active ? "var(--shadow-sm)" : "none",
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: "none",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    fontFamily: "inherit",
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>

          {/* Both write controls belong to the platform tier and are drawn
              only there. They write QHub's OWN roles and accounts (POST
              /platform/roles, POST /platform/team), so offering them while a
              school's roles are on screen would say a school's role was
              about to be created and create one of ours instead. The
              institution tier is a read in this slice; its editor is a
              separate slice with a write path of its own. */}
          {tier === "platform" && (
            <>
              {/* The invitation opens from the header (MI:1080-1083), beside New
              role, rather than from the People tab alone — the drawn People
              card starts at its column headers. Ghost, where New role is
              accent: one of them is the page's work.

              Refused by name like every other control here. The draft's
              handler names `staff.invite`, which is not a permission this
              platform has; the write it opens is POST /platform/team, gated
              on `team.manage` (routes/api/platform.php), so that is the
              permission the refusal can honestly name. */}
              <button
                type="button"
                onClick={() =>
                  attemptPeopleChange(canManageTeam, raiseRefusal, () =>
                    setInviting(true)
                  )
                }
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  border: "1px solid var(--line-strong)",
                  background: "var(--card)",
                  color: "var(--txt2)",
                  fontSize: 13.5,
                  fontWeight: 500,
                  padding: "11px 18px",
                  borderRadius: 11,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "inherit",
                }}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="9" cy="8" r="3.5" />
                  <path d="M3.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" />
                  <path d="M18 8v6M15 11h6" />
                </svg>
                Invite user
              </button>

              {/* Drawn for everybody (MI:1084-1087). A read-only account gets the
              refusal that names the permission, not a control that was never
              there to ask about. */}
              <button
                type="button"
                onClick={() => {
                  if (!canManage) {
                    raiseRefusal("roles.manage")

                    return
                  }

                  setCreating(true)
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  background: "var(--accent)",
                  border: "1px solid var(--accent)",
                  color: "#fff",
                  fontSize: 13.5,
                  fontWeight: 500,
                  padding: "11px 18px",
                  borderRadius: 11,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "inherit",
                }}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
                New role
              </button>
            </>
          )}
        </div>
      </div>

      {inviting && <InviteUserDialog onClose={() => setInviting(false)} />}

      {creating && (
        <NewRoleDialog
          roles={roles ?? []}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            // "Create and open matrix" — the role starts with no permissions,
            // so the matrix is where the work actually is (MI:6733).
            setOpenRoleId(id)
            setTab("matrix")
          }}
        />
      )}

      {/* A refusal names the permission it wanted, and sits above the tabs
          where the action was attempted rather than vanishing as a toast. */}
      {refused !== null && (
        <MissingPermissionBanner
          permission={refused}
          onDismiss={clearRefusal}
        />
      )}

      {!canManage && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: "var(--accent-soft)",
            border: "1px solid var(--accent-brd)",
            borderRadius: 12,
            padding: "11px 16px",
            fontSize: 12.5,
            color: "var(--txt2)",
          }}
        >
          Read-only — this account holds{" "}
          <span className="qhub-mono" style={{ fontSize: 11.5 }}>
            roles.read
          </span>{" "}
          only. Everything is visible; nothing is editable.
        </div>
      )}

      {tier === "platform" && isPending && <Empty>Loading…</Empty>}

      {tier === "platform" && tab === "roles" && roles && (
        <>
          <RoleCards
            roles={roles}
            users={users ?? []}
            canManage={canManage}
            permissionCount={permissionCount}
            onOpenMatrix={(id) => {
              setOpenRoleId(id)
              setTab("matrix")
            }}
          />

          {/* Beneath the cards, as drawn — the comparison is the question you
              ask after reading them, not instead of. */}
          <CompareRoles roles={roles} catalog={catalog ?? {}} />
        </>
      )}

      {tier === "platform" && tab === "matrix" && roles && catalog && (
        <Matrix
          roles={roles}
          catalog={catalog}
          users={users ?? []}
          canManage={canManage}
          openRoleId={openRoleId ?? roles[0]?.id ?? null}
          onSelectRole={setOpenRoleId}
        />
      )}

      {tier === "platform" && tab === "people" && (
        <People
          users={users ?? []}
          roles={roles ?? []}
          canManageTeam={canManageTeam}
        />
      )}

      {/* The institution tier (ruling 28). The picker row sits above the
          matrix, and until it has been answered the screen shows NOTHING
          below it: a default institution would be this console reading a
          school's access-control arrangement because somebody opened a
          screen, which is not the same as somebody asking about that
          school. */}
      {tier === "institution" && (
        <>
          {showsTenantPicker(drawerTenantId) && (
            <TenantPicker
              value={pickedTenantId}
              onChange={(id) => {
                setPickedTenantId(id)
                setOpenRoleId(null)
              }}
            />
          )}

          {tenantId !== null && tenantRoles.isPending && (
            <Empty>Loading…</Empty>
          )}

          {tenantFailure !== null && <Empty>{tenantFailure}</Empty>}

          {tenantRoles.data && tab === "roles" && (
            <TenantRoleCards
              roles={tenantRoles.data.roles}
              permissionCount={tenantRoles.data.counts.permissions}
              onOpenMatrix={(id) => {
                setOpenRoleId(id)
                setTab("matrix")
              }}
            />
          )}

          {tenantRoles.data && tab === "matrix" && (
            <TenantMatrix
              roles={tenantRoles.data.roles}
              modules={tenantRoles.data.modules}
              openRoleId={openRoleId ?? tenantRoles.data.roles[0]?.id ?? null}
              onSelectRole={setOpenRoleId}
            />
          )}
        </>
      )}
    </div>
  )
}

// --- Roles ------------------------------------------------------------------

function RoleCards({
  roles,
  users,
  canManage,
  permissionCount,
  onOpenMatrix,
}: {
  roles: PlatformRole[]
  users: PlatformUser[]
  canManage: boolean
  permissionCount: number
  onOpenMatrix: (id: number) => void
}) {
  const remove = useDeleteRole()
  const confirm = useConfirm()

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(330px, 1fr))",
        gap: 14,
      }}
    >
      {roles.map((role) => {
        const holders = users.filter((u) =>
          u.roles.some((r) => r.id === role.id)
        )

        // Built-in roles are never deletable, and a custom role with members
        // is not either — the draft states both reasons under the control
        // rather than letting somebody find out by clicking.
        const deletable = roleDeletable(role, holders.length)
        const reason = roleDeleteReason(role, holders.length)

        return (
          <div
            key={role.id}
            style={{
              background: "var(--card)",
              borderRadius: 18,
              boxShadow: "var(--shadow-card)",
              padding: "20px 22px",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                className="qhub-mono"
                style={{ fontSize: 14, fontWeight: 600, color: "var(--txt)" }}
              >
                {role.name}
              </div>
              <Badge
                tone={
                  role.isSystem
                    ? { c: "var(--txt3)", bg: "var(--panel)" }
                    : { c: "var(--series2)", bg: "var(--warn-bg)" }
                }
              >
                {role.isSystem ? "BUILT-IN" : "CUSTOM"}
              </Badge>
              {role.isSuperuser && (
                <Badge tone={{ c: "var(--neg)", bg: "var(--neg-bg)" }}>
                  SUPERUSER
                </Badge>
              )}
            </div>

            <div
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                lineHeight: 1.5,
                minHeight: 38,
              }}
            >
              {role.description ?? NO_DESCRIPTION}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                fontSize: 12.5,
                color: "var(--txt3)",
              }}
            >
              <div style={{ fontWeight: 500, color: "var(--txt)" }}>
                {rolePermissionCount(role, permissionCount)}
              </div>
              <div>
                {holders.length} member{holders.length === 1 ? "" : "s"}
              </div>
            </div>

            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {roleHolderNames(holders.map((h) => h.username))}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginTop: 4,
              }}
            >
              <Ghost onClick={() => onOpenMatrix(role.id)}>
                Open in matrix
              </Ghost>
              {/* Drawn for every role but the superuser, greyed when the rule
                  under it says no (MI:1133-1135). */}
              {!role.isSuperuser && (
                <Ghost
                  tone={deletable ? "danger" : "muted"}
                  onClick={() => {
                    if (!canManage) {
                      raiseRefusal("roles.manage")

                      return
                    }

                    if (!deletable) return

                    void confirm(deleteRoleConfirm(role.name)).then((ok) => {
                      if (ok) remove.mutate(role.id)
                    })
                  }}
                >
                  Delete
                </Ghost>
              )}
            </div>

            <div
              style={{ fontSize: 11, color: "var(--txt4)", lineHeight: 1.45 }}
            >
              {reason}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/**
 * Creating a custom role, lifted from the draft (MI:4304-4321).
 *
 * It asks for a name and a sentence and nothing else: the permissions are
 * granted in the matrix, which is where the consequences are visible, and the
 * button says so. Superuser is a bypass flag the API will not set from here,
 * which the modal states rather than offering a switch that does nothing.
 */
function NewRoleDialog({
  roles,
  onClose,
  onCreated,
}: {
  roles: PlatformRole[]
  onClose: () => void
  onCreated: (roleId: number) => void
}) {
  const create = useCreateRole()

  const [name, setName] = useState("")
  const [description, setDescription] = useState("")

  const ready = canCreateRole(name, roles) && !create.isPending

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(8,12,18,.45)",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="New role"
        style={{
          position: "relative",
          width: 480,
          maxWidth: "calc(94vw / var(--zoom))",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 26,
          color: "var(--txt)",
        }}
      >
        <div
          style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.015em" }}
        >
          New role
        </div>
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          Starts with no permissions — you grant them in the matrix next.
          Superuser cannot be granted to a new role.
        </div>

        <div style={{ ...dialogLabel, marginTop: 20 }}>NAME</div>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Onboarding team"
          maxLength={40}
          style={{ ...dialogField, fontSize: 13.5 }}
        />
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 7 }}>
          Identifier:{" "}
          <span
            className="qhub-mono"
            style={{ fontSize: 11, color: "var(--txt2)" }}
          >
            {roleIdentifierPreview(name)}
          </span>{" "}
          — appears in refusal messages and logs.
        </div>

        <div style={{ ...dialogLabel, marginTop: 16 }}>DESCRIPTION</div>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What this role is for — colleagues read this when granting it"
          maxLength={200}
          style={dialogField}
        />

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 22,
            paddingTop: 16,
            borderTop: "1px solid var(--line)",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              border: "1px solid var(--line-strong)",
              background: "transparent",
              color: "var(--txt2)",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "8px 14px",
              borderRadius: 10,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={() =>
              create.mutate(
                {
                  name: roleIdentifier(name),
                  description: newRoleDescription(description),
                },
                {
                  onSuccess: (created) => {
                    onCreated(created.data.id)
                    onClose()
                  },
                  /*
                   * A refusal raises the banner and says nothing else — and
                   * the banner sits on the page underneath, which this overlay
                   * covers. Left open, the dialog reads as a button that does
                   * nothing. Any other failure keeps it open: its toast
                   * portals above this, and the name is still there to fix.
                   */
                  onError: (error) => {
                    if (missingPermission(error) !== null) onClose()
                  },
                }
              )
            }
            style={{
              border: "none",
              background: ready ? "var(--accent)" : "var(--line-strong)",
              color: ready ? "#fff" : "var(--txt4)",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "8px 16px",
              borderRadius: 10,
              cursor: ready ? "pointer" : "not-allowed",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            Create and open matrix
          </button>
        </div>
      </div>
    </div>
  )
}

const dialogLabel: React.CSSProperties = {
  fontSize: 11,
  letterSpacing: ".07em",
  color: "var(--txt4)",
  marginBottom: 8,
}

const dialogField: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "10px 13px",
  fontSize: 13,
  color: "var(--txt)",
  // No inline `outline`: the ruled ring — "2px accent outline, 2px offset"
  // (bundle 65 ruling #8, README:1418-1419) — is a stylesheet rule in
  // platform-tokens.css, and an inline outline beats it outright. One object, 2
  // fields, one deletion.
  fontFamily: "inherit",
}

// --- Matrix -----------------------------------------------------------------

/**
 * How much of a module a role holds, as the module header counts it
 * (MI:6636).
 *
 * Spelled "of" rather than a slash: the header is read aloud as often as it is
 * scanned, and "3/5" reads as a fraction of something rather than three of the
 * five things listed underneath it.
 */
export function moduleGrantedCount(granted: number, total: number): string {
  return `${granted} of ${total}`
}

/** The chevron a module header carries, shut or open (MI:6639). */
export function moduleChevron(collapsed: boolean): string {
  return collapsed ? "›" : "⌄"
}

/**
 * The chip a module header carries while it holds unsaved toggles (MI:6644).
 *
 * This is what stops a collapsed module hiding work: the count sits in the
 * header, which is the part that survives the collapse, so shutting a module
 * can never make an unsaved change disappear from the screen.
 */
export function moduleUnsavedChip(changed: number): string {
  return `${changed} unsaved`
}

/**
 * Whether a permission survives the search box (MI:6635).
 *
 * The identifier and the sentence under it are both searched — somebody who
 * remembers "refund" but not `billing.refund` finds it either way.
 */
export function permissionMatches(
  permission: { name: string; description?: string | null },
  query: string
): boolean {
  const wanted = query.trim().toLowerCase()

  if (wanted === "") return true

  return `${permission.name} ${permission.description ?? ""}`
    .toLowerCase()
    .includes(wanted)
}

/**
 * The permissions the draft has actually moved (MI:5769).
 *
 * Symmetric difference, not "has a draft": ticking a box and unticking it
 * again leaves nothing to save, and the counted bar has to agree with that or
 * it asks people to save a change they already undid.
 */
export function permissionChanges(
  saved: number[],
  draft: number[] | null
): number[] {
  if (draft === null) return []

  const before = new Set(saved)
  const after = new Set(draft)

  return [...new Set([...saved, ...draft])].filter(
    (id) => before.has(id) !== after.has(id)
  )
}

/** One box ticked or unticked in the draft (MI:6658-6665). */
export function togglePermission(base: number[], id: number): number[] {
  return base.includes(id) ? base.filter((x) => x !== id) : [...base, id]
}

/**
 * The sticky bar's line, counted (MI:6672).
 *
 * The count is the point: "unsaved changes" alone leaves somebody hunting
 * through collapsed modules to find out how much they are about to save.
 */
export function matrixDirtyText(changes: number): string {
  return `${changes} unsaved change${changes === 1 ? "" : "s"} · nothing applies until you save`
}

/** Who holds the role, counted (MI:6680). */
export function roleMemberCount(holders: number): string {
  if (holders === 0) return "Nobody holds this role"

  if (holders === 1) return "1 person holds this role"

  return `${holders} people hold this role`
}

/**
 * What saving does to them (MI:6681).
 *
 * Empty when there is nobody to warn about, and empty for a superuser whose
 * boxes are not editable in the first place — a warning about a save that
 * cannot happen teaches people to ignore warnings.
 */
export function roleMemberWarning(
  holders: number,
  isSuperuser: boolean
): string {
  if (holders === 0 || isSuperuser) return ""

  return `Saving changes what ${holders === 1 ? "this person" : "these people"} can do, immediately.`
}

/** The initials a member's avatar carries (MI:6679). */
export function memberInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0] ?? "")
    .join("")
    .replace(".", "")
    .slice(0, 2)
    .toUpperCase()
}

/**
 * The name a member row shows.
 *
 * The account's own name where it has one, and the username where it does not
 * — an invitation that has never been accepted carries no first or last name,
 * and a blank line beside an avatar names nobody.
 */
export function memberName(user: {
  firstName: string | null
  lastName: string | null
  username: string
}): string {
  const full = [user.firstName, user.lastName]
    .filter((part): part is string => part !== null && part.trim() !== "")
    .join(" ")

  return full === "" ? user.username : full
}

/**
 * When a member was last here, on the Lagos clock every other date on this
 * console reads.
 *
 * "—" when they have never signed in: unmeasured is a dash, not a guess and
 * not an empty cell that reads as a rendering fault.
 */
export function memberLastSeen(lastLoginAt: string | null, now?: Date): string {
  if (lastLoginAt === null) return "—"

  return relDayTimeWat(lastLoginAt, now) || "—"
}

function Matrix({
  roles,
  catalog,
  users,
  canManage,
  openRoleId,
  onSelectRole,
}: {
  roles: PlatformRole[]
  catalog: Record<
    string,
    Array<{ id: number; name: string; description?: string | null }>
  >
  users: PlatformUser[]
  canManage: boolean
  openRoleId: number | null
  onSelectRole: (id: number) => void
}) {
  const role = roles.find((r) => r.id === openRoleId) ?? roles[0]
  const save = useUpdateRolePermissions()

  const [pending, setDraft] = useState<number[] | null>(null)
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [query, setQuery] = useState("")

  // MI:6792 empties rpDraft on EVERY press of either option, so unsaved ticks
  // are gone in both directions — entering the simulation and leaving it — and
  // the operator never comes back out to a save bar they had forgotten was
  // standing. Adjusted during render rather than in an effect: the draft is
  // derived from who the view is acting as, and react-hooks/set-state-in-effect
  // rejects the effect form.
  const [lastCanManage, setLastCanManage] = useState(canManage)

  if (lastCanManage !== canManage) {
    setLastCanManage(canManage)
    setDraft(null)
  }

  // Belt to that brace, and the part that is load-bearing for the simulation:
  // nothing is pending while a read_only account is being simulated — or while
  // the account is genuinely read-only — so the save bar can never be left
  // standing with a live Save in it, not even on the render React throws away
  // while the reset above takes effect.
  const draft = canManage ? pending : null

  const saved = role?.permissionIds ?? []
  const current = draft ?? saved

  // Counted, not a boolean: the bar, the module chips and the row badges all
  // read off the same set, so they can never disagree about what is pending.
  const changes = permissionChanges(saved, draft)
  const dirty = changes.length > 0

  const searching = query.trim() !== ""

  const holders = users.filter((u) => u.roles.some((r) => r.id === role?.id))
  const warning = roleMemberWarning(holders.length, role?.isSuperuser ?? false)

  if (!role) return <Empty>No roles yet.</Empty>

  return (
    <>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {roles.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => {
              onSelectRole(r.id)
              setDraft(null)
            }}
            className="qhub-mono"
            style={{
              fontSize: 11.5,
              color: r.id === role.id ? "var(--accent)" : "var(--txt2)",
              border: `1px solid ${r.id === role.id ? "var(--accent)" : "var(--line-strong)"}`,
              background:
                r.id === role.id ? "var(--accent-soft)" : "transparent",
              padding: "6px 12px",
              borderRadius: 999,
              cursor: "pointer",
              fontFamily: "var(--font-mono), monospace",
            }}
          >
            {r.name}
          </button>
        ))}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 2.1fr) minmax(280px, 1fr)",
          gap: 14,
          alignItems: "start",
        }}
      >
        <div
          style={{
            background: "var(--card)",
            borderRadius: 18,
            boxShadow: "var(--shadow-card)",
            overflow: "hidden",
          }}
        >
          {/* The role being edited, named at the top of the thing being
              edited, and the search that finds a permission without scrolling
              twenty-six of them (MI:1186-1194). */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "18px 22px 0",
            }}
          >
            <div
              className="qhub-mono"
              style={{ fontSize: 15, fontWeight: 600, color: "var(--txt)" }}
            >
              {role.name}
            </div>
            <Badge
              tone={
                role.isSystem
                  ? { c: "var(--txt3)", bg: "var(--panel)" }
                  : { c: "var(--series2)", bg: "var(--warn-bg)" }
              }
            >
              {role.isSystem ? "BUILT-IN" : "CUSTOM"}
            </Badge>

            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: "var(--panel)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "7px 12px",
                width: 220,
                boxSizing: "border-box",
              }}
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--txt4)"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a permission…"
                aria-label="Find a permission"
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: "transparent",
                  // Drawn borderless inside the bordered search box, so the
                  // ruled ring — "2px accent outline, 2px offset" (bundle 65
                  // ruling #8, README:1418-1419) — is the only focus state this
                  // field has, and the inline `outline: "none"` that sat here
                  // beat it outright. The border stays gone; the defeat does
                  // not.
                  border: "none",
                  fontSize: 12.5,
                  color: "var(--txt)",
                  fontFamily: "inherit",
                }}
              />
            </div>
          </div>

          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              padding: "6px 22px 14px",
            }}
          >
            {role.description ?? NO_DESCRIPTION}
          </div>

          {/* Superuser renders no checkboxes at all. It is a bypass flag, not
              a set of grants — drawing 26 ticked boxes would imply somebody
              could untick one and take something away, and they cannot. */}
          {role.isSuperuser ? (
            <div
              style={{
                margin: "0 22px 22px",
                border: "1px solid var(--line-strong)",
                borderRadius: 14,
                background: "var(--panel)",
                padding: 22,
                display: "flex",
                gap: 16,
                alignItems: "flex-start",
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  flex: "0 0 44px",
                  borderRadius: 12,
                  background: "var(--neg-bg)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--neg)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" />
                </svg>
              </div>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 600 }}>
                  This role bypasses permission checks.
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--txt2)",
                    lineHeight: 1.6,
                    marginTop: 6,
                    maxWidth: 520,
                  }}
                >
                  Owner holds everything — including permissions added later.
                  There is nothing to tick or untick: it is not a set of grants,
                  it is a flag the checks step around. To limit what someone can
                  do, give them a different role instead.
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--txt4)",
                    marginTop: 8,
                  }}
                >
                  Superuser cannot be granted to any other role.
                </div>
              </div>
            </div>
          ) : (
            Object.entries(catalog).map(([module, permissions]) => {
              const matching = permissions.filter((p) =>
                permissionMatches(p, query)
              )

              // A search opens every module it hit: a match sitting inside a
              // shut module is a match nobody can see. A module it missed
              // entirely is out of the way rather than an empty header.
              if (searching && matching.length === 0) return null

              const isCollapsed = !searching && collapsed.includes(module)
              const granted = permissions.filter((p) =>
                current.includes(p.id)
              ).length
              const moduleChanges = permissions.filter((p) =>
                changes.includes(p.id)
              ).length

              return (
                <div
                  key={module}
                  style={{ borderTop: "1px solid var(--line2)" }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsed((prev) =>
                        prev.includes(module)
                          ? prev.filter((m) => m !== module)
                          : [...prev, module]
                      )
                    }
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      width: "100%",
                      textAlign: "left",
                      padding: "12px 22px",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 13.5,
                        fontWeight: 600,
                        color: "var(--txt)",
                        textTransform: "capitalize",
                      }}
                    >
                      {module}
                    </span>
                    <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                      {moduleGrantedCount(granted, permissions.length)}
                    </span>

                    {/* In the header, so shutting the module cannot hide the
                        fact that it holds work (MI:1206-1208). */}
                    {moduleChanges > 0 && (
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 600,
                          color: "var(--series2)",
                          background: "var(--warn-bg)",
                          padding: "3px 9px",
                          borderRadius: 999,
                        }}
                      >
                        {moduleUnsavedChip(moduleChanges)}
                      </span>
                    )}

                    <span
                      style={{
                        marginLeft: "auto",
                        color: "var(--txt4)",
                        fontSize: 14,
                      }}
                    >
                      {moduleChevron(isCollapsed)}
                    </span>
                  </button>

                  {!isCollapsed &&
                    matching.map((p) => {
                      const on = current.includes(p.id)
                      const changed = changes.includes(p.id)

                      return (
                        <button
                          key={p.id}
                          type="button"
                          role="checkbox"
                          aria-checked={on}
                          onClick={() => {
                            // Drawn and clickable for everybody: a read-only
                            // account gets the refusal that names the
                            // permission, not a control that was never there
                            // to ask about (MI:6656-6657).
                            if (!canManage) {
                              raiseRefusal("roles.manage")

                              return
                            }

                            setDraft((prev) =>
                              togglePermission(prev ?? saved, p.id)
                            )
                          }}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 14,
                            width: "100%",
                            textAlign: "left",
                            padding: "10px 22px 10px 34px",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          <span
                            style={{
                              width: 18,
                              height: 18,
                              flex: "0 0 18px",
                              marginTop: 2,
                              boxSizing: "border-box",
                              borderRadius: 5,
                              border: `1.5px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                              background: on ? "var(--accent)" : "transparent",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <svg
                              style={{ opacity: on ? 1 : 0 }}
                              width="11"
                              height="11"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="#fff"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M4 12l5 5L20 6" />
                            </svg>
                          </span>

                          <span style={{ minWidth: 0, flex: 1 }}>
                            <span
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              {/* The draft draws a human name beside the mono
                                  identifier. /platform/permissions carries no
                                  such label — the catalogue is the identifier,
                                  its resource and action, and a sentence — so
                                  the identifier stands in the name's place
                                  rather than a label the server would not
                                  recognise. */}
                              <span
                                className="qhub-mono"
                                style={{
                                  fontSize: 13,
                                  fontWeight: 500,
                                  color: "var(--txt)",
                                }}
                              >
                                {p.name}
                              </span>
                              {changed && (
                                <span
                                  style={{
                                    fontSize: 9.5,
                                    fontWeight: 600,
                                    letterSpacing: ".06em",
                                    color: "var(--series2)",
                                    background: "var(--warn-bg)",
                                    padding: "2px 7px",
                                    borderRadius: 6,
                                  }}
                                >
                                  UNSAVED
                                </span>
                              )}
                            </span>

                            {p.description != null &&
                              p.description.trim() !== "" && (
                                <span
                                  style={{
                                    display: "block",
                                    fontSize: 12,
                                    color: "var(--txt3)",
                                    marginTop: 2,
                                  }}
                                >
                                  {p.description}
                                </span>
                              )}
                          </span>
                        </button>
                      )
                    })}
                </div>
              )
            })
          )}

          {dirty && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "14px 22px",
                background: "var(--warn-bg)",
                borderTop: "1px solid var(--line2)",
                position: "sticky",
                bottom: 0,
              }}
            >
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: "var(--txt)",
                }}
              >
                {matrixDirtyText(changes.length)}
              </div>
              <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  style={{
                    border: "1px solid var(--line-strong)",
                    color: "var(--txt2)",
                    fontSize: 12.5,
                    fontWeight: 500,
                    padding: "8px 14px",
                    borderRadius: 10,
                    cursor: "pointer",
                    background: "var(--card)",
                    fontFamily: "inherit",
                  }}
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    // The last write on this tab, refused by name like the
                    // boxes above it: the bar is already unreachable under the
                    // simulation, and this is what makes that a rule rather
                    // than a consequence of how the draft is cleared.
                    if (!canManage) {
                      raiseRefusal("roles.manage")

                      return
                    }

                    save.mutate(
                      { roleId: role.id, permissionIds: current },
                      { onSuccess: () => setDraft(null) }
                    )
                  }}
                  disabled={save.isPending}
                  style={{
                    background: "var(--accent)",
                    color: "#fff",
                    fontSize: 12.5,
                    fontWeight: 500,
                    padding: "8px 16px",
                    borderRadius: 10,
                    border: "none",
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  Save changes
                </button>
              </div>
            </div>
          )}
        </div>

        <div
          style={{
            background: "var(--card)",
            borderRadius: 18,
            boxShadow: "var(--shadow-card)",
            padding: "18px 20px",
          }}
        >
          <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--txt)" }}>
            Who holds {role.name}
          </div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 3 }}>
            {roleMemberCount(holders.length)}
          </div>

          {/* Beside the boxes, not behind a confirm: the consequence of a save
              is read while the boxes are being ticked (MI:1258-1260). */}
          {warning !== "" && (
            <div
              style={{
                fontSize: 11.5,
                color: "var(--series2)",
                background: "var(--warn-bg)",
                borderRadius: 9,
                padding: "8px 11px",
                marginTop: 10,
                lineHeight: 1.45,
              }}
            >
              {warning}
            </div>
          )}

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
              marginTop: 12,
            }}
          >
            {holders.map((h) => {
              const name = memberName(h)

              return (
                <div
                  key={h.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 6px",
                    borderRadius: 10,
                  }}
                >
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      flex: "0 0 30px",
                      borderRadius: 999,
                      background: "var(--accent-soft)",
                      color: "var(--accent)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    {memberInitials(name)}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 500 }}>
                      {name}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--txt4)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {h.email}
                    </div>
                  </div>
                  <div
                    style={{
                      marginLeft: "auto",
                      fontSize: 11,
                      color: "var(--txt4)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {memberLastSeen(h.lastLoginAt)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}

// --- People -----------------------------------------------------------------

/**
 * The permission the API actually checks before anybody's roles change.
 *
 * Every write this table makes goes through POST /platform/team or PATCH
 * /platform/team/{platformUser}, and both are gated on `team.manage`
 * (routes/api/platform.php). The console used to gate them on `roles.manage`,
 * which is a different permission held by different people: an account with
 * only `roles.manage` saw controls the server would refuse, and an account
 * with only `team.manage` never saw the controls it was entitled to press.
 */
export const peoplePermission = "team.manage"

/**
 * Press a people control, or refuse it by name without asking the API.
 *
 * The draft draws every control for a read-only account and answers the press
 * with the banner (MI:6697, 6704, 6521) rather than hiding the control: a
 * control that was never drawn leaves nothing to ask for. The refusal is
 * raised from what the session already knows, so a press that cannot succeed
 * sends no request at all.
 */
export function attemptPeopleChange(
  canManageTeam: boolean,
  refuse: (permission: string) => void,
  change: () => void
): void {
  if (!canManageTeam) {
    refuse(peoplePermission)

    return
  }

  change()
}

/** The roles that make their holder an owner — superuser is what owner is. */
export function ownerRoleIds(roles: PlatformRole[]): number[] {
  return roles.filter((role) => role.isSuperuser).map((role) => role.id)
}

/**
 * Whether the platform is down to its last owner (MI:5772).
 *
 * Counted over active accounts, which is the count the API's own lockout
 * guard takes (PlatformTeamController::guardLastOwner): a deactivated owner
 * cannot sign in to undo anything, so they are no safety net.
 */
export function isLastOwner(
  users: PlatformUser[],
  roles: PlatformRole[]
): boolean {
  const owners = ownerRoleIds(roles)

  return (
    users.filter(
      (user) =>
        user.isActive && user.roles.some((role) => owners.includes(role.id))
    ).length <= 1
  )
}

/** Whether this chip carries the lock rather than the ✕ (MI:6694-6695). */
export function ownerChipLocked(
  roleId: number,
  owners: number[],
  lastOwner: boolean
): boolean {
  return lastOwner && owners.includes(roleId)
}

/**
 * The NOTES line on the last owner's row (MI:6701).
 *
 * Said before anybody tries rather than after the API has refused: the note
 * is the reason the ✕ is missing, and a control that is simply absent reads
 * as a fault rather than a rule.
 */
export function lastOwnerNote(
  user: PlatformUser,
  owners: number[],
  lastOwner: boolean
): string {
  const holdsOwner = user.roles.some((role) => owners.includes(role.id))

  return holdsOwner && lastOwner
    ? "Last owner — cannot be demoted or deactivated"
    : ""
}

/** The two controls an invitation row draws, by their drawn labels (MI:1322-1323). */
export type InvitationControl = "Resend" | "Revoke"

/**
 * What the LAST ACTIVE cell holds (MI:1315-1324, bundle 61).
 *
 * ONE SLOT WITH TWO CONTENTS, not a new column. An account that has been set
 * up shows when it was last here; an account that is still an invitation
 * shows the invitation instead — the state, and the two things that can be
 * done about it. A row is never both, which is why this is a branch rather
 * than a second cell: "last seen: —" beside a live invitation reads as a
 * person who never comes in, not as a link nobody has opened yet.
 */
export function lastActiveCell(
  user: {
    invitation: PlatformInvitationState | null
    lastLoginAt: string | null
  },
  now?: Date
):
  | { kind: "invitation"; state: PlatformInvitationState }
  | { kind: "lastSeen"; text: string } {
  return user.invitation === null
    ? { kind: "lastSeen", text: memberLastSeen(user.lastLoginAt, now) }
    : { kind: "invitation", state: user.invitation }
}

/**
 * The invitation pill's two colours (MI:6714).
 *
 * EXPIRED in the neg tone and everything else — which is INVITED — in the
 * warn tone, branching exactly where the drawn expression branches.
 */
export function invitationTone(state: PlatformInvitationState): {
  c: string
  bg: string
} {
  return state === "EXPIRED"
    ? { c: "var(--neg)", bg: "var(--neg-bg)" }
    : { c: "var(--warn)", bg: "var(--warn-bg)" }
}

/**
 * What each control says while its own request is out (README:1562-1563).
 *
 * Ruling 42 makes the in-flight state a label swap and spells the one string
 * it names: "Resending…", with the ellipsis as one character.
 *
 * Revoke's in-flight word is drawn nowhere in b45, so it is resolved by
 * precedence rather than left wrong: the ruling's rule is the swap — the
 * control saying what it is doing — and keeping "Sending…" on a Revoke would
 * keep the exact string the ruling strikes, and say a revoke was sending
 * something. "Revoking…" is that rule applied to the other control.
 */
const INVITATION_PENDING_LABELS: Record<InvitationControl, string> = {
  Resend: "Resending…",
  Revoke: "Revoking…",
}

/**
 * A control's label while its own request is out (README:1562-1563).
 *
 * The control says what it is doing and is disabled — no spinner, and no
 * second control quietly doing something else in the meantime.
 *
 * This is the correction of D-28, which read both controls as the recovery
 * cards' `sendButtonLabel`. That helper stays where a card really is sending
 * something; these two controls carry their own two words.
 */
export function invitationControlLabel(
  control: InvitationControl,
  pending: boolean
): string {
  return pending ? INVITATION_PENDING_LABELS[control] : control
}

/**
 * The row's one sentence, and whether it is a failure (D-28).
 *
 * A failed Resend or Revoke takes the sentence slot while it shows, in the
 * words the failure came with. The last-owner note is there to say why a
 * control is missing, and after a failure nothing is missing — a press
 * simply did not land. The next press clears it.
 */
export function invitationRowNote(
  note: string,
  failure: string | null
): { text: string; failed: boolean } {
  return failure !== null
    ? { text: failure, failed: true }
    : { text: note, failed: false }
}

/**
 * What a press that came back an error leaves on the row — or null, when the
 * banner is answering it instead (D-28).
 *
 * A missing permission belongs to the banner, which names the box to tick;
 * putting it on the row as well would say "something went wrong on our side"
 * about a refusal that was entirely correct.
 *
 * Every other refusal these two controls can draw already says exactly what
 * happened and what to do next, so the row shows that sentence rather than a
 * claim of our own fault and an instruction to try again:
 *
 *   - 409 INVITATION_NOT_PENDING, "This account has already been set up." —
 *     the invitee set their password while the list sat open, which is the
 *     race PlatformAccountSecurityService::lockPendingInvitee() exists for;
 *   - 409 INVITATION_NOT_PENDING, "There is no pending invitation on this
 *     account." — a second press, or a second operator who revoked first;
 *   - 409 from the last-owner guard, "This is the only active owner — promote
 *     another account first, or you will lock everyone out."
 *     (PlatformTeamController::guardLastOwner, which revokeInvitation() calls
 *     precisely because Revoke on an INVITED owner row reaches it);
 *   - 429 from throttle:staff-invite, "Too many tries — wait 10 minutes. Your
 *     account is not locked." — 30 presses per 10 minutes is one bulk
 *     onboarding sitting.
 *
 * RECOVERY_LINES.FAILED is the fallback, for the errors that carry no words
 * of their own. The sibling mutation on this surface makes the same call
 * (use-platform-team.ts:230-238: "surfacing the API's own message is the
 * whole value here").
 */
export function invitationRowFailure(error: unknown): string | null {
  if (missingPermission(error) !== null) return null

  return failureWords(error)
}

/** The four columns the table is drawn in (MI:1277). */
const peopleColumns = "minmax(0, 1.4fr) minmax(0, 1.8fr) minmax(0, 1.2fr) 150px"

function People({
  users,
  roles,
  canManageTeam,
}: {
  users: PlatformTeamMember[]
  roles: PlatformRole[]
  canManageTeam: boolean
}) {
  const update = useUpdatePlatformUser()
  const queryClient = useQueryClient()
  const [assigning, setAssigning] = useState<number | null>(null)
  /** The row whose invitation request is out, and which control sent it. */
  const [busy, setBusy] = useState<{
    id: number
    control: InvitationControl
  } | null>(null)
  /**
   * The row whose last invitation press did not land, and the sentence it
   * came back with (D-28).
   */
  const [failedRow, setFailedRow] = useState<{
    id: number
    line: string
  } | null>(null)

  const owners = ownerRoleIds(roles)
  const lastOwner = isLastOwner(users, roles)

  /*
   * Resend and Revoke, one mutation.
   *
   * They differ only in the endpoint they call and in the bell line the API
   * raises afterwards — MI:6715 for a resend ("the old link is dead; the new
   * one expires in 24 hours") and MI:6717 for a revoke ("the address is free
   * to invite again"), both sent by the server to every team.manage holder,
   * so this console has nothing of its own to say when one lands.
   *
   * Which is why there is no toast here. Ruling 42 (README:1562-1563) rules
   * both as row states: the control's label swaps while its request is out —
   * "Resending…" on the Resend — and a failure goes inline on the row if the
   * answer never comes.
   */
  const invitation = useMutation({
    mutationFn: async ({
      id,
      control,
    }: {
      id: number
      control: InvitationControl
    }) => {
      if (control === "Resend") {
        await platformTeamService.resendInvitation(id)

        return
      }

      await platformTeamService.revokeInvitation(id)
    },
    onMutate: (press) => {
      setBusy(press)
      // A new press answers the old failure; the line was about the press
      // before it and is no longer true of anything on screen.
      setFailedRow(null)
    },
    onError: (error, press) => {
      const line = invitationRowFailure(error)

      if (line === null) {
        reportRefusal(error)

        return
      }

      setFailedRow({ id: press.id, line })
    },
    onSettled: () => {
      setBusy(null)
      /*
       * Re-read rather than patch. Both answers change more of the row than
       * the cell that was pressed — a resend moves EXPIRED back to INVITED, a
       * revoke clears the state AND every role with it — and a refusal means
       * the row on screen is stale in some way the console cannot guess.
       */
      void queryClient.invalidateQueries({ queryKey: platformTeamKeys.users() })
    },
  })

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        overflow: "hidden",
      }}
    >
      {/* No card header: the drawn People card starts at its column headers
          (MI:1277-1280), and the one Invite user control lives in the page
          header above the tabs (MI:1080-1083). */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: peopleColumns,
          columnGap: 16,
          padding: "16px 24px 10px",
          fontSize: 10.5,
          letterSpacing: ".09em",
          color: "var(--txt4)",
        }}
      >
        <div>PERSON</div>
        <div>ROLES</div>
        <div>NOTES</div>
        <div>LAST ACTIVE</div>
      </div>

      {users.length === 0 && <Empty>No platform accounts yet.</Empty>}

      {users.map((u) => {
        // The loudest row on the page. An account with no role can sign in and
        // do nothing, which is almost always a half-finished invitation.
        const roleless = u.roles.length === 0
        const name = memberName(u)
        const note = invitationRowNote(
          lastOwnerNote(u, owners, lastOwner),
          failedRow?.id === u.id ? failedRow.line : null
        )
        const cell = lastActiveCell(u)
        // The control on this row with a request out, if it is this row's.
        const pending = busy?.id === u.id ? busy.control : null

        return (
          <div
            key={u.id}
            style={{
              display: "grid",
              gridTemplateColumns: peopleColumns,
              columnGap: 16,
              alignItems: "center",
              padding: "12px 24px",
              borderTop: "1px solid var(--line2)",
              background: roleless ? "var(--neg-bg)" : "transparent",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 11,
                minWidth: 0,
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  width: 32,
                  height: 32,
                  flex: "0 0 32px",
                  borderRadius: 999,
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                {memberInitials(name)}
              </div>

              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 500 }}>{name}</div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {u.email}
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                flexWrap: "wrap",
                position: "relative",
              }}
            >
              {roleless && (
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 600,
                    letterSpacing: ".06em",
                    color: "var(--neg)",
                    background: "var(--card)",
                    border: "1px solid var(--neg)",
                    padding: "5px 11px",
                    borderRadius: 999,
                    whiteSpace: "nowrap",
                  }}
                >
                  NO ROLES — CAN DO NOTHING
                </span>
              )}

              {u.roles.map((r) => (
                <span
                  key={r.id}
                  className="qhub-mono"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 11,
                    color: "var(--txt2)",
                    border: "1px solid var(--line-strong)",
                    background: "var(--panel)",
                    padding: "5px 10px",
                    borderRadius: 999,
                  }}
                >
                  {r.name}

                  {/* The last owner keeps the role they hold the console up
                      with: the chip locks and the NOTES column says why. Any
                      other chip comes off — including the last one somebody
                      holds, which lands them in the row above. */}
                  {ownerChipLocked(r.id, owners, lastOwner) ? (
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="var(--txt4)"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <rect x="5" y="11" width="14" height="9" rx="2" />
                      <path d="M8 11V7a4 4 0 018 0v4" />
                    </svg>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Remove ${r.name} from ${name}`}
                      onClick={() =>
                        attemptPeopleChange(canManageTeam, raiseRefusal, () =>
                          update.mutate({
                            id: u.id,
                            payload: {
                              roleIds: u.roles
                                .filter((x) => x.id !== r.id)
                                .map((x) => x.id),
                            },
                          })
                        )
                      }
                      style={{
                        cursor: "pointer",
                        color: "var(--txt4)",
                        fontSize: 11,
                        background: "none",
                        border: "none",
                        padding: 0,
                        lineHeight: 1,
                        fontFamily: "inherit",
                      }}
                    >
                      ✕
                    </button>
                  )}
                </span>
              ))}

              <button
                type="button"
                onClick={() =>
                  attemptPeopleChange(canManageTeam, raiseRefusal, () =>
                    setAssigning((current) => (current === u.id ? null : u.id))
                  )
                }
                style={{
                  fontSize: 11.5,
                  fontWeight: 500,
                  color: "var(--accent)",
                  border: "1px dashed var(--accent-brd)",
                  background: "transparent",
                  padding: "5px 11px",
                  borderRadius: 999,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "inherit",
                }}
              >
                + Add role
              </button>

              {assigning === u.id && (
                <div
                  style={{
                    position: "absolute",
                    top: "calc(100% + 6px)",
                    left: 0,
                    zIndex: 50,
                    width: 190,
                    background: "var(--surface-solid)",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 12,
                    boxShadow: "0 16px 44px rgba(8,12,18,.25)",
                    padding: 5,
                  }}
                >
                  {roles
                    .filter((r) => !u.roles.some((held) => held.id === r.id))
                    .map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className="qhub-mono"
                        onClick={() =>
                          attemptPeopleChange(
                            canManageTeam,
                            raiseRefusal,
                            () => {
                              update.mutate({
                                id: u.id,
                                payload: {
                                  roleIds: [...u.roles.map((x) => x.id), r.id],
                                },
                              })
                              setAssigning(null)
                            }
                          )
                        }
                        style={{
                          display: "block",
                          width: "100%",
                          textAlign: "left",
                          padding: "8px 11px",
                          borderRadius: 8,
                          fontSize: 11.5,
                          color: "var(--txt)",
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                        }}
                      >
                        {r.name}
                      </button>
                    ))}

                  {roles.every((r) =>
                    u.roles.some((held) => held.id === r.id)
                  ) && (
                    <div
                      style={{
                        padding: "8px 11px",
                        fontSize: 11.5,
                        color: "var(--txt4)",
                      }}
                    >
                      They already hold every role.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* The row's sentence: the last-owner note, or what a press that
                did not land came back saying (D-28), in the chrome the failed
                line is shipped in (PortalForgotPassword.tsx:250-260). */}
            <div
              style={{
                fontSize: note.failed ? 12 : 11.5,
                color: note.failed ? "var(--neg)" : "var(--txt4)",
                lineHeight: note.failed ? 1.55 : 1.45,
              }}
            >
              {note.text}
            </div>

            {cell.kind === "lastSeen" ? (
              <div style={{ fontSize: 12, color: "var(--txt3)" }}>
                {cell.text}
              </div>
            ) : (
              /* MI:1316-1325 — the invitation takes the cell, and the two
                 things that can be done about it sit beside its state. */
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 7,
                  justifyContent: "flex-end",
                }}
              >
                <span
                  className="qhub-mono"
                  style={{
                    fontSize: 9,
                    letterSpacing: ".07em",
                    padding: "3px 8px",
                    borderRadius: 999,
                    color: invitationTone(cell.state).c,
                    background: invitationTone(cell.state).bg,
                  }}
                >
                  {cell.state}
                </span>

                <button
                  type="button"
                  disabled={pending !== null}
                  onClick={() =>
                    attemptPeopleChange(canManageTeam, raiseRefusal, () =>
                      invitation.mutate({ id: u.id, control: "Resend" })
                    )
                  }
                  style={{
                    fontSize: 11,
                    fontWeight: 500,
                    color: "var(--accent)",
                    border: "1px solid var(--accent-brd)",
                    borderRadius: 7,
                    padding: "4px 10px",
                    cursor: "pointer",
                    background: "none",
                    fontFamily: "inherit",
                  }}
                >
                  {invitationControlLabel("Resend", pending === "Resend")}
                </button>

                <button
                  type="button"
                  disabled={pending !== null}
                  onClick={() =>
                    attemptPeopleChange(canManageTeam, raiseRefusal, () =>
                      invitation.mutate({ id: u.id, control: "Revoke" })
                    )
                  }
                  style={{
                    fontSize: 11,
                    color: "var(--txt3)",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 7,
                    padding: "4px 10px",
                    cursor: "pointer",
                    background: "none",
                    fontFamily: "inherit",
                  }}
                >
                  {invitationControlLabel("Revoke", pending === "Revoke")}
                </button>
              </div>
            )}
          </div>
        )
      })}

      <div
        style={{
          padding: "13px 24px",
          borderTop: "1px solid var(--line2)",
          fontSize: 12,
          color: "var(--txt3)",
        }}
      >
        An account with no roles cannot do anything at all — it is almost always
        a half-finished invitation. Assign a role or revoke the invite.
      </div>
    </div>
  )
}

// --- Small pieces -----------------------------------------------------------

function Badge({
  children,
  tone,
}: {
  children: React.ReactNode
  tone: { c: string; bg: string }
}) {
  return (
    <span
      style={{
        fontSize: 9.5,
        fontWeight: 600,
        letterSpacing: ".08em",
        padding: "3px 8px",
        borderRadius: 6,
        color: tone.c,
        background: tone.bg,
      }}
    >
      {children}
    </span>
  )
}

function Segment({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontSize: 13,
        fontWeight: active ? 600 : 500,
        color: active ? "var(--txt)" : "var(--txt3)",
        background: active ? "var(--card)" : "transparent",
        boxShadow: active ? "var(--shadow-sm)" : "none",
        padding: "8px 16px",
        borderRadius: 10,
        border: "none",
        cursor: "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}

function Ghost({
  children,
  onClick,
  tone,
}: {
  children: React.ReactNode
  onClick: () => void
  tone?: "danger" | "muted"
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        border: `1px solid ${tone === "danger" ? "var(--neg)" : "var(--line-strong)"}`,
        borderRadius: 9,
        background: "transparent",
        color:
          tone === "danger"
            ? "var(--neg)"
            : tone === "muted"
              ? "var(--txt4)"
              : "var(--txt2)",
        fontSize: 12,
        fontWeight: 500,
        padding: "7px 13px",
        cursor: "pointer",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ padding: "26px 24px", fontSize: 13, color: "var(--txt3)" }}>
      {children}
    </div>
  )
}

// --- Institution tier -------------------------------------------------------

/**
 * The institution the tier is reading, when the drawer did not already say
 * (ruling 28).
 *
 * The console's own institution select, asked for a page of a hundred the way
 * the fleet audit filter asks: the endpoint pages at twenty-five by default,
 * and a picker that silently offers the newest twenty-five schools gives no
 * way to reach any of the rest. Rendered only while it is needed, so the
 * platform tier costs no request for a list it never shows.
 */
function TenantPicker({
  value,
  onChange,
}: {
  value: number | null
  onChange: (id: number | null) => void
}) {
  const { data: institutionPage, error } = useInstitutions({ perPage: 100 })
  const institutions = institutionPage?.data ?? []

  // The list is a SECOND permission. GET /platform/tenants is gated on
  // institutions.read; the tier read behind this picker is gated on team.read
  // and tenant_data.read. An operator who holds the roles but not the list
  // would otherwise press "Institution tier", watch the list 403, and be left
  // with an empty select and no word about why — a dead end on a tier they
  // are allowed to read. Routed exactly as the tier read's own error is: a
  // refusal raises the banner naming the permission to ask for, everything
  // else says the API's own words.
  useEffect(() => {
    if (error) reportRefusal(error)
  }, [error])

  const listFailure = tenantRolesFailure(error)

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <select
        value={value ?? ""}
        onChange={(e) =>
          onChange(e.target.value === "" ? null : Number(e.target.value))
        }
        aria-label={CHOOSE_INSTITUTION}
        style={{
          background: "var(--panel)",
          border: "1px solid var(--line-strong)",
          borderRadius: 10,
          padding: "8px 12px",
          fontSize: 12.5,
          color: "var(--txt)",
          // No inline `outline`: the ruled ring — "2px accent outline, 2px
          // offset" (bundle 65 ruling #8, README:1418-1419) — is a stylesheet
          // rule in platform-tokens.css, and an inline outline beats it
          // outright.
          fontFamily: "inherit",
        }}
      >
        <option value="">{CHOOSE_INSTITUTION}</option>
        {institutions.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>

      {listFailure !== null && (
        <span style={{ fontSize: 13, color: "var(--txt3)" }}>
          {listFailure}
        </span>
      )}
    </div>
  )
}

// --- Self-scope (ruling 42) -------------------------------------------------

/**
 * The two words ruling 42 gives a role's reach (README:1564-1566): the
 * "self-scoped / staff reach" toggle is drawn into the role editor, and
 * "student-scoped roles can never gain staff reach — the toggle locks with the
 * reason when student permissions are picked".
 *
 * Lifted character for character, lower case included — they are the ruling's
 * own words and the only copy it gives this control. No canvas draws it
 * (neither string appears in MI, IP or SA), so everything else on it is
 * resolved by the bundle's precedence: a shipped string on the same surface
 * before any new prose.
 */
export const SELF_SCOPED = "self-scoped"
export const STAFF_REACH = "staff reach"

/**
 * Why the toggle is locked.
 *
 * A REUSE, not new copy. The ruling names the lock and names its reason but
 * writes no sentence for it, and b45 draws none, so this is the lock
 * precedent already shipped on this surface — "Superuser cannot be granted to
 * a new role." in the New role dialog, "Superuser cannot be granted to any
 * other role." in the matrix — said with the ruling's own two nouns. Same
 * shape, same voice: what cannot be granted, and what it cannot be granted to.
 */
export const SELF_SCOPE_LOCK_REASON =
  "Staff reach cannot be granted to a student-scoped role."

/**
 * The floor: the role names that are self-scoped whatever the column says.
 *
 * The same two names, read the same way, as SelfScope::SELF_SCOPED_ROLES
 * (app/Support/SelfScope.php) — which is the half of the ruling the backend
 * can enforce on a read of a user, and enforces absolutely: neither this
 * toggle, nor a hand-run UPDATE, nor anything else can widen `student` or
 * `applicant`. Compared lower-cased because the backend compares
 * `Str::lower($role)`, and because an institution may rename its own rows.
 */
export const SELF_SCOPE_FLOOR: readonly string[] = ["student", "applicant"]

/** Whether a role is on that floor, by name alone. */
export function onSelfScopeFloor(name: string): boolean {
  return SELF_SCOPE_FLOOR.includes(name.toLowerCase())
}

/**
 * The everything-role, and the lock's one exemption.
 *
 * By name, and by name alone, because that is how this codebase identifies it
 * everywhere else: User::hasAnyRole() is "a hard-coded unconditional bypass"
 * on `super_admin` (app/Models/User.php:124-147), and
 * PermissionSeeder::roleDefaults() hands that role every grant in the
 * catalogue — the two student ones included. Holding them is what the
 * everything-role does; it is not what makes a role a student's role. So the
 * lock steps over this one rather than drawing a disabled control reading
 * "staff reach" beside a reason denying staff reach. Lower-cased for the same
 * reason the floor is, and as narrow as it sounds: a role is exempt because it
 * is THIS role, never because its column already reads staff reach.
 */
export const SELF_SCOPE_EVERYTHING_ROLE = "super_admin"

/** Whether a role is that one, by name alone. */
export function isEverythingRole(name: string): boolean {
  return name.toLowerCase() === SELF_SCOPE_EVERYTHING_ROLE
}

/**
 * The permissions that make a role a student's role — the ruling's "student
 * permissions".
 *
 * Taken from the catalogue rather than invented: these are the only two grants
 * in PermissionSeeder::permissions() that no staff function can want, and
 * PermissionSeeder::roleDefaults() gives them to nobody but `applicant`,
 * `student` and the everything-role. The catalogue's own descriptions say what
 * they are — "Submit and update one's own application." and "Submit one's own
 * assessment attempts." — a record that is the holder's by definition.
 *
 * The wider self-service grants are deliberately NOT the signal. `profile.read`
 * and `profile.update` are also "one's own", and `admin`, `staff` and `tutor`
 * all hold them: reading a role student-scoped for holding them would lock the
 * toggle on every role in the building and make the reason a lie on most of
 * them. If the catalogue gains another grant only a student can hold, it
 * belongs in this list, and the list is the one place to add it.
 */
export const STUDENT_SCOPED_PERMISSIONS: readonly string[] = [
  "applications.submit",
  "assessments.submit",
]

/** Which of them a role has been given, in catalogue order. */
export function studentScopedPermissions(
  permissions: readonly string[]
): string[] {
  return STUDENT_SCOPED_PERMISSIONS.filter((permission) =>
    permissions.includes(permission)
  )
}

/** What the toggle asks about a role. */
export type SelfScopeRole = {
  name: string
  permissions: readonly string[]
  selfScoped?: boolean
}

/**
 * Whether the role reaches its own holder's records only.
 *
 * The lock decides first, and decides whatever the column says. That is the
 * floor — `student` and `applicant` answer true however their column reads,
 * because the backend answers that way too (SelfScope::isSelfScoped), and a
 * console printing "staff reach" over a `student` row whose column had been
 * cleared by hand would describe reach the API does not grant. And it is the
 * ruling's other half: a role holding student permissions "can never gain
 * staff reach", so printing staff reach over it beside a reason denying staff
 * reach would be the same lie in the other direction.
 *
 * Otherwise the column, and when the read did not carry it, the direction the
 * migration takes: 2026_09_22_000003 adds `self_scoped` DEFAULT TRUE so a role
 * fails closed. A caller who must not guess asks showsSelfScope() first.
 */
export function selfScoped(role: SelfScopeRole): boolean {
  if (selfScopeLocked(role)) return true

  return role.selfScoped ?? true
}

/**
 * Whether this role's reach can be stated at all.
 *
 * A locked role can, out of what the ruling itself says about it — the floor
 * from its name, and any other role from the student permissions it holds.
 * That second one matters, because ruling 42's subject is "Custom roles": a
 * `part_time_student` holding applications.submit states its own reach and
 * draws the pair, locked, with no column needed. Anything else does need the
 * column, which this tier's read does not ship yet, so those words are
 * withheld rather than guessed — the rule this tier already applies to the
 * BUILT-IN/CUSTOM badge and to member names.
 */
export function showsSelfScope(role: SelfScopeRole): boolean {
  return selfScopeLocked(role) || role.selfScoped !== undefined
}

/**
 * Whether the toggle is locked — the ruling's substance, not decoration.
 *
 * Two ways in, and the column is neither of them. The floor is locked always:
 * those two can never gain staff reach and the backend will not let them, so
 * offering the swap would offer something the API refuses. Every other role is
 * locked by what it holds, the moment a student permission is picked — which
 * is the ruling's own sentence, and it is about roles marked either way.
 *
 * Reading the column into this test is the one thing it must not do, and an
 * earlier draft of this function did. `selfScoped(role) && ...` exempts every
 * role whose column already reads staff reach, which is precisely the role the
 * ruling is about: a custom role marked staff reach that is then given
 * applications.submit is the widening "can never gain staff reach" forbids,
 * not a role outside the sentence's scope. Locking on the permission alone is
 * also what makes selfScopeFlag() a guard — it had been handing back `false`
 * for exactly that role.
 *
 * The one exemption is the everything-role, by name and only by name
 * (isEverythingRole): `super_admin` holds every grant in the catalogue, these
 * two included, and locking it would draw a disabled control that reads "staff
 * reach" beside a reason saying staff reach cannot be granted.
 *
 * Locked therefore implies self-scoped — selfScoped() reads the lock before
 * the column — so the pair on screen can never contradict the reason beside
 * it.
 */
export function selfScopeLocked(role: SelfScopeRole): boolean {
  if (onSelfScopeFloor(role.name)) return true
  if (isEverythingRole(role.name)) return false

  return studentScopedPermissions(role.permissions).length > 0
}

/** The reason, shown beside the lock, or nothing when it is not locked. */
export function selfScopeLockReason(role: SelfScopeRole): string | null {
  return selfScopeLocked(role) ? SELF_SCOPE_LOCK_REASON : null
}

/** Which of the two ruled words this role's reach is. */
export function selfScopeWord(role: SelfScopeRole): string {
  return selfScoped(role) ? SELF_SCOPED : STAFF_REACH
}

/**
 * The value the API flag takes for a press on the toggle.
 *
 * The guard is here rather than only on the control: a locked toggle renders
 * as words and not as buttons, so nothing can be pressed — but the editor that
 * eventually writes this column reaches the same rule through one expression,
 * and a widening asked for while the lock is on comes back self-scoped rather
 * than being sent.
 */
export function selfScopeFlag(role: SelfScopeRole, wanted: boolean): boolean {
  return selfScopeLocked(role) ? true : wanted
}

/**
 * The toggle (ruling 42).
 *
 * Both ruled words are always drawn, the role's own one carried; the other is
 * the state it could be in. Each is a real button when — and only when — a
 * caller passed a write for it AND the lock is off. Locked, or on a surface
 * with no write path, the same two words are text: a control that cannot act
 * is worse than none, which is the rule the tier's cards already apply to
 * Delete.
 *
 * WHICH IS WHAT IT IS EVERYWHERE TODAY, AND THE HALF OF B67-42 THIS FILE
 * CANNOT CLOSE. The only mount is the institution-tier card below, and that
 * tier passes no write because there is no write to pass: the API exposes one
 * route for a school's roles, `GET /tenants/{tenant}/roles`
 * (routes/api/platform.php:795), and PlatformTenantRolesController has no
 * write method at all. So in the running app this renders as two words and a
 * reason — a true read of the role's reach, not the flippable control the
 * ruling draws. Nothing here fakes the press: a button that saved nothing
 * would be the lie this file keeps refusing to tell.
 *
 * What closes it is a write path plus the editor that owns it (ruling 42 sits
 * under the README's PORTAL / STUDENT heading, and the tier slice's own
 * argument is that a school's roles are the school registrar's to rearrange,
 * from the school's own portal). The editor mounts THIS component with an
 * onChange and inherits the whole rule — the floor, the permission lock, the
 * reason and selfScopeFlag()'s clamp — and the endpoint behind it must refuse
 * the same widening server-side, which SelfScope.php's own docblock records as
 * missing.
 *
 * The reason sits beside the pair whenever the lock is on, which is what the
 * ruling asks for — the lock says no, and the line beside it says why.
 */
function SelfScopeToggle({
  role,
  onChange,
}: {
  role: SelfScopeRole
  onChange?: (next: boolean) => void
}) {
  const locked = selfScopeLocked(role)
  const reason = selfScopeLockReason(role)
  const value = selfScoped(role)

  const options: Array<[boolean, string]> = [
    [true, SELF_SCOPED],
    [false, STAFF_REACH],
  ]

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div
        style={{
          display: "flex",
          background: "var(--panel)",
          borderRadius: 10,
          padding: 3,
          width: "fit-content",
        }}
      >
        {options.map(([flag, word]) => {
          const active = flag === value

          const style = {
            fontSize: 12,
            fontWeight: active ? 600 : 400,
            color: active ? "var(--txt)" : "var(--txt3)",
            background: active ? "var(--card)" : "transparent",
            boxShadow: active ? "var(--shadow-sm)" : "none",
            padding: "6px 12px",
            borderRadius: 8,
            border: "none",
            whiteSpace: "nowrap" as const,
            fontFamily: "inherit",
          }

          if (onChange === undefined || locked) {
            return (
              <span key={word} style={style}>
                {word}
              </span>
            )
          }

          return (
            <button
              key={word}
              type="button"
              onClick={() => onChange(selfScopeFlag(role, flag))}
              style={{ ...style, cursor: "pointer" }}
            >
              {word}
            </button>
          )
        })}
      </div>

      {reason !== null && (
        <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>{reason}</span>
      )}
    </div>
  )
}

/**
 * A school's own roles, as cards (MI:1229-1243).
 *
 * The drawn card, minus the two things this read cannot say. The
 * BUILT-IN/CUSTOM badge is withheld because a tenant's `roles` table carries
 * no is_system flag — and that badge is precisely the one that claims code
 * depends on the name, so guessing it from the seeded names would be the
 * worst possible guess. The member NAMES line is withheld because the read
 * ships counts and no names, deliberately. Delete is withheld because this
 * tier is a read: there is no write path to a school's roles from here at
 * all, and a control that cannot act is worse than none.
 *
 * Ruling 42's "self-scoped / staff reach" is carried here, and carried by the
 * same two rules. It is a READ on this tier for the reason Delete is absent
 * — the toggle is a control, and this tier writes nothing — so the pair is
 * drawn as the words they are, with the lock's reason where the lock applies.
 * That is the ruling's control unclosed, not the ruling's control shipped;
 * SelfScopeToggle's docblock says what closes it.
 *
 * And it is drawn only for a role whose reach can actually be stated: the
 * floor by its name, a custom role by the student permissions it holds (the
 * ruling's own subject), and anything else by its `self_scoped` column —
 * which PlatformTenantRolesController::roles() does not ship yet, so a role
 * with neither renders nothing rather than a guess.
 */
function TenantRoleCards({
  roles,
  permissionCount,
  onOpenMatrix,
}: {
  roles: TenantRole[]
  permissionCount: number
  onOpenMatrix: (id: number) => void
}) {
  if (roles.length === 0) return <Empty>No roles yet.</Empty>

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(330px, 1fr))",
        gap: 14,
      }}
    >
      {roles.map((role) => (
        <div
          key={role.id}
          style={{
            background: "var(--card)",
            borderRadius: 18,
            boxShadow: "var(--shadow-card)",
            padding: "20px 22px",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div
            className="qhub-mono"
            style={{ fontSize: 14, fontWeight: 600, color: "var(--txt)" }}
          >
            {role.name}
          </div>

          <div
            style={{
              fontSize: 13,
              color: "var(--txt2)",
              lineHeight: 1.5,
              minHeight: 38,
            }}
          >
            {role.description ?? NO_DESCRIPTION}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              fontSize: 12.5,
              color: "var(--txt3)",
            }}
          >
            <div style={{ fontWeight: 500, color: "var(--txt)" }}>
              {role.permissions.length} of {permissionCount} permissions
            </div>
            <div>
              {role.memberCount} member{role.memberCount === 1 ? "" : "s"}
            </div>
          </div>

          {/* Ruling 42's pair, on the one surface in this console that names a
              school's own roles. Drawn only where the reach can be stated:
              from the name on the floor, from the student permissions a custom
              role holds, and from the `self_scoped` column for the rest — the
              column is not on this tier's wire yet. No write is passed because
              there is none to pass: the school-roles API is GET only. */}
          {showsSelfScope(role) && <SelfScopeToggle role={role} />}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginTop: 4,
            }}
          >
            <Ghost onClick={() => onOpenMatrix(role.id)}>Open in matrix</Ghost>
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * What a school's role actually holds, module by module (MI:1291-1330).
 *
 * The drawn matrix as a read: the role chips, the search that finds a
 * permission without scrolling fifty-five of them, the collapsible modules
 * with their granted counts, and the boxes drawn ticked or empty. No save
 * bar, no draft and no pressable boxes — nothing here writes, and a box that
 * moves under the pointer and then does not save is a lie about what
 * happened. The editor, with the self-scope control that belongs in it,
 * lands with its write path.
 */
function TenantMatrix({
  roles,
  modules,
  openRoleId,
  onSelectRole,
}: {
  roles: TenantRole[]
  modules: TenantRoleModule[]
  openRoleId: number | null
  onSelectRole: (id: number) => void
}) {
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [query, setQuery] = useState("")

  const role = roles.find((r) => r.id === openRoleId) ?? roles[0]
  const searching = query.trim() !== ""

  if (!role) return <Empty>No roles yet.</Empty>

  const held = role.permissionIds

  return (
    <>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {roles.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onSelectRole(r.id)}
            className="qhub-mono"
            style={{
              fontSize: 11.5,
              color: r.id === role.id ? "var(--accent)" : "var(--txt2)",
              border: `1px solid ${r.id === role.id ? "var(--accent)" : "var(--line-strong)"}`,
              background:
                r.id === role.id ? "var(--accent-soft)" : "transparent",
              padding: "6px 12px",
              borderRadius: 999,
              cursor: "pointer",
              fontFamily: "var(--font-mono), monospace",
            }}
          >
            {r.name}
          </button>
        ))}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 2.1fr) minmax(280px, 1fr)",
          gap: 14,
          alignItems: "start",
        }}
      >
        <div
          style={{
            background: "var(--card)",
            borderRadius: 18,
            boxShadow: "var(--shadow-card)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "18px 22px 0",
            }}
          >
            <div
              className="qhub-mono"
              style={{ fontSize: 15, fontWeight: 600, color: "var(--txt)" }}
            >
              {role.name}
            </div>

            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: "var(--panel)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "7px 12px",
                width: 220,
                boxSizing: "border-box",
              }}
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--txt4)"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a permission…"
                aria-label="Find a permission"
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: "transparent",
                  // Drawn borderless inside the bordered search box, so the
                  // ruled ring — "2px accent outline, 2px offset" (bundle 65
                  // ruling #8, README:1418-1419) — is the only focus state this
                  // field has, and the inline `outline: "none"` that sat here
                  // beat it outright. The border stays gone; the defeat does
                  // not.
                  border: "none",
                  fontSize: 12.5,
                  color: "var(--txt)",
                  fontFamily: "inherit",
                }}
              />
            </div>
          </div>

          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              padding: "6px 22px 14px",
            }}
          >
            {role.description ?? NO_DESCRIPTION}
          </div>

          {modules.map((group) => {
            const label = tenantModuleLabel(group.module)
            const matching = group.permissions.filter((p) =>
              permissionMatches(p, query)
            )

            if (searching && matching.length === 0) return null

            const isCollapsed = !searching && collapsed.includes(label)
            const granted = group.permissions.filter((p) =>
              held.includes(p.id)
            ).length

            return (
              <div key={label} style={{ borderTop: "1px solid var(--line2)" }}>
                <button
                  type="button"
                  onClick={() =>
                    setCollapsed((open) =>
                      open.includes(label)
                        ? open.filter((m) => m !== label)
                        : [...open, label]
                    )
                  }
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    width: "100%",
                    padding: "13px 22px",
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    textAlign: "left",
                    fontFamily: "inherit",
                  }}
                >
                  <span
                    style={{
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: "var(--txt)",
                    }}
                  >
                    {label}
                  </span>
                  <span style={{ fontSize: 12, color: "var(--txt3)" }}>
                    {moduleGrantedCount(granted, group.permissions.length)}
                  </span>
                  <span
                    style={{
                      marginLeft: "auto",
                      fontSize: 13,
                      color: "var(--txt4)",
                    }}
                  >
                    {moduleChevron(isCollapsed)}
                  </span>
                </button>

                {!isCollapsed &&
                  matching.map((permission) => {
                    const on = held.includes(permission.id)

                    return (
                      <div
                        key={permission.id}
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: 12,
                          padding: "10px 22px 14px",
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            width: 17,
                            height: 17,
                            flex: "0 0 17px",
                            marginTop: 1,
                            borderRadius: 5,
                            border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                            background: on ? "var(--accent)" : "transparent",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#fff",
                            fontSize: 11,
                          }}
                        >
                          {on ? "✓" : ""}
                        </span>
                        <div>
                          <div
                            className="qhub-mono"
                            style={{ fontSize: 12, color: "var(--txt)" }}
                          >
                            {permission.name}
                          </div>
                          {permission.description !== null && (
                            <div
                              style={{
                                fontSize: 12,
                                color: "var(--txt3)",
                                marginTop: 2,
                              }}
                            >
                              {permission.description}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
              </div>
            )
          })}
        </div>

        {/* Who holds it, beside the matrix as drawn (MI:1331-1345) — counted,
            because the read ships the count and not the names. */}
        <div
          style={{
            background: "var(--card)",
            borderRadius: 18,
            boxShadow: "var(--shadow-card)",
            padding: "18px 20px",
            fontSize: 12.5,
            color: "var(--txt2)",
          }}
        >
          {roleMemberCount(role.memberCount)}
        </div>
      </div>
    </>
  )
}
