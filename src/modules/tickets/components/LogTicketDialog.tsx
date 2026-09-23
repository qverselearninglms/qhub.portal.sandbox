"use client"

import { useState } from "react"

import { useEstateOverview } from "@/modules/platform-observability/hooks/use-observability"
import {
  useLogTicketForTenant,
  useTicketAssignees,
} from "@/modules/tickets/hooks/use-tickets"
import {
  emailWins,
  logTicketPayload,
} from "@/modules/tickets/services/tickets.service"
import {
  PRIORITY_LEVELS,
  PRIORITY_TONES,
  type PriorityLevel,
} from "@/modules/tickets/types"

/**
 * Raising a ticket on a school's behalf, lifted from the draft.
 *
 * Support hears about a problem by phone or in a meeting far more often than
 * through the portal, and the thread has to exist somewhere the school can
 * see it. The endpoint and the hook for this were already built; nothing
 * called them, so the queue could only ever show tickets a school raised
 * itself.
 *
 * The form speaks P1–P3; logTicketPayload turns that into the enum the API
 * stores, and sends whichever assignee won.
 */

export function LogTicketDialog({ onClose }: { onClose: () => void }) {
  const { data: estate } = useEstateOverview()
  // Who the ASSIGN TO pills offer. GET /platform/tickets/assignees, under
  // tickets.manage — the permission the seeded support role actually holds.
  // Asking GET /platform/team instead earned that role a 403 on every open
  // and an empty row of pills; without a directory at all, Unassigned and
  // assign-by-email still work.
  const { data: team } = useTicketAssignees()
  const log = useLogTicketForTenant()

  const [tenantId, setTenantId] = useState<number | null>(null)
  const [subject, setSubject] = useState("")
  const [body, setBody] = useState("")
  const [priority, setPriority] = useState<PriorityLevel>("P2")
  // null is the Unassigned pill: the ticket goes to the grab queue.
  const [assignedTo, setAssignedTo] = useState<number | null>(null)
  const [assignedEmail, setAssignedEmail] = useState("")

  const institutions = estate?.institutions ?? []
  const tenant = institutions.find((i) => i.id === tenantId)

  // The endpoint returns active accounts only — a deactivated one cannot
  // sign in to pick the thread up — so there is nothing left to filter here.
  const staff = team ?? []

  // The draft's rule: an address with an "@" in it wins, and no pill shows
  // as chosen while it does. The same test the payload sends by.
  const byEmail = emailWins(assignedEmail)

  // The draft's own gate: a tenant, and enough of a subject and body to be
  // worth somebody reading.
  const ready =
    tenantId !== null && subject.trim().length > 2 && body.trim().length > 2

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
        aria-label="Log ticket for a tenant"
        style={{
          position: "relative",
          width: 600,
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
          Log ticket for a tenant
        </div>
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          For issues you spot before the tenant reports them — phone calls,
          monitoring alerts, walk-ups.
        </div>

        <Label>TENANT</Label>
        <select
          value={tenantId ?? ""}
          onChange={(e) =>
            setTenantId(e.target.value === "" ? null : Number(e.target.value))
          }
          style={field}
        >
          <option value="">Choose an institution…</option>
          {institutions.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>

        <Label top={18}>TICKET</Label>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject — what is broken, and for whom"
            style={{ ...field, width: undefined, flex: 1, minWidth: 0 }}
          />
          <div style={{ display: "flex", gap: 6 }}>
            {PRIORITY_LEVELS.map((p) => {
              const on = priority === p
              const tone = PRIORITY_TONES[p]

              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  aria-pressed={on}
                  className="qhub-mono"
                  style={{
                    fontSize: 11,
                    letterSpacing: ".05em",
                    padding: "9px 12px",
                    borderRadius: 9,
                    border: `1px solid ${on ? tone.color : "var(--line-strong)"}`,
                    color: on ? tone.color : "var(--txt3)",
                    background: on ? tone.background : "transparent",
                    cursor: "pointer",
                  }}
                >
                  {p}
                </button>
              )
            })}
          </div>
        </div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="What you observed, when it started, and what the tenant has been told so far…"
          rows={3}
          style={{
            ...field,
            marginTop: 8,
            resize: "vertical",
            padding: "11px 13px",
            fontSize: 13,
            lineHeight: 1.55,
          }}
        />

        <Label top={18}>ASSIGN TO (OPTIONAL)</Label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <StaffPill
            name="Unassigned"
            sub="grab-queue · anyone picks it up"
            on={!byEmail && assignedTo === null}
            onClick={() => {
              setAssignedTo(null)
              setAssignedEmail("")
            }}
          />
          {staff.map((u) => (
            <StaffPill
              key={u.id}
              name={u.username}
              sub={u.email}
              on={!byEmail && assignedTo === u.id}
              onClick={() => {
                setAssignedTo(u.id)
                setAssignedEmail("")
              }}
            />
          ))}
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 8,
          }}
        >
          <div
            style={{
              fontSize: 11.5,
              color: "var(--txt4)",
              whiteSpace: "nowrap",
            }}
          >
            or by email
          </div>
          <input
            value={assignedEmail}
            onChange={(e) => setAssignedEmail(e.target.value)}
            placeholder="anyone@qhub.io — they get the thread and a console link"
            style={{
              ...field,
              width: undefined,
              flex: 1,
              minWidth: 0,
              padding: "8px 12px",
              fontSize: 12.5,
            }}
          />
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 18,
            paddingTop: 16,
            borderTop: "1px solid var(--line)",
          }}
        >
          <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
            {tenant
              ? `Opens against ${tenant.name} · first-response SLA starts when you create it`
              : "Pick the tenant this ticket is about"}
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                border: "1px solid var(--line-strong)",
                background: "transparent",
                color: "var(--txt2)",
                fontSize: 12.5,
                fontWeight: 500,
                fontFamily: "inherit",
                padding: "8px 14px",
                borderRadius: 10,
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!ready || log.isPending}
              onClick={() =>
                log.mutate(
                  logTicketPayload({
                    tenantId: tenantId as number,
                    subject,
                    body,
                    priority,
                    assignedTo,
                    assignedEmail,
                  }),
                  { onSuccess: () => onClose() }
                )
              }
              style={{
                border: "none",
                background: ready ? "var(--accent)" : "var(--line-strong)",
                color: ready ? "#fff" : "var(--txt4)",
                fontSize: 12.5,
                fontWeight: 500,
                fontFamily: "inherit",
                padding: "8px 16px",
                borderRadius: 10,
                cursor: ready ? "pointer" : "default",
                whiteSpace: "nowrap",
              }}
            >
              {log.isPending ? "Creating…" : "Create ticket"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const field: React.CSSProperties = {
  width: "100%",
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "10px 13px",
  fontSize: 13.5,
  color: "var(--txt)",
  // No inline `outline`: the ruled ring — "2px accent outline, 2px offset"
  // (bundle 65 ruling #8, README:1418-1419) — is a stylesheet rule in
  // platform-tokens.css, and an inline outline beats it outright. One object, 2
  // fields, one deletion.
  fontFamily: "inherit",
}

function Label({
  children,
  top = 20,
}: {
  children: React.ReactNode
  top?: number
}) {
  return (
    <div
      style={{
        fontSize: 11,
        letterSpacing: ".07em",
        color: "var(--txt4)",
        marginTop: top,
        marginBottom: 8,
      }}
    >
      {children}
    </div>
  )
}

/** A colleague to hand the ticket to; the title carries their address. */
function StaffPill({
  name,
  sub,
  on,
  onClick,
}: {
  name: string
  sub: string
  on: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={sub}
      aria-pressed={on}
      style={{
        fontSize: 12,
        fontWeight: 500,
        color: on ? "var(--accent)" : "var(--txt2)",
        border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
        background: on ? "var(--accent-soft)" : "transparent",
        padding: "7px 12px",
        borderRadius: 999,
        cursor: "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {name}
    </button>
  )
}
