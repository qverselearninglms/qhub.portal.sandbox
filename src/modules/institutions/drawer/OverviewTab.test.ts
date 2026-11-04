import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The drawer's stat strip.
 *
 * The six tiles were Students / Lecturers / Programmes / Courses / Staff /
 * Users — six counts of the same shape, three of which say almost the same
 * thing — where the draft draws Learners, Educators, Active courses, Storage,
 * Uptime (30d) and Open tickets: the six an operator opening a school's
 * profile is actually asking about. They also rendered `?? 0`, so a tenant
 * database that could not be read showed six confident zeroes.
 *
 * Two of the drawn deltas are withheld rather than invented — "this term"
 * claims a scope the course count does not have, and "SLA 99.9" names a
 * threshold bundle 13 settled does not exist — and uptime itself is the tile
 * the survey marked ⚠ verify: nothing measures a per-tenant uptime, so it is
 * the em dash.
 */

/**
 * And the "Primary admin" line the same tab gained with bundle 67 ruling 37
 * (README:1535-1538) — "email · INVITED/EXPIRED/ACTIVE · Resend · Revoke (same
 * rules as lecturer rows)".
 *
 * The branch table is the part worth pinning: which controls each of the five
 * states the endpoint can report offers, what colour the chip takes, which
 * endpoint each press calls, and that the chip is re-read rather than patched.
 * The two refusals the route raises are pinned as well, because the row is the
 * only way in to an institution's most privileged account and a press that
 * silently did nothing is the failure that matters here.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

/**
 * The react-query mock KEEPS what the card hands it.
 *
 * The read, the write and both of the write's arms are the whole of this
 * feature; a mock that threw the options away would compile them and leave
 * every one unreachable, so the card could go on calling the wrong route, or
 * go on patching the chip locally, with the suite green.
 */
let adminAnswer: PrimaryAdminState | undefined
let readError: unknown = undefined
let queryOptions: QueryOptions | null = null
let mutationOptions: MutationOptions | null = null
let invalidated: (readonly unknown[])[] = []

type QueryOptions = {
  queryKey: readonly unknown[]
  queryFn: () => unknown
  enabled?: boolean
}

type MutationOptions = {
  mutationFn: (control: PrimaryAdminControl) => unknown
  onMutate: (control: PrimaryAdminControl) => void
  onError: (error: unknown) => void
  onSettled: () => void
}

vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown) => {
    queryOptions = options as QueryOptions

    return {
      data: adminAnswer,
      isError: readError !== undefined,
      error: readError,
    }
  },
  useMutation: (options: unknown) => {
    mutationOptions = options as MutationOptions

    return { mutate: vi.fn() }
  },
  useQueryClient: () => ({
    invalidateQueries: ({ queryKey }: { queryKey: readonly unknown[] }) => {
      invalidated = [...invalidated, queryKey]
    },
  }),
}))

import apiClient from "@/lib/clients/apiClient"
import {
  INVITE_AGAIN,
  NO_PENDING_INVITATION,
  PrimaryAdminCard,
  primaryAdminControlLabel,
  primaryAdminControls,
  primaryAdminRowFailure,
  primaryAdminTone,
  RESEND,
  REVOKE,
  statStrip,
  type PrimaryAdminControl,
} from "@/modules/institutions/drawer/OverviewTab"
import {
  primaryAdminKey,
  type PrimaryAdminAccountStatus,
  type PrimaryAdminState,
} from "@/modules/institutions/services"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"
import type { MetricPoint } from "@/modules/platform-observability/types"

function point(over: Partial<MetricPoint> = {}): MetricPoint {
  return {
    capturedAt: "2026-09-13T02:00:00Z",
    healthScore: 96,
    students: 12_000,
    activeStudents: 9_000,
    lecturers: 4_800,
    programs: 120,
    courses: 1_318,
    enrollments: 40_000,
    activity24h: 900,
    logins24h: 700,
    invoicedTotal: 0,
    collectedTotal: 0,
    databaseBytes: 9_400_000_000,
    ...over,
  }
}

