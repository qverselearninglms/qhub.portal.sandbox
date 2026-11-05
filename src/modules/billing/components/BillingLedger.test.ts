import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  ALL_INSTITUTIONS,
  AUTO_RUN_NOTE,
  LEDGER_DEFAULT_PAGE_SIZE,
  LEDGER_PAGE_SIZES,
  LEDGER_SUBTITLE,
  SEARCH_PLACEHOLDER,
  STATUS_TABS,
  dueTone,
  institutionsIn,
  invoiceCountNote,
  ledgerCount,
  ledgerFooter,
  ledgerLastPage,
  ledgerQueryParams,
  ledgerRows,
  matchesQuery,
  matchesStatusTab,
  nextAutoRun,
  periodText,
  searchText,
  stamp,
  statusLabel,
} from "@/modules/billing/components/BillingLedger"
import type { Invoice } from "@/modules/billing/types"

/**
 * The fleet ledger says what the draft says (MI:1442-1533, MI:7432-7583;
 * README:198-204), and prints every date in the one format the product shows
 * — day first, on the Lagos clock (MI-044-30).
 *
 * Two things had drifted. The header carried an improvised "Run billing"
 * button no draft draws, and the issued and due columns rendered the
 * backend's ISO day raw, so an invoice due on the tenth of September read
 * "2026-09-10" in a console where every other date reads "10 Sep 2026".
 */

function invoice(over: Partial<Invoice> = {}): Invoice {
  return {
    id: 1,
    number: "INV-2026-0814",
    tenantId: 3,
    institution: "University of Lagos",
    status: "ISSUED",
    isOverdue: false,
    currency: "USD",
    totalMinor: 1_550_000,
    paidMinor: 0,
    outstandingMinor: 1_550_000,
    periodStart: "2026-08-01",
    periodEnd: "2026-08-31",
    issuedOn: "2026-08-01",
    dueOn: "2026-09-10",
    notes: null,
    isManual: false,
    remindedAt: null,
    reminderCount: 0,
    ...over,
  }
}

describe("the ledger's copy", () => {
  it("carries the drawn subtitle word for word", () => {
    expect(LEDGER_SUBTITLE).toBe(
      "Every invoice across the fleet · payments arrive by bank transfer and reconcile within a day"
    )
  })

  it("carries the drawn search placeholder, amounts included", () => {
    expect(SEARCH_PLACEHOLDER).toBe("Search invoice, institution, amount…")
  })

  it("says what the next auto-run raises", () => {
    expect(AUTO_RUN_NOTE).toBe("monthly platform fees")
  })

  it("labels the unfiltered institution dropdown as the draft does", () => {
    expect(ALL_INSTITUTIONS).toBe("All institutions")
  })

  it("footers with the audit-log sentence, word for word", () => {
    expect(ledgerFooter(12, 34)).toBe(
      "Showing 12 of 34 invoices · marking paid posts to the tenant's audit log"
    )
  })

  it("counts beside Reset in the draft's shorter form", () => {
    expect(ledgerCount(12, 34)).toBe("12 of 34 invoices")
  })

  it("makes the stat's figure singular for one invoice", () => {
    expect(invoiceCountNote(1)).toBe("1 invoice")
    expect(invoiceCountNote(0)).toBe("0 invoices")
    expect(invoiceCountNote(6)).toBe("6 invoices")
  })
})

describe("the status segments", () => {
  it("are the drawn set the payload can answer", () => {
    expect([...STATUS_TABS]).toEqual(["All", "Paid", "Unpaid", "Overdue"])
  })

  it("does not offer Paid late, which no field carries", () => {
    // The draft's fifth segment needs a settled invoice's payment date
    // against its due date. The list payload has neither, and isOverdue is
    // false for everything already paid, so the segment could only ever
    // answer "no invoices" — a claim about money nobody has checked.
    expect([...STATUS_TABS]).not.toContain("Paid late")
  })

  it("puts everything under All", () => {
    for (const status of ["DRAFT", "ISSUED", "PAID", "VOID"] as const) {
      expect(matchesStatusTab(invoice({ status }), "All")).toBe(true)
    }
  })

  it("keeps an overdue invoice out of Unpaid and in Overdue", () => {
    const late = invoice({ status: "ISSUED", isOverdue: true })

    expect(matchesStatusTab(late, "Overdue")).toBe(true)
    expect(matchesStatusTab(late, "Unpaid")).toBe(false)
  })

  it("counts an open invoice still in date as Unpaid only", () => {
    const open = invoice({ status: "ISSUED", isOverdue: false })

    expect(matchesStatusTab(open, "Unpaid")).toBe(true)
    expect(matchesStatusTab(open, "Overdue")).toBe(false)
    expect(matchesStatusTab(open, "Paid")).toBe(false)
  })

  it("leaves draft and void invoices to All", () => {
    for (const status of ["DRAFT", "VOID"] as const) {
      const other = invoice({ status })

      expect(matchesStatusTab(other, "Unpaid")).toBe(false)
      expect(matchesStatusTab(other, "Paid")).toBe(false)
      expect(matchesStatusTab(other, "Overdue")).toBe(false)
    }
  })
})

