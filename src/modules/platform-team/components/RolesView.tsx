"use client"

import { useMemo, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { errorMessage } from "@/lib/api-error"
import { usePlatformPermissions as useMyPermissions } from "@/lib/auth/platform-permissions"
import { RECOVERY_LINES, sendButtonLabel } from "@/lib/auth/recovery"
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
import type { PlatformRole, PlatformUser } from "@/modules/platform-team/types"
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
 */
export function RolesView() {
  const { can } = useMyPermissions()
  const canManage = can("roles.manage")
  // The people table writes through POST/PATCH /platform/team, which the API
  // gates on team.manage — a different permission from the one the roles and
  // the matrix need, and held by different people.
  const canManageTeam = can(peoplePermission)

  const [tab, setTab] = useState<Tab>("roles")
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
          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
            {rolesHeadline(roles?.length ?? 0, permissionCount, moduleCount)}
          </div>
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 12,
              padding: 3,
              width: "fit-content",
            }}
          >
            {(
              [
                ["roles", "Roles"],
                ["matrix", "Permission matrix"],
                ["people", "People"],
              ] as Array<[Tab, string]>
            ).map(([value, label]) => (
              <Segment
                key={value}
                label={label}
                active={tab === value}
                onClick={() => setTab(value)}
              />
            ))}
          </div>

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

      {isPending && <Empty>Loading…</Empty>}

      {tab === "roles" && roles && (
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

      {tab === "matrix" && roles && catalog && (
        <Matrix
          roles={roles}
          catalog={catalog}
          users={users ?? []}
          canManage={canManage}
          openRoleId={openRoleId ?? roles[0]?.id ?? null}
          onSelectRole={setOpenRoleId}
        />
      )}

      {tab === "people" && (
        <People
          users={users ?? []}
          roles={roles ?? []}
          canManageTeam={canManageTeam}
        />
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
              {role.description ?? "No description."}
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
  outline: "none",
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

  const [draft, setDraft] = useState<number[] | null>(null)
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [query, setQuery] = useState("")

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
                  border: "none",
                  outline: "none",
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
            {role.description ?? "No description."}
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
                  onClick={() =>
                    save.mutate(
                      { roleId: role.id, permissionIds: current },
                      { onSuccess: () => setDraft(null) }
                    )
                  }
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
 * A control's label while its own request is out (D-28).
 *
 * The shipped recovery pattern: the control says what it is doing and is
 * disabled — no spinner, and no second control quietly doing something else
 * in the meantime. `sendButtonLabel` is the same function the recovery cards
 * use, so the ellipsis is one character in one place.
 */
export function invitationControlLabel(
  control: InvitationControl,
  pending: boolean
): string {
  return sendButtonLabel(pending, control)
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

  return errorMessage(error, RECOVERY_LINES.FAILED)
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
   * Which is why there is no toast here. D-28 rules both as row states:
   * "Sending…" on the control while its request is out, and the shipped
   * failed line on the row if the answer never comes.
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
