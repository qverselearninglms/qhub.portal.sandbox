// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The one way a student's session ends: the server refusing to rotate the
 * refresh token (bundle 46 README §"Bundle 71" — this app has NO idle timeout
 * and NO absolute cap, so nothing on this side ever ends it).
 *
 * Which makes this path the whole of the student's expiry story. The record
 * `refreshWithBackend` leaves is the only artefact behind the banner, the
 * return-to-screen and the restored drafts, and the page's `onUnauthorized` is
 * what fills it in and tears the session down. If the teardown deletes it, all
 * three promises silently become nothing — and every source-text test in this
 * suite still passes, because the wiring is all there and merely wrong.
 *
 * So this mounts the real page, signs a student in through the same rehydrate
 * the app uses, fires the hook the page registered, and reads the record back.
 */

const ME = {
  id: 7,
  email: "ada@unilag.edu.ng",
  username: "ada",
  firstName: "Ada",
  lastName: "Nwosu",
  isActive: true,
  roles: [{ id: 3, name: "student" }],
  student: { id: 7, matricNumber: "UNILAG/2023/41207" },
}

const { logoutFromBackend } = vi.hoisted(() => ({
  logoutFromBackend: vi.fn(async () => {}),
}))

/*
 * The app router, which the page started using at S10.9 to hand one lecture
 * off to its own address (`/learn/live/[sessionId]`, B125 §1). `useRouter`
 * throws "invariant expected app router to be mounted" outside a Next app
 * tree, so a mount test has to supply one — the same shape the two console
 * page tests use.
 *
 * Nothing here asserts on it: this file is about what a refused rotation
 * leaves behind, and the router is scaffolding for that.
 */
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}))

// Only the three functions that would reach the network. Everything else is
// the real module — `setTabSessionApp` in particular, which is what decides
// the key a refusal is written under.
vi.mock("@/lib/auth/backendAuth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/backendAuth")>()

  return {
    ...actual,
    hasStoredAccessToken: () => true,
    fetchCurrentUser: async () => ME,
    logoutFromBackend,
  }
})

import apiClient, {
  ApiClientError,
  type ApiClientHooks,
} from "@/lib/clients/apiClient"
import { setSessionDraft } from "@/lib/session/drafts"
import { sessionPolicy } from "@/lib/session/policy"
import {
  readSessionEnd,
  sessionLiveDraftsKey,
  writeSessionEnd,
  writeSessionLiveDrafts,
} from "@/lib/session/store"
import LearnPage from "@/app/(learn)/learn/page"

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

let host: HTMLElement
let root: ReturnType<typeof createRoot>
let hooks: Partial<ApiClientHooks>

/** Signed in, with every shelf's request failing — none of them is the point. */
const signIn = async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <LearnPage />
      </QueryClientProvider>
    )
  })
  // The rehydrate is a request: one more flush for the session to settle out
  // of "checking" and for the effects it enables to register.
  await act(async () => {})
}

/**
 * The 401 the interceptor hands the hook, in the shape it really has
 * (apiClient.ts:463 passes an `ApiClientError`). The page's handler ignores it
 * — what it acts on is the record the refusal left — but the signature is the
 * contract, and a test that could call it with nothing is testing a function
 * the client would never call this way.
 */
const unauthorized = () =>
  new ApiClientError("Unauthorized", undefined, 401, null)

/**
 * What `refreshWithBackend` writes when the server says no
 * (backendAuth's `noteRefusedRefresh`): the reason, and nothing else. It has
 * no view — a request failing in the background is on no screen — and cannot
 * see this tab's drafts. Filling those in is what the page is for.
 */
const refusalArrives = () => {
  writeSessionEnd("student", {
    view: null,
    drafts: {},
    at: Date.now(),
    reason: "refresh",
    where: null,
  })
}

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  localStorage.clear()
  hooks = {}

  // Captured rather than swallowed: `onUnauthorized` is the hook under test,
  // and the page's cleanup passes `undefined` to let go of it.
  vi.spyOn(apiClient, "setHooks").mockImplementation((next) => {
    hooks = { ...hooks, ...next }
  })

  const offline = async () => {
    throw new Error("no network in this test")
  }

  vi.spyOn(apiClient, "get").mockImplementation(offline)
  vi.spyOn(apiClient, "post").mockImplementation(offline)
  vi.spyOn(apiClient, "put").mockImplementation(offline)
  vi.spyOn(apiClient, "patch").mockImplementation(offline)
  vi.spyOn(apiClient, "delete").mockImplementation(offline)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  localStorage.clear()
  vi.restoreAllMocks()
  logoutFromBackend.mockClear()
})

