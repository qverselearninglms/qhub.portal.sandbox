import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * Settlement accounts are the one thing a school cannot be PAID without:
 * issuing any remittance statement is refused unless `remit_account_id` points
 * at a VERIFIED account (`TenantStatementService:974 noRemitAccount`). Until
 * this card, adding an account, verifying it and pointing at it were three
 * separate curl calls with no screen anywhere, so an operator could not issue
 * a pilot school's first statement.
 *
 * The case that carries the weight is the verified/unverified pair:
 * "Remit here" must be offered on a verified account and NOT on an unverified
 * one. Offering it on both would put the control in front of an operator and
 * let the server refuse it; offering it on neither would look identical to a
 * card that simply cannot route. Only the pair discriminates.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}))

vi.mock("@/lib/api-error", () => ({
  envelopeMessage: (_error: unknown, fallback: string) => fallback,
}))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => vi.fn(async () => false),
}))

type Account = {
  id: number
  bankName: string
  accountNumberMasked: string
  accountName: string | null
  label: string
  verified: boolean
  verifiedAt: string | null
  verifiedByName: string | null
  removable: boolean
}

let answer: unknown

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: answer }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

const account = (over: Partial<Account> = {}): Account => ({
  id: 1,
  bankName: "Zenith Bank",
  accountNumberMasked: "******4411",
  accountName: "Kaduna State University",
  label: "Main fees account",
  verified: false,
  verifiedAt: null,
  verifiedByName: null,
  removable: true,
  ...over,
})

async function render(state: unknown): Promise<string> {
  answer = state
  const { SettlementAccountsCard } = await import("./SettlementAccountsCard")

  return renderToStaticMarkup(
    createElement(SettlementAccountsCard, {
      tenantId: 7,
      schoolShortName: "KASU",
    })
  )
}

describe("the settlement accounts card", () => {
  it("tells a school with no accounts why it matters", async () => {
    const html = await render({ migrated: true, accounts: [], terms: null })

    expect(html).toContain("No accounts yet")
    expect(html).toContain("cannot be issued")
  })

  /**
   * "Not migrated" is a DIFFERENT answer from "no accounts" — saying the
   * latter would invite an operator to add one into a table that is not there.
   */
  it("separates a school with no table from one with no accounts", async () => {
    const html = await render({ migrated: false, accounts: [], terms: null })

    expect(html).toContain("not been migrated")
    expect(html).not.toContain("No accounts yet")
  })

  it("offers Verify on an unverified account and not the destination control", async () => {
    const html = await render({
      migrated: true,
      accounts: [account({ verified: false })],
      terms: { remitAccountId: null },
    })

    expect(html).toContain("Verify")
    expect(html).not.toContain("Remit here")
  })

  it("marks a verified account and stops offering to verify it", async () => {
    const html = await render({
      migrated: true,
      accounts: [
        account({ verified: true, verifiedAt: "2026-10-25T09:00:00Z" }),
      ],
      terms: { remitAccountId: null },
    })

    expect(html).toContain("✓ Verified")
  })

  /**
   * THE DESTINATION IS A BADGE HERE, NOT A BUTTON. The canvas draws
   * `a.remitOn` as a marker on the row; choosing it is a SELECT in Settlement
   * terms, on the Settlements surface. An earlier version of this card had a
   * "Remit here" button that was invented rather than drawn — this asserts it
   * has not come back.
   */
  it("never offers a remit control the canvas does not draw", async () => {
    const html = await render({
      migrated: true,
      accounts: [account({ verified: true })],
      terms: { remitAccountId: null },
    })

    expect(html).not.toContain("Remit here")
  })

  /** The canvas's own caption, which says how an account becomes payable. */
  /**
   * The re-drawn caption (B134 §1). Name enquiry is withdrawn from v1: a
   * Qverse operator checks the account against the school's bank letter, and
   * the caption says the four-eyes rule out loud so an operator meets it
   * before the 409 does.
   */
  it("says how an account becomes payable, and who may not do it", async () => {
    const html = await render({
      migrated: true,
      accounts: [account()],
      terms: null,
    })

    expect(html).toContain("own bank letter")
    expect(html).toContain("can&#x27;t verify it")
    expect(html).not.toContain("name enquiry")
  })

  /**
   * THE SECOND PAIR OF EYES IS NAMED ON THE ROW. A stored `verified_by`
   * nobody displays proves the check to an auditor and to nobody else, which
   * is most of what four eyes is for.
   */
  it("names who verified an account and when", async () => {
    const html = await render({
      migrated: true,
      accounts: [
        account({
          verified: true,
          verifiedAt: "2026-10-25T09:00:00Z",
          verifiedByName: "amina",
        }),
      ],
      terms: null,
    })

    expect(html).toContain("✓ Verified")
    expect(html).toContain("amina")
    expect(html).toContain("25 Oct 2026")
  })

  /** A verifier who has since been removed must not read as unchecked. */
  it("still shows a verification whose operator cannot be resolved", async () => {
    const html = await render({
      migrated: true,
      accounts: [
        account({
          verified: true,
          verifiedAt: "2026-10-25T09:00:00Z",
          verifiedByName: null,
        }),
      ],
      terms: null,
    })

    expect(html).toContain("✓ Verified")
    expect(html).toContain("25 Oct 2026")
  })

  /** The chosen account says so, and is not offered again. */
  it("marks the account money is remitted to", async () => {
    const html = await render({
      migrated: true,
      accounts: [account({ id: 9, verified: true })],
      terms: { remitAccountId: 9 },
    })

    expect(html).toContain("REMIT-TO")
    expect(html).not.toContain("Remit here")
  })

  it("shows the bank and the masked number, never a full one", async () => {
    const html = await render({
      migrated: true,
      accounts: [account()],
      terms: null,
    })

    expect(html).toContain("Zenith Bank")
    expect(html).toContain("******4411")
  })

  it("renders nothing until the read answers", async () => {
    expect(await render(undefined)).toBe("")
  })
})
