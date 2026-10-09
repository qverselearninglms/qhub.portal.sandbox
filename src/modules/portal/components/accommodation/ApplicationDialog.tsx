"use client"

import { AccDialog } from "@/modules/portal/components/accommodation/AccDialog"
import {
  AccInput,
  OutlineAccentButton,
  OutlineButton,
  PrimaryButton,
  StatusPill,
} from "@/modules/portal/components/accommodation/parts"
import {
  CLAIM_REJECT_PLACEHOLDER,
  REVOKE_PLACEHOLDER,
  applicationDialog,
  reasonAccepted,
} from "@/modules/portal/data/accommodationApplications"
import { TableSkeleton } from "@/modules/learn/components/TableStates"

import type {
  ApplicationDetail,
  HallWithBeds,
} from "@/services/accommodationApi"

/**
 * The drawn application drawer (`acM.app`), 640px.
 *
 * "VERIFY CLAIM" AND "REJECT" HAVE NO ROUTE. There is no POST for either, and
 * the API's own route file calls this "the largest hole in this slice":
 * `PriorityClaim::verify()` exists on the model, but the drawn act is four
 * coordinated writes — the claim's status, the application's history, the
 * student notice carrying the registry's words verbatim, and the audit row —
 * which is service work nobody has written.
 *
 * Both controls keep their place and are inert, in the canvas's own dim
 * treatment. The claims QUEUE is readable today (`?group=claims`), so the
 * Applications tab is useful without them; what is not available is the
 * decision, and this says so by refusing the click rather than by hiding the
 * button or faking a success.
 */
export function ApplicationDialog({
  application,
  loading,
  halls,
  waitlistPosition,
  checkInOpen,
  now,
  canManage,
  canManageResidents,
  busy,
  revokeReason,
  onRevokeReason,
  onClose,
  onManual,
  onCheckIn,
  onRevoke,
}: {
  application: ApplicationDetail | undefined
  loading: boolean
  halls: readonly HallWithBeds[]
  waitlistPosition: number | null
  checkInOpen: boolean
  now: number
  canManage: boolean
  canManageResidents: boolean
  busy: boolean
  revokeReason: string
  onRevokeReason: (reason: string) => void
  onClose: () => void
  onManual: () => void
  onCheckIn: () => void
  onRevoke: () => void
}) {
  if (loading || application === undefined)
    return (
      <AccDialog title="" sub="" width={640} onClose={onClose}>
        <TableSkeleton columns="minmax(0,1fr)" textColumn={0} />
      </AccDialog>
    )

  const view = applicationDialog(application, {
    halls,
    waitlistPosition,
    checkInOpen,
    now,
  })

  return (
    <AccDialog
      title={view.title}
      sub={view.sub}
      status={view.status}
      width={640}
      onClose={onClose}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "150px minmax(0,1fr)",
          gap: "8px 14px",
          marginTop: 16,
          fontSize: 12.5,
        }}
      >
        {view.facts.map((fact) => (
          <div key={fact.k} style={{ display: "contents" }}>
            <div style={{ color: "var(--txt4)" }}>{fact.k}</div>
            <div style={{ color: "var(--txt2)" }}>{fact.v}</div>
          </div>
        ))}
      </div>

      {view.claim !== null && (
        <div
          style={{
            background: "var(--panel)",
            borderRadius: 12,
            padding: "14px 16px",
            marginTop: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>
              Priority claim · {view.claim.group}
            </div>
            <StatusPill badge={view.claim.status} />
          </div>
          <div style={{ fontSize: 12.5, color: "var(--txt2)", marginTop: 6 }}>
            {view.claim.note}
          </div>
          {view.claim.document !== "" && (
            <div
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 11.5,
                color: "var(--accent)",
                marginTop: 6,
              }}
            >
              📎 {view.claim.document}
            </div>
          )}
          <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 4 }}>
            {view.claim.reason}
          </div>
          {view.claim.reviewOn && canManage && (
            <div
              style={{
                display: "flex",
                gap: 8,
                marginTop: 12,
                flexWrap: "wrap",
              }}
            >
              {/* No endpoint behind either control — see the note above. */}
              <PrimaryButton
                disabled
                background="var(--panel)"
                color="var(--txt4)"
              >
                Verify claim
              </PrimaryButton>
              <div style={{ flex: 1, minWidth: 200 }}>
                <AccInput
                  value=""
                  readOnly
                  placeholder={CLAIM_REJECT_PLACEHOLDER}
                />
              </div>
              <OutlineButton disabled>Reject</OutlineButton>
            </div>
          )}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
        {view.manualOn && canManage && (
          <OutlineAccentButton onClick={onManual}>
            Allocate a bed by hand
          </OutlineAccentButton>
        )}
        {view.checkinOn && canManageResidents && (
          <OutlineAccentButton onClick={onCheckIn}>
            Check in
          </OutlineAccentButton>
        )}
      </div>

      {view.revokeOn && canManage && (
        <div
          style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}
        >
          <div style={{ flex: 1, minWidth: 220 }}>
            <AccInput
              value={revokeReason}
              onChange={onRevokeReason}
              placeholder={REVOKE_PLACEHOLDER}
            />
          </div>
          <OutlineButton
            tone="neg"
            disabled={busy || !reasonAccepted(revokeReason)}
            onClick={onRevoke}
          >
            Revoke offer
          </OutlineButton>
        </div>
      )}

      <div style={{ fontSize: 12, fontWeight: 600, marginTop: 18 }}>
        History
      </div>
      {view.history.map((event, i) => (
        <div
          key={`${event.when}-${i}`}
          style={{
            display: "flex",
            gap: 12,
            padding: "7px 0",
            borderBottom: "1px solid var(--line)",
            fontSize: 12,
          }}
        >
          <span style={{ color: "var(--txt4)", width: 110, flex: "0 0 110px" }}>
            {event.when}
          </span>
          <span style={{ color: "var(--txt2)" }}>{event.text}</span>
        </div>
      ))}
    </AccDialog>
  )
}