function fileStorage(
  over: Partial<NonNullable<Infrastructure["fileStorage"]>> = {}
): NonNullable<Infrastructure["fileStorage"]> {
  return {
    state: "DONE",
    prefix: "unilag/",
    bucket: "qhub-tenants",
    region: "af-south-1",
    providerConfigured: true,
    bytesUsed: 1_979_000_000_000,
    quotaBytes: 2_199_023_255_552,
    usedPercent: 89,
    overWarningLine: true,
    full: false,
    warnAtPercent: 85,
    trendBytes: null,
    migration: {
      totalBytes: null,
      movedBytes: null,
      percent: null,
      batch: 0,
      startedAt: null,
      completedAt: null,
      failedReason: null,
    },
    measuredAt: "2026-09-13T02:00:00Z",
    ...over,
  }
}

const READ = {
  current: {
    students: 12_480,
    lecturers: 4_812,
    courses: 1_318,
    stale: false,
  },
  series: [
    point({ students: 12_000, lecturers: 4_774 }),
    point({ students: 12_480, lecturers: 4_812 }),
  ],
  storage: fileStorage(),
  openTickets: 6,
  health: "OK" as const,
}

const EMPTY = {
  current: undefined,
  series: [],
  storage: undefined,
  openTickets: undefined,
  health: undefined,
}

describe("the stat strip", () => {
  it("is the six the draft draws, in its order", () => {
    expect(statStrip(READ).map((tile) => tile.label)).toEqual([
      "Learners",
      "Educators",
      "Active courses",
      "Storage",
      "Uptime (30d)",
      "Open tickets",
    ])
  })

  it("shows the read counts with their separators", () => {
    const [learners, educators, courses] = statStrip(READ)

    expect(learners?.value).toBe("12,480")
    expect(educators?.value).toBe("4,812")
    expect(courses?.value).toBe("1,318")
  })

  it("moves the counts over the captured window", () => {
    const [learners, educators] = statStrip(READ)

    expect(learners?.delta).toBe("+4%")
    expect(learners?.deltaColor).toBe("var(--accent)")

    expect(educators?.delta).toBe("+38")
    expect(educators?.deltaColor).toBe("var(--accent)")
  })

  it("reads a fall as a fall", () => {
    const [learners, educators] = statStrip({
      ...READ,
      series: [
        point({ students: 12_480, lecturers: 4_812 }),
        point({ students: 11_232, lecturers: 4_774 }),
      ],
    })

    expect(learners?.delta).toBe("-10%")
    expect(learners?.deltaColor).toBe("var(--neg)")

    expect(educators?.delta).toBe("-38")
    expect(educators?.deltaColor).toBe("var(--neg)")
  })

  it("shows file storage against its ceiling", () => {
    const storage = statStrip(READ)[3]

    expect(storage?.value).toBe("1.8 TB")
    expect(storage?.delta).toBe("of 2.0 TB")
    expect(storage?.deltaColor).toBe("var(--warn)")
  })

  it("does not paint a school well inside its quota as a warning", () => {
    const storage = statStrip({
      ...READ,
      storage: fileStorage({ usedPercent: 22, overWarningLine: false }),
    })[3]

    expect(storage?.deltaColor).toBe("var(--txt4)")
  })

  it("says nothing about a ceiling that was never set", () => {
    const storage = statStrip({
      ...READ,
      storage: fileStorage({ quotaBytes: null, usedPercent: null }),
    })[3]

    expect(storage?.value).toBe("1.8 TB")
    expect(storage?.delta).toBe("")
  })

  it("withholds the scope and the threshold nothing measures", () => {
    const [, , courses, , uptime] = statStrip(READ)

    // "this term" would claim a scope the count does not have: the metric is
    // every course the tenant holds.
    expect(courses?.delta).toBe("")

    // ⚠ verify, closed negative: no per-tenant uptime is measured, and
    // bundle 13 settled that no per-institution SLA exists.
    expect(uptime?.value).toBe("—")
    expect(uptime?.delta).toBe("")
  })

  it("carries this tenant's open tickets, red on a failing school", () => {
    const tickets = statStrip(READ)[5]

    expect(tickets?.value).toBe("6")
    expect(tickets?.color).toBe("var(--txt)")

    expect(statStrip({ ...READ, health: "FAIL" })[5]?.color).toBe("var(--neg)")
    expect(statStrip({ ...READ, health: "WARN" })[5]?.color).toBe("var(--txt)")
  })

  it("draws the em dash for every figure it could not read, never a zero", () => {
    const tiles = statStrip(EMPTY)

    expect(tiles.map((tile) => tile.value)).toEqual([
      "—",
      "—",
      "—",
      "—",
      "—",
      "—",
    ])

    // A single capture is not a window, so nothing claims a movement.
    expect(tiles.map((tile) => tile.delta)).toEqual(["", "", "", "", "", ""])
  })

  it("claims no movement from one capture alone", () => {
    const [learners, educators] = statStrip({
      ...READ,
      series: [point()],
    })

    expect(learners?.delta).toBe("")
    expect(educators?.delta).toBe("")
    expect(learners?.deltaColor).toBe("var(--txt4)")
  })

  it("shows a zero it has actually read", () => {
    const tickets = statStrip({ ...READ, openTickets: 0 })[5]

    expect(tickets?.value).toBe("0")
  })
})

