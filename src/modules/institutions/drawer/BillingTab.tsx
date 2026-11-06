"use client"

import { useState } from "react"

import { dayYearWat, monthYearWat, todayWat, watDay } from "@/lib/datetime"
import {
  statusLabel,
  statusTone,
} from "@/modules/billing/components/SubscriptionsTable"
/*
 * ALIASED, because there are two `statusLabel`s and they take different
 * things: `SubscriptionsTable`'s names a SubscriptionStatus for the stat tile
 * above, and this one names an Invoice's state for the row chip. Importing
 * both unaliased would compile against whichever won and quietly label one
 * with the other's vocabulary.
 */
import {
  dueTone,
  invoiceCountNote,
  statusLabel as invoiceStatusLabel,
} from "@/modules/billing/components/BillingLedger"
import {
  litRow,
  litRowHandlers,
} from "@/modules/institutions/components/PlatformShell"
import {
  useInvoices,
  useSubscriptions,
} from "@/modules/billing/hooks/use-billing"
import { formatMinor } from "@/modules/billing/lib/money"
import type { BillingInterval, Invoice } from "@/modules/billing/types"
import { FeeRevenueCard } from "@/modules/institutions/drawer/FeeRevenueCard"
import {
  DateRangeChip,
  DateRangeModal,
  inDateRange,
  monthSerial,
  type DateRange,
} from "@/modules/platform-shared/DateRangeModal"

/**
 * The status segments, as drawn (iStatusTabs, MI:7198) less "Paid late".
 *
 * Paid late needs to know that a settled invoice settled *after* its due date,
 * and nothing in the list payload carries that: an invoice arrives with a
 * status, a due date and `isOverdue`, and `isOverdue` is false for everything
 * already paid (PlatformBillingController::presentInvoice). A segment that
 * could only ever answer "No invoices match these filters." would tell an
 * operator this institution has never paid late — a claim about money nobody
 * has checked — so it waits for the payload to say, exactly as the fleet
 * ledger's own segment does.
 *
 * Overdue takes the fourth place rather than leaving three: it is derived from
 * the due date, it is the segment this tab already shipped, and it is the
 * fourth segment the ledger draws over the very same invoices.
 */
export const STATUS_TABS = ["All", "Paid", "Unpaid", "Overdue"] as const

export type StatusTab = (typeof STATUS_TABS)[number]

/**
 * Which segment an invoice falls under — the ledger's rule, because one
 * invoice cannot be Unpaid on one console screen and Overdue on another.
 *
 * Overdue is derived from the due date and never stored, so an open invoice
 * past its date belongs under Overdue and not under Unpaid: an operator
 * filtering Unpaid is asking what is still in hand, not what has already gone
 * bad.
 */
export function matchesStatus(
  invoice: Pick<Invoice, "status" | "isOverdue">,
  tab: StatusTab
): boolean {
  if (tab === "All") return true
  if (tab === "Overdue") return invoice.isOverdue
  if (tab === "Unpaid") return invoice.status === "ISSUED" && !invoice.isOverdue

  return invoice.status === "PAID"
}

/** The period presets drawn beside them (iPeriodTabs, MI:7202). */
export const PERIOD_PRESETS = [
  "All time",
  "Last 3 months",
  "Last 6 months",
] as const

export type PeriodPreset = (typeof PERIOD_PRESETS)[number]

/**
 * How far back each preset reaches, in whole months (invShown, MI:5086).
 *
 * Counted in months rather than days because an invoice is filed under the
 * month it bills for: "Last 3 months" is this month and the two before it,
 * whole, which is how the draft counts them and how a bursar reads a ledger.
 */
const PRESET_MONTHS: Record<PeriodPreset, number | null> = {
  "All time": null,
  "Last 3 months": 3,
  "Last 6 months": 6,
}

/**
 * The tab's date filter: a preset segment, or a custom range — never both.
 *
 * The draft holds them as two pieces of state that clear each other
 * (iPeriodTabs MI:7204, rgApply MI:7233), so a chip reading "26 Aug – 3 Sep"
 * can never sit beside a lit "Last 3 months" segment describing a different
 * set of invoices from the one on screen.
 */
export type PeriodFilter = { preset: PeriodPreset; range: DateRange | null }

