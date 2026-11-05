"use client"

import { useMemo, useState } from "react"

import { dayWat, dayYearWat, isTodayWat } from "@/lib/datetime"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import {
  RAISE_INVOICE,
  RaiseInvoiceDialog,
} from "@/modules/billing/components/RaiseInvoiceDialog"
import { SubscriptionsTable } from "@/modules/billing/components/SubscriptionsTable"
import { formatMinor } from "@/modules/billing/lib/money"
import {
  useInvoices,
  usePlans,
  useRecordPayment,
  useSendReminder,
} from "@/modules/billing/hooks/use-billing"
import type { Invoice, RevenueRow } from "@/modules/billing/types"

const GRID =
  "122px minmax(0,1.4fr) minmax(0,1.6fr) 100px 84px 130px 100px 210px"

const ROW_MIN_WIDTH = 1160

type View = "invoices" | "plans"

/**
 * The ledger's own copy, lifted from the draft (MI:7432, MI:7566, MI:7583)
 * rather than written here.
 */
export const LEDGER_SUBTITLE =
  "Every invoice across the fleet · payments arrive by bank transfer and reconcile within a day"

export const SEARCH_PLACEHOLDER = "Search invoice, institution, amount…"

/** The dropdown's unfiltered label (MI:7557). */
export const ALL_INSTITUTIONS = "All institutions"

/** What the "Next auto-run" stat says under its date (MI:7437). */
export const AUTO_RUN_NOTE = "monthly platform fees"

/**
 * Rows a page, and the sizes the footer offers — 8 / 16 / 32, opening on 8.
 *
 * Bundle 67's ruling 21 (README:1503) — "8/16/32 confirmed everywhere; the
 * drawn 6/12/24 and 10/20/40 correct" — covers this table too. The ledger had
 * been paging at a hard-coded ten with no size control on it at all, which is
 * the canvas's own demo default (`pager(…, 10)`) rather than a drawn control,
 * and precisely the number the ruling corrects. Every other console table
 * already pages at these three (D-41, bundle 12); "everywhere" now includes
 * this one.
 */
export const LEDGER_PAGE_SIZES = [8, 16, 32] as const

/** The size the ledger opens on: the smallest of the three. */
export const LEDGER_DEFAULT_PAGE_SIZE: number = LEDGER_PAGE_SIZES[0]

/** How many pages the filtered ledger runs to at the chosen size. */
export function ledgerLastPage(shown: number, perPage: number): number {
  return Math.max(1, Math.ceil(shown / perPage))
}

/** The window of rows the chosen page and size put on screen. */
export function ledgerRows<T>(rows: T[], page: number, perPage: number): T[] {
  return rows.slice((page - 1) * perPage, page * perPage)
}

/**
 * The status filter, as drawn (MI:7552) less its fifth segment, "Paid late".
 *
 * Paid late needs to know that a settled invoice settled after its due date.
 * Nothing in the list payload carries that: an invoice arrives with a status,
 * a due date and `isOverdue`, and `isOverdue` is false for everything already
 * paid. A segment that could only ever answer "No invoices match these
 * filters" would tell an operator no institution has ever paid late — a claim
 * about money nobody has checked — so it waits for the payload to say.
 */
export const STATUS_TABS = ["All", "Paid", "Unpaid", "Overdue"] as const

export type StatusTab = (typeof STATUS_TABS)[number]

/**
 * Which segment an invoice falls under.
 *
 * Overdue is derived from the due date and never stored, so an open invoice
 * past its date belongs under Overdue and not under Unpaid — the draft draws
 * them as two segments and two colours, and an operator filtering Unpaid is
 * asking what is still in hand, not what has already gone bad.
 */
export function matchesStatusTab(
  invoice: Pick<Invoice, "status" | "isOverdue">,
  tab: StatusTab
): boolean {
  if (tab === "All") return true
  if (tab === "Overdue") return invoice.isOverdue
  if (tab === "Unpaid") return invoice.status === "ISSUED" && !invoice.isOverdue

  return invoice.status === "PAID"
}

