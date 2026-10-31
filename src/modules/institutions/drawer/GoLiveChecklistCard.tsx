"use client"

import {
  GRANT_LABELS,
  READ_FAILED,
  READ_FAILED_BUTTON,
  grantRefusal,
} from "@/modules/platform-fee-collection/drawn"
import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"

import apiClient from "@/lib/clients/apiClient"

/**
 * IS THIS SCHOOL READY TO GO LIVE? — the MI canvas's GO-LIVE card, pre-live
 * half (`b146/Marketing Intelligence.dc.html:2425-2435`).
 *
 * `GET /platform/tenants/{tenant}/go-live` has computed all twelve clauses
 * since it shipped and had NO consumer: grepping the portal for `/go-live`
 * returned only the import path of `go-live-strip`, which is §E1's two-row
 * strip on the registrar's Publish & share — a different card. So the one
 * surface that answers "can this school open" existed on the wire and nowhere
 * on screen, and an operator onboarding a university had to infer it from
 * eight other tabs.
 *
 * This is the read only. The "Mark {short} live" button, its confirmation
 * dialog and the live-state body are all drawn in the same canvas region and
 * all belong to the verb — `tenants.live_at` does not exist yet, so there is
 * nothing for them to set and no state for them to report.
 *
 * ===================================================================
 * THE ORDER AND THE LABELS COME FROM THE RESPONSE. NEITHER IS HARDCODED.
 * ===================================================================
 * B146 §5a rules "the API's twelve clauses, in its order" — and then
 * enumerates an order that is NOT the API's, in four positions. The canvas
 * seed carries that enumeration under a comment claiming
 * `TenantGoLiveChecklist` order. `TenantGoLiveChecklist::$order` (:94-115) is
 * the authoritative one and differs:
 *
 *   - `contract_published` is FIRST there and fourth in the ruling's list;
 *   - `session_and_semesters` precedes `has_academic_structure` there and
 *     follows it in the list — and the service explains in a comment why that
 *     order is deliberate (the programme-create dialog cannot be opened at
 *     zero departments, so listing them the other way round "would have an
 *     operator working at the blocked item above the one blocking it");
 *   - `admission_list_imported` precedes `registration_form_published` there
 *     and follows it in the list;
 *   - `form_link_on_the_website` precedes `website_published` there and
 *     follows it in the list.
 *
 * The ruling's labels are also wrong on one clause, and not by a typo:
 * `money_can_be_collected` has TWO labels and the server picks per school —
 * "Manual collection configured" when the school collects its own money,
 * "Gateway credentials set and a settlement account verified" otherwise
 * (:359, :375). "Money can be collected" is neither, so a hardcoded label
 * table would print a string the API never sends.
 *
 * `for()` already sorts `items` into `$order` before answering, so rendering
 * the array as it arrives IS the instruction, and it is immune to both
 * errors. Raised with Design; the mismatch is in the ruling's enumeration,
 * not in the rule.
 *
 * ===================================================================
 * THE COUNT IS THE SERVER'S. THIS CARD NEVER COUNTS.
 * ===================================================================
 * `ready`, `done` and `total` are read off the response and never derived
 * here. The server's rule has a reason this screen cannot see: an UNAVAILABLE
 * clause is NOT ready, deliberately, because "the alternative is a school
 * reading as ready because two of its checks have no implementation, which is
 * the failure this class exists to stop" (:122-127). A client-side recount
 * would have to reimplement that and would drift from it. `total` is likewise
 * read rather than written as 12 — a literal that happens to equal today's
 * total is a stale literal, not a constant.
 */

/** `TenantGoLiveChecklist`'s three states — DONE, TODO, UNAVAILABLE. */
type ClauseState = "done" | "todo" | "unavailable"

type GoLiveItem = {
  key: string
  label: string
  state: ClauseState
  detail: string | null
}

type GoLive = {
  ready: boolean
  done: number
  total: number
  items: GoLiveItem[]
}

/**
 * B146 §5b's three marks, confirmed for this card.
 *
 * The canvas seed was a two-branch ternary on a boolean until b146 and could
 * not express a third state at all; it is now
 * `x[1] === null ? "—" : x[1] ? "✓" : "✕"` with `var(--txt4)` for null, which
 * is B143 §5's own treatment for the one state both rulings word: "in muted
 * ink, with no ✓ or ✕. It's an unknown, not a pass or a fail."
 *
 * It is not dead code pending the clause work. §5b's lasting rule: "once
 * §0b's clause work lands, no clause should be UNAVAILABLE. The mark stays,
 * for any future clause the system can't observe."
 */
const MARKS: Record<ClauseState, { mark: string; tone: string }> = {
  done: { mark: "✓", tone: "var(--accent)" },
  todo: { mark: "✕", tone: "var(--neg)" },
  unavailable: { mark: "—", tone: "var(--txt4)" },
}