/** Nothing filtered: where the tab opens, and where Reset puts it back. */
export const NO_PERIOD: PeriodFilter = { preset: "All time", range: null }

/** Picking a preset clears the custom range (iPeriodTabs, MI:7204). */
export function choosePeriod(preset: PeriodPreset): PeriodFilter {
  return { preset, range: null }
}

/** Applying a range resets the preset to "All time" (rgApply, MI:7233). */
export function chooseRange(range: DateRange): PeriodFilter {
  return { preset: "All time", range }
}

/** Clearing the chip leaves the preset where it is. */
export function clearRange(filter: PeriodFilter): PeriodFilter {
  return { preset: filter.preset, range: null }
}

/**
 * The day a date filter reads an invoice on: the start of the period it bills
 * for, or — for a one-off, which has no period — the day it was issued.
 *
 * The draft filters on the invoice's own billing month (invShown,
 * MI:5083-5088); a hand-raised invoice has no such month, and the day it was
 * raised is the only date about it an operator could be thinking of. Empty
 * when neither is readable.
 */
export function invoiceDay(
  invoice: Pick<Invoice, "periodStart" | "issuedOn">
): string {
  const source = invoice.periodStart ?? invoice.issuedOn

  return source === null ? "" : watDay(source)
}

/**
 * Whether an invoice falls inside the date filter.
 *
 * Read on the Lagos day, like every other date the console shows. An invoice
 * whose date cannot be read passes only when nothing is being filtered for:
 * it cannot be claimed for a period it might not be in.
 */
export function withinPeriod(
  invoice: Pick<Invoice, "periodStart" | "issuedOn">,
  filter: PeriodFilter,
  now: Date = new Date()
): boolean {
  const day = invoiceDay(invoice)

  if (day === "") return filter.preset === "All time" && filter.range === null

  const months = PRESET_MONTHS[filter.preset]
  const back = monthSerial(todayWat(now)) - monthSerial(day)

  if (months !== null && back >= months) return false

  return inDateRange(day, filter.range)
}

/** "4 of 17 invoices" — the figure beside Reset (iCount, MI:7196). */
export function invoiceCount(shown: number, total: number): string {
  return `${shown} of ${total} invoices`
}

/**
 * What the PERIOD column reads.
 *
 * A one-off has no period, so the draft puts its description there rather than
 * leaving the cell blank — a blank reads as missing data rather than as "this
 * one was raised by hand" (bundle 11).
 */
export function periodText(invoice: Invoice): string {
  if (invoice.isManual) return invoice.notes ?? "raised by hand"

  if (!invoice.periodStart || !invoice.periodEnd) return "—"

  return `${stamp(invoice.periodStart)} – ${stamp(invoice.periodEnd)}`
}

/**
 * This institution's billing, lifted from the draft.
 *
 * Scoped to one tenant, so it answers "what does this institution owe us"
 * without the operator having to filter the estate-wide ledger down to them.
 * Money is per-currency and never summed — an institution billed in two
 * currencies gets two totals, because adding them would invent an exchange
 * rate nobody chose.
 *
 * The filters run over this tenant's invoices in the browser rather than
 * through the list endpoint. Unpaid and Overdue are two segments here and the
 * endpoint's `status=open` cannot tell them apart, the period presets have no
 * parameter to send at all, and the count beside Reset reads "{shown} of
 * {total}" — which needs the unfiltered set to be on screen to count.
 */
