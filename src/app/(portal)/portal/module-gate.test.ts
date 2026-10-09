import { readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The admin shell against GET /tenant/features (START_HERE §5 step 1).
 *
 * Two halves, the way the rest of this suite tests a page: the transport
 * against a mocked client, and the wiring by scanning the source that calls it
 * — there is no runner that can mount a 3,300-line client page here.
 *
 * THE WIRING HALF IS A SECONDARY CHECK, and only that. A source grep cannot
 * tell a gate that resolves correctly from one read at a moment when its input
 * is always `undefined`, and it fails on a harmless reformat — so what each
 * seam's condition ANSWERS is tested by calling it, in
 * `src/modules/portal/data/moduleGate.test.ts`, which is why those conditions
 * are named functions rather than expressions inlined here. What this half
 * adds is the one thing calling them cannot show: that the page reaches for
 * them at all, at each of the three seams — the rail, the view, and the screen
 * a restored session reopens. A gate missing from any one is a door left open.
 */

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get },
  createApiQueryOptions: (o: unknown) => o,
  createApiMutationOptions: (o: unknown) => o,
}))

import { tenantFeatureApi } from "@/services/tenantFeatureApi"

const PAGE = readFileSync(
  path.join(process.cwd(), "src/app/(portal)/portal/page.tsx"),
  "utf8"
)

beforeEach(() => {
  get.mockReset()
})

describe("the read itself", () => {
  it("parses the envelope rather than casting it", async () => {
    /*
     * `apiClient.get<T>` is an assertion over whatever came back, and what
     * comes back is not always the API. `{"flags": null}` from a proxy or a
     * gateway error page, cast, reaches `flags[key]` as a property read on
     * null inside a render and takes the shell down. Rejected at the seam
     * instead: the query fails, `flags` stays undefined, and the gate already
     * has a state for that.
     */
    for (const body of [
      { flags: null },
      { flags: "down for maintenance" },
      { flags: { payments: 1 } },
      { flags: [{ payments: true }] },
      {},
      null,
    ]) {
      get.mockResolvedValue(body)
      await expect(tenantFeatureApi.get()).rejects.toThrow()
    }
  })

  it("reads PHP's empty-map serialisation as an empty map", async () => {
    // A tenant whose catalogue has no rows answers `{"flags": []}`, because
    // PHP serialises an empty associative array as a list. It is the same
    // empty map as `{}` and has to read the same way — every key absent,
    // which this gate reads as off — not as a malformed body.
    get.mockResolvedValue({ flags: [] })

    await expect(tenantFeatureApi.get()).resolves.toEqual({ flags: {} })
  })

  it("is GET /tenant/features, with the bearer", async () => {
    get.mockResolvedValue({ flags: {} })

    await tenantFeatureApi.get()

    expect(get).toHaveBeenCalledWith("/tenant/features", {
      access_token: true,
    })
  })

  it("names no tenant — the institution comes from the host", async () => {
    get.mockResolvedValue({ flags: {} })

    await tenantFeatureApi.get()

    const [, options] = get.mock.calls[0] as [string, Record<string, unknown>]
    // /portal-settings/features takes an instanceId. This one accepts no
    // argument that could ask for another school's flags.
    expect(options.params).toBeUndefined()
  })

  it("is NOT the administrator's own flags screen, in any shell", () => {
    // /portal-settings/features is gated on features.manage. A gate wired to
    // it would 403 for a lecturer and for a student, `flags` would arrive
    // undefined, and the two shells the drawn modules are mostly for would be
    // the two that are not gated at all. So neither page nor either shell may
    // reach the admin-only read.
    const sources = [
      "src/app/(portal)/portal/page.tsx",
      "src/app/(learn)/learn/page.tsx",
      "src/modules/portal/components/PortalShell.tsx",
      "src/modules/learn/components/LearnShell.tsx",
    ].map((file) => readFileSync(path.join(process.cwd(), file), "utf8"))

    for (const source of sources) {
      expect(source).not.toContain("useFeatureFlags")
      expect(source).not.toContain("useFeature(")
    }
  })
})

describe("where the page writes the gate", () => {
  it("reads the flags and hands them to the shell, which filters the rail", () => {
    expect(PAGE).toContain("useTenantFeatures(role !== null)")
    expect(PAGE).toContain("flags={flags}")
  })

  it("gates the screen a restored session reopens", () => {
    // What the predicate ANSWERS — and in particular that it does not refuse
    // every gated screen at a seam where `flags` is always undefined — is
    // tested by calling it. This is only that the seam reaches for it.
    expect(PAGE).toContain("portalRestoreOpens(record.view, flags)")
    expect(PAGE).not.toContain("moduleViewOpens(")
  })

  it("answers a disabled module's view with the drawn card, not a 404", () => {
    expect(PAGE).toContain("portalShowsNotEnabled(view, flags)")
    expect(PAGE).toContain("ModuleNotEnabled")
    expect(PAGE).toContain('portalModuleNotice(view, chrome?.school ?? "")')
  })

  it("draws a module on a DEFINITE on, never on the negation of the card", () => {
    /*
     * `!portalShowsNotEnabled(view, flags)` was the condition on the
     * accommodation branch, and it is false while the flag state is "unknown"
     * — so the module drew before anyone knew whether the institution had it,
     * against the rule `showsNotEnabled` itself states. The positive gate
     * requires a definite "on" and the built surface, which is also what the
     * rail requires, so a pill the rail will not draw cannot be opened by
     * anything else that can set the view.
     */
    expect(PAGE).toContain(
      'view === "acc" && admin && portalViewOpens(view, flags)'
    )
    expect(PAGE).not.toContain("!portalShowsNotEnabled(view, flags)")
  })

  it("says a refusal in the server's words, and says nothing when it had none", () => {
    /*
     * The accommodation surface's `onRefused` used to take a required
     * `fallback: string`, and its eighteen call sites each wrote one. The
     * canvas draws no failure state for any of them, so every one of those
     * sentences was this lift's own. `serverWords` returns null instead, and
     * `drawn` carries only the one sentence Design wrote for a refusal
     * (js:425).
     */
    expect(PAGE).toContain("const said = drawn ?? serverWords(e)")
    expect(PAGE).toContain("if (said !== null)")

    const surface = readFileSync(
      path.join(
        process.cwd(),
        "src/modules/portal/components/accommodation/Accommodation.tsx"
      ),
      "utf8"
    )

    // No slot to put one in, and not one of the eighteen sentences left. The
    // word "fallback" survives in the paragraph on the prop that says why it
    // is gone, so what is asserted is the CODE shape, not the word.
    expect(surface).toContain(
      "onRefused: (error: unknown, drawn?: string) => void"
    )
    expect(surface).not.toMatch(/fallback: "/)
    expect(surface).not.toContain("options.fallback")
    expect(surface.match(/could not/g)).toBeNull()
  })

  it("opens the Support composer already written, from the card's button", () => {
    // README B75 GATING: "the portal offers a pre-filled support ticket".
    expect(PAGE).toContain("setTicketDraft(ticket)")
    expect(PAGE).toContain("initial={ticketDraft}")
  })
})