/**
 * What the ledger asks the endpoint for.
 *
 * GET /platform/billing/invoices answers with at most its newest 200 invoices
 * and has no pagination, so a filter applied in the browser filters that
 * window rather than the ledger. Past 200 invoices that is a lie about money:
 * an estate whose only overdue invoices are its oldest would read a real
 * amount under Overdue and, on clicking the Overdue segment, "No invoices
 * match these filters" under it. The segment and the institution therefore go
 * to the server, which applies them BEFORE the cap.
 *
 * Both open segments ask for `open`, never `overdue`. The endpoint's overdue
 * branch is strictly past due (`due_on < today`) while a row's own isOverdue
 * flag counts an invoice due TODAY as overdue, so asking for `overdue` would
 * drop a due-today invoice out of Overdue and out of Unpaid at once and leave
 * it in no segment but All. Unpaid and Overdue split the open set here
 * instead, where that one flag decides both.
 *
 * All with no institution asks for nothing, which is the same request as the
 * unfiltered ledger below it — one fetch, not two.
 */
export function ledgerQueryParams(
  tab: StatusTab,
  tenantId: number | null
): { status?: string; tenantId?: number } {
  const params: { status?: string; tenantId?: number } = {}

  if (tab === "Paid") params.status = "PAID"
  if (tab === "Unpaid" || tab === "Overdue") params.status = "open"
  if (tenantId !== null) params.tenantId = tenantId

  return params
}

/** The two status reads the stat counts are taken from. */
export const OPEN_QUERY = { status: "open" } as const
export const PAID_QUERY = { status: "PAID" } as const

/**
 * The badge, in the draft's vocabulary (MI:5179-5196): an open invoice reads
 * UNPAID rather than the API's ISSUED, because the segment above it says
 * Unpaid and one surface should not name the same state two ways.
 */
export function statusLabel(
  invoice: Pick<Invoice, "status" | "isOverdue">
): string {
  if (invoice.isOverdue) return "OVERDUE"

  return invoice.status === "ISSUED" ? "UNPAID" : invoice.status
}

/**
 * The due date's colour (MI:7572): overdue reads neg, still open reads warn,
 * and a settled or voided invoice reads as ordinary text.
 */
export function dueTone(
  invoice: Pick<Invoice, "status" | "isOverdue">
): string {
  if (invoice.isOverdue) return "var(--neg)"

  return invoice.status === "ISSUED" ? "var(--warn)" : "var(--txt3)"
}

/**
 * A date in the one format the product shows — day first, on the Lagos clock
 * (README bundle 60 DATES; bundle 63 ruling 8) — the same stamp the
 * institution drawer's billing tab renders an invoice with. These arrive as
 * plain ISO days and read as "2026-09-10" if they are printed raw.
 */
export function stamp(iso: string | null): string {
  if (!iso) return "—"

  const day = dayYearWat(iso)

  return day === "" ? "—" : day
}

/**
 * "Next auto-run", from the scheduler's own definition of the billing run.
 *
 * Null is a real answer — an estate whose schedule holds no billing run has no
 * next run to promise — and the drawn fallback for anything unmeasured is an
 * em dash, not a date nothing will honour.
 */
export function nextAutoRun(at: string | null | undefined): string {
  if (!at) return "—"

  const day = dayWat(at)

  return day === "" ? "—" : day
}

/** "1 invoice", "6 invoices" — the figure beside each stat (MI:7434-7436). */
export function invoiceCountNote(n: number): string {
  return `${n} invoice${n === 1 ? "" : "s"}`
}

/** "12 of 34 invoices", beside Reset in the filter row (MI:7566). */
export function ledgerCount(shown: number, total: number): string {
  return `${shown} of ${total} invoices`
}

/** The footer sentence (MI:7583), word for word. */
export function ledgerFooter(shown: number, total: number): string {
  return `Showing ${shown} of ${total} invoices · marking paid posts to the tenant's audit log`
}

/**
 * What the period column reads. A one-off has no period, so the draft puts its
 * description there rather than leaving the cell blank — a blank reads as
 * missing data rather than as "this one was raised by hand".
 */
export function periodText(invoice: Invoice): string {
  if (invoice.isManual) return invoice.notes ?? "raised by hand"

  if (!invoice.periodStart || !invoice.periodEnd) return "—"

  return `${stamp(invoice.periodStart)} → ${stamp(invoice.periodEnd)}`
}

/**
 * What a search matches: what the row actually shows. Typing an amount finds
 * the invoice whose amount reads that way, which is what the placeholder
 * promises, and a formatted date finds the period it is printed in.
 */
export function searchText(invoice: Invoice): string {
  return [
    invoice.number,
    invoice.institution ?? "",
    periodText(invoice),
    formatMinor(invoice.totalMinor, invoice.currency),
  ]
    .join(" ")
    .toLowerCase()
}

