// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SESSION_POLICIES } from "@/lib/session/policy"
import {
  clearSessionEnd,
  clearSessionLiveDrafts,
  clearSessionStart,
  parseSessionEnd,
  parseSessionLiveDrafts,
  readSessionEnd,
  readSessionLiveDrafts,
  readSessionStart,
  REFRESH_TOKEN_INVALID_CODE,
  sameSessionAccount,
  SERVER_SESSION_REASONS,
  SESSION_CAP_CODE,
  sessionDrafts,
  sessionDraftsAreMine,
  sessionEndReasonFromCode,
  sessionEndReasonFromRefusal,
  SESSION_EXPIRED_CODE,
  sessionLiveDraftsKey,
  sessionStartKey,
  takeSessionEnd,
  writeSessionEnd,
  writeSessionLiveDrafts,
  writeSessionStart,
} from "@/lib/session/store"

/**
 * What a session writes on the device: what an ended one leaves, how the
 * server's refusal is named, and where the absolute cap is measured from.
 *
 * The record is the whole safety net behind "Anything you'd saved stays saved"
 * and "with any open draft restored", so it is tested for what it keeps, what
 * it drops, and what it does when storage is not there to read.
 */

const record = (over: Record<string, unknown> = {}) => ({
  view: "students",
  drafts: { msgDraft: "Dear parents," },
  at: 1_760_000_000_000,
  reason: "idle" as const,
  where: "Students",
  ...over,
})

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("sessionDrafts", () => {
  it("keeps non-empty strings and nothing else", () => {
    expect(
      sessionDrafts({
        msgDraft: "half a sentence",
        empty: "",
        count: 3,
        nothing: null,
        nested: { a: 1 },
      })
    ).toEqual({ msgDraft: "half a sentence" })
  })

  it("has nothing to keep when the shell enumerated nothing", () => {
    expect(sessionDrafts(undefined)).toEqual({})
    expect(sessionDrafts(null)).toEqual({})
  })
})

describe("parseSessionEnd", () => {
  it("reads a record it wrote", () => {
    expect(parseSessionEnd(JSON.stringify(record()))).toEqual(record())
  })

  it("reads anything unrecognisable as absent", () => {
    expect(parseSessionEnd(null)).toBeNull()
    expect(parseSessionEnd("")).toBeNull()
    expect(parseSessionEnd("not json")).toBeNull()
    expect(parseSessionEnd("[1,2]")?.view).toBeNull()
    expect(parseSessionEnd("null")).toBeNull()
  })

  it("drops a reason it does not recognise", () => {
    expect(
      parseSessionEnd(JSON.stringify(record({ reason: "hijack" })))?.reason
    ).toBeNull()
  })

  it("survives a record from an older shape", () => {
    // The canvas writes only { view, drafts, at }.
    const parsed = parseSessionEnd(
      JSON.stringify({ view: "students", drafts: {}, at: 1 })
    )

    expect(parsed).toEqual({
      view: "students",
      drafts: {},
      at: 1,
      reason: null,
      where: null,
    })
  })
})

describe("whose session it was", () => {
  it("reads an account back, when one was written down", () => {
    expect(
      parseSessionEnd(JSON.stringify(record({ account: "8812" })))
    ).toEqual(record({ account: "8812" }))
  })

  it("leaves the field ABSENT rather than null when nobody wrote one", () => {
    // Not a cosmetic difference: a reader restoring somebody's unsaved words
    // matches this against the account that just signed in, and an unknown
    // account has to fail that match. "account" in record is the question.
    const parsed = parseSessionEnd(JSON.stringify(record()))!

    expect("account" in parsed).toBe(false)
    expect(parsed.account).toBeUndefined()
  })

  it("reads an unusable account as none at all", () => {
    for (const account of ["", 8812, null, {}]) {
      expect(parseSessionEnd(JSON.stringify(record({ account })))).toEqual(
        record()
      )
    }
  })
})