export function BillingTab({ tenantId }: { tenantId: number }) {
  const [status, setStatus] = useState<StatusTab>("All")
  const [period, setPeriod] = useState<PeriodFilter>(NO_PERIOD)
  const [picking, setPicking] = useState(false)

  const { data: subscriptions } = useSubscriptions({ tenantId })
  const { data: invoices } = useInvoices({ tenantId })

  const subscription = subscriptions?.[0] ?? null

  const all = invoices?.data ?? []
  /*
   * How many invoices the Outstanding total is made of — the same predicate
   * `outstanding()` sums over, so the figure and the note beside it are one
   * fact counted once. Over `all` for the reason the total is: a tile is a
   * fact about the school, not about the filter.
   */
  const owed = all.filter((invoice) => invoice.outstandingMinor > 0).length

  const rows = all.filter(
    (i) => matchesStatus(i, status) && withinPeriod(i, period)
  )

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* The tab's top card, above the Qverse ledger (bundle 69,
          README:1587-1596; drawn MI:2749-2776). It is the school's own fee
          money, and it sits first because a support call about billing is far
          more often about a student's fee than about our invoice to the
          school. */}
      <FeeRevenueCard tenantId={tenantId} />

      {/*
        THE SUBSCRIPTION STRIP — MI:2965, ruled into place by B167 §5.

        ===================================================================
        WHY THERE IS A STRIP AT ALL
        ===================================================================
        The four drawn tiles are Plan / Contract value / Outstanding / Next
        renewal in a FIXED four-up grid, so lifting them REPLACES the shipped
        four rather than adding to them — and the slot that goes is Status,
        which was the only place in the entire institutions drawer that could
        print PAST DUE, LAPSED or TRIAL. `useSubscriptions` has exactly one
        caller here.

        Displacing it would make a past-due institution indistinguishable
        from a healthy one anywhere in the drawer, and the project
        disciplines forbid inventing a fifth tile or a pill to put it back.
        So it went to Design, and §5 drew this: the label, the status pill,
        and LAPSED's consequence beside it.

        THE PILL'S TONES ARE `statusTone`'s, not a second set. The fleet
        table's pill and this one answer the same question, and two tone maps
        would eventually disagree about what colour a lapsed trial is — the
        same argument that keeps the websites header's status pill shared.
        §5's four tones are that function's four; its fifth, CANCELLED, takes
        the idle pair, which the tile this replaces already used for it. The
        canvas's own `ST[s] || ST.ACTIVE` fallback would have painted a
        cancelled subscription accent-green, and its sample data has no
        cancelled row to reveal that.

        THE READ-ONLY LINE IS `portalReadOnly`'s, as §5 says — not the
        canvas's `dSubRoOn: s === "LAPSED"`. They are different questions and
        the server is explicit about it: PAST_DUE is NOT read-only ("an
        ageing invoice does not close a university mid-term") and a cancelled
        subscription stays writable until the period it paid for runs out. A
        line derived from the status would promise a read-only portal that is
        still accepting work.

        NO STRIP WITHOUT A SUBSCRIPTION. The Plan tile below already says "No
        subscription"; a strip reading "Subscription —" above it would be the
        same absence stated twice, and §5 draws no state for it.
      */}
      {subscription === null ? null : (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            marginBottom: -6,
          }}
        >
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            Subscription
          </span>
          <span
            style={{
              fontFamily: "var(--font-mono), 'Geist Mono', monospace",
              fontSize: 10,
              letterSpacing: "0.07em",
              padding: "3px 9px",
              borderRadius: 999,
              whiteSpace: "nowrap",
              ...statusTone(subscription.status),
            }}
          >
            {statusLabel(subscription.status)}
          </span>
          {subscription.portalReadOnly ? (
            <span style={{ fontSize: 12, color: "var(--neg)" }}>
              Portal is read-only until the outstanding invoice is paid.
            </span>
          ) : null}
        </div>
      )}

      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(0,1fr))",
        }}
      >
        {/*
          THE DRAWN DELTA IS THE BILLING INTERVAL — MI:8105, `delta: "annual"`
          at `deltaColor: var(--txt4)`. What shipped was `"in trial"`, a word
          no canvas on this pane draws, and empty for every institution not in
          a trial, so the slot was blank on almost every school.

          `interval` has been on the subscription payload all along and this is
          its only render site in the drawer — which is why it travels with the
          sentence change below. That sentence was interpolating it, and taking
          it out of there without putting it here would lose it entirely.

          Lower-cased as drawn: "ANNUAL" becomes the drawn "annual", and
          "monthly"/"quarterly"/"session" all read in a delta slot — which is
          exactly what they do NOT do in the sentence below.
        */}
        <Stat
          label="Plan"
          value={subscription?.plan ?? "No subscription"}
          delta={subscription?.interval?.toLowerCase() ?? ""}
          deltaColor="var(--txt4)"
        />
        {/*
          CONTRACT VALUE, the drawn second tile — MI:8108, `{ label:
          "Contract value", value: "$186k", delta: "/year" }`. B167 §5 ships
          the four tiles as drawn, and this slot held Status, which has moved
          to the strip above.

          `contractValueMinor` IS WHAT ONE FULL PERIOD IS WORTH at today's
          roll, which is why the delta names the period rather than saying
          "/year" on a monthly plan. The drawn "/year" is the sample's own
          annual plan; the four intervals each get their noun.

          FORMATTED BY `formatMinor`, which is what Outstanding beside it
          uses — two money tiles in one row read by different formatters
          would be the row disagreeing with itself. The drawn "$186k" is a
          static literal's sample, and this pane's own compact format is
          `compactMoney`'s m/bn scale rather than a thousands one, so the
          sample settles neither.
        */}
        <Stat
          label="Contract value"
          value={
            subscription?.contractValueMinor == null ||
            subscription.currency === null
              ? "—"
              : formatMinor(
                  subscription.contractValueMinor,
                  subscription.currency
                )
          }
          delta={periodNote(subscription?.interval ?? null)}
          deltaColor="var(--txt4)"
        />
        {/*
          OVER `all`, NOT `rows` — THE FILTER IS FOR BROWSING, THE TILE IS A
          FACT ABOUT THE SCHOOL.

          This read `outstanding(rows)`, and `rows` is the status/period
          filter's output (:213). So clicking the drawn "Paid" segment made
          the tile answer "Nothing due" over a school that owes money, and
          clicking a period narrowed the debt to that period without saying
          so. A tile that moves when you change what you are LOOKING at is
          not reporting a balance.

          The canvas cannot settle this one either way: `dBillStats`
          (MI:8102-8107) is a static literal with sample values, so it
          derives nothing. What it does show is that this pane distinguishes
          the two sets deliberately — `iCount` (MI:8110) is
          "{shown} of {total} invoices", which only reads as a sentence if
          the surface knows that the shown set is a slice.

          The drawn tile also carries `color: var(--neg)` on both its value
          and its delta, where this one sets neither. NOT lifted: the literal
          cannot say whether Outstanding is ALWAYS negative-toned or whether
          that sample is red because its one invoice is overdue, and the
          fleet-wide tile beside it (MI:8348) draws the same label with
          `var(--txt)` and a warn delta. Asked of Design rather than guessed.
        */}
        {/*
          THE DRAWN DELTA — MI:8107, `delta: "1 invoice"`: the count of
          invoices the outstanding total is made of. The sentence for it is
          already a shipped export — `invoiceCountNote()` produces exactly
          "1 invoice" / "6 invoices" and the fleet ledger has been calling it
          for its own stats. Counted over the same predicate the total sums,
          so the figure and its note cannot disagree.

          THE EMPHASIS IS CONDITIONAL, AND THAT IS A READING. `dBillStats` is a
          static literal with `color: var(--neg)`, and a literal cannot say
          whether the red belongs to the TILE or to the sample, whose one
          invoice is overdue. Painting it unconditionally would put "Nothing
          due" in red, which is the one reading that is certainly wrong — and
          the fleet-wide tile for this same label (MI:8348) uses `var(--txt)`
          with a warn delta. So: red while money is owed, the default
          otherwise. Raised with Design when this tile's scope was fixed; B165
          did not answer it, so the narrower reading stands.
        */}
        <Stat
          label="Outstanding"
          value={outstanding(all)}
          delta={invoiceCountNote(owed)}
          deltaColor="var(--neg)"
          color={owed > 0 ? "var(--neg)" : undefined}
        />
        {/*
          NEXT RENEWAL, the drawn fourth tile — MI:8110, `{ label: "Next
          renewal", value: "Feb 2027", delta: "auto" }`. It replaces an
          Invoices count that the card below already states twice: the
          "{shown} of {total} invoices" line beside Reset, and the rows
          themselves.

          THE DATE IS SERVED, NOT DERIVED. `nextRenewalOn` is
          `nextPeriod()`'s own start; working it out here from
          `invoicedThrough` plus an interval would make this a second
          authority on a date of record, which is exactly what the
          presenter's note on `overdueDays` forbids.

          NULL IS A SESSION PLAN, billed by hand, with no period length and
          so no renewal to name. Drawn as the em dash this file already uses
          for an absent date (`stamp()`) with no delta — the canvas draws no
          state for it, and "auto" is the one word that would certainly be
          wrong there.
        */}
        <Stat
          label="Next renewal"
          value={
            subscription?.nextRenewalOn == null
              ? "—"
              : monthYearWat(subscription.nextRenewalOn)
          }
          delta={subscription?.nextRenewalOn == null ? "" : "auto"}
          deltaColor="var(--txt4)"
        />
      </div>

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
            padding: "16px 22px 0",
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 600 }}>Invoices</div>
          <div
            style={{ marginLeft: "auto", fontSize: 12, color: "var(--txt3)" }}
          >
            {/*
              A LITERAL, AS MI:2979 DRAWS IT — "Billed annually · payments by
              transfer", with no interpolation anywhere in it.

              What was here could print four words the canvas never draws, and
              two were not grammatical: `BillingInterval` is MONTHLY |
              QUARTERLY | ANNUAL | SESSION, so it rendered "Billed annual" and
              "Billed session". And the `?? "annually"` fallback asserted an
              annual billing cadence in the same card whose Plan tile reads
              "No subscription".

              THE GUARD COULD NOT CATCH IT. This file's suite mocks
              `useSubscriptions` as `{ data: [] }`, so `subscription` is null
              in every case and the assertion on this sentence only ever
              exercised the fallback — it pinned the one path on which the
              sentence is false. A case with a subscription now sits beside it.

              The interval is not lost: it moves to the Plan tile's delta,
              which is where MI:8105 draws it.
            */}
            Billed annually · payments by transfer
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "14px 22px 0",
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 10,
              padding: 3,
            }}
          >
            {STATUS_TABS.map((tab) => (
              <Seg key={tab} on={status === tab} onClick={() => setStatus(tab)}>
                {tab}
              </Seg>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 10,
              padding: 3,
            }}
          >
            {PERIOD_PRESETS.map((preset) => {
              // The segment is lit only when it is the chosen preset AND no
              // range has taken over — two date filters cannot both be on.
              const on = period.preset === preset && period.range === null

              return (
                <Seg
                  key={preset}
                  on={on}
                  onClick={() => setPeriod(choosePeriod(preset))}
                >
                  {preset}
                </Seg>
              )
            })}
          </div>

          <DateRangeChip
            range={period.range}
            onOpen={() => setPicking(true)}
            onClear={() => setPeriod(clearRange(period))}
          />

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
                fontSize: 11.5,
                color: "var(--txt4)",
                whiteSpace: "nowrap",
              }}
            >
              {invoiceCount(rows.length, all.length)}
            </div>
            <button
              type="button"
              onClick={() => {
                setStatus("All")
                // The custom range goes with the presets: a Reset that leaves
                // a chip lit has not reset the list it sits above.
                setPeriod(NO_PERIOD)
              }}
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                fontFamily: "inherit",
                padding: 0,
              }}
            >
              Reset
            </button>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "130px minmax(0,1fr) 120px 110px 110px",
            columnGap: 16,
            padding: "14px 22px 8px",
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
          }}
        >
          <div>INVOICE</div>
          <div>PERIOD</div>
          <div>AMOUNT</div>
          <div>DUE</div>
          <div>STATUS</div>
        </div>

        {rows.map((invoice) => (
          <Row key={invoice.id} invoice={invoice} />
        ))}

        {rows.length === 0 && (
          <div
            style={{
              padding: "26px 22px",
              borderTop: "1px solid var(--line2)",
              fontSize: 13,
              color: "var(--txt3)",
            }}
          >
            No invoices match these filters.
          </div>
        )}
      </div>

      {picking && (
        <DateRangeModal
          target="inv"
          value={period.range}
          onCancel={() => setPicking(false)}
          onApply={(range) => {
            setPeriod(chooseRange(range))
            setPicking(false)
          }}
        />
      )}
    </div>
  )
}

