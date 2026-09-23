"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"

import type { ApiClientError } from "@/lib/clients/apiClient"
import { useTenant } from "@/lib/tenant/tenant-context"
import { Modal } from "@/modules/portal/components/Modal"
import {
  CANCEL,
  CLOSE,
  DEPARTMENT_LABEL,
  DEPARTMENT_SEARCH_PLACEHOLDER,
  DESIGNATION_LABEL,
  DESIGNATION_PLACEHOLDER,
  DONE,
  DONE_TITLE,
  departmentPicker,
  doneBody,
  emailPlaceholder,
  EMPTY_INVITE_FORM,
  FIRST_NAME_LABEL,
  FIRST_NAME_PLACEHOLDER,
  FULL_NAME_LABEL,
  FULL_NAME_PLACEHOLDER,
  INVITE_MAX_LENGTH,
  INVITE_SUBTITLE,
  INVITE_TITLE,
  inviteNotice,
  invitePayload,
  inviteReady,
  inviteRefusals,
  LAST_NAME_LABEL,
  LAST_NAME_PLACEHOLDER,
  MAIL_FAILED_TITLE,
  mailFailedBody,
  nameHalves,
  offDomainWhileTyping,
  RESEND_NOW,
  resendNowOutcome,
  SEND_INVITATION,
  STAFF_NUMBER_LABEL,
  STAFF_NUMBER_PLACEHOLDER,
  workEmailLabel,
  workEmailNote,
  type InviteForm,
  type InviteRefusals,
} from "@/modules/portal/data/inviteLecturer"
import { toStaffRow, type StaffRow } from "@/modules/portal/data/lecturers"
import { courseStructureQueryOptions } from "@/services/courseStructureApi"
import { usersMutationOptions } from "@/services/usersApi"

/**
 * Inviting a lecturer, lifted from IP39:1420-1483 (bundle 61 tranche 1, Q10).
 *
 * Two rules are stated rather than enforced silently. The admin never sees or
 * sends a password — the invitee sets their own from the link — and the work
 * email must be on the institution's own domain rule, checked as it is typed
 * rather than on submit, because being told at the end which field was wrong
 * is the slower way to find out.
 *
 * The rule is the tenant's (D12), never a hard-coded school: the canvas's
 * unilag strings are seed data, and with no rule set the modal says so and the
 * API accepts any address.
 *
 * NOTHING HERE IS A CLAIM THE API HAS NOT MADE. This modal used to invent its
 * own "Invitation sent" out of local state and never called the backend at
 * all; the done card now draws what POST /users/lecturers/invitations actually
 * answered, including the drawn variant for an account that exists while its
 * invitation email did not go out.
 */

