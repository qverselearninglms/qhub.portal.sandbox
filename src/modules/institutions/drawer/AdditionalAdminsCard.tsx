"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import { errorMessage } from "@/lib/api-error"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import {
  REVOKE,
  primaryAdminControlLabel,
  primaryAdminControls,
  primaryAdminRowFailure,
  primaryAdminTone,
  type PrimaryAdminControl,
} from "@/modules/institutions/drawer/OverviewTab"
import {
  additionalAdminsKey,
  additionalAdminsService,
  type AdditionalAdmin,
  type InviteAdminPayload,
} from "@/modules/institutions/services"
import {
  MissingPermissionBanner,
  missingPermission,
} from "@/modules/platform-shared/MissingPermissionBanner"

/**
 * A school's administrators other than its primary admin, and the form that
 * invites one — ruled 2026-12-15: console only, by QHub staff, inside one
 * institution.
 *
 * Mounted on Infrastructure directly under `PrimaryAdminCard`, so the
 * school's administrators read as one block. Each row is the primary-admin
 * row's shape and takes that row's controls, chip tones and failure lines
 * (`primaryAdminControls`, `primaryAdminTone`, `primaryAdminRowFailure`):
 * same states, same API rules (TenantAdminInvitationService), so one
 * vocabulary.
 *
 * NOT DRAWN BY DESIGN. No canvas carries this card; its words are authored
 * here and should be put to Claude Design with the next bundle.
 */
export const ADDITIONAL_ADMINS_TITLE = "Other administrators"

export const ADDITIONAL_ADMINS_PURPOSE =
  "Invite another administrator to this school. They get the same invitation email as the primary admin and set their own password."

export const NO_ADDITIONAL_ADMINS = "No other administrators yet."

export const SEND_ADMIN_INVITE = "Send invite"

export const SENDING_ADMIN_INVITE = "Sending…"

export const FIRST_NAME = "First name"

export const LAST_NAME = "Last name"

export const WORK_EMAIL = "Work email"

/** The invite went out; said only when the API reports the mail queued. */
export function invitedLine(email: string): string {
  return `Invitation sent to ${email}. The link works for 7 days.`
}

/** The account and link exist, the message did not queue. */
export const INVITE_NOT_EMAILED =
  "The invitation was created but the email did not go out. Use Resend on their row."

/**
 * The form's own check before anything is sent — the API repeats it, and its
 * sentence wins when it disagrees. Null when the form may be sent.
 */
export function inviteAdminProblem(form: InviteAdminPayload): string | null {
  if (form.firstName.trim() === "" || form.lastName.trim() === "") {
    return "Enter their first and last name."
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    return "Enter a valid email address."
  }

  return null
}

/** A row's name, falling back to the address when the account has none. */
export function adminRowName(admin: AdditionalAdmin): string {
  return admin.name.trim() === "" ? admin.email : admin.name
}

const EMPTY_FORM: InviteAdminPayload = {
  firstName: "",
  lastName: "",
  email: "",
}