export function matchesQuery(invoice: Invoice, query: string): boolean {
  const q = query.trim().toLowerCase()

  return q === "" || searchText(invoice).includes(q)
}

/** An institution the dropdown offers. The id is what the server filters on. */
export interface LedgerInstitution {
  tenantId: number
  name: string
}

/**
 * The institutions the dropdown offers, taken from the invoices on the ledger.
 *
 * Nothing here names an institution the ledger cannot then show, and the list
 * is built from the UNFILTERED read — never from the page in front of you —
 * so picking one does not empty the menu it was picked from.
 *
 * Each option carries its tenant id, because picking one narrows the ledger at
 * the server (`tenantId`) rather than in the browser: filtering by name over a
 * capped window would hide an institution's older invoices the moment the
 * estate passed 200.
 */
export function institutionsIn(invoices: Invoice[]): LedgerInstitution[] {
  const byTenant = new Map<number, string>()

  for (const invoice of invoices) {
    if (invoice.institution !== null) {
      byTenant.set(invoice.tenantId, invoice.institution)
    }
  }

  return [...byTenant]
    .map(([tenantId, name]) => ({ tenantId, name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Billing, lifted from the draft.
 *
 * Revenue is reported PER CURRENCY and never summed across them. There is no
 * FX in this system, so one combined total spanning NGN and USD would be
 * arithmetic on incompatible units dressed up as a number somebody might act
 * on.
 */
export function BillingLedger() {
  const { can } = usePlatformPermissions()
  const canManage = can("billing.manage")

  const [view, setView] = useState<View>("invoices")
  const [status, setStatus] = useState<StatusTab>("All")
  const [institution, setInstitution] = useState<LedgerInstitution | null>(null)
  const [institutionsOpen, setInstitutionsOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState<number>(LEDGER_DEFAULT_PAGE_SIZE)
  const [raising, setRaising] = useState(false)

  /**
   * Changing the size always returns to the first page: page 4 at eight a
   * page is somewhere else entirely at thirty-two, and an operator who asked
   * for more rows did not ask to be moved down the ledger.
   */
  function choosePageSize(size: number) {
    setPerPage(size)
    setPage(1)
  }

  // The rows. The segment and the institution are applied by the server, which
  // applies them before its 200-invoice cap — see ledgerQueryParams(). The
  // client predicates below then do the one thing the endpoint cannot say
  // (Unpaid against Overdue) and the search, which it has no parameter for.
  const { data, isPending } = useInvoices(
    ledgerQueryParams(status, institution?.tenantId ?? null)
  )

  // The ledger whole. The institution menu and "n of m" are statements about
  // the fleet rather than about the segment in front of you, so neither is
  // ever read off a filtered page.
  const { data: ledger } = useInvoices()

  // The stat counts stand beside money that revenueSummary() computes over the
  // whole table, so they are asked of the server's own status branches rather
  // than counted inside one capped window: counting the window would let the
  // Overdue note read "0 invoices" beside a real Overdue amount on an estate
  // whose overdue invoices are its oldest. `meta.counts` on the summary
  // payload would collapse these two reads into the one the money arrives on.
  const { data: openSet } = useInvoices(OPEN_QUERY)
  const { data: paidSet } = useInvoices(PAID_QUERY)

  const all = useMemo(() => ledger?.data ?? [], [ledger])

  const invoices = useMemo(
    () =>
      (data?.data ?? []).filter(
        (i) =>
          matchesStatusTab(i, status) &&
          (institution === null || i.tenantId === institution.tenantId) &&
          matchesQuery(i, query)
      ),
    [data, status, institution, query]
  )

  const lastPage = ledgerLastPage(invoices.length, perPage)
  const rows = ledgerRows(invoices, page, perPage)

  const revenue = ledger?.meta.revenue ?? []

  // Outstanding counts everything still open, overdue included (MI:7434);
  // Overdue counts the part of that set whose date has gone (MI:7435).
  const openInvoices = openSet?.data ?? []
  const openCount = openInvoices.length
  const overdueCount = openInvoices.filter((i) => i.isOverdue).length
  const paidCount = paidSet?.data.length ?? 0

  function reset() {
    setQuery("")
    setStatus("All")
    setInstitution(null)
    setInstitutionsOpen(false)
    setPerPage(LEDGER_DEFAULT_PAGE_SIZE)
    setPage(1)
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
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
            Billing &amp; invoices
          </h1>
          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
            {LEDGER_SUBTITLE}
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
              borderRadius: 11,
              padding: 3,
            }}
          >
            <Segment
              label="Invoices"
              active={view === "invoices"}
              onClick={() => setView("invoices")}
            />
            <Segment
              label="Plans & subscriptions"
              active={view === "plans"}
              onClick={() => setView("plans")}
            />
          </div>

          {/* One-off charges — add-ons, overages, professional services — are
              what neither the monthly auto-run nor a per-head seat bill
              covers. The endpoint behind it is gated on billing.manage, so a
              reader is not offered a button the API would refuse. */}
          {canManage && (
            <button
              type="button"
              onClick={() => setRaising(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                background: "var(--accent)",
                color: "#fff",
                fontSize: 13.5,
                fontWeight: 500,
                padding: "11px 18px",
                borderRadius: 11,
                border: "none",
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
              {RAISE_INVOICE}
            </button>
          )}
        </div>
      </div>

      {raising && (
        <RaiseInvoiceDialog
          onClose={() => setRaising(false)}
          // The new invoice is the newest row the endpoint holds, so the
          // ledger drops back to the unfiltered view to show it rather than
          // leaving the operator looking at a segment it does not fall in
          // (MI:7613 clears the status and the institution; Reset on this same
          // surface clears the search with them).
          onRaised={() => {
            setRaising(false)
            reset()
          }}
        />
      )}

      {view === "plans" ? (
        <>
          <PlansView revenue={revenue} />
          <SubscriptionsTable />
        </>
      ) : (
        <>
          <div
            style={{
              background: "var(--card)",
              borderRadius: 20,
              padding: 4,
              boxShadow: "var(--shadow-card)",
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
            }}
          >
            <Stat
              label="Outstanding"
              value={perCurrency(revenue, "outstandingMinor")}
              note={invoiceCountNote(openCount)}
              noteTone="warn"
            />
            <Stat
              label="Overdue"
              value={perCurrency(revenue, "overdueMinor")}
              note={invoiceCountNote(overdueCount)}
              tone="neg"
              noteTone="neg"
            />
            <Stat
              label="Collected"
              value={perCurrency(revenue, "paidMinor")}
              note={invoiceCountNote(paidCount)}
              noteTone="accent"
            />
            <Stat
              label="Next auto-run"
              value={nextAutoRun(ledger?.meta.nextAutoRunAt)}
              note={AUTO_RUN_NOTE}
              last
            />
          </div>

          <div
            style={{
              background: "var(--card)",
              borderRadius: 20,
              boxShadow: "var(--shadow-card)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "16px 24px 0",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  background: "var(--panel)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 10,
                  padding: "8px 12px",
                  width: 250,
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
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setPage(1)
                  }}
                  placeholder={SEARCH_PLACEHOLDER}
                  aria-label="Search invoices"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    background: "transparent",
                    // Drawn borderless inside the bordered search box, so the
                    // ruled ring — "2px accent outline, 2px offset" (bundle 65
                    // ruling #8, README:1418-1419) — is the only focus state
                    // this field has, and the inline `outline: "none"` that sat
                    // here beat it outright. The border stays gone; the defeat
                    // does not.
                    border: "none",
                    fontSize: 12.5,
                    color: "var(--txt)",
                    fontFamily: "inherit",
                  }}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  background: "var(--panel)",
                  borderRadius: 10,
                  padding: 3,
                }}
              >
                {STATUS_TABS.map((tab) => (
                  <Segment
                    key={tab}
                    label={tab}
                    small
                    active={status === tab}
                    onClick={() => {
                      setStatus(tab)
                      setPage(1)
                    }}
                  />
                ))}
              </div>

              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => setInstitutionsOpen((open) => !open)}
                  aria-haspopup="listbox"
                  aria-expanded={institutionsOpen}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    border: `1px solid ${
                      institution === null
                        ? "var(--line-strong)"
                        : "var(--accent)"
                    }`,
                    color:
                      institution === null ? "var(--txt2)" : "var(--accent)",
                    background: "var(--card)",
                    fontSize: 12,
                    fontWeight: 500,
                    padding: "8px 12px",
                    borderRadius: 10,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    fontFamily: "inherit",
                  }}
                >
                  {institution?.name ?? ALL_INSTITUTIONS}
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                {institutionsOpen && (
                  <div
                    role="listbox"
                    style={{
                      position: "absolute",
                      top: "calc(100% + 6px)",
                      left: 0,
                      zIndex: 50,
                      width: 250,
                      background: "var(--surface-solid)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 12,
                      boxShadow: "0 16px 44px rgba(8,12,18,.25)",
                      padding: 5,
                      maxHeight: 300,
                      overflow: "auto",
                    }}
                  >
                    {[null, ...institutionsIn(all)].map((option) => (
                      <InstitutionOption
                        key={option?.tenantId ?? "all"}
                        label={option?.name ?? ALL_INSTITUTIONS}
                        picked={institution?.tenantId === option?.tenantId}
                        onClick={() => {
                          setInstitution(option)
                          setInstitutionsOpen(false)
                          setPage(1)
                        }}
                      />
                    ))}
                  </div>
                )}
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
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {ledgerCount(invoices.length, all.length)}
                </div>
                <button
                  type="button"
                  onClick={reset}
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    background: "transparent",
                    border: "none",
                    padding: 0,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  Reset
                </button>
              </div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: GRID,
                  columnGap: 16,
                  padding: "16px 24px 10px",
                  fontSize: 10.5,
                  letterSpacing: ".09em",
                  color: "var(--txt4)",
                  minWidth: ROW_MIN_WIDTH,
                  boxSizing: "border-box",
                }}
              >
                <div>INVOICE</div>
                <div>INSTITUTION</div>
                <div>PERIOD</div>
                <div>AMOUNT</div>
                <div>ISSUED</div>
                <div>DUE</div>
                <div>STATUS</div>
                <div />
              </div>

              {isPending && <Empty>Loading…</Empty>}

              {!isPending && rows.length === 0 && (
                <Empty>No invoices match these filters.</Empty>
              )}

              {rows.map((invoice) => (
                <InvoiceRow
                  key={invoice.id}
                  invoice={invoice}
                  canManage={canManage}
                />
              ))}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "14px 24px",
                borderTop: "1px solid var(--line2)",
                fontSize: 12.5,
                color: "var(--txt3)",
              }}
            >
              <div>{ledgerFooter(invoices.length, all.length)}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                  Rows:
                </div>

                {LEDGER_PAGE_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => choosePageSize(size)}
                    style={{
                      fontSize: 12,
                      fontWeight: perPage === size ? 600 : 400,
                      color: perPage === size ? "var(--accent)" : "var(--txt4)",
                      padding: "4px 6px",
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    {size}
                  </button>
                ))}

                <div
                  style={{ width: 1, height: 16, background: "var(--divider)" }}
                />

                <div style={{ fontSize: 12, color: "var(--txt4)" }}>
                  Page {page} of {lastPage}
                </div>
                <Pager
                  label="Previous"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                />
                <Pager
                  label="Next"
                  disabled={page >= lastPage}
                  onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function InvoiceRow({
  invoice: i,
  canManage,
}: {
  invoice: Invoice
  canManage: boolean
}) {
  const remind = useSendReminder()
  const pay = useRecordPayment(i.id)

  // Today is Lagos's day, as every date in the console is (bundle 63).
  const remindedToday = i.remindedAt !== null && isTodayWat(i.remindedAt)

  const open = i.status === "ISSUED"

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: GRID,
        columnGap: 16,
        alignItems: "center",
        padding: "13px 24px",
        fontSize: 13,
        borderTop: "1px solid var(--line2)",
        minWidth: ROW_MIN_WIDTH,
        boxSizing: "border-box",
      }}
    >
      <div
        className="qhub-mono"
        style={{ fontSize: 11.5, color: "var(--txt2)" }}
      >
        {i.number}
      </div>

      <div
        style={{
          color: "var(--txt)",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {i.institution ?? "—"}
      </div>

      <div
        style={{
          minWidth: 0,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {/* A one-off has no period. The draft puts the chip and description
            here rather than leaving the cell blank, because blank reads as
            missing data. */}
        {i.isManual && (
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
        <span style={{ color: "var(--txt2)" }}>{periodText(i)}</span>
      </div>

      <div
        className="qhub-mono"
        style={{ fontSize: 12.5, fontWeight: 500, color: "var(--txt)" }}
      >
        {formatMinor(i.totalMinor, i.currency)}
      </div>

      <div style={{ fontSize: 12, color: "var(--txt3)" }}>
        {stamp(i.issuedOn)}
      </div>

      <div
        style={{
          fontSize: 12,
          color: dueTone(i),
          whiteSpace: "nowrap",
        }}
      >
        {stamp(i.dueOn)}
      </div>

      <div>
        <span
          className="qhub-mono"
          style={{
            fontSize: 10,
            letterSpacing: ".05em",
            padding: "4px 8px",
            borderRadius: 7,
            ...invoiceTone(i),
          }}
        >
          {statusLabel(i)}
        </span>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
        {canManage && open && (
          <>
            <Ghost
              onClick={() => remind.mutate(i.id)}
              disabled={remindedToday || remind.isPending}
              tone={remindedToday ? "muted" : undefined}
            >
              {remindedToday ? "Reminded today" : "Send reminder"}
            </Ghost>
            <Ghost
              tone="accent"
              onClick={() =>
                pay.mutate({
                  amountMinor: i.outstandingMinor,
                  method: "BANK_TRANSFER",
                })
              }
              disabled={pay.isPending}
            >
              Mark paid
            </Ghost>
          </>
        )}
      </div>
    </div>
  )
}

// --- Plans view -------------------------------------------------------------

function PlansView({ revenue }: { revenue: RevenueRow[] }) {
  const { data: plans } = usePlans()

  return (
    <>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: 14,
        }}
      >
        {revenue.map((r) => (
          <div
            key={r.currency}
            style={{
              background: "var(--card)",
              borderRadius: 18,
              boxShadow: "var(--shadow-card)",
              padding: "18px 20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <div
                className="qhub-mono"
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--accent)",
                }}
              >
                {r.currency}
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "10px 14px",
                marginTop: 12,
                fontSize: 12,
                color: "var(--txt3)",
              }}
            >
              <div>
                MRR
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 600,
                    color: "var(--txt)",
                    marginTop: 2,
                  }}
                >
                  {formatMinor(r.mrrMinor, r.currency)}
                </div>
              </div>
              <div>
                {/*
                  "30d" GONE, BECAUSE THE NUMBER IS ALL-TIME. `paidMinor` comes
                  from `BillingService::revenueSummary()`, whose column is
                  `SUM(CASE WHEN status = PAID THEN total_minor ELSE 0 END)`
                  with NO date predicate at all — the query's only date clause
                  is `due_on < ?` on the overdue column beside it. So this card
                  stated a thirty-day collection figure the backend never
                  computes.

                  And the codebase was naming one number two ways: the stat
                  tile above labels this same field honestly as "Collected"
                  (:499). This is now the honest one of the two rather than a
                  third wording.

                  The drawn "Collected (30d)" (MI:8352) is NOT lifted onto this
                  until a `paid30dMinor` exists to carry it — a label is a
                  claim about money, and this one was false.
                */}
                Collected
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 600,
                    color: "var(--txt)",
                    marginTop: 2,
                  }}
                >
                  {formatMinor(r.paidMinor, r.currency)}
                </div>
              </div>
              <div>
                Outstanding
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: "var(--warn)",
                    marginTop: 2,
                  }}
                >
                  {formatMinor(r.outstandingMinor, r.currency)}
                </div>
              </div>
              <div>
                Overdue
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: "var(--neg)",
                    marginTop: 2,
                  }}
                >
                  {formatMinor(r.overdueMinor, r.currency)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ fontSize: 12, color: "var(--txt4)" }}>
        Reported per currency and never combined — there is no FX in this
        system, so a single total spanning them would be arithmetic on
        incompatible units.
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 14,
        }}
      >
        {(plans ?? []).map((p) => (
          <div
            key={p.id}
            style={{
              background: "var(--card)",
              borderRadius: 18,
              boxShadow: "var(--shadow-card)",
              padding: "20px 22px",
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 600, color: "var(--txt)" }}>
              {p.name}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--txt2)", marginTop: 4 }}>
              {p.includedStudents.toLocaleString()} learners included ·{" "}
              {formatMinor(p.perStudentMinor, p.currency)} per extra
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: 10,
                fontSize: 12.5,
                marginTop: 12,
              }}
            >
              <span
                className="qhub-mono"
                style={{ fontSize: 10.5, color: "var(--txt4)", width: 30 }}
              >
                {p.currency}
              </span>
              <span style={{ fontWeight: 600, color: "var(--txt)" }}>
                {formatMinor(p.basePriceMinor, p.currency)}
              </span>
              <span style={{ color: "var(--txt4)", fontSize: 11.5 }}>
                per {p.interval.toLowerCase()}
              </span>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