/**
 * `BST` at MI:5863-5867 — the drawn status vocabulary and its tones.
 *
 * FOUR WORDS, and the shipped chip printed the WIRE's instead: `InvoiceStatus`
 * is `DRAFT | ISSUED | PAID | VOID`, so an open invoice that was not yet past
 * its due date rendered ISSUED — a word no canvas draws — and a cancelled one
 * rendered VOID, likewise.
 *
 * THE TONE WAS WRONG TOO, and in the direction that matters: the chip painted
 * an OVERDUE invoice `var(--warn)` on `var(--warn-bg)`, which is this map's
 * UNPAID entry. Overdue is `var(--neg)`, and the difference between "not paid
 * yet" and "past its due date" is the whole reason the Outstanding tile exists.
 *
 * DRAFT AND VOID ARE NOT IN THE MAP, because the canvas has no fixture for
 * either — its six invoice rows are PAID, UNPAID and PAID LATE. They keep the
 * wire's word (the fleet ledger does the same, so one state is not named two
 * ways across two surfaces) and take a neutral tone, which is the smallest
 * claim available for a state the drawing did not anticipate. Recorded as a
 * copy gap rather than papered over by mapping them onto a word that would be
 * false about money.
 */
const DRAWN_STATUS_TONES: Record<
  string,
  { color: string; background: string }
