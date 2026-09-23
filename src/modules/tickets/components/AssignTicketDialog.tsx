"use client"

import { useState } from "react"

import {
  useAssignTicket,
  useTicketAssignees,
  useUnassignTicket,
} from "@/modules/tickets/hooks/use-tickets"
import {
  assignTicketPayload,
  type TicketAssignee,
} from "@/modules/tickets/services/tickets.service"
import type { Ticket } from "@/modules/tickets/types"

/**
 * Assign ticket, lifted from the draft (MI:4001-4048).
 *
 * Picking a row IS the assignment — there is no second confirm step drawn,
 * and none is wanted: handing a ticket to a colleague is reversible by
 * handing it back. Each pick carries the internal note the draft writes with
 * it (MI:5168-5170), so the thread says who took it and when.
 *
 * Anyone can be assigned by typing a full address, staff account or not. That
 * is the whole reason the search box says "or type any email address": the
 * person who can actually fix a billing question is often not in the console.
 */
export function AssignTicketDialog({
  ticket,
  onClose,
}: {
  ticket: Ticket
  onClose: () => void
}) {
  // The one staff directory this console may ask for under tickets.manage,
  // with the rule about who may ask and what a refusal means written down
  // once, in the hook. A second copy here would be a second thing to keep
  // true.
  const { data: team } = useTicketAssignees()

  const assign = useAssignTicket(ticket.id)
  const unassign = useUnassignTicket(ticket.id)

  const [query, setQuery] = useState("")

  const rows = assignCandidates(team, query)
  const emailRow = emailOffered(query, rows.length)
  const noMatch = noStaffMatch(query, rows.length)

  const close = { onSuccess: () => onClose() }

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
        aria-label="Assign ticket"
        style={{
          position: "relative",
          width: 470,
          maxWidth: "calc(94vw / var(--zoom))",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 24,
          color: "var(--txt)",
        }}
      >
        <div
          style={{ fontSize: 16, fontWeight: 600, letterSpacing: "-0.01em" }}
        >
          Assign ticket
        </div>
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            marginTop: 4,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {ticket.reference} · {ticket.subject}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 2 }}>
          Currently: {currentAssignee(ticket)}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "var(--card)",
            border: "1px solid var(--line-strong)",
            borderRadius: 10,
            padding: "9px 12px",
            marginTop: 14,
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
            aria-label="Search staff, or type any email address"
            placeholder="Search staff, or type any email address…"
            style={{
              flex: 1,
              minWidth: 0,
              background: "transparent",
              // Drawn borderless inside the bordered search box, so the ruled
              // ring — "2px accent outline, 2px offset" (bundle 65 ruling #8,
              // README:1418-1419) — is the only focus state this field has, and
              // the inline `outline: "none"` that sat here beat it outright.
              // The border stays gone; the defeat does not.
              border: "none",
              fontSize: 13,
              color: "var(--txt)",
              fontFamily: "inherit",
            }}
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: 10,
            maxHeight: 300,
            overflow: "auto",
          }}
        >
          {rows.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              disabled={assign.isPending}
              onClick={() =>
                assign.mutate(
                  assignTicketPayload({
                    assignedTo: candidate.id,
                    name: candidate.name,
                  }),
                  close
                )
              }
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "10px 10px",
                borderRadius: 11,
                border: "none",
                background: "transparent",
                textAlign: "left",
                fontFamily: "inherit",
                color: "var(--txt)",
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 999,
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  fontWeight: 600,
                  flex: "0 0 34px",
                }}
              >
                {initials(candidate.name)}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                  {candidate.name}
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
                  {candidate.email} · {candidate.role}
                </div>
              </div>
              {/* Their open-ticket count. Nothing serves it, and a count is
                  the kind of figure people act on — so it reads as unmeasured
                  rather than as a confident zero. */}
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt3)",
                  whiteSpace: "nowrap",
                }}
              >
                —
              </div>
            </button>
          ))}

          {emailRow && (
            <button
              type="button"
              disabled={assign.isPending}
              onClick={() =>
                assign.mutate(
                  assignTicketPayload({ assignedEmail: query }),
                  close
                )
              }
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 10px",
                borderRadius: 11,
                border: "1px dashed var(--accent)",
                background: "transparent",
                textAlign: "left",
                fontFamily: "inherit",
                cursor: "pointer",
                marginTop: 4,
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 999,
                  background: "var(--accent)",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flex: "0 0 34px",
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 6h16v12H4z" />
                  <path d="M4 7l8 6 8-6" />
                </svg>
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 500,
                    color: "var(--accent)",
                  }}
                >
                  Assign to {query.trim()}
                </div>
                <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                  They receive an email with the full thread and a console link.
                </div>
              </div>
            </button>
          )}

          {noMatch && (
            <div
              style={{
                padding: "14px 10px",
                fontSize: 12.5,
                color: "var(--txt3)",
              }}
            >
              No staff match — type a full email address to assign anyone.
            </div>
          )}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            marginTop: 14,
            paddingTop: 14,
            borderTop: "1px solid var(--line)",
          }}
        >
          <button
            type="button"
            disabled={unassign.isPending}
            onClick={() => unassign.mutate(undefined, close)}
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              background: "transparent",
              border: "none",
              padding: 0,
              fontFamily: "inherit",
              cursor: "pointer",
            }}
          >
            Unassign
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{
              marginLeft: "auto",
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
        </div>
      </div>
    </div>
  )
}

