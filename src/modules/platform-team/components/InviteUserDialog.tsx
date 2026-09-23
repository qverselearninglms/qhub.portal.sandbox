"use client"

import { useMemo, useState } from "react"

import { missingPermission } from "@/modules/platform-shared/MissingPermissionBanner"
import {
  useCreatePlatformUser,
  usePlatformRoles,
} from "@/modules/platform-team/hooks/use-platform-team"
import type {
  CreatePlatformUserPayload,
  PlatformRole,
} from "@/modules/platform-team/types"

/**
 * What the dialog says it is for (MI:4327).
 *
 * The console used to promise a password link here instead. Both are true,
 * but only one of them is the point: the account arrives able to work, which
 * is the difference between an invitation and the half-finished accounts the
 * People tab tints red.
 */
export const INVITE_SUBTITLE =
  "Roles are provisioned with the invitation — they sign in able to work, not as a half-finished account."

/** The line under the note (MI:4352). Owner is a transfer, not a grant. */
export const SUPERUSER_NOTE =
  "Superuser cannot be granted here — owner is transferred, never assigned."

/**
 * The roles this dialog may grant.
 *
 * Owner renders nowhere here: superuser is a bypass flag rather than a set of
 * grants, and it is transferred, never assigned. Offering it would be offering
 * something neither this dialog nor the API will do.
 */
export function grantableRoles(roles: PlatformRole[]): PlatformRole[] {
  return roles.filter((role) => !role.isSuperuser)
}

/** The second line of a role chip (MI:6530). */
export function rolePermissionsLabel(role: PlatformRole): string {
  return `${(role.permissionIds ?? []).length} permissions`
}

/**
 * How much the chosen roles actually grant, counted once.
 *
 * Two roles overlapping heavily grant far less than their totals suggest, and
 * the distinct count is the honest figure — which is why the draft spends a
 * line on it while the roles are still being picked.
 */
export function distinctPermissions(
  roles: PlatformRole[],
  roleIds: number[]
): number {
  const set = new Set<number>()

  for (const role of roles) {
    if (roleIds.includes(role.id)) {
      for (const id of role.permissionIds ?? []) set.add(id)
    }
  }

  return set.size
}

/**
 * The note under the role grid (MI:6533), which is either the warning or the
 * receipt.
 *
 * Nothing is picked yet is the loud case: an account with no roles is exactly
 * the row the People tab tints, so the dialog says so before it is created
 * rather than after.
 */
export function inviteNote(roleNames: string[], distinct: number): string {
  if (roleNames.length === 0) {
    return "Pick at least one role — an account with no roles can do nothing at all."
  }

  return `Grants ${roleNames.join(", ")} · ${distinct} distinct permissions from day one.`
}

/** The note's tone: the empty case is a warning, the rest is a receipt. */
export function inviteNoteColor(roleNames: string[]): string {
  return roleNames.length === 0 ? "var(--warn)" : "var(--txt4)"
}

/** Whether "Send invitation" is live (MI:5816). */
export function canSendInvitation(
  name: string,
  email: string,
  roleIds: number[]
): boolean {
  return name.trim().length > 2 && /@/.test(email) && roleIds.length > 0
}

/**
 * What the dialog posts (MI:6539).
 *
 * One NAME, as drawn. The halves and the sign-in handle are both derived by
 * the API — the name splits on the last space and the username comes from the
 * email's local part, deduped — so neither is a field somebody has to fill in
 * to get an account that works.
 */
export function invitePayload(
  name: string,
  email: string,
  roleIds: number[]
): CreatePlatformUserPayload {
  return { name: name.trim(), email: email.trim(), roleIds }
}

/**
 * Invite somebody to the platform team, lifted from the draft (MI:4322-4354).
 *
 * Roles are granted at creation rather than afterwards, because an account
 * with no role is the loudest row on the People tab — somebody who can sign in
 * and do nothing, which is almost always a half-finished invitation.
 *
 * No password field, deliberately. The account is created dormant and the
 * person sets their own via a single-use link; a password typed here would be
 * one somebody else chose and then had to communicate.
 */
