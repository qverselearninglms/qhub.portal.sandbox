import { readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

import { RECOVERY_LINES } from "@/lib/auth/recovery"

/**
 * The console People row while an account is still an invitation (MI:1316-1325,
 * MI:6687-6717; README:1027-1029, 1262-1263, 1297-1299).
 *
 * Every row on this table said "Last sign-in" — including the rows of people
 * who had never signed in because nobody had opened their link yet, which read
 * as a colleague who never comes in rather than as an invitation nobody has
 * answered. INVITED and EXPIRED take that cell instead, with the only two
 * things that can be done about an outstanding invitation beside the state.
 *
 * The suite is node-only (vitest.config.ts): what is pinned here is the branch
 * table, the two drawn labels and the two endpoints the controls call, the
 * sentence each refusal leaves on the row, plus — by reading the source — that
 * the answers stay on the row (D-28) instead of going to a toast.
 */

const { get, post, del } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  del: vi.fn(),
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post, delete: del },
}))

import {
  invitationControlLabel,
  invitationRowFailure,
  invitationRowNote,
  invitationTone,
  lastActiveCell,
} from "@/modules/platform-team/components/RolesView"
import { platformTeamService } from "@/modules/platform-team/services/platform-team.service"

const VIEW = path.resolve(
  process.cwd(),
  "src/modules/platform-team/components/RolesView.tsx"
)

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  del.mockReset()
})

describe("the LAST ACTIVE cell", () => {
  it("shows the invitation instead of a last-seen line, not beside it", () => {
    const cell = lastActiveCell({ invitation: "INVITED", lastLoginAt: null })

    expect(cell).toEqual({ kind: "invitation", state: "INVITED" })
    // The bug this replaces: an invited account has never signed in, so the
    // old cell showed "—" and the row read as a dormant colleague.
    expect(cell).not.toHaveProperty("text")
  })

  it("shows an expired invitation the same way", () => {
    expect(
      lastActiveCell({ invitation: "EXPIRED", lastLoginAt: null })
    ).toEqual({ kind: "invitation", state: "EXPIRED" })
  })

  it("keeps the last-seen line for an account that has been set up", () => {
    const cell = lastActiveCell(
      { invitation: null, lastLoginAt: "2026-09-18T09:14:02+01:00" },
      new Date("2026-09-19T10:00:00+01:00")
    )

    expect(cell.kind).toBe("lastSeen")
    expect(cell).not.toHaveProperty("state")
  })

  it("keeps the dash for one that never signed in and holds no invitation", () => {
    // A revoked account is exactly this row: no invitation state left, and no
    // sign-in to report.
    expect(lastActiveCell({ invitation: null, lastLoginAt: null })).toEqual({
      kind: "lastSeen",
      text: "—",
    })
  })
})

describe("the invitation pill's tone", () => {
  it("wears the warn tone while the link is still good (MI:6714)", () => {
    expect(invitationTone("INVITED")).toEqual({
      c: "var(--warn)",
      bg: "var(--warn-bg)",
    })
  })

  it("wears the neg tone once it is not", () => {
    expect(invitationTone("EXPIRED")).toEqual({
      c: "var(--neg)",
      bg: "var(--neg-bg)",
    })
  })
})

describe("a control with its own request out (D-28)", () => {
  it("reads the drawn label when nothing is in flight", () => {
    expect(invitationControlLabel("Resend", false)).toBe("Resend")
    expect(invitationControlLabel("Revoke", false)).toBe("Revoke")
  })

  it("says what it is doing while the request is out", () => {
    // Ruling 42 (README:1562-1563) corrects D-28's shared "Sending…" to a
    // per-control label swap; pinned in RolesView.people.test.
    expect(invitationControlLabel("Resend", true)).toBe("Resending…")
    expect(invitationControlLabel("Revoke", true)).toBe("Revoking…")
  })

  it("disables every control on the row whose request is out", () => {
    const source = readFileSync(VIEW, "utf8")

    // Both controls, not just the one that was pressed: the other one acts on
    // the same invitation and would race the answer.
    expect(source.match(/disabled=\{pending !== null\}/g)).toHaveLength(2)
  })
})