const TENANT = 7

beforeEach(() => {
  vi.clearAllMocks()
  adminAnswer = undefined
  readError = undefined
  queryOptions = null
  mutationOptions = null
  invalidated = []

  // All three routes answer `data: { primaryAdmin, accountStatus, invitation }`
  // (PlatformTenantControlController::presentPrimaryAdmin), which the service
  // unwraps — so a bare spy would not be the wire the card is written against.
  vi.mocked(apiClient.get).mockResolvedValue({ data: admin() })
  // The resend's answer carries `invitationSent` INSIDE the same block; the
  // revoke's does not carry it at all — absent, never false.
  vi.mocked(apiClient.post).mockResolvedValue({
    data: admin({ invitationSent: true }),
  })
  vi.mocked(apiClient.delete).mockResolvedValue({
    data: admin({ accountStatus: "REVOKED" }),
  })
})

function admin(over: Partial<PrimaryAdminState> = {}): PrimaryAdminState {
  return {
    primaryAdmin: { name: "Ada Eze", email: "ada@unilag.edu.ng" },
    accountStatus: "INVITED",
    invitation: {
      status: "INVITED",
      expiresAt: "2026-09-29T09:00:00Z",
      invitedAt: "2026-09-22T09:00:00Z",
      invitedByName: "Qverse",
      lastSentAt: "2026-09-22T09:00:00Z",
    },
    ...over,
  }
}

/** The state the endpoint reports, and the card that reads it. */
function at(status: PrimaryAdminAccountStatus | null): string {
  adminAnswer = admin({ accountStatus: status })

  return card()
}

function card(
  seams: { initialFailed?: string | null; initialRefused?: string | null } = {}
): string {
  return renderToStaticMarkup(
    createElement(PrimaryAdminCard, { tenantId: TENANT, ...seams })
  )
}

/** The card's write options, from a render that actually mounted it. */
function mounted(): MutationOptions {
  card()

  if (mutationOptions === null) throw new Error("no invitation write mounted")

  return mutationOptions
}

/**
 * The refusal the two writes raise at the three roles that can open the row
 * and cannot work it.
 *
 * SUPPORT, BILLING and READ_ONLY all hold institutions.read, which is what the
 * READ is gated on; both writes are gated on institutions.update
 * (routes/api/platform.php:607-612).
 */
const refusedWrite = {
  status: 403,
  data: {
    message: "This action requires the institutions.update permission.",
    error: { code: "MISSING_PERMISSION", permission: "institutions.update" },
  },
}