describe("sameSessionAccount", () => {
  it("is one person when both name the same account", () => {
    expect(sameSessionAccount("8812", "8812")).toBe(true)
  })

  it("is two people when both are named and they differ", () => {
    // The registrar's tab and the bursar's tab on one registry PC: neither
    // one's half-typed words join a record kept under the other's name.
    expect(sameSessionAccount("8812", "9017")).toBe(false)
  })

  it("defers to a record nobody signed, rather than discarding it", () => {
    // The canvas's own three-key shape, and every record the refused-refresh
    // path writes, carry no account. Refusing to merge with those would drop
    // the drafts of the very tab that then ends — a wifi blip writing a
    // reason-only record, and the idle ticker arriving a minute later.
    expect(sameSessionAccount(undefined, "8812")).toBe(true)
    expect(sameSessionAccount("8812", undefined)).toBe(true)
    expect(sameSessionAccount(null, null)).toBe(true)
    expect(sameSessionAccount(undefined, undefined)).toBe(true)
  })
})

describe("the per-app key", () => {
  it("writes under the ruled name", () => {
    writeSessionEnd("portal", record())

    expect(localStorage.getItem("qv-sx-portal")).toBe(JSON.stringify(record()))
    expect(SESSION_POLICIES.portal.key).toBe("qv-sx-portal")
  })

  it("keeps the three apps apart", () => {
    writeSessionEnd("console", record({ view: "institutions" }))

    expect(readSessionEnd("console")?.view).toBe("institutions")
    expect(readSessionEnd("portal")).toBeNull()
    expect(readSessionEnd("student")).toBeNull()
  })

  it("clears on a deliberate sign-out", () => {
    writeSessionEnd("console", record())
    clearSessionEnd("console")

    expect(readSessionEnd("console")).toBeNull()
    expect(localStorage.getItem("qv-sx-console")).toBeNull()
  })

  it("is taken exactly once, on the next sign-in", () => {
    writeSessionEnd("student", record({ view: "learn", reason: "refresh" }))

    expect(takeSessionEnd("student")?.view).toBe("learn")
    expect(takeSessionEnd("student")).toBeNull()
  })
})

/**
 * A store that throws on every access — a private window, or site data blocked.
 *
 * The whole global is stubbed rather than spied on: happy-dom's `localStorage`
 * is a Proxy, and a `vi.spyOn` against it is NOT undone by `restoreAllMocks`,
 * so a spy here leaks into every test that runs after it. `unstubAllGlobals`
 * does undo a stub, which keeps these tests independent of their order.
 */
const withBlockedStorage = (run: () => void) => {
  const blocked = () => {
    throw new Error("The operation is insecure.")
  }

  vi.stubGlobal("localStorage", {
    getItem: blocked,
    setItem: blocked,
    removeItem: blocked,
    clear: blocked,
  })

  try {
    run()
  } finally {
    vi.unstubAllGlobals()
  }
}

describe("when storage is not there to read", () => {
  it("reads as absent rather than throwing", () => {
    withBlockedStorage(() => {
      expect(readSessionEnd("console")).toBeNull()
    })
  })

  it("loses the draft rather than the sign-out", () => {
    withBlockedStorage(() => {
      expect(() => writeSessionEnd("console", record())).not.toThrow()
    })
  })

  it("survives a clear it cannot perform", () => {
    withBlockedStorage(() => {
      expect(() => clearSessionEnd("console")).not.toThrow()
    })
  })
})

describe("sessionEndReasonFromCode", () => {
  it("pins the codes the backend answers with", () => {
    // AuthTokenService::CODE_SESSION_EXPIRED is the one every refused refresh
    // sends since B73; the other two are the grounds it picks the reason from,
    // and the codes an API that has not shipped the reason yet still sends.
    expect(SESSION_EXPIRED_CODE).toBe("SESSION_EXPIRED")
    expect(SESSION_CAP_CODE).toBe("SESSION_CAP_REACHED")
    expect(REFRESH_TOKEN_INVALID_CODE).toBe("REFRESH_TOKEN_INVALID")
  })

  it("names the cap banner for the cap refusal", () => {
    expect(sessionEndReasonFromCode(SESSION_CAP_CODE)).toBe("cap")
  })

  it("names every other refusal an ordinary ending", () => {
    expect(sessionEndReasonFromCode(REFRESH_TOKEN_INVALID_CODE)).toBe("refresh")
    expect(sessionEndReasonFromCode(null)).toBe("refresh")
    expect(sessionEndReasonFromCode("SOMETHING_NEW")).toBe("refresh")
    // The new code carries no cap of its own: the REASON names the cap, and a
    // SESSION_EXPIRED read for its code alone is an ordinary ending.
    expect(sessionEndReasonFromCode(SESSION_EXPIRED_CODE)).toBe("refresh")
  })
})