/*
 * The four refusals these two controls can actually draw, in the shape
 * `ApiClientError` carries them: the body on `.data`, its `message` copied
 * onto `.message`.
 *
 * Every one of them says what happened and what to do next, and for every one
 * of them "Something went wrong on our side — nothing changed. Try again." is
 * both a false claim of fault and the wrong advice.
 */
const refusal = (status: number, message: string, code: string) => ({
  status,
  message,
  data: { message, error: { code } },
})

/** lockPendingInvitee(): the invitee set their password while the list sat open. */
const SET_UP = refusal(
  409,
  "This account has already been set up.",
  "INVITATION_NOT_PENDING"
)

/** lockPendingInvitee(): a second press, or a second operator who revoked first. */
const NOT_PENDING = refusal(
  409,
  "There is no pending invitation on this account.",
  "INVITATION_NOT_PENDING"
)

/*
 * guardLastOwner(), which revokeInvitation() calls: Revoke on an INVITED owner
 * row. `abort_if` renders Laravel's bare `{ message }` — no envelope at all,
 * which is why reading only `error.code` would have thrown this one away too.
 */
const LAST_OWNER = {
  status: 409,
  message:
    "This is the only active owner — promote another account first, or you will lock everyone out.",
  data: {
    message:
      "This is the only active owner — promote another account first, or you will lock everyone out.",
  },
}

/** throttle:staff-invite — 30 presses per 10 minutes is one onboarding sitting. */
const TOO_MANY = {
  status: 429,
  message: RECOVERY_LINES.TOO_MANY,
  data: {
    message: RECOVERY_LINES.TOO_MANY,
    error: { code: "TOO_MANY_ATTEMPTS", retryAfter: 600 },
  },
}

describe("the row's sentence", () => {
  it("is the last-owner note when the last press landed", () => {
    expect(
      invitationRowNote("Last owner — cannot be demoted or deactivated", null)
    ).toEqual({
      text: "Last owner — cannot be demoted or deactivated",
      failed: false,
    })
  })

  it("is the failure's own sentence when it did not, note or no note", () => {
    expect(invitationRowNote("", SET_UP.message)).toEqual({
      text: "This account has already been set up.",
      failed: true,
    })

    expect(
      invitationRowNote(
        "Last owner — cannot be demoted or deactivated",
        SET_UP.message
      )
    ).toEqual({ text: "This account has already been set up.", failed: true })
  })
})

describe("where a press that came back an error is answered", () => {
  it("sends a missing permission to the banner, which names the box to tick", () => {
    expect(
      invitationRowFailure({
        status: 403,
        data: {
          error: { code: "MISSING_PERMISSION", permission: "team.manage" },
        },
      })
    ).toBeNull()
  })

  it("keeps everything else on the row", () => {
    expect(
      invitationRowFailure({ status: 500, message: "Server error (500)" })
    ).toBe(RECOVERY_LINES.FAILED)
  })

  it("says the fault was ours only when the failure carried no words", () => {
    expect(
      invitationRowFailure({ status: 500, message: "Server error (500)" })
    ).toBe("Something went wrong on our side — nothing changed. Try again.")
  })

  it("repeats the API's sentence when the account has already been set up", () => {
    expect(invitationRowFailure(SET_UP)).toBe(
      "This account has already been set up."
    )
  })

  it("… when there is no pending invitation left to act on", () => {
    expect(invitationRowFailure(NOT_PENDING)).toBe(
      "There is no pending invitation on this account."
    )
  })

  it("… when revoking would strand the last owner", () => {
    expect(invitationRowFailure(LAST_OWNER)).toBe(
      "This is the only active owner — promote another account first, or you will lock everyone out."
    )
  })

  it("… and when the throttle answers, which is the shipped TOO_MANY line", () => {
    expect(invitationRowFailure(TOO_MANY)).toBe(RECOVERY_LINES.TOO_MANY)
    expect(invitationRowFailure(TOO_MANY)).toBe(
      "Too many tries — wait 10 minutes. Your account is not locked."
    )
  })

  it("never tells the operator a correct refusal was our fault", () => {
    for (const named of [SET_UP, NOT_PENDING, LAST_OWNER, TOO_MANY]) {
      expect(invitationRowFailure(named)).not.toBe(RECOVERY_LINES.FAILED)
      // And never swallows it into the banner, which has nothing to say about
      // any of these — none of them is a missing permission.
      expect(invitationRowFailure(named)).not.toBeNull()
    }
  })
})