describe("the status badge", () => {
  it("reads UNPAID for an open invoice, as the segment above it does", () => {
    expect(statusLabel(invoice({ status: "ISSUED" }))).toBe("UNPAID")
  })

  it("reads OVERDUE once the due date has gone", () => {
    expect(statusLabel(invoice({ status: "ISSUED", isOverdue: true }))).toBe(
      "OVERDUE"
    )
  })

  it("leaves the settled and voided states as the API names them", () => {
    expect(statusLabel(invoice({ status: "PAID" }))).toBe("PAID")
    expect(statusLabel(invoice({ status: "VOID" }))).toBe("VOID")
  })
})

describe("the due date's colour", () => {
  it("reads neg once overdue", () => {
    expect(dueTone(invoice({ status: "ISSUED", isOverdue: true }))).toBe(
      "var(--neg)"
    )
  })

  it("reads warn while it is still open", () => {
    expect(dueTone(invoice({ status: "ISSUED" }))).toBe("var(--warn)")
  })

  it("reads as ordinary text once it is settled or void", () => {
    expect(dueTone(invoice({ status: "PAID" }))).toBe("var(--txt3)")
    expect(dueTone(invoice({ status: "VOID" }))).toBe("var(--txt3)")
  })
})

describe("the dates in the row", () => {
  it("prints an ISO day day-first, never raw", () => {
    expect(stamp("2026-09-10")).toBe("10 Sep 2026")
    expect(stamp("2026-09-10")).not.toBe("2026-09-10")
  })

  it("spells September Sep, not Sept", () => {
    expect(stamp("2026-09-01")).toBe("1 Sep 2026")
  })

  it("draws an em dash where there is no date", () => {
    expect(stamp(null)).toBe("—")
    expect(stamp("")).toBe("—")
    expect(stamp("not a date")).toBe("—")
  })

  it("prints a period as two day-first dates", () => {
    expect(periodText(invoice())).toBe("1 Aug 2026 → 31 Aug 2026")
  })

  it("puts a one-off's description where its period would be", () => {
    expect(
      periodText(invoice({ isManual: true, notes: "Storage overage" }))
    ).toBe("Storage overage")
    expect(periodText(invoice({ isManual: true, notes: null }))).toBe(
      "raised by hand"
    )
  })

  it("draws an em dash for a period only half recorded", () => {
    expect(periodText(invoice({ periodEnd: null }))).toBe("—")
  })
})

describe("the next auto-run stat", () => {
  it("names the scheduler's next run on the Lagos day", () => {
    // 04:00 WAT on the first, which is 03:00Z.
    expect(nextAutoRun("2026-09-01T03:00:00.000Z")).toBe("1 Sep")
  })

  it("reads the Lagos day, not the UTC one", () => {
    // 23:30Z on 31 August is already half past midnight in Lagos.
    expect(nextAutoRun("2026-08-31T23:30:00.000Z")).toBe("1 Sep")
  })

  it("draws an em dash where the schedule holds no billing run", () => {
    expect(nextAutoRun(null)).toBe("—")
    expect(nextAutoRun(undefined)).toBe("—")
    expect(nextAutoRun("not a date")).toBe("—")
  })
})

describe("the search", () => {
  it("matches the invoice number", () => {
    expect(matchesQuery(invoice(), "inv-2026-0814")).toBe(true)
  })

  it("matches the institution", () => {
    expect(matchesQuery(invoice(), "lagos")).toBe(true)
  })

  it("matches the amount as the row prints it", () => {
    expect(searchText(invoice())).toContain("15,500")
    expect(matchesQuery(invoice(), "15,500")).toBe(true)
  })

  it("matches the period as the row prints it", () => {
    expect(matchesQuery(invoice(), "31 aug 2026")).toBe(true)
  })

  it("matches everything on an empty or blank query", () => {
    expect(matchesQuery(invoice(), "")).toBe(true)
    expect(matchesQuery(invoice(), "   ")).toBe(true)
  })

  it("misses what the row does not show", () => {
    expect(matchesQuery(invoice(), "makerere")).toBe(false)
  })
})

