"use client"

import {
  READ_FAILED_BUTTON,
  readState,
} from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { useState } from "react"

import { serverWords } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"
import {
  detailLine,
  UNEVALUATABLE,
} from "@/modules/institutions/drawer/go-live-detail"
export { detailLine, UNEVALUATABLE }
export {
  GO_LIVE_ANCHOR,
  TEST_REGISTRATION_ANCHOR,
  TEST_REGISTRATION_RING,
} from "@/modules/institutions/drawer/go-live-anchors"
import {
  GO_LIVE_ANCHOR,
  TEST_REGISTRATION_ANCHOR,
  TEST_REGISTRATION_RING,
} from "@/modules/institutions/drawer/go-live-anchors"
import {
  jumpFor,
  type GoLiveClause,
  type GoLiveJump,
} from "@/modules/institutions/drawer/go-live-jumps"
import {
  GLYPH_PATHS,
  goLiveIcon,
} from "@/modules/institutions/drawer/go-live-icon"

/**
 * IS THIS SCHOOL READY TO GO LIVE? — the MI canvas's GO-LIVE card, pre-live
 * half (`b146/Marketing Intelligence.dc.html:2425-2435`).
 *
 * `GET /platform/tenants/{tenant}/go-live` has computed the whole checklist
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

/** When a school was marked live and by whom, or null while it is not. */
type MarkedLive = { at: string | null; by: string | null }

/**
 * The go-live read's wire shape. EXPORTED so a fixture can be checked against
 * the real one: `GoLiveChecklistCard.test.ts` redeclares it locally, which
 * compiles happily when the two drift apart.
 */