describe("the two things a row can do to an invitation", () => {
  it("resends through the endpoint that kills the old link", async () => {
    post.mockResolvedValue({
      id: 7,
      invitation: "INVITED",
      invitationSent: true,
    })

    const row = await platformTeamService.resendInvitation(7)

    expect(post).toHaveBeenCalledWith(
      "/platform/team/7/invitation/resend",
      undefined,
      { access_token: true }
    )
    expect(row.invitationSent).toBe(true)
  })

  it("revokes through the endpoint that frees the address", async () => {
    del.mockResolvedValue({ id: 7, invitation: null, roles: [] })

    const row = await platformTeamService.revokeInvitation(7)

    expect(del).toHaveBeenCalledWith("/platform/team/7/invitation", {
      access_token: true,
    })
    // What a revoke leaves: no invitation state, and no roles with it.
    expect(row.invitation).toBeNull()
  })

  it("reads the invitation state off the row the list already fetches", async () => {
    get.mockResolvedValue({
      data: [
        { id: 7, invitation: "EXPIRED", lastLoginAt: null, roles: [] },
        { id: 8, invitation: null, lastLoginAt: null, roles: [] },
      ],
    })

    const rows = await platformTeamService.listUsers()

    expect(get).toHaveBeenCalledWith("/platform/team", { access_token: true })
    expect(rows.map((r) => r.invitation)).toEqual(["EXPIRED", null])
  })
})

describe("what the row is actually wired to", () => {
  it("puts the failure's own line on the row, not a boolean", () => {
    const source = readFileSync(VIEW, "utf8")

    // The regression this replaces: the row held `failedRow === u.id` and
    // rendered a fixed sentence, so four named refusals arrived as "our side".
    expect(source).toMatch(/setFailedRow\(\{ id: press\.id, line \}\)/)
    expect(source).toMatch(/const line = invitationRowFailure\(error\)/)
    expect(source).toMatch(
      /failedRow\?\.id === u\.id \? failedRow\.line : null/
    )
  })

  it("claims our own fault in exactly one place — the fallback", () => {
    const code = readFileSync(VIEW, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "")

    // In code, RECOVERY_LINES.FAILED is reachable only as the fallback
    // invitationRowFailure() hands errorMessage(): a failure that carried
    // words of its own cannot reach it.
    expect(code.match(/RECOVERY_LINES\.FAILED/g)).toHaveLength(1)
    expect(code).toMatch(/errorMessage\(error, RECOVERY_LINES\.FAILED\)/)
  })
})

describe("what a resend or a revoke says when it lands", () => {
  it("says nothing on this screen — the bell lines are the API's", () => {
    const source = readFileSync(VIEW, "utf8")

    // MI:6715 and MI:6717 are raised server-side to every team.manage holder
    // (PlatformTeamController::resendInvitation / revokeInvitation). A toast
    // here would be the console saying it a second time, to one person, for
    // four seconds — and D-28 rules these two as row states.
    expect(source).not.toMatch(/from "sonner"/)
    expect(source).not.toMatch(/toast\.(error|success|info|warning|message)\(/)
  })
})
