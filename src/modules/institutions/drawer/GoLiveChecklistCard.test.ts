import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * `GET /platform/tenants/{t}/go-live` computed the whole checklist and had no
 * consumer at all. These pin the four things that make the card trustworthy
 * rather than merely present, and each is asserted against its opposite —
 * a card that reads its figures off the response is indistinguishable, on a
 * well-formed fixture, from one that recomputes them.
 *
 *  - THE COUNT IS THE SERVER'S. The fixture in "trusts the server's count"
 *    deliberately DISAGREES with its own items: eleven are done and `done` is
 *    3. A card that recounted would print "11 of 12"; this one must print
 *    "3 of 12". The server's rule is not reproducible here — an UNAVAILABLE
 *    clause is not ready, by a decision `TenantGoLiveChecklist:122-127`
 *    explains — so a recount would drift from it silently.
 *  - THE ORDER IS THE SERVER'S. B146 §5a rules "the API's twelve, in its
 *    order" and then enumerates an order that is not the API's in four
 *    positions; the canvas seed carries the ruling's list. So the order is
 *    asserted from the fixture's own sequence, and against the ruling's.
 *  - THE LABELS ARE THE SERVER'S. `money_can_be_collected` has two labels and
 *    the server picks per school. "Money can be collected", the ruling's
 *    label, is neither, so it is asserted ABSENT — a hardcoded table would
 *    print a string the API never sends.
 *  - `total` IS READ, NOT WRITTEN AS 12. One case runs a five-clause fixture.
 *    A literal that happens to equal today's total is a stale literal.
 *
 * The canvas's own "Preview: a clause that can't be checked" toggle is
 * prototype scaffolding for showing the third mark without a live UNAVAILABLE
 * clause. Its absence is asserted, because it is the kind of affordance that
 * reads as a feature once lifted.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

type ClauseState = "done" | "todo" | "unavailable"

type GoLive = {
  ready: boolean
  live?: { at: string | null; by: string | null } | null
  done: number
  total: number
  items: {
    key: string
    label: string
    state: ClauseState
    detail: string | null
  }[]
}

let answer: GoLive | undefined
let failure: unknown
const refetch = vi.fn()

vi.mock("@tanstack/react-query", () => ({
  /*
   * The write half, stubbed inert. These tests render to a string, so the
   * mutation is never fired — what they pin is that the control is DRAWN and
   * in which state, which is the half that was missing.
   */
  useMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: undefined,
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery: () => ({
    data: answer === undefined ? undefined : { data: answer },
    isError: failure !== undefined,
    error: failure,
    refetch,
  }),
}))

async function render(
  state: GoLive | undefined,
  error?: unknown
): Promise<string> {
  answer = state
  failure = error
  const { GoLiveChecklistCard } = await import("./GoLiveChecklistCard")

  return renderToStaticMarkup(
    createElement(GoLiveChecklistCard, {
      tenantId: 7,
      schoolName: "Kaduna State University",
      // This file renders to static markup and asserts strings; the jump is
      // exercised in go-live-jump-run.test.ts, which has a DOM.
      onJump: () => {},
    })
  )
}

function clause(
  key: string,
  label: string,
  state: ClauseState
): GoLive["items"][number] {
  return { key, label, state, detail: null }
}

/**
 * The API's clauses, in `TenantGoLiveChecklist::$order` — not the ruling's.
 *
 * NAMED FOR WHAT IT IS RATHER THAN FOR HOW MANY, per B206 §7: "Don't hard-code
 * 12 or 13 anywhere." This fixture is a twelve-clause school — the ordinary
 * case, where `qverse_fees_have_an_account` is absent because the school
 * charges no Qverse fee — and a thirteen-clause one is a different fixture,
 * not a different count of this one.
 */