// --- Small pieces -----------------------------------------------------------

/** Per currency, joined — never added together. */
function perCurrency(
  revenue: RevenueRow[],
  key: "outstandingMinor" | "overdueMinor" | "paidMinor"
): string {
  if (revenue.length === 0) return "—"

  return (
    revenue
      .filter((r) => r[key] > 0)
      .map((r) => formatMinor(r[key], r.currency))
      .join(" · ") || formatMinor(0, revenue[0].currency)
  )
}

function invoiceTone(i: Invoice) {
  if (i.isOverdue) return { color: "var(--neg)", background: "var(--neg-bg)" }
  if (i.status === "PAID") {
    return { color: "var(--accent)", background: "var(--accent-soft)" }
  }
  if (i.status === "VOID") {
    return { color: "var(--txt4)", background: "var(--panel)" }
  }

  return { color: "var(--warn)", background: "var(--warn-bg)" }
}

function Stat({
  label,
  value,
  note,
  tone,
  noteTone,
  last,
}: {
  label: string
  value: string
  note: string
  tone?: "neg" | "warn"
  noteTone?: "neg" | "warn" | "accent"
  last?: boolean
}) {
  return (
    <div
      style={{
        padding: "18px 20px",
        borderRight: last ? "none" : "1px solid var(--line)",
      }}
    >
      <div style={{ fontSize: 13, color: "var(--txt3)", marginBottom: 7 }}>
        {label}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <div
          className="qhub-mono"
          style={{
            fontSize: value.length > 12 ? 15 : 23,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color:
              tone === "neg"
                ? "var(--neg)"
                : tone === "warn"
                  ? "var(--warn)"
                  : "var(--txt)",
          }}
        >
          {value}
        </div>
        <div
          style={{
            fontSize: 12.5,
            fontWeight: 500,
            color:
              noteTone === "neg"
                ? "var(--neg)"
                : noteTone === "warn"
                  ? "var(--warn)"
                  : noteTone === "accent"
                    ? "var(--accent)"
                    : "var(--txt4)",
          }}
        >
          {note}
        </div>
      </div>
    </div>
  )
}