/** The read's own refusal, for a reader without institutions.read at all. */
const refusedRead = {
  status: 403,
  data: {
    message: "This action requires the institutions.read permission.",
    error: { code: "MISSING_PERMISSION", permission: "institutions.read" },
  },
}

/**
 * The one 409 both writes raise, however it was reached: an ACTIVE primary
 * admin, a second Revoke, a school with no database yet, or no recorded
 * primary admin (PlatformTenantControlController::noInvitation).
 *
 * Its four wire messages are DEVELOPER-FACING and never rendered — the
 * controller's own docblock says so, and they name a bracketed slug and a raw
 * status enum. Two of them are pinned here, worded as differently as the
 * route can word them, so the row is held to one sentence however the refusal
 * was reached.
 */
const notPending = {
  status: 409,
  data: {
    message: "Institution [unilag] has no primary admin recorded.",
    error: { code: "INVITATION_NOT_PENDING" },
  },
}

/** The same code, reached down the other arm of the same guard. */
const notProvisioned = {
  status: 409,
  data: {
    message:
      "Institution [unilag] is PROVISIONING and has no database yet, so it has invited nobody.",
    error: { code: "INVITATION_NOT_PENDING" },
  },
}

/**
 * The throttle both writes share on `staff-invite`, whose words ARE meant to
 * be read (RouteServiceProvider's `tooManyTries`) and so are passed through.
 */
const tooMany = {
  status: 429,
  data: {
    message: "Too many tries — wait 10 minutes. Your account is not locked.",
    error: { code: "TOO_MANY_ATTEMPTS", retryAfter: 600 },
  },
}

describe("the primary-admin line's branch table", () => {
  it("offers ruling 37's pair on an invitation that is live or lapsed", () => {
    expect(primaryAdminControls("INVITED")).toEqual([RESEND, REVOKE])
    expect(primaryAdminControls("EXPIRED")).toEqual([RESEND, REVOKE])
  })

  /*
   * The lecturer rows' rule, which is the rule the ruling points at: a spent
   * invitation has nothing to resend and nothing to take back, and the API
   * refuses both writes on it.
   */
  it("offers nothing on an admin who has already set their password", () => {
    expect(primaryAdminControls("ACTIVE")).toEqual([])
  })

  /*
   * REVOKED is reachable only through this row's own Revoke, so a row that
   * offered nothing afterwards would be a dead end of its own making. "Invite
   * again" is the lecturer rows' shipped label for exactly that state.
   */
  it("offers the lecturer rows' one control on a revoked invitation", () => {
    expect(primaryAdminControls("REVOKED")).toEqual([INVITE_AGAIN])
  })

  /*
   * A school still provisioning, or one onboarded before D8a with no primary
   * admin recorded. The read answers with the address and a null state rather
   * than refusing — Overview is the tab that opens by default — and a null
   * state is not an invitation row.
   */
  it("offers nothing where there is no invitation at all", () => {
    expect(primaryAdminControls(null)).toEqual([])
  })

  it("takes the lecturer rows' four colours, not the console pair's two", () => {
    expect(primaryAdminTone("INVITED").color).toBe("var(--warn)")
    expect(primaryAdminTone("EXPIRED").color).toBe("var(--neg)")
    expect(primaryAdminTone("ACTIVE").color).toBe("var(--accent)")
    expect(primaryAdminTone("REVOKED").color).toBe("var(--txt4)")
  })

  /*
   * Ruling 42's label swap, in the words both shipped surfaces of that ruling
   * already resolved — the ellipsis one character, U+2026.
   */
  it("says what the pressed control is doing while its request is out", () => {
    expect(primaryAdminControlLabel(RESEND, true)).toBe("Resending…")
    expect(primaryAdminControlLabel(REVOKE, true)).toBe("Revoking…")
    expect(primaryAdminControlLabel(INVITE_AGAIN, true)).toBe("Inviting again…")

    expect(primaryAdminControlLabel(RESEND, false)).toBe("Resend")
    expect(primaryAdminControlLabel(REVOKE, false)).toBe("Revoke")
  })
})

