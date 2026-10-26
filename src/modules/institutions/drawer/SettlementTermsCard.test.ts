import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * SETTLEMENT TERMS — the card that decides whether a school can be billed at
 * all.
 *
 * `TenantStatementService::assertSomebodyToEmail()` refuses to issue a
 * statement with no bursary contact, so the empty state here is not a cosmetic
 * nicety: it is the only place an operator learns why issuing is impossible.
 *
 * ===================================================================
 * THE ENVELOPE IS THE CASE THAT MATTERS
 * ===================================================================
 * `/settlement` answers describe()'s array BARE; `/bursary-contacts` answers
 * `{ data: [...] }`. One card, two shapes. That asymmetry is exactly what
 * white-screened the Payments tab this morning — a card typed against a key
 * its endpoint never sent — so it is asserted in both directions here: the
 * enveloped payload draws its rows, and a payload with no `data` key draws the
 * empty state instead of throwing.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

vi.mock("@/lib/api-error", () => ({
  envelopeMessage: (_error: unknown, fallback: string) => fallback,
}))

let grants: string[] = ["infrastructure.manage", "settlements.issue"]

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: grants,
    can: (permission: string) => grants.includes(permission),
  }),
}))

let settlement: unknown
let contacts: unknown

/*
 * KEYED, because this card makes TWO reads and a mock that answered both with
 * one payload could not tell the bare shape from the enveloped one — which is
 * the whole subject of this file.
 */
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    data: queryKey.includes("bursary-contacts") ? contacts : settlement,
  }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

const VERIFIED = {
  id: 7,
  bankName: "Zenith Bank",
  accountNumberMasked: "••••5678",
  accountName: "Ebonyi State University",
  label: "Bursary",
  verified: true,
}

const base = (over: Record<string, unknown> = {}) => ({
  migrated: true,
  accounts: [VERIFIED],
  terms: {
    gatewayFeeBearer: "school",
    gatewayFeeBearers: ["school", "qverse"],
    remitAccountId: 7,
  },
  ...over,
})

async function render(
  settlementPayload: unknown,
  contactsPayload: unknown
): Promise<string> {
  settlement = settlementPayload
  contacts = contactsPayload
  grants = ["infrastructure.manage", "settlements.issue"]

  const { SettlementTermsCard } = await import("./SettlementTermsCard")

  return renderToStaticMarkup(
    createElement(SettlementTermsCard, { tenantId: 7, schoolShortName: "EBSU" })
  )
}

describe("the settlement terms card", () => {
  it("unwraps the contacts envelope and lists them", async () => {
    const html = await render(base(), {
      data: [
        {
          id: 1,
          name: "Mrs. H. Bello · Bursar",
          email: "bursary@ebsu.edu.ng",
          addedAt: null,
        },
      ],
    })

    expect(html).toContain("Mrs. H. Bello")
    expect(html).toContain("bursary@ebsu.edu.ng")
    expect(html).toContain("Remove")
    expect(html).not.toContain("No bursary contact")
  })

  /**
   * THE OTHER HALF OF THE PAIR. A payload with no `data` key is what the card
   * would see if the envelope changed under it, and it must draw the empty
   * state rather than throw — the failure that took the Payments tab down.
   */
  it("survives a contacts payload with no data key", async () => {
    const html = await render(base(), {})

    expect(html).toContain("No bursary contact")
    expect(html).toContain("Settlement terms")
  })

  /**
   * THE SENTENCE THAT EXPLAINS AN UNISSUABLE STATEMENT. Without a contact the
   * server refuses, and this is the only surface that says why.
   */
  it("warns, in the drawn words, when nobody can be emailed", async () => {
    const html = await render(base(), { data: [] })

    expect(html).toContain(
      "No bursary contact. Statements can&#x27;t be issued until there&#x27;s someone to email them to."
    )
  })

  // --- the four drawn note branches ---------------------------------------

  it("tells an operator with no account at all where to add one", async () => {
    const html = await render(
      base({
        accounts: [],
        terms: {
          gatewayFeeBearer: "school",
          gatewayFeeBearers: ["school", "qverse"],
          remitAccountId: null,
        },
      }),
      { data: [] }
    )

    expect(html).toContain("No settlement account for EBSU")
    expect(html).toContain("Payments → Settlement accounts")
  })

  it("tells an operator whose only account is unverified", async () => {
    const html = await render(
      base({
        accounts: [{ ...VERIFIED, verified: false }],
        terms: {
          gatewayFeeBearer: "school",
          gatewayFeeBearers: ["school", "qverse"],
          remitAccountId: null,
        },
      }),
      { data: [] }
    )

    expect(html).toContain(
      "EBSU&#x27;s settlement account isn&#x27;t verified yet"
    )
  })

  /** And the plural, which the canvas spells out per count. */
  it("counts the unverified accounts it is not listing", async () => {
    const one = await render(
      base({ accounts: [VERIFIED, { ...VERIFIED, id: 8, verified: false }] }),
      { data: [] }
    )
    expect(one).toContain(
      "1 unverified account isn&#x27;t listed until verified in Payments."
    )

    const two = await render(
      base({
        accounts: [
          VERIFIED,
          { ...VERIFIED, id: 8, verified: false },
          { ...VERIFIED, id: 9, verified: false },
        ],
      }),
      { data: [] }
    )
    expect(two).toContain(
      "2 unverified accounts aren&#x27;t listed until verified in Payments."
    )
  })

  it("describes the choice when everything is verified and chosen", async () => {
    const html = await render(base(), { data: [] })

    expect(html).toContain(
      "Choose where this money goes. Only verified accounts are listed."
    )
  })

  // --- the terms themselves ------------------------------------------------

  it("draws both fee bearers and marks the chosen one", async () => {
    const html = await render(base(), { data: [] })

    // The school's SHORT name, never its full one, and Qverse by name.
    expect(html).toContain("EBSU")
    expect(html).toContain("Qverse")
    expect(html).toContain("Gateway fee (1.5%, capped at ₦2,000) borne by")
  })

  it("lists only verified accounts as remit destinations", async () => {
    const html = await render(
      base({
        accounts: [
          VERIFIED,
          { ...VERIFIED, id: 8, bankName: "Hidden Bank", verified: false },
        ],
      }),
      { data: [] }
    )

    expect(html).toContain("Zenith Bank")
    expect(html).not.toContain("Hidden Bank")
  })

  /**
   * ONE CARD, TWO GRANTS. An operator holding neither still SEES both halves —
   * whether a statement can be issued is information they need — but writes
   * nothing. Asserted against its opposite, because a card that disabled
   * everything unconditionally would pass a one-sided check.
   */
  it("shows both halves to a reader and lets neither be written", async () => {
    settlement = base()
    contacts = {
      data: [
        { id: 1, name: "Mrs. H. Bello", email: "b@ebsu.edu.ng", addedAt: null },
      ],
    }
    grants = []

    const { SettlementTermsCard } = await import("./SettlementTermsCard")
    const readOnly = renderToStaticMarkup(
      createElement(SettlementTermsCard, {
        tenantId: 7,
        schoolShortName: "EBSU",
      })
    )

    expect(readOnly).toContain("Mrs. H. Bello")
    expect(readOnly).toContain("Settlement terms")
    expect(readOnly.match(/disabled=""/g)?.length ?? 0).toBeGreaterThanOrEqual(
      4
    )

    const writable = await render(settlement, contacts)
    expect(writable.match(/disabled=""/g)?.length ?? 0).toBe(0)
  })
})