export type GoLive = {
  ready: boolean
  /*
   * OPTIONAL, not merely nullable. The api that serves this field shipped after
   * the console did, and web and api are deployed separately — so for the
   * window between the two, this read answers without it. `live !== null`
   * against `undefined` is TRUE, which took the live branch and crashed on
   * `live.at`: a card that reported every school live, then broke, on a box
   * mid-deploy. Absent and null both mean "not live".
   */
  live?: MarkedLive | null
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
/**
 * The twelfth clause's key. Its detail shows whatever its state, per B147 §5,
 * because the recorded line — "{ref} · registered and settled · recorded …" —
 * lives on that row and nowhere else once a school is done.
 */
const TEST_REGISTRATION = "test_registration_done"

const MARKS: Record<ClauseState, { mark: string; tone: string }> = {
  done: { mark: "✓", tone: "var(--accent)" },
  todo: { mark: "✕", tone: "var(--neg)" },
  unavailable: { mark: "—", tone: "var(--txt4)" },
}

export function GoLiveChecklistCard({
  tenantId,
  schoolName,
  onJump,
}: {
  tenantId: number
  /**
   * WHAT TO CALL THIS SCHOOL in the six places this card names it.
   *
   * ===================================================================
   * THE FULL NAME, NOT THE SHORT NAME — ASK 11
   * ===================================================================
   * This prop used to be `shortName`, and the call site filled it from
   * `institution.shortName`, which the estate payload DERIVES from the
   * school's name when nobody has confirmed one. So the console showed
   * invented initials in the same voice it uses for a confirmed short name:
   * "Mark KSU live" for a school that has never agreed to be KSU, in the
   * dialog that hands its registry over.
   *
   * The fix is the full name, which is never wrong, where derived initials
   * can be. Ask 11 also rules the condition for getting the short name back:
   * a `shortNameConfirmed` boolean on the institution payload, which does not
   * exist yet. Until it does, EVERY short name is treated as unconfirmed —
   * that fails safe and it ships today. No speculative branch is written here
   * for a field that cannot yet be true.
   *
   * Renamed because a prop called `shortName` holding a full name is the bug
   * waiting to be put back by the next person to read the call site.
   */
  schoolName: string
  /**
   * B206 §1's jump. The DRAWER performs it, not this card: switching tab is
   * the drawer's state, and the same-tab jumps scroll a container this card
   * does not own. Passed in rather than read from a context, the shape
   * `onAudit` and `onSettlements` already use.
   */
  onJump: (clause: GoLiveClause, jump: GoLiveJump) => void
}) {
  const read = useQuery({
    queryKey: ["institutions", tenantId, "go-live"],
    queryFn: () =>
      apiClient.get<{ data: GoLive }>(`/platform/tenants/${tenantId}/go-live`, {
        access_token: true,
      }),
    /*
     * B206 §6: "On returning to Overview, by the banner button or the drawer
     * menu, re-read the checklist so a row fixed on the other tab shows ✓
     * straight away."
     *
     * THE GLOBAL DEFAULT DEFEATS THAT. Providers.tsx sets `staleTime` to two
     * minutes for every query, and a staff member who jumps to Payments,
     * names a settlement account and comes back is well inside it — so the
     * remount serves the cached answer and the row they just satisfied still
     * reads ✕. The jump icon's whole promise is that the row ticks itself.
     *
     * INVALIDATION IS NOT ENOUGH ON ITS OWN. It covers the writers that know
     * to call it — today that is the short-name confirm and this card's own
     * mutations, which is two clauses of thirteen. Every other row is fixed
     * on a tab that has never heard of this query. Per-query freshness is
     * what covers the other eleven, and it is the half that cannot rot when
     * a new writer is added on some other tab.
     *
     * ONE LEVER, NOT TWO. `staleTime: 0` achieves the same remount refetch and
     * was written here first — but with both set, neither is load-bearing:
     * removing either one on its own leaves the behaviour, and the suite,
     * unchanged. Config no test can distinguish is config that rots, so this
     * keeps the one that states the rule §6 actually gives ("re-read the
     * checklist on returning to Overview") and does not depend on a staleness
     * number set three files away in `Providers.tsx`.
     */
    refetchOnMount: "always",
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
   * THROUGH `readState`, which is the function written for this and pairs the
   * order with the one composer that can answer null. This card first rolled
   * its own — `grantFrom` plus `grantRefusal` — which was RegformTab's shape
   * and carried two faults with it: `grantRefusal` never answers null, so a
   * retryable failure was indistinguishable from a refusal; and a local
   * extractor reading `data.error.permission` is looser than the estate's
   * `missingPermission`, which also requires
   * `error.code === "MISSING_PERMISSION"` — so an unrelated failure carrying a
   * `permission` field would have been drawn as a 403.
   */
  const state = read.isError ? readState(read.error, true) : null

  if (state !== null) {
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
          <span style={{ fontSize: 13, color: "var(--txt3)" }}>
            {state.text}
          </span>
          {state.retry && (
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

  // `?? null` so an absent field reads as not-live rather than as an object.
  const live = checklist.live ?? null

  // Guarded only against a zero total, which would render NaN%.
  //
  // THE SERVICE DOES NOT ANSWER A FIXED COUNT, which is why `total` is read
  // rather than assumed: `qverse_fees_have_an_account` is spread in only for
  // a school that charges a Qverse fee, so the live answer is twelve clauses
  // for most schools and thirteen for those. B206 §7 puts it as a rule —
  // "the checklist heading counts out of the API's clause total. Don't
  // hard-code 12 or 13 anywhere."
  const pct = total > 0 ? Math.round((done / total) * 100) : 0

  /*
   * THE CANVAS HAS TWO SIBLING BRANCHES, not one body with extra lines: a
   * `liveOn` branch carrying the two live lines, and a `preOn` branch carrying
   * the rows, the test-registration box and the button. So a live school shows
   * neither the clause rows nor the button — which is right, because the rows
   * describe work that is finished and the button offers a verb the API would
   * refuse with GO_LIVE_ALREADY_LIVE.
   */
  if (live !== null) {
    return (
      <Shell pill="LIVE" ready>
        <div style={{ fontSize: 14, fontWeight: 600, marginTop: 10 }}>
          Live · managed by {schoolName}&apos;s registry
        </div>

        {live.at !== null && (
          <div
            style={{
              fontSize: 12,
              color: "var(--txt3)",
              marginTop: 3,
              lineHeight: 1.5,
            }}
          >
            {/*
             * The attribution is omitted rather than guessed when `by` is null:
             * `live_by` is `nullOnDelete`, so an operator since removed leaves
             * the school live with nobody to name, and "by someone" would be
             * worse than the date alone.
             */}
            {live.by === null
              ? `Marked live ${live.at}.`
              : `Marked live ${live.at} by ${live.by}.`}
          </div>
        )}
      </Shell>
    )
  }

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
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: "var(--txt2)", lineHeight: 1.45 }}>
                  {item.label}
                </div>

                {/*
                 * B147 §5: a line UNDER the label, not a third column, because
                 * the drawer is narrow.
                 *
                 * B207 asks 9 and 10 reduce this to one rule — PRINT THE
                 * DETAIL WHEN THERE IS ONE, in every state. The server owns
                 * the reason, and the two older carve-outs were both saying
                 * that badly: row 13 kept its line when met because the
                 * recorded reference appears nowhere else, and B206 §5 wanted
                 * a fixed sentence on an unevaluatable row. Ask 9 settles the
                 * second — the fixed sentence is only the FALLBACK for an
                 * unavailable row whose detail is empty, never a replacement
                 * for a reason the server gave.
                 */}
                {detailLine(item) !== null && (
                  <div
                    style={{
                      fontSize: 11.5,
                      color:
                        item.state === "unavailable"
                          ? "var(--txt4)"
                          : "var(--txt3)",
                      lineHeight: 1.45,
                      marginTop: 1,
                    }}
                  >
                    {detailLine(item)}
                  </div>
                )}
              </div>

              {/*
               * B206 §1: "Never render a dead icon." A clause with no target
               * — today only `qverse_fees_have_an_account`, whose card does
               * not exist in this console — renders its row with no button
               * at all rather than one that opens a tab where the row cannot
               * be fixed. B207 ask 1 ruled that over the alternatives.
               */}
              <JumpIcon item={item} onJump={onJump} />
            </div>
          )
        })}
      </div>

      {/*
       * No name passed: since ask 11 the placeholder guesses no prefix, and
       * that was this box's only use for one. A prop kept "in case" is how a
       * school name finds its way back into a reference format.
       */}
      <TestRegistrationBox
        tenantId={tenantId}
        recorded={items.some(
          (item) => item.key === TEST_REGISTRATION && item.state === "done"
        )}
      />

      <MarkLive
        tenantId={tenantId}
        schoolName={schoolName}
        ready={ready}
        outstanding={total - done}
      />
    </Shell>
  )
}