describe("the primary-admin line, rendered", () => {
  it("reads its own route, keyed per institution", () => {
    card()

    expect(queryOptions?.queryKey).toEqual(primaryAdminKey(TENANT))
  })

  it("draws the address, the state and both controls on a live invitation", () => {
    const markup = at("INVITED")

    expect(markup).toContain("Primary admin")
    expect(markup).toContain("ada@unilag.edu.ng")
    expect(markup).toContain(">INVITED<")
    expect(markup).toContain(">Resend<")
    expect(markup).toContain(">Revoke<")
  })

  it("draws a lapsed invitation in the negative tone, still workable", () => {
    const markup = at("EXPIRED")

    expect(markup).toContain(">EXPIRED<")
    expect(markup).toContain("color:var(--neg)")
    expect(markup).toContain(">Resend<")
    expect(markup).toContain(">Revoke<")
  })

  it("puts no control on an admin who is already in", () => {
    const markup = at("ACTIVE")

    expect(markup).toContain(">ACTIVE<")
    expect(markup).not.toContain(">Resend<")
    expect(markup).not.toContain(">Revoke<")
    expect(markup).not.toContain(">Invite again<")
  })

  it("offers the way back in after a revoke, and only that", () => {
    const markup = at("REVOKED")

    expect(markup).toContain(">Invite again<")
    expect(markup).not.toContain(">Resend<")
    expect(markup).not.toContain(">Revoke<")
  })

  /*
   * No chip and no control — and the em dash this tab marks everything it
   * could not read with, rather than a blank where an address belongs.
   */
  it("claims no state for a school that has invited nobody", () => {
    adminAnswer = admin({ primaryAdmin: null, accountStatus: null })

    const markup = card()

    expect(markup).toContain("—")
    expect(markup).not.toContain(">Resend<")
    expect(markup).not.toContain(">Revoke<")
    expect(markup).not.toContain(">Invite again<")
  })
})

describe("working the primary-admin invitation", () => {
  it("resends against the route the API registered, once", async () => {
    await mounted().mutationFn(RESEND)

    expect(apiClient.post).toHaveBeenCalledTimes(1)
    expect(apiClient.post).toHaveBeenCalledWith(
      "/platform/tenants/7/primary-admin/invitation/resend",
      undefined,
      { access_token: true }
    )
    expect(apiClient.delete).not.toHaveBeenCalled()
  })

  it("revokes against the route the API registered, once", async () => {
    await mounted().mutationFn(REVOKE)

    expect(apiClient.delete).toHaveBeenCalledTimes(1)
    expect(apiClient.delete).toHaveBeenCalledWith(
      "/platform/tenants/7/primary-admin/invitation",
      { access_token: true }
    )
    expect(apiClient.post).not.toHaveBeenCalled()
  })

  /*
   * "Invite again" is a resend: it re-invites while the revoked link stays
   * dead (InvitationService::resend). Only a SECOND revoke is refused.
   */
  it("invites again through the resend route", async () => {
    await mounted().mutationFn(INVITE_AGAIN)

    expect(apiClient.post).toHaveBeenCalledWith(
      "/platform/tenants/7/primary-admin/invitation/resend",
      undefined,
      { access_token: true }
    )
  })

  /*
   * The chip is RE-READ, never patched from the answer. Both writes return the
   * fresh state, but a chip patched locally is one that can disagree with the
   * school — and after a refusal the row on screen is stale in some way the
   * console cannot guess.
   */
  it("re-reads the state after every press, refusals included", () => {
    const write = mounted()

    write.onSettled()
    expect(invalidated).toEqual([primaryAdminKey(TENANT)])

    write.onError(notPending)
    write.onSettled()
    expect(invalidated).toEqual([
      primaryAdminKey(TENANT),
      primaryAdminKey(TENANT),
    ])
  })
})