describe("the student page when the server refuses to rotate", () => {
  it("registers the hook that hears the refusal", async () => {
    await signIn()

    expect(hooks.onUnauthorized).toBeTypeOf("function")
  })

  it("keeps the record the refusal wrote, filled in", async () => {
    await signIn()
    // Open words, in the key the composer scopes them under.
    setSessionDraft("student", "msgDraft:th1", "Good afternoon sir, about the")
    refusalArrives()

    await act(async () => {
      hooks.onUnauthorized?.(unauthorized())
    })

    const kept = readSessionEnd("student")

    // The record survives its own teardown. Null here is the whole failure:
    // no banner, no screen, no drafts, and a sibling tab that reads nothing.
    expect(kept).not.toBeNull()
    expect(kept?.reason).toBe("refresh")
    // The screen this tab was on, and the rail's own word for it — the two
    // halves the refusal could not know.
    expect(kept?.view).toBe("home")
    expect(kept?.where).toBe("Home")
    expect(kept?.drafts).toEqual({
      "msgDraft:th1": "Good afternoon sir, about the",
    })
    // Whose session ended, so the words are handed back to nobody else.
    expect(kept?.account).toBe("7")
  })

  it("still has it once the logout request has settled", async () => {
    // The teardown's own `.finally` is where the record was being deleted, so
    // the assertion has to run AFTER the logout promise resolves rather than
    // in the same tick — a pass before it settles proves nothing.
    await signIn()
    refusalArrives()

    await act(async () => {
      hooks.onUnauthorized?.(unauthorized())
    })
    await act(async () => {
      await logoutFromBackend.mock.results[0]?.value
    })

    expect(logoutFromBackend).toHaveBeenCalled()
    expect(localStorage.getItem(sessionPolicy("student").key)).not.toBeNull()
    expect(readSessionEnd("student")?.view).toBe("home")
  })

  it("lands on the sign-in card with the banner it wrote", async () => {
    await signIn()
    refusalArrives()

    await act(async () => {
      hooks.onUnauthorized?.(unauthorized())
    })
    await act(async () => {
      await logoutFromBackend.mock.results[0]?.value
    })

    // SA:1503 and SA:1390 — the student's own wording, over the screen kept
    // above. This is the sentence the deleted record made unreachable.
    expect(host.textContent).toContain(
      "Your session ended — please sign in again"
    )
    expect(host.textContent).toContain(
      "Sign in and you'll land back on Home — with any open draft restored."
    )
  })

  /**
   * §73's third key on the student app's ONLY expiry path.
   *
   * The engine's own `expire` removes `{KEY}-drafts` the moment it writes the
   * words into `{KEY}`, which is what makes the merge on the way back in
   * unambiguous: a session that ENDED leaves one key or the other, never both.
   * This app never reaches `expire` — it has no idle timeout and no cap — so the
   * refusal handler is where that has to happen, and nothing else will do it.
   *
   * Asserted as an effect rather than as a line of source: the shape is pinned in
   * ../../../modules/learn/components/LearnSession.test.ts, and a shape test
   * passes just as well when the call is in a branch that never runs.
   */
  it("stops holding the words once they have moved into the record", async () => {
    await signIn()
    writeSessionLiveDrafts("student", {
      account: "7",
      drafts: { "msgDraft:th1": "Good afternoon sir, about the" },
    })
    setSessionDraft("student", "msgDraft:th1", "Good afternoon sir, about the")
    refusalArrives()

    await act(async () => {
      hooks.onUnauthorized?.(unauthorized())
    })
    await act(async () => {
      await logoutFromBackend.mock.results[0]?.value
    })

    // In the record, which is the one the banner and the next sign-in read.
    expect(readSessionEnd("student")?.drafts).toEqual({
      "msgDraft:th1": "Good afternoon sir, about the",
    })
    // And no longer in the key that was holding them a second at a time.
    expect(localStorage.getItem(sessionLiveDraftsKey("student"))).toBeNull()
  })

  it("does not sign anybody out on a 401 that no refusal preceded", async () => {
    // A 401 from a request that never tried to refresh — a wrong password at
    // sign-in, most often — leaves no record, and must not end the session.
    await signIn()

    await act(async () => {
      hooks.onUnauthorized?.(unauthorized())
    })

    expect(logoutFromBackend).not.toHaveBeenCalled()
    expect(readSessionEnd("student")).toBeNull()
    expect(host.textContent).not.toContain("Your session ended")
  })

  it("lets go of the hook when the page unmounts", async () => {
    await signIn()

    await act(async () => root.unmount())

    expect(hooks.onUnauthorized).toBeUndefined()

    // The shared afterEach unmounts too; re-rooting keeps it a no-op.
    root = createRoot(host)
  })
})