/**
 * THE TWELFTH CLAUSE'S ONLY WRITE, and the step an operator could not take.
 *
 * `POST /platform/tenants/{id}/go-live/test-registration` shipped with nothing
 * calling it, so recording a test registration was an API call rather than an
 * operator action — and the clause it sets is the last one between a school and
 * `ready`. Lifted from `Marketing Intelligence.dc.html` as drawn.
 *
 * NO CLIENT-SIDE FORMAT CHECK, which is a ruling and not an omission. B147 §2
 * and B148 §4: "a malformed string earns the not-found sentence. Don't lift
 * `\d{4}` or `\d{5}` as a refusal." The canvas once gated on four digits while
 * production mints five, so the drawn check would have refused every real
 * reference an operator pasted off their own done screen.
 *
 * THE SENTENCES ARE THE SERVER'S, read through `serverWords`. All three —
 * not-found, not-settled and no-longer-on-record — are composed by
 * `GoLiveTestRegistration` so the clause's detail on a read and this refusal on
 * a write are the same words about the same fact. Writing them here would make
 * two sources for one sentence.
 */
function TestRegistrationBox({
  tenantId,
  recorded,
}: {
  tenantId: number
  recorded: boolean
}) {
  const queryClient = useQueryClient()
  const [reference, setReference] = useState("")

  const record = useMutation({
    mutationFn: () =>
      apiClient.post(
        `/platform/tenants/${tenantId}/go-live/test-registration`,
        { reference },
        { access_token: true }
      ),
    onSuccess: () => {
      setReference("")
      queryClient.invalidateQueries({
        queryKey: ["institutions", tenantId, "go-live"],
      })
    },
  })

  return (
    <div
      id={TEST_REGISTRATION_ANCHOR}
      style={{ marginTop: 12, scrollMarginTop: 16 }}
    >
      <div style={{ fontSize: 13, fontWeight: 600 }}>Test registration</div>

      {recorded ? (
        <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 3 }}>
          Recorded. See the last row above.
        </div>
      ) : (
        <>
          <div
            style={{
              fontSize: 12,
              color: "var(--txt3)",
              marginTop: 3,
              lineHeight: 1.5,
            }}
          >
            First grant a 100% “Go-live test” waiver on a test student&apos;s
            matric in Settlements → Waivers. Then register that student through
            the live form; their invoices arrive settled. Enter the reference
            from the done screen.
          </div>

          <div
            id={TEST_REGISTRATION_RING}
            style={{
              display: "flex",
              gap: 8,
              marginTop: 8,
              // The input's own radius, per ask 4, so the ring follows the
              // control rather than boxing a row that has no box.
              borderRadius: 9,
              transition: "box-shadow .3s",
            }}
          >
            <input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              /*
               * ASK 11, and ask 12's UI half with it: the placeholder guesses
               * NO prefix. It used to interpolate a short name that may have
               * been derived initials, so it advertised a reference format the
               * registration form does not necessarily issue — a school whose
               * form prefixes KSU would be shown REG-KASU-00001 to copy.
               * The operator has the reference in front of them on the done
               * screen; the console's job is to stop guessing at it.
               */
              placeholder="Reference from the done screen"
              aria-label="Test registration reference"
              style={{
                flex: 1,
                minWidth: 0,
                background: "var(--card)",
                border: "1px solid var(--line-strong)",
                borderRadius: 9,
                padding: "8px 10px",
                fontFamily: "'Geist Mono', monospace",
                fontSize: 12.5,
                color: "var(--txt)",
              }}
            />
            <button
              type="button"
              onClick={() => record.mutate()}
              /*
               * Disabled on an empty box and while in flight. Empty would earn
               * the not-found sentence for a reference the operator never
               * typed, which reads as a server fault rather than a blank field.
               */
              disabled={reference.trim() === "" || record.isPending}
              style={{
                fontSize: 12.5,
                fontWeight: 500,
                color: "var(--accent)",
                background: "transparent",
                border: "1px solid var(--accent-brd)",
                borderRadius: 9,
                padding: "8px 12px",
                cursor:
                  reference.trim() === "" || record.isPending
                    ? "default"
                    : "pointer",
                opacity: reference.trim() === "" || record.isPending ? 0.5 : 1,
                whiteSpace: "nowrap",
              }}
            >
              Check it
            </button>
          </div>

          {record.isError && (
            <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 6 }}>
              {serverWords(record.error) ?? "This didn't work. Try again."}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/**
 * The card shell, its eyebrow and the status pill, shared by the three states
 * so a refusal still reads as this card rather than as a gap in the column.
 *
 * The pill is omitted while the read has not answered or has failed: it
 * reports READY or ONBOARDING and neither is known then. Its LIVE branch —
 * `pill: L ? "LIVE" : ready ? "READY" : "ONBOARDING"` in the seed — needs
 * `tenants.live_at`, which now EXISTS — the column shipped with B141 §2.1's
 * verb — so this card could reach it. It still does not: the LIVE pill and the
 * "Mark {short} live" button are one drawn unit and belong in one lift, and a
 * pill that reported LIVE beside no way to get there would be the worse half.
 */
/**
 * B206 §2's jump icon — a real `<button>`, keyboard reachable in row order,
 * 26 x 26 with the canvas's 8px radius and 1px border.
 *
 * NOTHING AT ALL when the clause has no target, which is the whole of §1's
 * "never render a dead icon" at the render site. An empty button of the right
 * size would still be a tab stop and still look like an affordance.
 */
function JumpIcon({
  item,
  onJump,
}: {
  item: GoLiveItem
  onJump: (clause: GoLiveClause, jump: GoLiveJump) => void
}) {
  const clause = { key: item.key, label: item.label }
  const jump = jumpFor(clause)

  if (jump === null) return null

  const icon = goLiveIcon(clause, jump, item.state)

  return (
    <button
      type="button"
      onClick={() => onJump(clause, jump)}
      aria-label={icon.label}
      title={icon.tooltip}
      style={{
        flex: "none",
        width: 26,
        height: 26,
        marginTop: -2,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 8,
        border: `1px solid ${icon.borderColor}`,
        background: icon.background,
        color: icon.color,
        cursor: "pointer",
        padding: 0,
      }}
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={GLYPH_PATHS[icon.glyph]} />
      </svg>
    </button>
  )
}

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
      id={GO_LIVE_ANCHOR}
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

/*
 * NO LOCAL `grantFrom` HERE ANY MORE. The copy this file carried was the
 * consolidation candidate its own docblock named, and consolidating it turned
 * out to mean deleting it: `readState` already does the lookup, through
 * `missingPermission`, which is both the estate's one extractor and stricter
 * than the copy was. `infrastructure.read` is mapped — "Infrastructure · view"
 * (drawn.ts:425) — so this surface still composes the labelled sentence and
 * not the unlabelled one.
 */

/**
 * B141 §2.1's VERB, and the last step an operator could not take.
 *
 * `POST /platform/tenants/{id}/go-live` shipped with nothing calling it, so
 * marking a school live was an API call. Lifted from
 * `Marketing Intelligence.dc.html` with the pill and the live body, which are
 * one drawn unit: a pill that reported LIVE beside no way to reach it would be
 * the worse half of this change.
 *
 * DISABLED UNTIL READY, AND THE NOTE SAYS WHY. The canvas greys the button to
 * `var(--txt4)` and puts the count beside it, so an operator reads the reason
 * next to the thing they cannot press rather than discovering it in a refusal.
 * The server checks `ready` again regardless — a client that could assert
 * readiness could mark a school live with eleven clauses outstanding — so this
 * is courtesy, not the gate.
 *
 * CANCEL HOLDS THE FOCUS, per the runbook and B147's "focus and disabled
 * semantics: the lift supplies them". Going live hands a school's registration
 * form and admission list to its registry and can only be undone by a platform
 * owner through a ticket, so the default action of a stray Return is the one
 * that changes nothing.
 *
 * THERE IS NO UNDO CONTROL, which is §2.1's ruling and not an omission:
 * "Undoing it is a platform-owner-only DELETE, with no UI in v1." The route
 * exists for whoever answers that ticket.
 */
function MarkLive({
  tenantId,
  schoolName,
  ready,
  outstanding,
}: {
  tenantId: number
  schoolName: string
  ready: boolean
  outstanding: number
}) {
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)

  const markLive = useMutation({
    mutationFn: () =>
      apiClient.post(
        `/platform/tenants/${tenantId}/go-live`,
        {},
        { access_token: true }
      ),
    onSuccess: () => {
      setAsking(false)
      queryClient.invalidateQueries({
        queryKey: ["institutions", tenantId, "go-live"],
      })
    },
  })

  return (
    <>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 12,
        }}
      >
        <span
          style={{
            fontSize: 11.5,
            color: "var(--txt4)",
            flex: 1,
            lineHeight: 1.5,
          }}
        >
          {ready
            ? "Every row is met."
            : `${outstanding} row${outstanding === 1 ? "" : "s"} to finish before ${schoolName} can go live.`}
        </span>

        <button
          type="button"
          onClick={() => setAsking(true)}
          disabled={!ready || markLive.isPending}
          style={{
            background: ready ? "var(--accent)" : "var(--txt4)",
            color: "#fff",
            fontSize: 13,
            fontWeight: 500,
            padding: "9px 15px",
            borderRadius: 10,
            border: "none",
            cursor: ready ? "pointer" : "default",
            whiteSpace: "nowrap",
          }}
        >
          Mark {schoolName} live
        </button>
      </div>

      {markLive.isError && (
        <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 6 }}>
          {serverWords(markLive.error) ?? "This didn't work. Try again."}
        </div>
      )}

      {asking && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 140,
            background: "rgba(10,14,20,.42)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Mark ${schoolName} live?`}
            style={{
              width: 440,
              maxWidth: "100%",
              background: "var(--surface-solid)",
              borderRadius: 18,
              boxShadow: "var(--shadow-pop)",
              padding: "22px 24px",
            }}
          >
            <div style={{ fontSize: 17, fontWeight: 600 }}>
              Mark {schoolName} live?
            </div>

            <div
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                marginTop: 8,
                lineHeight: 1.55,
              }}
            >
              {schoolName}&apos;s registry takes over the registration form and
              admission list. Here they become read-only. Payments, settlements
              and support stay with Qverse.
            </div>

            <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 8 }}>
              To reverse it, raise a ticket. Only a platform owner can undo it.
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button
                type="button"
                autoFocus
                onClick={() => setAsking(false)}
                style={{
                  fontSize: 13,
                  color: "var(--txt2)",
                  background: "transparent",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 10,
                  padding: "9px 15px",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => markLive.mutate()}
                disabled={markLive.isPending}
                style={{
                  marginLeft: "auto",
                  background: "var(--accent)",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 500,
                  padding: "9px 15px",
                  borderRadius: 10,
                  border: "none",
                  cursor: markLive.isPending ? "default" : "pointer",
                }}
              >
                Mark live
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