export function InviteLecturer({
  onClose,
  onInvited,
  onNotice,
}: {
  onClose: () => void
  onInvited: (lecturer: StaffRow, notice: string) => void
  /**
   * A further bell line after the row already exists — a "Resend now" the API
   * says went out. Never called for one that did not.
   */
  onNotice?: (notice: string) => void
}) {
  const domain = useTenant()?.staffEmailDomain ?? null

  const [form, setForm] = useState<InviteForm>(EMPTY_INVITE_FORM)
  const [deptQuery, setDeptQuery] = useState("")
  const [refusals, setRefusals] = useState<InviteRefusals>({
    staffNumber: null,
    email: null,
  })
  const [done, setDone] = useState<{
    email: string
    invitationSent: boolean
    lecturerId: number
  } | null>(null)

  const departmentsQuery = useQuery(
    courseStructureQueryOptions.departments.list()
  )

  // The real department list, never programme names (bundle 59 tranche 1).
  const departments = useMemo(
    () =>
      (departmentsQuery.data?.data ?? []).map((d) => ({
        id: d.id,
        name: d.name,
      })),
    [departmentsQuery.data]
  )

  const picker = departmentPicker(departments, deptQuery)

  const invite = useMutation({
    ...usersMutationOptions.inviteLecturer(),
    onSuccess: (res) => {
      const row = toStaffRow(res.data)
      setDone({
        email: res.data.user.email,
        invitationSent: res.invitationSent,
        lecturerId: res.data.id,
      })
      onInvited(row, inviteNotice(res.data.user.email, res.invitationSent))
    },
    onError: (error: ApiClientError) => setRefusals(inviteRefusals(error)),
  })

  // "Resend now" stays on the modal, as the canvas does (IP39:2940-2941): a
  // resend that went brings up the drawn done card, and one the API says did
  // not go leaves the mail-failed card where it is, with no bell line.
  const resend = useMutation({
    ...usersMutationOptions.resendLecturerInvitation(),
    onSuccess: (res) => {
      const outcome = resendNowOutcome(res.data.user.email, res.invitationSent)
      setDone((d) =>
        d === null
          ? d
          : {
              ...d,
              email: res.data.user.email,
              invitationSent: outcome.invitationSent,
            }
      )
      if (outcome.notice !== null) onNotice?.(outcome.notice)
    },
  })

  // A field the API refused is no longer refused once it is being changed.
  const edit = (patch: Partial<InviteForm>) => {
    setForm((f) => ({ ...f, ...patch }))
    setRefusals({ staffNumber: null, email: null })
  }

  const ready = inviteReady(form, domain) && !invite.isPending

  const emailRefusal =
    refusals.email ?? offDomainWhileTyping(form.email, domain)
  const note = workEmailNote(domain)

  // Ruling 42: the name splits into First/Last, both editable. Each half shows
  // the split of the typed name until it is edited, and its own value after.
  const halves = nameHalves(form)

  const send = () => {
    if (!ready) return
    invite.mutate(invitePayload(form))
  }

  if (done !== null && !done.invitationSent) {
    return (
      <Modal onClose={onClose} width={480} label={MAIL_FAILED_TITLE}>
        <div style={{ padding: "6px 2px" }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>
            {MAIL_FAILED_TITLE}
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "8px 0 0",
              lineHeight: 1.6,
            }}
          >
            {mailFailedBody(done.email)}
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                padding: "10px 6px",
                cursor: "pointer",
                border: "none",
                background: "transparent",
                fontFamily: "inherit",
              }}
            >
              {CLOSE}
            </button>
            {/*
              IP39:1469 draws no in-flight state, so none is invented: the
              button is disabled while the request is out and otherwise looks
              exactly as drawn (design gap).
            */}
            <button
              type="button"
              disabled={resend.isPending}
              onClick={() => resend.mutate(done.lecturerId)}
              style={{
                marginLeft: "auto",
                background: "var(--accent)",
                color: "#fff",
                fontSize: 13,
                fontWeight: 500,
                padding: "10px 18px",
                borderRadius: 11,
                cursor: "pointer",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              {RESEND_NOW}
            </button>
          </div>
        </div>
      </Modal>
    )
  }

  if (done !== null) {
    return (
      <Modal onClose={onClose} width={480} label={DONE_TITLE}>
        <div style={{ textAlign: "center", padding: "14px 8px 8px" }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 999,
              background: "var(--good-bg)",
              margin: "0 auto 12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12.5l5 5L20 7" />
            </svg>
          </div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>{DONE_TITLE}</div>
          {/* What INVITED means and how long it lasts, said once, here. */}
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "8px auto 0",
              maxWidth: 330,
              lineHeight: 1.55,
            }}
          >
            {doneBody(done.email)}
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "var(--accent)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 500,
              padding: "10px 22px",
              borderRadius: 11,
              cursor: "pointer",
              marginTop: 16,
              border: "none",
              fontFamily: "inherit",
            }}
          >
            {DONE}
          </button>
        </div>
      </Modal>
    )
  }

  return (
    <Modal onClose={onClose} width={480} label={INVITE_TITLE}>
      <div style={{ fontSize: 17, fontWeight: 600 }}>{INVITE_TITLE}</div>
      <div
        style={{ fontSize: 12.5, color: "var(--txt3)", margin: "4px 0 18px" }}
      >
        {INVITE_SUBTITLE}
      </div>

      <Label>{FULL_NAME_LABEL}</Label>
      {/*
        Retyping the name takes BOTH halves back to tracking it (firstName and
        lastName to null). A half that stayed pinned to an earlier correction
        is the one that gets stored — the API takes each half it is sent as an
        override of its own split (UserModuleService::splitName, "an explicit
        firstName/lastName overrides its half") — so an admin who fixes Last
        for one person and then retypes the name for a DIFFERENT one would
        invite them under the first person's surname, with nothing drawn to
        say so. The correction is re-applied after the name is settled.
      */}
      <input
        value={form.fullName}
        onChange={(e) =>
          edit({ fullName: e.target.value, firstName: null, lastName: null })
        }
        placeholder={FULL_NAME_PLACEHOLDER}
        maxLength={INVITE_MAX_LENGTH.fullName}
        style={{ ...FIELD, marginBottom: 12 }}
      />

      {/*
        Bundle 67 ruling 42 (README45:1561), closing D-27/Q10: the name splits
        into First and Last and BOTH ARE EDITABLE, so the admin fixes a split
        the rule gets wrong — "Ngozi Okonkwo Eze" whose surname is the middle
        word — instead of filing a ticket about it afterwards.

        The ruling names the two halves and nothing else; b45 draws no field
        for them, so the pair is drawn in this modal's own side-by-side shape
        (the 1fr 1fr grid the staff number and designation already sit in
        below) and their labels reuse its shipped field-label pattern.
      */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div>
          <Label>{FIRST_NAME_LABEL}</Label>
          <input
            value={halves.firstName}
            onChange={(e) => edit({ firstName: e.target.value })}
            placeholder={FIRST_NAME_PLACEHOLDER}
            maxLength={INVITE_MAX_LENGTH.firstName}
            style={{ ...FIELD, padding: "11px 13px", marginBottom: 12 }}
          />
        </div>
        <div>
          <Label>{LAST_NAME_LABEL}</Label>
          <input
            value={halves.lastName}
            onChange={(e) => edit({ lastName: e.target.value })}
            placeholder={LAST_NAME_PLACEHOLDER}
            maxLength={INVITE_MAX_LENGTH.lastName}
            style={{ ...FIELD, padding: "11px 13px", marginBottom: 12 }}
          />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div>
          <Label>{STAFF_NUMBER_LABEL}</Label>
          <input
            value={form.staffNumber}
            onChange={(e) => edit({ staffNumber: e.target.value })}
            placeholder={STAFF_NUMBER_PLACEHOLDER}
            maxLength={INVITE_MAX_LENGTH.staffNumber}
            className="portal-mono"
            style={{
              ...FIELD,
              padding: "11px 13px",
              fontSize: 12,
              marginBottom: 14,
            }}
          />
        </div>
        <div>
          <Label>{DESIGNATION_LABEL}</Label>
          <input
            value={form.designation}
            onChange={(e) => edit({ designation: e.target.value })}
            placeholder={DESIGNATION_PLACEHOLDER}
            maxLength={INVITE_MAX_LENGTH.designation}
            style={{ ...FIELD, padding: "11px 13px", marginBottom: 14 }}
          />
        </div>
      </div>
      {refusals.staffNumber !== null && (
        <div
          style={{ fontSize: 12, color: "var(--neg)", margin: "-8px 0 10px" }}
        >
          {refusals.staffNumber}
        </div>
      )}

      <Label>{workEmailLabel(domain)}</Label>
      {/*
        Bundle 60 D12 FALLBACK: with no domain rule set, the modal says so
        rather than naming a school it has no setting for. Drawn in the label's
        own slot — the canvas has no node for this sentence (design gap).
      */}
      {note !== null && <Label>{note}</Label>}
      <input
        value={form.email}
        onChange={(e) => edit({ email: e.target.value })}
        placeholder={emailPlaceholder(domain)}
        maxLength={INVITE_MAX_LENGTH.email}
        className="portal-mono"
        style={{ ...FIELD, fontSize: 12.5, marginBottom: 4 }}
      />
      {emailRefusal !== null && (
        <div style={{ fontSize: 11.5, color: "var(--neg)", marginBottom: 8 }}>
          {emailRefusal}
        </div>
      )}

      <Label style={{ margin: "10px 0 6px" }}>{DEPARTMENT_LABEL}</Label>
      {picker.searchable && (
        <input
          value={deptQuery}
          onChange={(e) => setDeptQuery(e.target.value)}
          placeholder={DEPARTMENT_SEARCH_PLACEHOLDER}
          style={{
            ...FIELD,
            padding: "9px 13px",
            fontSize: 12.5,
            marginBottom: 8,
          }}
        />
      )}
      <div
        style={{
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        {picker.shown.map((d) => {
          const on = form.departmentId === d.id

          return (
            <button
              key={d.id}
              type="button"
              onClick={() => edit({ departmentId: d.id })}
              style={{
                fontSize: 12,
                fontWeight: 500,
                padding: "7px 12px",
                borderRadius: 9,
                cursor: "pointer",
                color: on ? "var(--accent)" : "var(--txt2)",
                background: on ? "var(--accent-soft)" : "transparent",
                border: `1px solid ${
                  on ? "var(--accent-brd)" : "var(--line-strong)"
                }`,
                fontFamily: "inherit",
              }}
            >
              {d.name}
            </button>
          )
        })}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button
          type="button"
          onClick={onClose}
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            padding: "10px 6px",
            cursor: "pointer",
            border: "none",
            background: "transparent",
            fontFamily: "inherit",
          }}
        >
          {CANCEL}
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={send}
          style={{
            marginLeft: "auto",
            background: ready ? "var(--accent)" : "var(--line-strong)",
            color: ready ? "#fff" : "var(--txt4)",
            fontSize: 13,
            fontWeight: 500,
            padding: "11px 20px",
            borderRadius: 11,
            cursor: ready ? "pointer" : "default",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          {SEND_INVITATION}
        </button>
      </div>
    </Modal>
  )
}

const FIELD: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "10px 13px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
}

function Label({
  style,
  children,
}: {
  style?: React.CSSProperties
  children: React.ReactNode
}) {
  return (
    <div
      style={{
        fontSize: 12,
        color: "var(--txt3)",
        marginBottom: 6,
        ...style,
      }}
    >
      {children}
    </div>
  )
}