/* ── derivations ─────────────────────────────────────────────────────── */

/** One pickable person, as the drawn row reads them. */
export type AssignCandidate = {
  id: number
  name: string
  email: string
  role: string
}

/**
 * What a candidate can be built from.
 *
 * GET /platform/tickets/assignees carries {id, username, email} and nothing
 * else; the team directory carries a role and an active flag besides. Both
 * are optional here so one filter serves either list: a list that never says
 * "deactivated" is active by construction — the API filters it — and a list
 * that names no role gets the same unmeasured dash the row's count slot
 * already shows.
 */
export type AssignSource = TicketAssignee & {
  isActive?: boolean
  roles?: { name: string }[]
}

/**
 * The staff the search box is showing.
 *
 * Name, address and role all match, as the draft filters them (MI:5166) —
 * "support engineer" is how people look for the person who handles this kind
 * of ticket. The assignee endpoint names no role, so on that list the role
 * axis matches nothing and the row's role slot reads "—"; the filter keeps
 * the axis because a list that does carry roles is still searched by it.
 * Deactivated accounts are left out: they cannot sign in to pick the thread
 * up, so offering them would be offering a dead end.
 */
export function assignCandidates(
  team: AssignSource[] | undefined,
  query: string
): AssignCandidate[] {
  const needle = query.trim().toLowerCase()

  return (team ?? [])
    .filter((u) => u.isActive !== false)
    .map((u) => ({
      id: u.id,
      name: u.username,
      email: u.email,
      role: u.roles?.[0]?.name ?? "—",
    }))
    .filter(
      (c) =>
        needle === "" ||
        c.name.toLowerCase().includes(needle) ||
        c.email.toLowerCase().includes(needle) ||
        c.role.toLowerCase().includes(needle)
    )
}

/**
 * Whether the "Assign to {address}" row is offered.
 *
 * Only once the typed text is an address and no colleague matches it, so the
 * row cannot be taken for the colleague sitting right above it.
 */
export function emailOffered(query: string, matches: number): boolean {
  return query.trim().indexOf("@") > 0 && matches === 0
}

/** Nothing matched, and what was typed is not an address either. */
export function noStaffMatch(query: string, matches: number): boolean {
  const typed = query.trim()

  return matches === 0 && typed.indexOf("@") < 0 && typed.length > 0
}

/**
 * Who has it now, for the line under the reference.
 *
 * A bare address is shown as the address: it is a real assignment, just not
 * to a staff account.
 */
export function currentAssignee(ticket: Ticket): string {
  return ticket.assignedTo ?? ticket.assignedEmail ?? "Unassigned"
}

/** The draft's avatar initials: first letters, no dots, at most two. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .replace(/\./g, "")
    .slice(0, 2)
    .toUpperCase()
}