/** One row of the institution dropdown (MI:1477-1482). */
function InstitutionOption({
  label,
  picked,
  onClick,
}: {
  label: string
  picked: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={picked}
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        width: "100%",
        padding: "8px 11px",
        borderRadius: 8,
        border: "none",
        background: "transparent",
        textAlign: "left",
        fontSize: 12.5,
        fontWeight: picked ? 600 : 400,
        color: picked ? "var(--accent)" : "var(--txt)",
        cursor: "pointer",
        fontFamily: "inherit",
      }}
    >
      <svg
        style={{ opacity: picked ? 1 : 0, flexShrink: 0 }}
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 12l5 5L20 6" />
      </svg>
      {label}
    </button>
  )
}

function Segment({
  label,
  active,
  onClick,
  small,
}: {
  label: string
  active: boolean
  onClick: () => void
  small?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontSize: small ? 12 : 12.5,
        fontWeight: active ? 600 : 500,
        color: active ? "var(--txt)" : "var(--txt3)",
        background: active ? "var(--card)" : "transparent",
        boxShadow: active ? "var(--shadow-sm)" : "none",
        padding: small ? "6px 11px" : "8px 15px",
        borderRadius: small ? 8 : 9,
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
  disabled,
  tone,
}: {
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
  tone?: "accent" | "muted"
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        border: "1px solid var(--line-strong)",
        borderRadius: 9,
        background: "transparent",
        color:
          tone === "accent"
            ? "var(--accent)"
            : tone === "muted"
              ? "var(--txt4)"
              : "var(--txt2)",
        fontSize: 11.5,
        fontWeight: 500,
        padding: "6px 11px",
        cursor: disabled ? "default" : "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        padding: "26px 24px",
        borderTop: "1px solid var(--line2)",
        fontSize: 13,
        color: "var(--txt3)",
      }}
    >
      {children}
    </div>
  )
}

function Pager({
  label,
  disabled,
  onClick,
}: {
  label: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: "6px 12px",
        borderRadius: 9,
        background: "var(--panel)",
        border: "none",
        color: disabled ? "var(--txt4)" : "var(--txt2)",
        fontSize: 12.5,
        cursor: disabled ? "default" : "pointer",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}