/**
 * The B73 contract: 401 `SESSION_EXPIRED` with `error.reason` — read off the
 * refusal rather than inferred from its code.
 *
 * The shape is the one `apiClient` throws: the status on `.status` and the
 * response body on `.data`, which is what `errorEnvelope()` reads. A test that
 * passed a bare `{ reason }` would be testing a shape the client never sees.
 */
describe("sessionEndReasonFromRefusal", () => {
  const refusal = (body: unknown) =>
    Object.assign(new Error("Unauthorized"), { status: 401, data: body })

  it("believes only the two reasons a server can observe", () => {
    expect(SERVER_SESSION_REASONS).toEqual(["cap", "refresh"])
    expect(SERVER_SESSION_REASONS).not.toContain("idle")
  })

  it("names the cap from the reason the refusal carried", () => {
    expect(
      sessionEndReasonFromRefusal(
        refusal({
          message: "Session has reached its maximum length.",
          error: { code: SESSION_EXPIRED_CODE, reason: "cap" },
        })
      )
    ).toBe("cap")
  })

  it("names an ordinary ending from the reason the refusal carried", () => {
    expect(
      sessionEndReasonFromRefusal(
        refusal({
          message: "Refresh token is invalid or has been revoked.",
          error: { code: SESSION_EXPIRED_CODE, reason: "refresh" },
        })
      )
    ).toBe("refresh")
  })

  /**
   * The mismatched pair, in the direction that actually happens: the two repos
   * deploy separately, so a portal carrying this can meet an API still on the
   * two-code contract. A capped staff session has to keep reaching its own
   * banner there — otherwise shipping this file first would visibly regress
   * the one ending the ruling writes a separate sentence for.
   */
  it("falls back to the code when the API has not shipped the reason", () => {
    expect(
      sessionEndReasonFromRefusal(
        refusal({ error: { code: SESSION_CAP_CODE } })
      )
    ).toBe("cap")
    expect(
      sessionEndReasonFromRefusal(
        refusal({ error: { code: REFRESH_TOKEN_INVALID_CODE } })
      )
    ).toBe("refresh")
  })

  /**
   * A server cannot observe idleness — it sees a refresh arrive or not arrive,
   * and one that never arrives produces no response to put a reason in. So
   * `idle` off the wire is a claim the sender cannot make, and it is not
   * believed: the code decides instead. Left believed, an API bug could title
   * a revoked token "You were signed out after 30 minutes idle".
   */
  it("does not believe a server that claims the session went idle", () => {
    expect(
      sessionEndReasonFromRefusal(
        refusal({ error: { code: SESSION_EXPIRED_CODE, reason: "idle" } })
      )
    ).toBe("refresh")
    expect(
      sessionEndReasonFromRefusal(
        refusal({ error: { code: SESSION_CAP_CODE, reason: "idle" } })
      )
    ).toBe("cap")
  })

  it("reads an unusable reason as none at all", () => {
    for (const reason of [null, "", "CAP", "Cap", 7, {}, ["cap"]]) {
      expect(
        sessionEndReasonFromRefusal(
          refusal({ error: { code: SESSION_CAP_CODE, reason } })
        )
      ).toBe("cap")
    }
  })

  /**
   * A wifi drop or a laptop waking mid-session never reaches the server, so
   * there is no envelope and no reason. An ordinary ending is the only honest
   * answer — naming the cap here would tell somebody their twelve hours were
   * up because their train went into a tunnel.
   */
  it("names an ordinary ending when the refusal never reached a server", () => {
    expect(sessionEndReasonFromRefusal(new Error("Network Error"))).toBe(
      "refresh"
    )
    expect(sessionEndReasonFromRefusal(refusal(null))).toBe("refresh")
    expect(
      sessionEndReasonFromRefusal(refusal({ message: "Server error" }))
    ).toBe("refresh")
    // A bare string `error` is a shape a few endpoints send; it is not an
    // envelope and carries neither code nor reason.
    expect(
      sessionEndReasonFromRefusal(refusal({ error: "Unauthenticated." }))
    ).toBe("refresh")
    expect(sessionEndReasonFromRefusal(undefined)).toBe("refresh")
    expect(sessionEndReasonFromRefusal(null)).toBe("refresh")
  })
})