export function InviteUserDialog({ onClose }: { onClose: () => void }) {
  const { data: roles } = usePlatformRoles()
  const invite = useCreatePlatformUser()

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [roleIds, setRoleIds] = useState<number[]>([])

  const grantable = useMemo(() => grantableRoles(roles ?? []), [roles])

  // In the order they were picked, which is the order the note reads them in.
  const pickedNames = useMemo(
    () =>
      roleIds
        .map((id) => grantable.find((role) => role.id === id)?.name)
        .filter((n): n is string => typeof n === "string"),
    [grantable, roleIds]
  )

  const distinct = useMemo(
    () => distinctPermissions(grantable, roleIds),
    [grantable, roleIds]
  )

  const ready = canSendInvitation(name, email, roleIds)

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
        aria-label="Invite user"
        style={{
          position: "relative",
          width: 540,
          maxWidth: "calc(94vw / var(--zoom))",
          maxHeight: "calc(88vh / var(--zoom))",
          overflow: "auto",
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
          Invite user
        </div>
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          {INVITE_SUBTITLE}
        </div>

        {/* One NAME beside the address (MI:4329-4338). The API splits it on
            the last space and derives the sign-in handle from the email, so
            there is nothing else to fill in. */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 10,
            marginTop: 20,
          }}
        >
          <div>
            <Label>NAME</Label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. B. Chukwu"
              maxLength={100}
              style={{ ...field, fontSize: 13.5, width: "100%" }}
            />
          </div>
          <div>
            <Label>WORK EMAIL</Label>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="b.chukwu@qhub.io"
              type="email"
              maxLength={200}
              style={{ ...field, width: "100%" }}
            />
          </div>
        </div>

        <div style={{ marginTop: 18 }}>
          <Label>ROLES — GRANTED AT CREATION</Label>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 8,
          }}
        >
          {grantable.map((role) => {
            const on = roleIds.includes(role.id)

            return (
              <button
                key={role.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setRoleIds((prev) =>
                    on ? prev.filter((p) => p !== role.id) : [...prev, role.id]
                  )
                }
                style={{
                  display: "block",
                  textAlign: "left",
                  border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                  background: on ? "var(--accent-soft)" : "transparent",
                  borderRadius: 11,
                  padding: "9px 13px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <div
                  className="qhub-mono"
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: on ? "var(--accent)" : "var(--txt)",
                  }}
                >
                  {role.name}
                </div>
                <div
                  style={{ fontSize: 11, color: "var(--txt4)", marginTop: 1 }}
                >
                  {rolePermissionsLabel(role)}
                </div>
              </button>
            )
          })}
        </div>

        <div
          style={{
            fontSize: 11.5,
            color: inviteNoteColor(pickedNames),
            marginTop: 10,
            lineHeight: 1.5,
          }}
        >
          {inviteNote(pickedNames, distinct)}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 6 }}>
          {SUPERUSER_NOTE}
        </div>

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
          <button type="button" onClick={onClose} style={ghost}>
            Cancel
          </button>
          <button
            type="button"
            disabled={!ready || invite.isPending}
            onClick={() =>
              invite.mutate(invitePayload(name, email, roleIds), {
                onSuccess: () => onClose(),
                /*
                 * A refusal raises the banner and says nothing else — and the
                 * banner is on the page underneath, which this overlay covers.
                 * Left open, the dialog reads as a button that does nothing.
                 * Any other failure keeps it open: its toast portals above
                 * this, and the details are still there to correct.
                 */
                onError: (error) => {
                  if (missingPermission(error) !== null) onClose()
                },
              })
            }
            style={{
              border: "none",
              background: ready ? "var(--accent)" : "var(--line-strong)",
              color: ready ? "#fff" : "var(--txt4)",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "8px 16px",
              borderRadius: 10,
              cursor: ready && !invite.isPending ? "pointer" : "not-allowed",
              fontFamily: "inherit",
              whiteSpace: "nowrap",
            }}
          >
            {invite.isPending ? "Inviting…" : "Send invitation"}
          </button>
        </div>
      </div>
    </div>
  )
}

const field: React.CSSProperties = {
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
  boxSizing: "border-box",
}

const ghost: React.CSSProperties = {
  border: "1px solid var(--line-strong)",
  background: "transparent",
  color: "var(--txt2)",
  fontSize: 12.5,
  fontWeight: 500,
  padding: "8px 14px",
  borderRadius: 10,
  cursor: "pointer",
  fontFamily: "inherit",
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 11,
        letterSpacing: ".07em",
        color: "var(--txt4)",
        marginBottom: 8,
      }}
    >
      {children}
    </div>
  )
}
