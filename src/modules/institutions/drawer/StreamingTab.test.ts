import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * STREAMING SETTINGS — the consent card is the one that matters.
 *
 * YouTube means QVERSE'S OWN CHANNELS (the 2026-10-24 ruling, which killed the
 * per-school channel connect). So the school is not connecting an account; it
 * is allowing its teaching onto somebody else's channel. The server refuses
 * YouTube as a default without that permission and refuses to withdraw it
 * while YouTube is still the default — this surface must make both legible
 * BEFORE the click, without re-deriving either rule.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), put: vi.fn() },
}))

vi.mock("@/lib/api-error", () => ({ serverWords: () => null }))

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

const settings = (over: Record<string, unknown> = {}) => ({
  data: {
    defaultPlatform: "bunny",
    platforms: ["bunny", "youtube"],
    lecturerMayChoose: false,
    youtubeAllowed: false,
    youtubeAllowedBy: null,
    youtubeAllowedAt: null,
    ...over,
  },
})

async function render(
  state: unknown,
  can: string[] = ["infrastructure.manage"]
) {
  payload = state
  grants = can

  const { StreamingTab } = await import("./StreamingTab")

  return renderToStaticMarkup(
    createElement(StreamingTab, { tenantId: 7, schoolShortName: "EBSU" })
  )
}

describe("the streaming tab", () => {
  /**
   * THE BOUND, stated before anything else: this governs broadcasts only, and
   * a reader who takes it for all streaming would think seated classes were
   * affected too.
   */
  it("says which classes this governs and which it does not", async () => {
    const html = await render(settings())

    expect(html).toContain("classes above 800 students")
    expect(html).toContain("Seated classes under 800 are unaffected")
  })

  /**
   * YOUTUBE IS NOT OFFERABLE UNTIL THE SCHOOL ALLOWS IT, and the card says so
   * rather than letting the click fail. Asserted against its opposite, because
   * a tab that disabled it permanently would pass a one-sided check.
   */
  it("will not offer YouTube until the school has allowed it", async () => {
    const blocked = await render(settings())

    expect(blocked).toContain("has not allowed YouTube yet")

    const allowed = await render(
      settings({ youtubeAllowed: true, youtubeAllowedBy: "Prof. A. Nwankwo" })
    )

    expect(allowed).not.toContain("has not allowed YouTube yet")
  })

  /**
   * THE CONSENT IS A RECORD OF A PERSON. "Record who at {short} agreed" — and
   * once given, the card shows WHO, because a bare "allowed" cannot be audited.
   */
  it("records and then shows who agreed", async () => {
    const asking = await render(settings())
    expect(asking).toContain("Allow YouTube for EBSU")
    expect(asking).toContain("Record who at EBSU agreed")

    const given = await render(
      settings({
        youtubeAllowed: true,
        youtubeAllowedBy: "Prof. A. Nwankwo · Registrar",
        youtubeAllowedAt: "2026-10-26T01:00:00+00:00",
      })
    )
    expect(given).toContain("Prof. A. Nwankwo · Registrar")
    expect(given).toContain("2026-10-26")
    expect(given).toContain("Withdraw")
  })

  /** The students' side of the bargain, drawn so an operator can repeat it. */
  it("says what the school is agreeing to", async () => {
    const html = await render(settings())

    expect(html).toContain("a channel Qverse owns")
    expect(html).toContain("doesn&#x27;t need a Google account")
  })

  it("draws the per-lecture switch with its state", async () => {
    const off = await render(settings())
    expect(off).toContain("Lecturers may choose per lecture")
    expect(off).toContain('aria-checked="false"')

    const on = await render(settings({ lecturerMayChoose: true }))
    expect(on).toContain('aria-checked="true"')
  })

  it("lets a reader look without offering a change", async () => {
    const readOnly = await render(settings(), [])

    expect(readOnly).toContain("Default broadcast platform")
    expect(readOnly).not.toContain("Withdraw")

    const writable = await render(
      settings({ youtubeAllowed: true, youtubeAllowedBy: "A. N." })
    )
    expect(writable).toContain("Withdraw")
  })

  it("survives a payload with no platforms key", async () => {
    const html = await render({ data: { defaultPlatform: "bunny" } })

    expect(html).toContain("Default broadcast platform")
    expect(html).toContain("Live streaming")
  })
})
