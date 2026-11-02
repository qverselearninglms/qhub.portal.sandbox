import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * `CLAUSE_SETTLEMENT_ROUTING` blocks go-live, and until this card
 * `PUT /platform/tenants/{id}/settlement/routes/{category}` had no caller
 * anywhere in this app — so a Qverse-collecting school's
 * `money_can_be_collected` could not be cleared from any screen.
 *
 * THE PAIR THAT CARRIES THE WEIGHT IS BALANCED AGAINST OFF-BALANCE, and it
 * has to be asserted on the EXACT total and the EXACT colour token, not on
 * "renders something". `routeTable()` returns `balanced` as
 * `routes === [] || total === 100`, and the register depends on the first
 * disjunct: an UNROUTED category is legal (it settles with OTHER under B80 #6)
 * while a category routed to 90% is a configuration whose next split the
 * server refuses outright. A card that drew those two the same way would
 * report a school as misconfigured for being correctly configured, or — worse
 * — report a 90% school as fine and leave an operator wondering why go-live
 * never cleared.
 *
 * So each case below asserts the sentence AND the token, and the empty case
 * asserts that it is NOT drawn as "Total 0%", which is the reading that
 * collapses the distinction.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}))

vi.mock("@/modules/platform-fee-collection/drawn", () => ({
  writeFailure: () => "That could not be saved.",
}))

let answer: unknown

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: answer }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

const account = (id: number, label: string) => ({
  id,
  label,
  bankName: "Zenith Bank",
  accountNumberMasked: "******4411",
})

const route = (accountId: number, pct: number) => ({
  accountId,
  label: "Main fees account",
  bankName: "Zenith Bank",
  accountNumberMasked: "******4411",
  pct,
})

async function render(state: unknown): Promise<string> {
  answer = state
  const { SettlementRoutesCard } = await import("./SettlementRoutesCard")

  return renderToStaticMarkup(
    createElement(SettlementRoutesCard, { tenantId: 7 })
  )
}

describe("the settlement routing card", () => {
  it("separates a school with no table from one with no routes", async () => {
    const html = await render({ migrated: false, accounts: [], routes: [] })

    expect(html).toContain("not been migrated for settlement routing")
    expect(html).not.toContain("Where each fee settles")
  })

  /**
   * An UNROUTED category is legal and is drawn "Not routed", in the ordinary
   * token — never "Total 0%" and never the negative token, which would report
   * a correctly configured school as broken.
   */
  it("draws an unrouted category as legal, not as off balance", async () => {
    const html = await render({
      migrated: true,
      accounts: [account(1, "Main fees account")],
      routes: [{ category: "OTHER", total: 0, balanced: true, routes: [] }],
    })

    expect(html).toContain("Not routed")
    expect(html).not.toContain("Total 0%")
    expect(html).not.toContain("var(--neg)")
  })

  it("draws a category routed to 100% in the ordinary token", async () => {
    const html = await render({
      migrated: true,
      accounts: [account(1, "Main fees account")],
      routes: [
        {
          category: "TUITION",
          total: 100,
          balanced: true,
          routes: [route(1, 100)],
        },
      ],
    })

    expect(html).toContain("Total 100%")
    expect(html).not.toContain("var(--neg)")
  })

  /**
   * THE OTHER HALF OF THE PAIR. 90% is the state `SettlementSplit` refuses to
   * divide, so it must read differently from both 100% and unrouted.
   */
  it("draws a category routed to 90% in the negative token", async () => {
    const html = await render({
      migrated: true,
      accounts: [account(1, "Main fees account")],
      routes: [
        {
          category: "TUITION",
          total: 90,
          balanced: false,
          routes: [route(1, 90)],
        },
      ],
    })

    expect(html).toContain("Total 90%")
    expect(html).toContain("var(--neg)")
  })

  /** The canvas's own sub-lines, which no rule here could reconstruct. */
  it("carries the drawn category sub-lines", async () => {
    const html = await render({
      migrated: true,
      accounts: [],
      routes: [
        { category: "TUITION", total: 0, balanced: true, routes: [] },
        { category: "OTHER", total: 0, balanced: true, routes: [] },
      ],
    })

    expect(html).toContain("TUITION — session, module and course fees")
    expect(html).toContain(
      "OTHER — catch-all; any unrouted category settles here"
    )
  })

  /**
   * An account already on the category is not offered again, and one that is
   * not on it is. Both instances are consequential: offering a duplicate would
   * let an operator add one account twice to the same category, which is a
   * unique-key failure on the server rather than a refusal with a sentence.
   */
  it("offers only the accounts not already on the category", async () => {
    const html = await render({
      migrated: true,
      accounts: [account(1, "Main fees account"), account(2, "Hostel account")],
      routes: [
        {
          category: "HOSTEL",
          total: 100,
          balanced: true,
          routes: [route(2, 100)],
        },
      ],
    })

    expect(html).toContain("+ Main fees account")
    expect(html).not.toContain("+ Hostel account")
  })

  /** The server returns the register's order and nothing here sorts it. */
  it("draws the categories in the order the server returned them", async () => {
    const html = await render({
      migrated: true,
      accounts: [],
      routes: [
        { category: "APPLICATION", total: 0, balanced: true, routes: [] },
        { category: "TUITION", total: 0, balanced: true, routes: [] },
        { category: "OTHER", total: 0, balanced: true, routes: [] },
      ],
    })

    /*
     * ASSERTED ON THE SUB-LINES, NOT THE LABELS. "Other" also appears in the
     * card's own intro — "A category with no account settles with Other." —
     * which is EARLIER in the markup than any category row, so an indexOf on
     * the label passes or fails on the intro rather than on the order. The
     * sub-lines occur once each.
     */
    expect(html.indexOf("APPLICATION")).toBeLessThan(
      html.indexOf("TUITION — session")
    )
    expect(html.indexOf("TUITION — session")).toBeLessThan(
      html.indexOf("OTHER — catch-all")
    )
  })
})