describe("the institution dropdown", () => {
  const pool = [
    invoice({ id: 1, tenantId: 3, institution: "University of Lagos" }),
    invoice({ id: 2, tenantId: 7, institution: "Makerere University" }),
    invoice({ id: 3, tenantId: 3, institution: "University of Lagos" }),
    invoice({ id: 4, tenantId: 9, institution: null }),
  ]

  it("offers each institution once, alphabetically", () => {
    expect(institutionsIn(pool)).toEqual([
      { tenantId: 7, name: "Makerere University" },
      { tenantId: 3, name: "University of Lagos" },
    ])
  })

  it("carries the tenant id, because the server narrows by id", () => {
    // Picking an institution has to narrow the ledger at the endpoint. Held
    // as a name, the pick could only be applied to the window already loaded,
    // and an institution's older invoices would vanish past the 200th.
    for (const option of institutionsIn(pool)) {
      expect(typeof option.tenantId).toBe("number")
    }
  })

  it("offers no name for an invoice whose tenant is gone", () => {
    expect(institutionsIn(pool).map((o) => o.name)).not.toContain(null)
    expect(institutionsIn([invoice({ institution: null })])).toEqual([])
  })
})

describe("what the ledger asks the endpoint for", () => {
  // The endpoint returns at most its newest 200 invoices and has no
  // pagination. Filtering in the browser therefore filters a window, not the
  // ledger, while the money above the rows is computed over the whole table:
  // on an estate whose overdue invoices are its oldest, the Overdue stat reads
  // a real amount and the Overdue segment under it reads "No invoices match
  // these filters". The filters go to the server so the cap lands after them.

  it("asks for nothing while nothing is filtered, so the ledger is read once", () => {
    expect(ledgerQueryParams("All", null)).toEqual({})
  })

  it("sends the segment to the server", () => {
    expect(ledgerQueryParams("Paid", null)).toEqual({ status: "PAID" })
    expect(ledgerQueryParams("Unpaid", null)).toEqual({ status: "open" })
    expect(ledgerQueryParams("Overdue", null)).toEqual({ status: "open" })
  })

  it("leaves every segment but All naming a status", () => {
    for (const tab of STATUS_TABS) {
      if (tab === "All") continue

      expect(typeof ledgerQueryParams(tab, null).status).toBe("string")
    }
  })

  it("never asks for the endpoint's overdue branch", () => {
    // That branch is strictly past due, while a row's own isOverdue flag
    // counts an invoice due TODAY as overdue. Asking for it would drop a
    // due-today invoice out of Overdue and out of Unpaid at once, leaving it
    // under no segment but All. Both open segments split `open` instead.
    for (const tab of STATUS_TABS) {
      expect(ledgerQueryParams(tab, null).status).not.toBe("overdue")
    }
  })

  it("narrows a picked institution by id, at the server", () => {
    expect(ledgerQueryParams("All", 7)).toEqual({ tenantId: 7 })
    expect(ledgerQueryParams("Overdue", 7)).toEqual({
      status: "open",
      tenantId: 7,
    })
  })
})

