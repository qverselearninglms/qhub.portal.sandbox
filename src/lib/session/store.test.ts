// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SESSION_POLICIES } from "@/lib/session/policy"
import {
  clearSessionEnd,
  clearSessionStart,
  parseSessionEnd,
  readSessionEnd,
  readSessionStart,
  REFRESH_TOKEN_INVALID_CODE,
  sameSessionAccount,
  SESSION_CAP_CODE,
  sessionDrafts,
  sessionEndReasonFromCode,
  sessionStartKey,
  takeSessionEnd,
  writeSessionEnd,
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
  it("pins the codes the backend actually answers with", () => {
    // AuthTokenService::CODE_SESSION_CAP_REACHED and
    // ::CODE_REFRESH_TOKEN_INVALID — the platform refresh route reuses both
    // rather than inventing its own.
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
  })
})

describe("the absolute cap's start", () => {
  const T0 = 1_760_000_000_000

  it("is kept beside the end record, under a sibling key", () => {
    expect(sessionStartKey("console")).toBe("qv-sx-console-sat")
    expect(sessionStartKey("portal")).toBe("qv-sx-portal-sat")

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
      localStorage.setItem("qv-sx-console-sat", raw)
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
