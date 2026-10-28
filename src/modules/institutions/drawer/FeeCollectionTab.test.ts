import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE DRAWER'S FEE-COLLECTION PANE — B132 §3's signpost.
 *
 * §3 asks for four things and forbids a fifth: title, one-line purpose, "Open
 * full screen ↗", the screen itself — and "not drawn empty". Production cannot
 * frame the full screen (it is a console route that WRITES this row), so the
 * fourth element is the first fact the purpose line promises, drawn through the
 * full screen's own pill and mode line.
 *
 * What is worth pinning is therefore: the link goes to THIS school, the pane
 * says who collects in the canvas's words, and it says something in all three
 * of its states — reading, refused, and read. The last is the one §3's "not
 * drawn empty" is about.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

vi.mock("@/lib/api-error", () => ({
  envelopeMessage: (_error: unknown, fallback: string) => fallback,
}))

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    createElement("a", { href }, children),
}))

let answer: { data: unknown; isError: boolean; error: unknown } = {
  data: undefined,
  isError: false,
  error: null,
}

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => answer,
}))

/** The shape `PlatformTenantFeeCollectionController::asJson()` answers. */
const collection = (over: Record<string, unknown> = {}) => ({
  mode: "manual",
  modes: ["qverse", "manual", "api"],
  schoolCollects: true,
  accessVia: "invoice",
  accessWays: ["invoice", "online"],
  accessRateMinor: 750000,
  bank: {
    name: "Zenith Bank",
    accountNumber: "1012345678",
    accountName: "KASU Bursary Account",
  },
  waysToPay: ["transfer", "cash", "pos"],
  allWaysToPay: ["transfer", "cash", "pos"],
  setAt: null,
  ...over,
})

async function render(
  tenantId = 42,
  schoolShortName = "KASU"
): Promise<string> {
  const { FeeCollectionTab } = await import("./FeeCollectionTab")

  return renderToStaticMarkup(
    createElement(FeeCollectionTab, { tenantId, schoolShortName })
  )
}

beforeEach(() => {
  answer = { data: undefined, isError: false, error: null }
})

describe("the signpost", () => {
  it("draws the title, the purpose and the link to this school", async () => {
    answer = { data: collection(), isError: false, error: null }

    const html = await render(42)

    expect(html).toContain("Fee collection")

    // `renderToStaticMarkup` escapes the apostrophe; the string itself is
    // straight, which its own suite pins by code point.
    expect(html).toContain(
      "Who collects each of this school&#x27;s fees, the gateway and split behind them, and today&#x27;s collection status."
    )

    /*
     * THE SCHOOL'S OWN ID, not a bare route. A link to
     * `/platform/fee-collection` with no parameter opens an empty typeahead
     * and asks the operator to name the institution whose drawer they are
     * standing in.
     */
    expect(html).toContain('href="/platform/fee-collection?tenant=42"')
    expect(html).toContain("Open full screen ↗")
  })

  it("carries whichever school the drawer is open on", async () => {
    answer = { data: collection(), isError: false, error: null }

    expect(await render(217)).toContain(
      'href="/platform/fee-collection?tenant=217"'
    )
  })

  /**
   * AND IT IS NOT DRAWN EMPTY, which §3 forbids in as many words.
   *
   * The fact its purpose line opens with: who collects this school's fees.
   * Asserted as the drawn pill AND the drawn sentence rather than through a
   * "has some content" check, because an empty card is exactly what passes
   * that.
   */
  it("says who collects this school's fees", async () => {
    answer = { data: collection(), isError: false, error: null }

    const html = await render()

    expect(html).toContain("SCHOOL COLLECTS · MANUAL")
    expect(html).toContain(
      "Students pay KASU directly. KASU sends Qverse a list of students who have paid, and those invoices are marked paid. The bursary can also record or confirm single payments. The LMS lock and held results still apply until then."
    )
  })

  it("draws Qverse's own mode as the accent state, not the warning", async () => {
    answer = {
      data: collection({ mode: "qverse", schoolCollects: false }),
      isError: false,
      error: null,
    }

    const html = await render()

    expect(html).toContain("QVERSE COLLECTS ONLINE")
    expect(html).toContain(
      "Qverse collects every fee online through the gateway and remits KASU&#x27;s share monthly in Settlements."
    )
    expect(html).not.toContain("SCHOOL COLLECTS")
  })

  it("names the API where the school's own system reports payments", async () => {
    answer = { data: collection({ mode: "api" }), isError: false, error: null }

    const html = await render()

    expect(html).toContain("SCHOOL COLLECTS · API")
    expect(html).toContain("reports who has paid through an API")
  })

  /**
   * A REFUSAL IS A REFUSAL, NOT A BLANK CARD.
   *
   * `infrastructure.read` is a grant an operator may not hold, and the whole
   * pane is one read — so the state where that read is refused is a state this
   * surface will meet, and an empty card would send somebody looking for a
   * broken page instead of for a permission.
   */
  it("says so when the setting cannot be read", async () => {
    answer = { data: undefined, isError: true, error: new Error("403") }

    const html = await render()

    expect(html).toContain("This school&#x27;s fee collection is unreadable.")
    // The link stays: an operator who cannot read it here may still be sent to
    // the view that names the grant.
    expect(html).toContain('href="/platform/fee-collection?tenant=42"')
  })

  it("says it is reading before the answer arrives", async () => {
    expect(await render()).toContain(
      "Reading how this school collects its fees…"
    )
  })
})
