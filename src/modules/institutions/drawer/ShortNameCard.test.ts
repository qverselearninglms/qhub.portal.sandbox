import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The short name is the one identity field with money consequences: it prints
 * on every statement reference, receipt and report as `RS-KASU-202610`, and
 * until this card there was NO console control for it anywhere — the
 * provisioning wizard does not carry the field either. So a freshly onboarded
 * school kept the DERIVED initials (KSU for Kaduna State University, not
 * KASU) and an operator could not correct it.
 *
 * These pin the three things the card exists to make visible: that an
 * unconfirmed school is on a SUGGESTION rather than a decision, what the
 * reference will literally read, and the caution about issuing statements —
 * since each statement keeps the name it was issued under.
 *
 * AND THAT THE DRAWN LOCK CHIP IS ABSENT. The canvas draws "🔒 Locked — {n}
 * statements use it"; nothing backs it. `TenantShortNameService::confirm()`
 * checks emptiness, shape and cross-tenant uniqueness and nothing else, the
 * response carries no statement count, and no refusal fires after the first
 * statement. A lock the screen asserts and the server does not enforce is
 * worse than no lock, because the screen is what people trust — so its
 * absence is asserted rather than left to drift back in.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

vi.mock("@/lib/api-error", () => ({
  envelopeMessage: (_error: unknown, fallback: string) => fallback,
}))

type ShortName = {
  shortName: string | null
  derived: string
  confirmed: boolean
  confirmedAt: string | null
}

let answer: ShortName | undefined

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: answer, isLoading: answer === undefined }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ setQueryData: vi.fn(), invalidateQueries: vi.fn() }),
}))

async function render(state: ShortName | undefined): Promise<string> {
  answer = state
  const { ShortNameCard } = await import("./ShortNameCard")

  return renderToStaticMarkup(createElement(ShortNameCard, { tenantId: 7 }))
}

describe("the short name card", () => {
  it("shows an unconfirmed school its derived initials, marked as a suggestion", async () => {
    const html = await render({
      shortName: null,
      derived: "KSU",
      confirmed: false,
      confirmedAt: null,
    })

    expect(html).toContain("Suggested")
    expect(html).not.toContain("Confirmed")

    // The derived value is what the field and the preview show, because that
    // is what statements WILL read until somebody changes it.
    expect(html).toContain("KSU")
    expect(html).toContain("Confirm")
  })

  it("shows a confirmed school its own name and the save verb", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: "2026-10-25T09:00:00Z",
    })

    expect(html).toContain("✓ Confirmed")
    expect(html).toContain("KASU")
    expect(html).toContain("Save")

    // The stored value wins over the derived one — this is the whole point of
    // the field, and showing KSU here would hide that it had been corrected.
    expect(html).not.toContain(">KSU<")
  })

  /**
   * THE REFERENCE PREVIEW IS THE CARD'S REASON TO EXIST. An operator cannot
   * otherwise tell what the short name does, and "KSU" versus "KASU" reads as
   * a typo rather than as the prefix of every statement the school will ever
   * receive.
   */
  it("spells out the reference the name will produce", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
    })

    expect(html).toContain("RS-KASU-202610")
    expect(html).toContain("statement references, receipts and reports")
  })

  it("warns that statements keep the name they were issued under", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
    })

    expect(html).toContain("before the first statement is issued")
    expect(html).toContain("two reference prefixes")
  })

  /**
   * The drawn lock, asserted ABSENT. If somebody later adds the chip without
   * adding the refusal behind it, this fails — which is the outcome worth
   * protecting, because the screen would then be promising enforcement the
   * server does not do.
   */
  it("does not draw a lock the server does not enforce", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
    })

    expect(html).not.toContain("Locked")
    expect(html).not.toContain("🔒")
    expect(html).not.toContain("statements use it")
  })

  it("renders nothing until the read answers", async () => {
    expect(await render(undefined)).toBe("")
  })
})