> = {
  PAID: { color: "var(--accent)", background: "var(--good-bg)" },
  UNPAID: { color: "var(--warn)", background: "var(--warn-bg)" },
  OVERDUE: { color: "var(--neg)", background: "var(--neg-bg)" },
  "PAID LATE": { color: "var(--warn)", background: "var(--warn-bg)" },
}

const UNDRAWN_STATUS_TONE = {
  color: "var(--txt3)",
  background: "var(--panel)",
}

function Row({ invoice }: { invoice: Invoice }) {
  /*
   * THE DRAWN ROW HOVER (MI:3015, `style-hover="background:var(--row-hover)"`),
   * which this row did not have. `--row-hover` is a defined token in both
   * themes and the canvas applies it to every table row it draws.
   *
   * TWO SOURCES, NOT ONE — `litRow`'s rule, and why a bare `onMouseEnter` is
   * forbidden across this module by `focus-ring.test.ts`: the wash is painted
   * out of React state, so it is not in the cascade at all, and a row whose
   * hover is a boolean has to answer FOCUS itself or a keyboard sits on it
   * while it stays flat. The identical deviation on the Audit pane was closed
   * through these same two helpers in `7bec051`.
   */
  const [hovered, setHovered] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)

  const label = invoiceStatusLabel(invoice)
  const tone = DRAWN_STATUS_TONES[label] ?? UNDRAWN_STATUS_TONE

  return (
    <div
      {...litRowHandlers(invoice.number, setHovered, setFocused)}
      style={{
        display: "grid",
        gridTemplateColumns: "130px minmax(0,1fr) 120px 110px 110px",
        columnGap: 16,
        alignItems: "center",
        padding: "12px 22px",
        fontSize: 13,
        borderTop: "1px solid var(--line2)",
        background:
          litRow(hovered, focused) === invoice.number
            ? "var(--row-hover)"
            : "transparent",
      }}
    >
      <div className="qhub-mono" style={{ fontSize: 12, color: "var(--txt2)" }}>
        {invoice.number}
      </div>

      <div
        style={{
          minWidth: 0,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {/* A one-off has no period. The chip and the description go here
            rather than leaving the cell blank, because blank reads as missing
            data — the same chip the fleet ledger draws, so one invoice does
            not announce itself two ways on two screens. */}
        {invoice.isManual && (
          <span
            style={{
              fontSize: 9,
              fontWeight: 600,
              letterSpacing: ".06em",
              color: "var(--series2)",
              background: "var(--warn-bg)",
              padding: "2px 7px",
              borderRadius: 6,
              marginRight: 7,
            }}
          >
            ONE-OFF
          </span>
        )}
        <span style={{ color: "var(--txt2)" }}>{periodText(invoice)}</span>
      </div>

      <div className="qhub-mono" style={{ fontSize: 12.5, fontWeight: 500 }}>
        {formatMinor(invoice.totalMinor, invoice.currency)}
      </div>

      {/*
        `dueColor` in the drawn fixtures (MI:5758-5763), which is a
        THREE-way answer and shipped as a two-way one: overdue reads
        `var(--neg)`, still open reads `var(--warn)`, and a settled or
        voided invoice reads as ordinary text. The shipped version painted
        an overdue due date warn — the same conflation the status chip
        made, in the same direction.

        `dueTone` is the fleet ledger's, imported for the reason
        `invoiceStatusLabel` is: two surfaces drawing one fact should not
        each derive it.
      */}
      <div style={{ fontSize: 12.5, color: dueTone(invoice) }}>
        {invoice.status === "PAID"
          ? `paid ${stamp(invoice.issuedOn)}`
          : invoice.dueOn === null
            ? "—"
            : stamp(invoice.dueOn)}
      </div>

      <div>
        <span
          className="qhub-mono"
          style={{
            fontSize: 10,
            letterSpacing: ".05em",
            padding: "4px 8px",
            borderRadius: 7,
            color: tone.color,
            background: tone.background,
          }}
        >
          {/*
            `statusLabel` is the FLEET LEDGER's, imported rather than
            re-derived. It was reimplemented inline here as
            `invoice.isOverdue && !paid ? "OVERDUE" : invoice.status`, which
            differs from it twice: it printed the wire's ISSUED for an open
            invoice, and it gated OVERDUE on `!paid` where the ledger gates on
            `isOverdue` alone. One surface should not name the same state two
            ways, and two surfaces should not either — that function's own
            docblock cites the same drawn vocabulary (MI:5179-5196).

            OVERDUE is derived from the due date, not a stored status — a
            stored one needs a sweep to stay true.
          */}
          {label}
        </span>
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  delta,
  deltaColor,
  color,
}: {
  label: string
  value: string
  delta?: string
  deltaColor?: string
  color?: string
}) {
  return (
    <div
      style={{
        padding: "16px 18px",
        borderRight: "1px solid var(--line)",
      }}
    >
      <div style={{ fontSize: 12.5, color: "var(--txt3)", marginBottom: 6 }}>
        {label}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 7,
          whiteSpace: "nowrap",
        }}
      >
        <div
          style={{
            fontSize: 20,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color: color ?? "var(--txt)",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {value}
        </div>
        {delta !== undefined && delta !== "" && (
          <div
            style={{
              fontSize: 12,
              fontWeight: 500,
              color: deltaColor ?? "var(--txt3)",
            }}
          >
            {delta}
          </div>
        )}
      </div>
    </div>
  )
}

function Seg({
  on,
  onClick,
  children,
}: {
  on: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontSize: 12,
        fontWeight: on ? 600 : 400,
        color: on ? "var(--txt)" : "var(--txt3)",
        background: on ? "var(--card)" : "transparent",
        boxShadow: on ? "var(--shadow-sm)" : "none",
        padding: "6px 11px",
        borderRadius: 8,
        border: "none",
        cursor: "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  )
}

/**
 * Outstanding across the invoices it is GIVEN — and the tile gives it all of
 * them, never the filtered set.
 *
 * The sentence here used to read "across the shown invoices", which described
 * the defect as though it were the design: the one caller passed the
 * status/period filter's output, so the tile denied money that was owed as
 * soon as an operator clicked "Paid". The caller says why it passes `all`.
 *
 * Per-currency, never summed. An institution billed in two currencies gets
 * both totals side by side — adding them would invent an exchange rate
 * nobody chose.
 */
/**
 * What the Contract value tile's delta says — the period the figure is for.
 *
 * MI:8108 draws "/year" beside an annual plan's contract value, and
 * `contractValueMinor` is "what one full period is worth at today's roll" —
 * so the slash-noun has to follow the interval, or a monthly subscription
 * would report its month as a year.
 *
 * EMPTY FOR NO INTERVAL, like the Plan tile's own delta does (`?? ""`): there
 * is no period to name, and the figure beside it is the em dash anyway.
 */
export function periodNote(interval: BillingInterval | null): string {
  switch (interval) {
    case "MONTHLY":
      return "/month"
    case "QUARTERLY":
      return "/quarter"
    case "ANNUAL":
      return "/year"
    case "SESSION":
      return "/session"
    default:
      return ""
  }
}

function outstanding(invoices: Invoice[]): string {
  const byCurrency = new Map<string, number>()

  for (const invoice of invoices) {
    if (invoice.outstandingMinor <= 0) continue

    byCurrency.set(
      invoice.currency,
      (byCurrency.get(invoice.currency) ?? 0) + invoice.outstandingMinor
    )
  }

  if (byCurrency.size === 0) return "Nothing due"

  return [...byCurrency.entries()]
    .map(([currency, minor]) => formatMinor(minor, currency))
    .join(" · ")
}

function stamp(iso: string | null): string {
  if (!iso) return "—"

  return dayYearWat(iso)
}