describe("the session start's clock", () => {
  const T0 = 1_760_000_000_000

  it("is kept beside the end record, under the drawn sibling key", () => {
    // The ruled name is `{KEY}-at`: bundle 47 README §"Bundle 73", and `const
    // AT = KEY + "-at"` in all three canvases (MI:4990 · IP:2023 · SA:1349).
    // It shipped briefly as `-sat`, after the server's claim rather than after
    // the drawing.
    expect(sessionStartKey("console")).toBe("qv-sx-console-at")
    expect(sessionStartKey("portal")).toBe("qv-sx-portal-at")
    expect(sessionStartKey("student")).toBe("qv-sx-student-at")

    writeSessionStart("console", T0)

    expect(readSessionStart("console")).toBe(T0)
    // And it is NOT the end record, which the next sign-in takes and clears.
    expect(readSessionEnd("console")).toBeNull()
  })

  it("keeps the three apps apart", () => {
    writeSessionStart("console", T0)

    expect(readSessionStart("portal")).toBeNull()
    expect(readSessionStart("student")).toBeNull()
  })

  it("survives the end record being taken — that is the whole point", () => {
    writeSessionStart("portal", T0)
    writeSessionEnd("portal", record())
    takeSessionEnd("portal")

    expect(readSessionStart("portal")).toBe(T0)
  })

  it("forgets it on a deliberate sign-out, so the next session gets its own", () => {
    writeSessionStart("console", T0)
    clearSessionStart("console")

    expect(readSessionStart("console")).toBeNull()
  })

  it("reads anything unusable as absent", () => {
    for (const raw of ["", "not a number", "0", "-1", "NaN", "Infinity"]) {
      localStorage.setItem("qv-sx-console-at", raw)
      expect(readSessionStart("console")).toBeNull()
    }
  })

  it("degrades to this mount's own clock when storage is not there", () => {
    withBlockedStorage(() => {
      // No stored start reads as "this mount is the sign-in", which is exactly
      // where the cap started before it was written down at all.
      expect(readSessionStart("console")).toBeNull()
      expect(() => writeSessionStart("console", T0)).not.toThrow()
      expect(() => clearSessionStart("console")).not.toThrow()
    })
  })
})

