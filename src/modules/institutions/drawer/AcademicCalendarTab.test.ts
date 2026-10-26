import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * THE ACADEMIC CALENDAR TAB — B134 §4 and B135 §1-2.
 *
 * WHAT THIS TAB IS FOR, which is a gap the backend opened. Provisioning now
 * writes a DRAFT session with NO dates, gated so nothing bills until somebody
 * agrees them — and the only route that could set them took a TENANT user's
 * token, which a school being onboarded has not got. Every new school arrived
 * holding a session nobody at Qverse could finish.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), put: vi.fn() },
}))

vi.mock("@/lib/api-error", () => ({
  serverWords: () => null,
}))

let grants: string[] = ["infrastructure.manage"]

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: grants,
    can: (p: string) => grants.includes(p),
  }),
}))

let payload: unknown

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: payload, isLoading: false, error: null }),
  useMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null,
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

const session = (over: Record<string, unknown> = {}) => ({
  id: 1,
  name: "2026/2027",
  startDate: null,
  endDate: null,
  isActive: true,
  state: "DRAFT",
  status: "DRAFT",
  rejectionReason: null,
  drivesBilling: false,
  ...over,
})

const calendar = (over: Record<string, unknown> = {}) => ({
  data: {
    owner: "qverse",
    ownerSetBy: null,
    ownerSetAt: null,
    sessions: [session()],
    ...over,
  },
})

async function render(
  state: unknown,
  can: string[] = ["infrastructure.manage"]
) {
  payload = state
  grants = can

  const { AcademicCalendarTab } = await import("./AcademicCalendarTab")

  return renderToStaticMarkup(
    createElement(AcademicCalendarTab, { tenantId: 7, schoolShortName: "EBSU" })
  )
}

describe("the academic calendar tab", () => {
  /**
   * "Dates not set", NOT AN EM DASH — B135 §2 gives the reason in as many
   * words: "not set is an instruction, a dash looks like data".
   */
  it("says a dateless session has no dates, as an instruction", async () => {
    const html = await render(calendar())

    expect(html).toContain("Dates not set")
    expect(html).not.toContain("—</div>")
  })

  /**
   * THE ONE BADGE THAT NAMES `is_active` (B135 §2). A school has exactly one
   * current session, and saying CURRENT on every row would make the word
   * meaningless — so this is asserted against its opposite.
   */
  it("marks only the current draft as CURRENT", async () => {
    const current = await render(calendar())
    expect(current).toContain("DRAFT · CURRENT")

    const notCurrent = await render(
      calendar({ sessions: [session({ isActive: false })] })
    )
    expect(notCurrent).toContain("DRAFT")
    expect(notCurrent).not.toContain("DRAFT · CURRENT")
  })

  /**
   * THE WARN BANNER, verbatim. It is the only place an operator is told WHY a
   * school cannot be billed yet.
   */
  it("warns, in the drawn words, that go-live is blocked", async () => {
    const html = await render(calendar())

    expect(html).toContain("Set this session&#x27;s dates before go-live.")
    expect(html).toContain("EBSU")
    expect(html).toContain(
      "Fees can&#x27;t be billed to it until they&#x27;re set"
    )
  })

  /** And it goes away once the dates are set — the discriminating half. */
  it("drops the warning once the current session has dates", async () => {
    const html = await render(
      calendar({
        sessions: [
          session({
            startDate: "2026-09-14",
            endDate: "2027-08-13",
            state: "APPROVED",
            status: "ACTIVE",
            drivesBilling: true,
          }),
        ],
      })
    )

    expect(html).not.toContain("before go-live")
    expect(html).toContain("ACTIVE")
    expect(html).toContain("2026-09-14")
  })

  /**
   * THE DERIVED BADGES, which B135 §1 separates from the stored state: a
   * session APPROVED in June and starting in September is APPROVED and
   * SCHEDULED. The tab draws what time decided.
   */
  it("draws the derived status, not the stored state", async () => {
    const html = await render(
      calendar({
        sessions: [
          session({
            startDate: "2027-09-13",
            endDate: "2028-08-11",
            state: "APPROVED",
            status: "SCHEDULED",
            isActive: false,
          }),
        ],
      })
    )

    expect(html).toContain("SCHEDULED")
    expect(html).not.toContain("APPROVED")
  })

  it("prints the reason a proposal was sent back", async () => {
    const html = await render(
      calendar({
        sessions: [
          session({
            state: "REJECTED",
            status: "REJECTED",
            rejectionReason: "The second semester overlaps the first.",
          }),
        ],
      })
    )

    expect(html).toContain("SENT BACK")
    expect(html).toContain(
      "Sent back by Qverse: The second semester overlaps the first."
    )
  })

  it("names the three owners and marks the chosen one", async () => {
    const html = await render(calendar())

    expect(html).toContain("Qverse staff")
    expect(html).toContain("The school&#x27;s registry")
    expect(html).toContain("The school, with Qverse approval")
    expect(html).toContain(
      "Chosen by Qverse per school. Currently: Qverse staff."
    )
  })

  /**
   * A READER SEES EVERYTHING AND CHANGES NOTHING. Asserted against its
   * opposite, because a tab that disabled every control unconditionally would
   * pass a one-sided check.
   */
  it("lets a reader look without offering an edit", async () => {
    const readOnly = await render(calendar(), [])

    expect(readOnly).toContain("Dates not set")
    expect(readOnly).not.toContain("Set dates")

    const writable = await render(calendar())
    expect(writable).toContain("Set dates")
  })

  it("survives a payload with no sessions key", async () => {
    const html = await render({ data: { owner: "qverse" } })

    expect(html).toContain("No sessions yet.")
    expect(html).toContain("Who sets session dates")
  })
})