describe("a press that was refused", () => {
  /*
   * ONE CODE, ONE SENTENCE, HOWEVER IT WAS REACHED — the rule the route
   * itself states, because its own messages are developer-facing. Both arms
   * of the guard therefore land on the same shipped sentence, and neither
   * developer message reaches the operator.
   */
  it("answers the one code with one sentence, however it was reached", () => {
    expect(primaryAdminRowFailure(notPending)).toBe(NO_PENDING_INVITATION)
    expect(primaryAdminRowFailure(notProvisioned)).toBe(NO_PENDING_INVITATION)
  })

  /*
   * The slug in brackets and the raw status enum are the two things the
   * controller's docblock promises are never shown; pinned by value so a
   * future fall-through to `errorMessage` cannot quietly put them back.
   */
  it("never shows the wire message the route sent", () => {
    expect(primaryAdminRowFailure(notProvisioned)).not.toContain("[unilag]")
    expect(primaryAdminRowFailure(notProvisioned)).not.toContain("PROVISIONING")
    expect(NO_PENDING_INVITATION).toBe(
      "There is no pending invitation on this account."
    )
  })

  /*
   * The throttle is the other refusal these two controls can draw, and its
   * words were written to be read — so it is passed through rather than
   * mapped, exactly as the shipped rows pass it through.
   */
  it("keeps the API's own sentence where the API wrote one for the operator", () => {
    expect(primaryAdminRowFailure(tooMany)).toBe(
      "Too many tries — wait 10 minutes. Your account is not locked."
    )
  })

  it("shows that sentence under the row, in the negative", () => {
    adminAnswer = admin()

    const markup = card({ initialFailed: NO_PENDING_INVITATION })

    expect(markup).toContain("There is no pending invitation on this account.")
    expect(markup).toContain("color:var(--neg)")
  })

  /*
   * A missing permission is not a fault and is not correctable at the
   * keyboard: the answer is a box ticked on a role, which is what the drawer's
   * own banner names. It therefore leaves nothing on the row.
   */
  it("leaves a missing permission to the drawer's banner", () => {
    expect(primaryAdminRowFailure(refusedWrite)).toBeNull()
  })

  it("names the permission the refusal named", () => {
    const markup = card({ initialRefused: "institutions.update" })

    expect(markup).toContain("Missing permission:")
    expect(markup).toContain("institutions.update")
  })

  /*
   * A read that was REFUSED is a refusal, not an answer. Drawing it as the em
   * dash would tell an operator this school has no primary admin recorded.
   */
  it("reaches the same banner when the read itself was refused", () => {
    readError = refusedRead

    expect(card()).toContain("institutions.read")
  })

  it("says nothing about a permission when the read simply failed", () => {
    readError = { status: 500, data: { message: "Server error (500)" } }

    expect(card()).not.toContain("Missing permission:")
  })
})

/**
 * The LMS-bridge row was retired from the Integrations card: it named a
 * third-party product on a console surface, and the check behind it no longer
 * exists (API TenantMetricsCollector). Pinned on the source, the way MediaTab's
 * wiring is pinned, because `Integrations` is internal to the module.
 *
 * Asserted as an absence as well as a list: the Open-issues card above it draws
 * `issue.summary` and `issue.key` straight off the API, so a row that came back
 * would render the name here with no label map to intercept it — the only
 * defence is that nothing emits it and nothing on this tab names it.
 */
describe("the Integrations card's rows", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/institutions/drawer/OverviewTab.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("reads the three checks the collector still writes", () => {
    expect(code).toContain('{ label: "Payment gateway", key: "payments" }')
    expect(code).toContain('{ label: "Database", key: "database" }')
    expect(code).toContain('{ label: "Migrations", key: "migrations" }')
  })

  it("names no LMS vendor anywhere the tab draws", () => {
    expect(code).not.toMatch(/moodle/i)
  })

  /**
   * B144 §B6's four words, and the one word that is NOT one of them.
   *
   * This card used to hold a fourth copy of the health vocabulary, and the
   * worst of the four: it mapped WARN to "Degraded" — the word §B6 withdraws
   * — while the Operations page mapped FAIL to "DEGRADED". One word for two
   * different statuses on two surfaces of one console.
   *
   * "Not measured" SURVIVES THE UNIFICATION and is asserted here, because
   * nothing else would notice its loss: a version that sent a null status
   * through `healthLabel` too would render "Unknown" and pass every other
   * test in this file. It is drawn for a check that has never run
   * (README:1538-1539, and the portal's Settings card cites it), and it is
   * more precise than "Unknown" for a row whose value is absent rather than
   * unrecognised.
   */
  it("takes §B6's words from the composer and keeps the drawn no-verdict one", () => {
    expect(code).toContain(
      'value={status === null ? "Not measured" : healthLabel(status)}'
    )

    for (const word of ["Degraded", "DEGRADED", "Healthy", "Failing"]) {
      expect(code).not.toContain(`"${word}"`)
    }
  })
})