describe("the live draft autosave", () => {
  const MINE = "usr-7"

  it("is kept under the drawn sibling key, beside the other two", () => {
    // `const DR = KEY + "-drafts"` — MI:4990 · IP:2023 · SA:1349, and §73's
    // "written to `{KEY}-drafts`".
    expect(sessionLiveDraftsKey("console")).toBe("qv-sx-console-drafts")
    expect(sessionLiveDraftsKey("portal")).toBe("qv-sx-portal-drafts")
    expect(sessionLiveDraftsKey("student")).toBe("qv-sx-student-drafts")
  })

  it("writes whose words they are, and reads them back", () => {
    writeSessionLiveDrafts("portal", {
      account: MINE,
      drafts: { "msgDraft:t-4": "The mark was released on" },
    })

    // The shape is the ruled one: { account, drafts }, and nothing else.
    expect(
      JSON.parse(localStorage.getItem("qv-sx-portal-drafts") ?? "")
    ).toEqual({
      account: MINE,
      drafts: { "msgDraft:t-4": "The mark was released on" },
    })
    expect(readSessionLiveDrafts("portal")).toEqual({
      account: MINE,
      drafts: { "msgDraft:t-4": "The mark was released on" },
    })
  })

  it("is not the end record and not the start stamp", () => {
    writeSessionLiveDrafts("portal", { account: MINE, drafts: { a: "b" } })

    expect(readSessionEnd("portal")).toBeNull()
    expect(readSessionStart("portal")).toBeNull()
  })

  it("keeps the three apps apart", () => {
    writeSessionLiveDrafts("portal", { account: MINE, drafts: { a: "b" } })

    expect(readSessionLiveDrafts("console")).toBeNull()
    expect(readSessionLiveDrafts("student")).toBeNull()
  })

  it("survives the end record being taken — the expiry snapshot is not it", () => {
    writeSessionLiveDrafts("portal", { account: MINE, drafts: { a: "b" } })
    writeSessionEnd("portal", record())
    takeSessionEnd("portal")

    expect(readSessionLiveDrafts("portal")?.drafts).toEqual({ a: "b" })
  })

  it("is REMOVED when the composers are empty, never left holding the last word", () => {
    writeSessionLiveDrafts("portal", { account: MINE, drafts: { a: "b" } })
    writeSessionLiveDrafts("portal", { account: MINE, drafts: { a: "" } })

    // §73: "removed when empty". A key left holding "b" would restore text the
    // person had deleted on purpose.
    expect(localStorage.getItem("qv-sx-portal-drafts")).toBeNull()
    expect(readSessionLiveDrafts("portal")).toBeNull()
  })

  it("keeps non-empty strings and nothing else, through the one filter", () => {
    writeSessionLiveDrafts("portal", {
      account: MINE,
      drafts: { a: "b", empty: "", n: 3, nul: null } as never,
    })

    expect(readSessionLiveDrafts("portal")?.drafts).toEqual({ a: "b" })
  })

  it("reads anything unrecognisable as absent", () => {
    expect(parseSessionLiveDrafts(null)).toBeNull()
    expect(parseSessionLiveDrafts("")).toBeNull()
    expect(parseSessionLiveDrafts("not json")).toBeNull()
    expect(parseSessionLiveDrafts("null")).toBeNull()
    expect(parseSessionLiveDrafts("[1,2]")).toBeNull()
    // A record with nothing left in it after the filter reads as absent, since
    // "removed when empty" means an empty one is not a state this writes.
    expect(parseSessionLiveDrafts(JSON.stringify({ account: MINE }))).toBeNull()
    expect(
      parseSessionLiveDrafts(JSON.stringify({ account: MINE, drafts: {} }))
    ).toBeNull()
  })

  it("reads an unsigned record as unsigned rather than refusing it", () => {
    expect(
      parseSessionLiveDrafts(JSON.stringify({ drafts: { a: "b" } }))?.account
    ).toBeNull()
    expect(
      parseSessionLiveDrafts(
        JSON.stringify({ account: "", drafts: { a: "b" } })
      )?.account
    ).toBeNull()
  })

  it("is what a deliberate sign-out removes, beside the other two", () => {
    writeSessionLiveDrafts("portal", { account: MINE, drafts: { a: "b" } })
    clearSessionLiveDrafts("portal")

    expect(readSessionLiveDrafts("portal")).toBeNull()
  })

  it("loses the draft rather than the session when storage is not there", () => {
    withBlockedStorage(() => {
      expect(readSessionLiveDrafts("portal")).toBeNull()
      expect(() =>
        writeSessionLiveDrafts("portal", { account: MINE, drafts: { a: "b" } })
      ).not.toThrow()
      // The empty case takes the removeItem branch, which throws too.
      expect(() =>
        writeSessionLiveDrafts("portal", { account: MINE, drafts: {} })
      ).not.toThrow()
      expect(() => clearSessionLiveDrafts("portal")).not.toThrow()
    })
  })
})

describe("sessionDraftsAreMine", () => {
  it("matches one account against itself", () => {
    expect(sessionDraftsAreMine("usr-7", "usr-7")).toBe(true)
  })

  it("refuses somebody else's words", () => {
    expect(sessionDraftsAreMine("usr-7", "usr-8")).toBe(false)
  })

  it("fails closed on either side being unknown", () => {
    // The strict counterpart of `sameSessionAccount`, which is lenient because
    // it answers the WRITE question. Here unknown has to mean no: a record
    // nobody signed cannot be shown to be this person's, and the machine is one
    // other people sign in on.
    expect(sessionDraftsAreMine(null, null)).toBe(false)
    expect(sessionDraftsAreMine(undefined, undefined)).toBe(false)
    expect(sessionDraftsAreMine("usr-7", null)).toBe(false)
    expect(sessionDraftsAreMine(null, "usr-7")).toBe(false)
    expect(sessionDraftsAreMine("", "")).toBe(false)
    // And it is NOT the lenient one, which answers the same three yes.
    expect(sameSessionAccount(null, null)).toBe(true)
    expect(sameSessionAccount("usr-7", null)).toBe(true)
  })
})