describe("rows a page", () => {
  // Bundle 67's ruling 21 (README:1503): "8/16/32 confirmed everywhere; the
  // drawn 6/12/24 and 10/20/40 correct." The ledger was the one console table
  // still paging at the canvas's demo ten, and with no control to change it.

  it("offers the ruled 8 / 16 / 32 and opens on the smallest", () => {
    expect([...LEDGER_PAGE_SIZES]).toEqual([8, 16, 32])
    expect(LEDGER_DEFAULT_PAGE_SIZE).toBe(8)
  })

  it("no longer pages at the drawn ten", () => {
    expect([...LEDGER_PAGE_SIZES]).not.toContain(10)
    expect(LEDGER_DEFAULT_PAGE_SIZE).not.toBe(10)
  })

  it("puts eight rows on the first page, and the ninth on the second", () => {
    const pool = Array.from({ length: 20 }, (_, n) => n + 1)

    expect(ledgerRows(pool, 1, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(ledgerRows(pool, 2, 8)[0]).toBe(9)
    expect(ledgerLastPage(pool.length, 8)).toBe(3)
  })

  it("re-slices the same ledger when a bigger size is chosen", () => {
    const pool = Array.from({ length: 20 }, (_, n) => n + 1)

    // Choosing 32 returns to page 1 (choosePageSize), and one page then holds
    // the whole filtered ledger.
    expect(ledgerRows(pool, 1, 32)).toEqual(pool)
    expect(ledgerLastPage(pool.length, 32)).toBe(1)

    // Sixteen splits the same twenty into two.
    expect(ledgerRows(pool, 2, 16)).toEqual([17, 18, 19, 20])
    expect(ledgerLastPage(pool.length, 16)).toBe(2)
  })

  it("never reports a page short of one, on an empty ledger", () => {
    expect(ledgerLastPage(0, 8)).toBe(1)
    expect(ledgerRows([], 1, 8)).toEqual([])
  })
})

describe("the source", () => {
  const file = path.resolve(
    process.cwd(),
    "src/modules/billing/components/BillingLedger.tsx"
  )
  const source = readFileSync(file, "utf8")
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "")

  it("holds the page size in state rather than hard-coding the drawn ten", () => {
    expect(code).not.toContain("const perPage = 10")
    expect(code).toContain(
      "const [perPage, setPerPage] = useState<number>(LEDGER_DEFAULT_PAGE_SIZE)"
    )
  })

  it("draws one chip per ruled size, under the drawn Rows: label", () => {
    expect(code).toContain("Rows:")
    expect(code).toContain("{LEDGER_PAGE_SIZES.map((size) => (")
    expect(code).toContain("onClick={() => choosePageSize(size)}")
  })

  it("returns to the first page whenever the size changes", () => {
    expect(code).toMatch(
      /function choosePageSize\(size: number\) \{\s*setPerPage\(size\)\s*setPage\(1\)\s*\}/
    )
  })

  it("puts the size back to eight when the filters are reset", () => {
    expect(code).toMatch(
      /function reset\(\)[\s\S]*?setPerPage\(LEDGER_DEFAULT_PAGE_SIZE\)[\s\S]*?setPage\(1\)/
    )
  })

  it("slices and counts the pages through the size in state", () => {
    expect(code).toContain("ledgerLastPage(invoices.length, perPage)")
    expect(code).toContain("ledgerRows(invoices, page, perPage)")
  })

  it("has no Run billing button in the header", () => {
    // The scheduled run stays server-side; the ledger reports when it next
    // fires rather than offering a button no draft draws.
    expect(code).not.toContain("Run billing")
    expect(code).not.toContain("useRunBilling")
  })

  it("reads the next auto-run off the summary payload", () => {
    expect(code).toContain("nextAutoRun(ledger?.meta.nextAutoRunAt)")
  })

  it("prints no date through the backend's raw ISO day", () => {
    expect(code).not.toContain("{i.issuedOn}")
    expect(code).not.toContain("{i.dueOn}")
    expect(code).toContain("{stamp(i.issuedOn)}")
    expect(code).toContain("{stamp(i.dueOn)}")
  })

  it("asks the server for the rows rather than filtering a capped window", () => {
    expect(code).toMatch(/useInvoices\(\s*ledgerQueryParams\(/)
  })

  it("matches a picked institution by the id it asked the server for", () => {
    // Two tenants can carry the same name. The row guard has to agree with
    // the request that fetched those rows, and that request narrows by id.
    expect(code).toContain("i.tenantId === institution.tenantId")
  })

  it("reads the menu and the n-of-m total off the unfiltered ledger", () => {
    // "n of m" and the institution menu are statements about the fleet, so
    // neither is ever taken from the page a filter has already narrowed.
    expect(code).toContain("useInvoices()")
    expect(code).toContain("const all = useMemo(() => ledger?.data ?? []")
    expect(code).toContain("institutionsIn(all)")
    expect(code).toContain("ledgerCount(invoices.length, all.length)")
    expect(code).toContain("ledgerFooter(invoices.length, all.length)")
  })

  it("counts each stat against the server's status branch, not the page", () => {
    // The stat notes sit under money computed over the whole table. Counted
    // inside the loaded window they would disagree with it — the Overdue note
    // reading "0 invoices" beside a real Overdue amount.
    expect(code).toContain("useInvoices(OPEN_QUERY)")
    expect(code).toContain("useInvoices(PAID_QUERY)")
    expect(code).not.toMatch(/all\.filter\(/)
  })

  /*
   * ===================================================================
   * NO LABEL ON THIS CARD MAY NAME A WINDOW THE QUERY DOES NOT APPLY
   * ===================================================================
   * The Plans view read "Collected 30d" over `paidMinor`, and
   * `BillingService::revenueSummary()` computes that column as
   * `SUM(CASE WHEN status = PAID THEN total_minor ELSE 0 END)` with NO date
   * predicate at all — the query's only date clause is `due_on < ?` on the
   * overdue column beside it. So the card stated a thirty-day collection
   * figure the backend never computes, while the stat tile above labelled the
   * SAME field honestly as "Collected". One number, two names, and the louder
   * one was false.
   *
   * Nothing guarded it: a mutation restoring "30d" left this whole suite
   * green, which is why a false claim about money survived in a file this
   * well covered. The drawn "Collected (30d)" (MI:8352) stays unlifted until
   * a `paid30dMinor` exists to carry it.
   */
  it("names no window the revenue query does not apply", () => {
    expect(code).not.toContain("Collected 30d")
    expect(code).not.toMatch(/Collected\s*\(30d\)/)
    // The honest label is still there, so this cannot be satisfied by
    // deleting the figure.
    expect(code).toContain("Collected")
    expect(code).toContain("r.paidMinor")
  })
})