export function AdditionalAdminsCard({ tenantId }: { tenantId: number }) {
  const queryClient = useQueryClient()

  const [form, setForm] = useState<InviteAdminPayload>(EMPTY_FORM)
  const [formLine, setFormLine] = useState<{
    text: string
    tone: "neg" | "ok"
  } | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState(false)

  /** Which row's control is out, and which control. */
  const [busy, setBusy] = useState<{
    id: number
    control: PrimaryAdminControl
  } | null>(null)
  const [rowFailure, setRowFailure] = useState<{
    id: number
    text: string
  } | null>(null)

  const { data, isError, error } = useQuery({
    queryKey: additionalAdminsKey(tenantId),
    queryFn: () => additionalAdminsService.list(tenantId),
    enabled: Number.isFinite(tenantId) && tenantId > 0,
  })

  const refresh = () =>
    void queryClient.invalidateQueries({
      queryKey: additionalAdminsKey(tenantId),
    })

  const refuse = (thrown: unknown): boolean => {
    const permission = missingPermission(thrown)

    if (permission === null) return false

    setRefused(permission)
    setDismissed(false)

    return true
  }

  const invite = useMutation({
    mutationFn: (payload: InviteAdminPayload) =>
      additionalAdminsService.invite(tenantId, payload),
    onMutate: () => setFormLine(null),
    onSuccess: (answer) => {
      setForm(EMPTY_FORM)
      setFormLine(
        answer.emailed === false
          ? { text: INVITE_NOT_EMAILED, tone: "neg" }
          : { text: invitedLine(answer.admin.email), tone: "ok" }
      )
    },
    onError: (thrown: unknown) => {
      if (refuse(thrown)) return

      setFormLine({
        text: errorMessage(thrown, RECOVERY_LINES.FAILED),
        tone: "neg",
      })
    },
    onSettled: refresh,
  })

  const row = useMutation({
    mutationFn: ({
      id,
      control,
    }: {
      id: number
      control: PrimaryAdminControl
    }) =>
      control === REVOKE
        ? additionalAdminsService.revoke(tenantId, id)
        : additionalAdminsService.resend(tenantId, id),
    onMutate: (press) => {
      setBusy(press)
      setRowFailure(null)
    },
    onError: (thrown: unknown, press) => {
      if (refuse(thrown)) return

      const line = primaryAdminRowFailure(thrown)

      if (line !== null) setRowFailure({ id: press.id, text: line })
    },
    onSettled: () => {
      setBusy(null)
      refresh()
    },
  })

  const submit = () => {
    const problem = inviteAdminProblem(form)

    if (problem !== null) {
      setFormLine({ text: problem, tone: "neg" })

      return
    }

    invite.mutate({
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
    })
  }

  const readRefusal = isError ? missingPermission(error) : null
  const banner = dismissed ? null : (refused ?? readRefusal)
  const admins = data ?? []

  return (
    <div style={CARD}>
      <div style={{ fontSize: 14.5, fontWeight: 600 }}>
        {ADDITIONAL_ADMINS_TITLE}
      </div>
      <div
        style={{
          fontSize: 12,
          color: "var(--txt3)",
          marginTop: 2,
          lineHeight: 1.5,
        }}
      >
        {ADDITIONAL_ADMINS_PURPOSE}
      </div>

      {/* The rows. */}
      <div style={{ marginTop: 12 }}>
        {admins.length === 0 ? (
          <div style={{ fontSize: 12, color: "var(--txt4)" }}>
            {isError && readRefusal === null ? "—" : NO_ADDITIONAL_ADMINS}
          </div>
        ) : (
          admins.map((admin) => (
            <div
              key={admin.id}
              style={{
                padding: "9px 0",
                borderTop: "1px solid var(--line)",
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 500 }}>
                {adminRowName(admin)}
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
                {admin.email}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 7,
                  flexWrap: "wrap",
                  marginTop: 7,
                }}
              >
                {admin.accountStatus !== null && (
                  <span
                    className="qhub-mono"
                    style={{
                      fontSize: 9,
                      letterSpacing: ".07em",
                      padding: "3px 8px",
                      borderRadius: 999,
                      color: primaryAdminTone(admin.accountStatus).color,
                      background: primaryAdminTone(admin.accountStatus)
                        .background,
                    }}
                  >
                    {admin.accountStatus}
                  </span>
                )}

                {primaryAdminControls(admin.accountStatus).map((control) => (
                  <button
                    key={control}
                    type="button"
                    disabled={busy !== null}
                    onClick={() => row.mutate({ id: admin.id, control })}
                    style={control === REVOKE ? QUIET_BUTTON : ACCENT_BUTTON}
                  >
                    {primaryAdminControlLabel(
                      control,
                      busy?.id === admin.id && busy.control === control
                    )}
                  </button>
                ))}
              </div>

              {rowFailure?.id === admin.id && (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--neg)",
                    lineHeight: 1.55,
                    marginTop: 7,
                  }}
                >
                  {rowFailure.text}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* The invite form. */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)",
          gap: 8,
          marginTop: 12,
        }}
      >
        <input
          value={form.firstName}
          onChange={(event) =>
            setForm({ ...form, firstName: event.target.value })
          }
          placeholder={FIRST_NAME}
          aria-label={FIRST_NAME}
          maxLength={100}
          style={FIELD}
        />
        <input
          value={form.lastName}
          onChange={(event) =>
            setForm({ ...form, lastName: event.target.value })
          }
          placeholder={LAST_NAME}
          aria-label={LAST_NAME}
          maxLength={100}
          style={FIELD}
        />
      </div>
      <input
        value={form.email}
        onChange={(event) => setForm({ ...form, email: event.target.value })}
        placeholder={WORK_EMAIL}
        aria-label={WORK_EMAIL}
        type="email"
        maxLength={200}
        style={{ ...FIELD, width: "100%", marginTop: 8 }}
      />

      {formLine !== null && (
        <div
          style={{
            fontSize: 12,
            color: formLine.tone === "neg" ? "var(--neg)" : "var(--accent)",
            marginTop: 8,
            lineHeight: 1.5,
          }}
        >
          {formLine.text}
        </div>
      )}

      <button
        type="button"
        disabled={invite.isPending}
        onClick={submit}
        style={{
          marginTop: 10,
          background: "var(--accent)",
          color: "#fff",
          fontSize: 13,
          fontWeight: 500,
          padding: "9px 16px",
          borderRadius: 10,
          border: "none",
          fontFamily: "inherit",
          cursor: invite.isPending ? "default" : "pointer",
        }}
      >
        {invite.isPending ? SENDING_ADMIN_INVITE : SEND_ADMIN_INVITE}
      </button>

      {banner !== null && (
        <div style={{ marginTop: 10 }}>
          <MissingPermissionBanner
            permission={banner}
            onDismiss={() => setDismissed(true)}
          />
        </div>
      )}
    </div>
  )
}

const CARD: React.CSSProperties = {
  background: "var(--card)",
  borderRadius: 18,
  padding: "18px 20px",
  boxShadow: "var(--shadow-card)",
}

const FIELD: React.CSSProperties = {
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "8px 11px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
  minWidth: 0,
  boxSizing: "border-box",
}

const ACCENT_BUTTON: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 500,
  color: "var(--accent)",
  border: "1px solid var(--accent-brd)",
  borderRadius: 7,
  padding: "4px 10px",
  cursor: "pointer",
  background: "none",
  fontFamily: "inherit",
}

const QUIET_BUTTON: React.CSSProperties = {
  ...ACCENT_BUTTON,
  fontWeight: undefined,
  color: "var(--txt3)",
  border: "1px solid var(--line-strong)",
}