/* ───────────────────────── Open issues' drawn healthy row ──────────────── */

/**
 * The card used to filter every passing check out and print an authored
 * sentence into the gap. `dIssues` (canvas:9016) is never empty: the healthy
 * case is a ROW, through the same loop as a failing one.
 */
describe("Open issues", () => {
  const SOURCE = readFileSync(
    path.join(process.cwd(), "src/modules/institutions/drawer/OverviewTab.tsx"),
    "utf8"
  )

  it("no longer carries the authored empty-state sentence", () => {
    /*
     * Read off the source rather than a render, because the sentence's
     * absence is the finding — and it was only ever reachable on a school
     * with every check passing, which is the state a render would have to
     * construct to prove it gone.
     */
    expect(SOURCE).not.toContain("Every check passing as of the last capture.")
  })

  it("draws the canvas's NONE chip and headline instead", () => {
    expect(SOURCE).toContain("NO_ISSUES_SEVERITY")
    expect(SOURCE).toContain("NO_OPEN_INCIDENTS")
    // The drawn chip's tone pair for the healthy row, canvas:9017.
    expect(SOURCE).toContain('background: "var(--good-bg)"')
  })

  it("takes the resolved stamp from the API, not from the checks", () => {
    // The health checks say nothing about history, which is why the meta
    // clause needed a field of its own.
    expect(SOURCE).toContain(
      "lastIncidentResolvedAt={detail?.lastIncidentResolvedAt"
    )
  })
})

/* ───────────────────────── the stat tile's drawn face ──────────────────── */

describe("the stat tile's typography", () => {
  const SOURCE = readFileSync(
    path.join(process.cwd(), "src/modules/institutions/drawer/OverviewTab.tsx"),
    "utf8"
  )

  it("does not put the tile value in a face the canvas did not ask for", () => {
    /*
     * canvas:2580 sets font-size, weight, letter-spacing and colour on the
     * tile value and nothing else. The canvas IS explicit about where it
     * wants mono — inline on the issue severity chip (:2648) and the
     * change-history stamp (:2509) — so a face it names elsewhere and not
     * here is one it did not ask for. `.qhub-mono` also brings
     * `font-variant-numeric: tabular-nums`, which changes the figure's width.
     *
     * Asserted on the tile's own declaration rather than on the file, because
     * the file legitimately uses `.qhub-mono` four other times.
     */
    /*
     * COMMENTS STRIPPED FIRST. The declaration this guards is preceded by a
     * comment explaining why `.qhub-mono` is absent — so prose about the
     * face reads as the face, and the guard failed against correct code.
     * `focus-ring.test.ts` and `verbatim-diff.mjs` both strip for the same
     * reason and both say so.
     */
    const bare = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(
      /(^|[^:"'`])\/\/.*$/gm,
      "$1"
    )
    const tile = bare.slice(bare.indexOf("function Stat("))
    const value = tile.slice(0, tile.indexOf("{tile.value}"))

    expect(value.length).toBeGreaterThan(0)
    expect(value).not.toContain("qhub-mono")
  })

  it("still uses mono where the canvas writes it inline", () => {
    // The guard above must not become "no mono anywhere in this file".
    expect(SOURCE).toContain("qhub-mono")
  })
})
