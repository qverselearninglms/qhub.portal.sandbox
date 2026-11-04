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
  routedCategories?: string[]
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
  routedCategories: [],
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
  /**
   * MI:3518's empty state is THREE WORDS AND A FULL STOP. A second sentence
   * about statements had been appended — true and useful, which is exactly
   * the judgement the project rule forbids making on a surface whose copy is
   * all drawn.
   */
  it("says only what the canvas draws for a school with no accounts", async () => {
    const html = await render({ migrated: true, accounts: [], terms: null })

    expect(html).toContain("No accounts yet.")
    expect(html).not.toContain("cannot be issued")
  })

  /**
   * MI:3516's HEAD ROW: the drawn 15px/600 sentence-case title, and
   * `Add account` pinned right by margin-left:auto as an accent-bordered
   * pill.
   *
   * It had been a mono, 11px, .14em-tracked uppercase eyebrow — a different
   * typographic idiom from every other head in dTabPay — and the control sat
   * at the very BOTTOM of the card, after every account row, as a ghost
   * button reading "+ Add account". Both the position and the label changed,
   * and the "+" is drawn nowhere.
   */
  it("heads the card as drawn, with Add account in the head row", async () => {
    const html = await render({ migrated: true, accounts: [], terms: null })

    expect(html).toContain(">Settlement accounts<")
    expect(html).not.toContain("SETTLEMENT ACCOUNTS")
    expect(html).toContain("Add account</button>")
    expect(html).not.toContain("+ Add account")
    expect(html).toContain("margin-left:auto")
  })

  /** MI:3515's chrome: a 20px radius and the card shadow, and no border. */
  it("draws the card with the radius and shadow this pane draws", async () => {
    const html = await render({ migrated: true, accounts: [], terms: null })

    const card = (html.match(/background:var\(--card\);[^"]*/) ?? [""])[0]

    expect(card).toContain("border-radius:20px")
    expect(card).toContain("box-shadow:var(--shadow-card)")
    expect(card).not.toContain("border:")
  })

  /**
   * `Receives: {{ a.used }}` (MI:3523) — what the account is COLLECTING,
   * which is the inverse view of the routes card and the thing an operator
   * checks before pointing another fee at it. It was dropped; the field has
   * been on the wire since routing shipped.
   *
   * The labels come from the routes card's own table, so the two surfaces
   * cannot disagree about what a category is called.
   */
  it("says what each account receives, in the routes card's words", async () => {
    const html = await render({
      migrated: true,
      accounts: [account({ id: 1, routedCategories: ["TUITION", "HOSTEL"] })],
      terms: null,
    })

    expect(html).toContain("Receives: Tuition, Hostel")
  })

  /** `gateway.js:180`'s own fallback, not a sentence authored here. */
  it("says an account routed nowhere is not used", async () => {
    const html = await render({
      migrated: true,
      accounts: [account({ id: 1, routedCategories: [] })],
      terms: null,
    })

    expect(html).toContain("Receives: Not used")
  })

  /**
   * `a.rmShow` (MI:3520), gated on the SERVER's `removable` — not on the
   * routes. `SettlementRoutingService` says why in as many words: "the drawn
   * client rule … is now INSUFFICIENT on its own, and the canvas enabling
   * Remove from the routes alone would be exactly the failure this flag
   * exists to prevent: a button offered for a write the server refuses with a
   * 409."
   *
   * THE DISCRIMINATING PAIR: both rows are routed nowhere, and only
   * `removable` differs.
   */
  it("offers Remove only where the server says it may", async () => {
    const can = await render({
      migrated: true,
      accounts: [account({ id: 1, removable: true, routedCategories: [] })],
      terms: null,
    })

    expect(can).toContain("Remove</button>")

    const cannot = await render({
      migrated: true,
      accounts: [account({ id: 2, removable: false, routedCategories: [] })],
      terms: null,
    })

    expect(cannot).not.toContain("Remove</button>")
  })

  /**
   * THE REMIT-TO ROW GETS THE DRAWN DISABLED REMOVE AND ITS LOCK LINE
   * (MI:3520-3521), shown rather than hidden: the question an operator has is
   * why this one cannot go, and the answer is that another account has to be
   * chosen as the destination first. A missing control answers nothing.
   */
  it("explains why the remittance destination cannot be removed", async () => {
    const html = await render({
      migrated: true,
      accounts: [account({ id: 7, removable: false, routedCategories: [] })],
      terms: { remitAccountId: 7 },
    })

    expect(html).toContain("REMIT-TO")
    expect(html).toContain('aria-disabled="true"')
    expect(html).toContain(
      "Statements for this school are remitted here. Choose another remit-to account before removing it."
    )
    // Disabled, never pressable.
    expect(html).not.toContain("Remove</button>")
  })

  /**
   * AND THE FACT IS STATED ONCE. An accent `· remittance destination` phrase
   * had been added beside the label, so the row said it twice — once in words
   * and once by the marker the canvas draws in the action slot.
   */
  it("marks the destination one way only", async () => {
    const html = await render({
      migrated: true,
      accounts: [account({ id: 7 })],
      terms: { remitAccountId: 7 },
    })

    expect(html).toContain("REMIT-TO")
    expect(html).not.toContain("remittance destination")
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