const CLAUSES: GoLive["items"] = [
  clause("contract_published", "Contract published", "done"),
  clause("short_name_confirmed", "Short name confirmed", "done"),
  clause(
    "money_can_be_collected",
    "Gateway credentials set and a settlement account verified",
    "done"
  ),
  clause("bursary_contact", "Bursary contact added", "done"),
  clause("session_and_semesters", "Session and semesters set", "done"),
  clause("has_academic_structure", "Faculties and departments set up", "done"),
  clause("a_programme_is_open", "At least one programme Open", "done"),
  clause("admission_list_imported", "Admission list imported", "done"),
  clause("registration_form_published", "Registration form published", "done"),
  clause(
    "form_link_on_the_website",
    "The form's link is on the school's website",
    "done"
  ),
  clause("website_published", "Website published", "done"),
  clause(
    "test_registration_done",
    "Test registration done end to end",
    "unavailable"
  ),
]

/** HEAD today: eleven met, the twelfth permanently UNAVAILABLE. */
const AT_HEAD: GoLive = { ready: false, done: 11, total: 12, items: CLAUSES }

beforeEach(() => {
  refetch.mockClear()
})

describe("the go-live checklist card", () => {
  it("reads the header off the response, and does not claim ready", async () => {
    const html = await render(AT_HEAD)

    expect(html).toContain("11 of 12 ready")
    expect(html).not.toContain("Ready to go live")
    expect(html).toContain("ONBOARDING")
    expect(html).not.toContain("READY</span>")
  })

  /**
   * The ready branch, exercised rather than shipped dead. It is unreachable
   * at HEAD — the twelfth clause is a constant and `ready` is a strict
   * equality — so without this case the whole branch would be unproven until
   * the clause work lands.
   */
  it("says so when the server says ready", async () => {
    const html = await render({
      ready: true,
      done: 12,
      total: 12,
      items: CLAUSES.map((i) => ({ ...i, state: "done" as ClauseState })),
    })

    expect(html).toContain("Ready to go live")
    expect(html).not.toContain("of 12 ready")
    expect(html).toContain("READY")
    expect(html).not.toContain("ONBOARDING")
  })

  /**
   * THE DISCRIMINATING CASE for "never counted client-side": the fixture's
   * own items disagree with its `done`. A recount prints 11.
   */
  it("trusts the server's count over its own items", async () => {
    const html = await render({ ...AT_HEAD, done: 3 })

    expect(html).toContain("3 of 12 ready")
    expect(html).not.toContain("11 of 12")
  })

  it("renders the clauses in the order the server sent them", async () => {
    const html = await render(AT_HEAD)

    // Two of the labels carry an apostrophe, which React escapes on the
    // way out — so the labels are looked up in their RENDERED form. Matching
    // the source form would silently find nothing and the ordering assertions
    // below would all compare -1 against -1 and pass.
    const esc = (label: string) => label.replace(/'/g, "&#x27;")

    /*
     * ARIA LABELS STRIPPED BEFORE COUNTING. Since B206 every row also carries
     * a jump icon whose accessible name interpolates the clause — "Go to
     * Payments to finish: {label}" — so each label legitimately appears twice
     * in the markup. Counting raw would read that as the card rendering every
     * row twice, which is the bug this case exists to catch.
     */
    const visible = html.replace(/aria-label="[^"]*"/g, "")
    const at = (label: string) => visible.indexOf(esc(label))

    // Every clause present, exactly once, and counted from the fixture
    // rather than from a literal.
    for (const item of CLAUSES) {
      expect(visible.split(esc(item.label)).length - 1).toBe(1)
    }

    const order = CLAUSES.map((i) => at(i.label))
    expect(order).toEqual([...order].sort((a, b) => a - b))

    /*
     * The four positions where B146 §5a's enumeration disagrees with the API.
     * If somebody later hardcodes the ruling's list, each of these flips.
     */
    expect(at("Contract published")).toBeLessThan(at("Short name confirmed"))
    expect(at("Session and semesters set")).toBeLessThan(
      at("Faculties and departments set up")
    )
    expect(at("Admission list imported")).toBeLessThan(
      at("Registration form published")
    )
    expect(at("The form's link is on the school's website")).toBeLessThan(
      at("Website published")
    )
  })

  /**
   * `money_can_be_collected` answers "Manual collection configured" for a
   * school that collects its own money and "Gateway credentials set and a
   * settlement account verified" otherwise. The ruling's "Money can be
   * collected" is neither.
   */
  it("prints the label the server sent, not the ruling's", async () => {
    const html = await render({
      ...AT_HEAD,
      items: CLAUSES.map((i) =>
        i.key === "money_can_be_collected"
          ? { ...i, label: "Manual collection configured" }
          : i
      ),
    })

    expect(html).toContain("Manual collection configured")
    expect(html).not.toContain("Money can be collected")
  })

  it("reads total from the response rather than assuming twelve", async () => {
    const html = await render({
      ready: false,
      done: 2,
      total: 5,
      items: CLAUSES.slice(0, 5),
    })

    expect(html).toContain("2 of 5 ready")
    expect(html).not.toContain("of 12")
  })

  /**
   * B146 §5b's third mark, in isolation so the assertion discriminates: with
   * one UNAVAILABLE clause and nothing else, a ✓ or a ✕ anywhere in the
   * markup is this row drawing the wrong mark.
   */
  it("draws an unobservable clause as muted — and not as a pass or a fail", async () => {
    const html = await render({
      ready: false,
      done: 0,
      total: 1,
      items: [
        clause(
          "test_registration_done",
          "Test registration done end to end",
          "unavailable"
        ),
      ],
    })

    expect(html).toContain("—")
    expect(html).not.toContain("✓")
    expect(html).not.toContain("✕")
    expect(html).toContain("var(--txt4)")
  })

  it("draws a met clause with a tick and an unmet one with a cross", async () => {
    const html = await render({
      ready: false,
      done: 1,
      total: 2,
      items: [
        clause("contract_published", "Contract published", "done"),
        clause("website_published", "Website published", "todo"),
      ],
    })

    expect(html).toContain("✓")
    expect(html).toContain("✕")
    expect(html).not.toContain("—")
  })

  /**
   * The route is gated on `infrastructure.read`, which the rest of this tab
   * is not, so two roles can open the drawer and cannot read this card. The
   * sentence is the labelled read refusal; the WRITE wording is asserted
   * absent, because nothing on this card changes anything.
   */
  it("composes the labelled refusal when the grant is missing", async () => {
    const html = await render(undefined, {
      data: {
        error: {
          code: "MISSING_PERMISSION",
          permission: "infrastructure.read",
        },
      },
    })

    // Apostrophes arrive escaped from renderToStaticMarkup, so the read-vs-
    // write half is asserted in its rendered form rather than its source one.
    expect(html).toContain("Ask a platform owner for Infrastructure · view.")
    expect(html).toContain("can&#x27;t see this")
    expect(html).not.toContain("can&#x27;t change this")
    expect(html).not.toContain("load. Try again")
    // Still reads as this card rather than as a hole in the column.
    expect(html).toContain("GO-LIVE")
    // Neither pill state is known, so neither is claimed.
    expect(html).not.toContain("ONBOARDING")
    expect(html).not.toContain("READY")
  })

  it("offers Try again on a failure that is not a refusal", async () => {
    const html = await render(undefined, {
      status: 500,
      data: { error: { code: "SERVER_ERROR" } },
    })

    expect(html).toContain("This didn&#x27;t load. Try again.")
    expect(html).toContain("Try again</button>")
    expect(html).not.toContain("Ask a platform owner")
  })

  /**
   * A `permission` field WITHOUT the typed code is not a refusal, and the
   * distinction is the reason this card reads the envelope through
   * `missingPermission` rather than its own extractor. The local copy it
   * first shipped with checked only for the field, so this fixture would have
   * drawn a 403 and withheld the retry.
   */
  it("does not read a stray permission field as a refusal", async () => {
    const html = await render(undefined, {
      status: 500,
      data: {
        error: { code: "SERVER_ERROR", permission: "infrastructure.read" },
      },
    })

    expect(html).toContain("This didn&#x27;t load. Try again.")
    expect(html).toContain("Try again</button>")
    expect(html).not.toContain("Infrastructure · view")
  })

  /** The canvas's preview toggle is scaffolding, not an affordance. */
  it("does not lift the canvas's preview toggle", async () => {
    const html = await render(AT_HEAD)

    expect(html).not.toContain("Preview: a clause that can't be checked")
    expect(html).not.toContain("Show the clause computed")
  })

  /**
   * THE VERB IS LIFTED NOW, and this test used to assert the opposite —
   * `tenants.live_at` did not exist, so nothing could suggest a school was
   * markable. The column, the route and the control all shipped, so the
   * assertion inverts.
   *
   * What stays absent is the UNDO, which is §2.1's ruling rather than an
   * omission: "Undoing it is a platform-owner-only DELETE, with no UI in v1."
   */
  it("offers the verb, disabled, and says how many rows are left", async () => {
    const html = await render(AT_HEAD)

    expect(html).toContain("Mark Kaduna State University live")
    expect(html).toContain(
      "1 row to finish before Kaduna State University can go live."
    )

    // Greyed and disabled, which is the canvas's own treatment: the reason
    // sits beside the control rather than inside a refusal.
    expect(html).toContain("background:var(--txt4)")
    expect(html).toContain("disabled=")

    // Not live, so neither the pill nor the live body.
    expect(html).not.toContain("LIVE</span>")
    expect(html).not.toContain("Live · managed by")
  })

  it("says every row is met once the school is ready", async () => {
    const html = await render({
      ...AT_HEAD,
      ready: true,
      done: 12,
      items: AT_HEAD.items.map((item) => ({ ...item, state: "done" as const })),
    })

    expect(html).toContain("Every row is met.")
    expect(html).toContain("background:var(--accent)")

    // The paired half: a button reading "every row is met" while still greyed
    // would be the same bug with better words.
    expect(html).not.toContain("to finish before")
  })

  /**
   * A LIVE SCHOOL SHOWS THE OTHER BRANCH ENTIRELY. The canvas has two siblings
   * — `liveOn` and `preOn` — so the rows, the test box and the button are all
   * absent once live, and the button would offer a verb the API refuses with
   * GO_LIVE_ALREADY_LIVE.
   */
  it("shows the live body, and none of the pre-live half, once live", async () => {
    const html = await render({
      ...AT_HEAD,
      ready: true,
      live: { at: "31 Oct 2026 · 18:42", by: "A. Rivera" },
    })

    expect(html).toContain("LIVE</span>")
    expect(html).toContain(
      "Live · managed by Kaduna State University&#x27;s registry"
    )
    expect(html).toContain("Marked live 31 Oct 2026 · 18:42 by A. Rivera.")

    expect(html).not.toContain("Mark Kaduna State University live")
    expect(html).not.toContain("Test registration</div>")
    expect(html).not.toContain("Contract published")
  })

  /** `live_by` is nullOnDelete, so the attribution can be gone. */
  it("names the date alone when the operator who marked it live is gone", async () => {
    const html = await render({
      ...AT_HEAD,
      live: { at: "31 Oct 2026 · 18:42", by: null },
    })

    expect(html).toContain("Marked live 31 Oct 2026 · 18:42.")

    // Anchored on the sentence, not on " by ": the live heading itself reads
    // "managed by {the school}'s registry", so the loose form matched that and
    // failed. Written without the name since ask 11 changed which name it is.
    expect(html).not.toContain("18:42 by")
  })

  /**
   * AND AN API THAT PREDATES THE FIELD READS AS NOT LIVE.
   *
   * web and api deploy separately, so for the window between them this read
   * answers without `live`. `live !== null` against `undefined` is TRUE, which
   * took the live branch and threw on `live.at` — every school reported live,
   * then a crash, on a box mid-deploy.
   */
  it("treats an absent live field as not live", async () => {
    const html = await render(AT_HEAD)

    expect(html).toContain("Mark Kaduna State University live")
    expect(html).not.toContain("Live · managed by")
  })

  it("renders nothing until the read answers", async () => {
    expect(await render(undefined)).toBe("")
  })

  /**
   * B147 §5's detail line, and the control that was drawn with nothing calling
   * it. Each is asserted against its opposite, because "the markup contains a
   * sentence" is satisfied by a card that prints every detail always — which
   * would make the card shout on a school that is nearly ready.
   */
  const RECORDED = "✓ REG-KASU-00001 · registered and settled"

  const withDetails = (testRegistration: ClauseState): GoLive => ({
    ready: false,
    done: 1,
    total: 3,
    items: [
      {
        key: "contract_published",
        label: "Contract published",
        state: "done",
        detail: "Published v1 on 3 March.",
      },
      {
        key: "money_can_be_collected",
        label: "Gateway credentials set",
        state: "todo",
        detail: "No settlement account is verified.",
      },
      {
        key: "test_registration_done",
        label: "Test registration done end to end",
        state: testRegistration,
        detail: testRegistration === "done" ? RECORDED : "First grant a 100%",
      },
    ],
  })

  it("shows a clause's detail when the clause is not met", async () => {
    const html = await render(withDetails("todo"))

    expect(html).toContain("No settlement account is verified.")
  })

  it("prints a met clause's detail, because the server gave one", async () => {
    /*
     * CHANGED BY B207 ASKS 9 AND 10, deliberately. This case used to assert
     * the opposite — that a met row hid its line "so the card stays quiet" —
     * which cost the operator a reason the server had already written, and
     * forced row 13 to be carved out by key to get its own line back.
     *
     * The rule is now one line: print the detail when there is one. Row 13's
     * exception falls out of it rather than being written down.
     */
    const html = await render(withDetails("todo"))

    expect(html).toContain("Published v1 on 3 March.")
  })

  it("shows the twelfth clause's detail even when it is met", async () => {
    const html = await render(withDetails("done"))

    // The recorded line lives on that row and nowhere else, so hiding it with
    // the other met rows would lose it entirely.
    expect(html).toContain("registered and settled")
  })

  it("offers the reference box while the test registration is not recorded", async () => {
    const html = await render(withDetails("todo"))

    expect(html).toContain("Check it")
    expect(html).toContain("Test registration reference")
    expect(html).not.toContain("Recorded. See the last row above.")
  })

  it("replaces the box with the recorded line once it is recorded", async () => {
    const html = await render(withDetails("done"))

    expect(html).toContain("Recorded. See the last row above.")
    expect(html).not.toContain("Check it")
  })

  /**
   * SUPERSEDED BY B207 ASK 11, and worth recording why rather than deleting.
   *
   * This case used to pin FIVE digits in the placeholder — B148 §4, because
   * the canvas drew four while production mints five, and a four-digit
   * placeholder showed an operator a shape their own done screen never
   * produces. That reasoning was right about the digits and wrong about the
   * premise underneath: the placeholder should not have been modelling a
   * reference at all.
   *
   * The prefix was the real defect. It interpolated a short name that may be
   * DERIVED initials, while the registration form issues its own prefix from
   * a separate column that can differ — so the console confidently showed
   * `REG-KASU-00001` to a school whose form mints `REG-KSU-00001`. No digit
   * count fixes that. Ask 11 removes the guess: the operator has the
   * reference in front of them, and the field says so.
   */
  it("guesses no reference format in the placeholder", async () => {
    const html = await render(withDetails("todo"))

    expect(html).toContain("Reference from the done screen")
    expect(html).not.toMatch(/REG-/)
  })
})