export function GoLiveChecklistCard({ tenantId }: { tenantId: number }) {
  const read = useQuery({
    queryKey: ["institutions", tenantId, "go-live"],
    queryFn: () =>
      apiClient.get<{ data: GoLive }>(`/platform/tenants/${tenantId}/go-live`, {
        access_token: true,
      }),
  })

  /*
   * THE GRANT IS READ OFF THE REFUSAL, NOT CHECKED BEFOREHAND.
   *
   * RegformTab's shape, and the reason is not only consistency: the route is
   * gated on `infrastructure.read` while the rest of this tab is institutions-
   * scoped, so BILLING and READ_ONLY can open the drawer and cannot read this.
   * A client-side `can()` test would be a second source of truth for a fact
   * the server already states in the envelope.
   *
   * B145 §3 settles which sentence: every inline read failure in the console
   * reads "This didn't load. Try again.", and a 403 inside one goes to the
   * §A2 composer instead.
   *
   * NOT `grantRefusal(grantFrom(…) ?? "")`, which is RegformTab:94-99's shape
   * and does not work: `grantRefusal` answers `GRANT_UNLABELLED` for an
   * unmapped grant and NEVER null, so `refusal === null` is unreachable there
   * and its READ_FAILED branch cannot render. (`grantRefusalOrNull` is the one
   * that answers null, and drawn.ts:498-506 says it exists for exactly this
   * distinction — "not about words but about the Try again button".) Filed
   * separately; this card keeps the grant itself so the two arms stay
   * distinguishable.
   */
  const grant = read.isError ? grantFrom(read.error) : null
  const refusal = grant !== null ? grantRefusal(grant) : null
  const failed = read.isError && refusal === null

  if (refusal !== null || failed) {
    return (
      <Shell>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            marginTop: 10,
          }}
        >
          {refusal !== null ? (
            <span style={{ fontSize: 13, color: "var(--txt3)" }}>
              {refusal}
            </span>
          ) : (
            <>
              <span style={{ fontSize: 13, color: "var(--txt3)" }}>
                {READ_FAILED}
              </span>
              <button
                type="button"
                onClick={() => void read.refetch()}
                style={{
                  fontSize: 12,
                  color: "var(--accent)",
                  background: "transparent",
                  border: 0,
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                {READ_FAILED_BUTTON}
              </button>
            </>
          )}
        </div>
      </Shell>
    )
  }

  const checklist = read.data?.data

  if (checklist === undefined) {
    return null
  }

  const { ready, done, total, items } = checklist

  // Guarded only against a zero total, which would render NaN%. The service
  // always answers twelve; this card does not get to assume it.
  const pct = total > 0 ? Math.round((done / total) * 100) : 0

  return (
    <Shell pill={ready ? "READY" : "ONBOARDING"} ready={ready}>
      <div style={{ fontSize: 14, fontWeight: 600, marginTop: 10 }}>
        {ready ? "Ready to go live" : `${done} of ${total} ready`}
      </div>

      <div
        style={{
          height: 5,
          borderRadius: 99,
          background: "var(--panel)",
          marginTop: 8,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: "var(--accent)",
          }}
        />
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 10 }}>
        {items.map((item) => {
          const { mark, tone } = MARKS[item.state] ?? MARKS.unavailable

          return (
            <div
              key={item.key}
              style={{
                display: "flex",
                gap: 10,
                alignItems: "flex-start",
                padding: "6px 0",
                borderBottom: "1px solid var(--line)",
                fontSize: 12.5,
              }}
            >
              <span style={{ width: 14, fontWeight: 700, color: tone }}>
                {mark}
              </span>
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  color: "var(--txt2)",
                  lineHeight: 1.45,
                }}
              >
                {item.label}
              </span>
            </div>
          )
        })}
      </div>
    </Shell>
  )
}

/**
 * The card shell, its eyebrow and the status pill, shared by the three states
 * so a refusal still reads as this card rather than as a gap in the column.
 *
 * The pill is omitted while the read has not answered or has failed: it
 * reports READY or ONBOARDING and neither is known then. Its LIVE branch —
 * `pill: L ? "LIVE" : ready ? "READY" : "ONBOARDING"` in the seed — needs
 * `tenants.live_at`, which does not exist, so this card cannot reach it and
 * does not pretend to.
 */
function Shell({
  children,
  pill,
  ready,
}: {
  children: ReactNode
  pill?: string
  ready?: boolean
}) {
  return (
    <section
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 20px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          style={{
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
            fontWeight: 600,
          }}
        >
          GO-LIVE
        </div>
        {pill !== undefined && (
          <span
            className="qhub-mono"
            style={{
              marginLeft: "auto",
              fontSize: 9.5,
              letterSpacing: ".07em",
              padding: "3px 9px",
              borderRadius: 999,
              color: ready === true ? "var(--accent)" : "var(--warn)",
              background:
                ready === true ? "var(--accent-soft)" : "var(--warn-bg)",
            }}
          >
            {pill}
          </span>
        )}
      </div>
      {children}
    </section>
  )
}

/**
 * The grant a refusal names, when it names one.
 *
 * RegformTab:231's function, which is where this shape is documented:
 * `EnsurePlatformPermission` answers `error.permission` beside its code, and
 * `GRANT_LABELS` turns it into words. Anything unmapped returns null so the
 * caller falls to the generic failure. `infrastructure.read` IS mapped —
 * "Infrastructure · view" (drawn.ts:425) — so this surface composes the
 * labelled sentence rather than the unlabelled one.
 *
 * Copied rather than imported because RegformTab does not export it. Worth
 * consolidating next to `grantRefusal` in `drawn.ts`, which is where both
 * callers would reach for it; left alone here because that module is pinned by
 * the §A2 label tests and this slice has no business widening its surface.
 */
function grantFrom(error: unknown): string | null {
  const permission = (
    error as { data?: { error?: { permission?: unknown } } } | null
  )?.data?.error?.permission

  return typeof permission === "string" && permission in GRANT_LABELS
    ? permission
    : null
}
