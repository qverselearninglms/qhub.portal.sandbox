import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * THE DRAWER'S REGISTRATION-FORM PANE — B132 §3's pattern, with B143 §1's
 * withdrawal reversed by the user on 2026-11-07.
 *
 * ===================================================================
 * WHAT THIS SUITE STOPPED TESTING, AND WHY THAT IS NOT A LOSS
 * ===================================================================
 * It pinned B143 §3's four elements and the two hand-rolled queries behind
 * them: the status chip, the published date, the checklist count, §6a's read
 * states, and which of two failing queries got to name the grant. The chip
 * and the count are the first two things the embedded builder's own header
 * says, and `RegistrationFormScreen`'s suite owns them — along with
 * `registrationFormStatus()`, which B143 §2 requires have one composer.
 *
 * The two queries are gone outright. They existed to dodge a missing host
 * context; the embed supplies the context, so the module's own hooks work and
 * there is nothing here to re-test.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const mocks = vi.hoisted(() => ({
  can: vi.fn(() => true),
  /*
   * TYPED WIDER THAN ITS FIRST VALUE. Inferred from `{ liveAt: null }` the
   * field is `null`, not `string | null`, and the live-school case below
   * fails to compile — a red typecheck over a green suite.
   */
  institution: vi.fn((): { data: { liveAt: string | null } } => ({
    data: { liveAt: null },
  })),
}))

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({ can: mocks.can }),
}))

vi.mock("@/modules/institutions/hooks/use-institutions", () => ({
  useInstitution: () => mocks.institution(),
}))

/*
 * THE BUILDER IS A SENTINEL. It prints the three props this pane is
 * responsible for choosing — the write grant, the console's tab set, and
 * whether the school is live — because each has a wrong answer that fails
 * silently: a builder mounted with `mayWrite` defaulted to true offers writes
 * SUPPORT cannot make, and one mounted with the registry's tab set shows a
 * Submissions tab B141 §1.1 keeps off the console.
 */
vi.mock(
  "@/modules/registration-form/components/RegistrationFormScreen",
  () => ({
    RegistrationFormScreen: ({
      mayWrite,
      visibleTabs,
      schoolIsLive,
    }: {
      mayWrite: boolean
      visibleTabs: readonly string[]
      schoolIsLive: boolean
    }) =>
      createElement(
        "div",
        {
          "data-may-write": String(mayWrite),
          "data-tabs": visibleTabs.join(","),
          "data-live": String(schoolIsLive),
        },
        "BUILDER"
      ),
  })
)

/* The provider is real: whether the host reaches the screen is the point. */
import { RegformTab } from "@/modules/institutions/drawer/RegformTab"
import {
  REGFORM_PANE_OPEN_FULL_SCREEN,
  REGFORM_PANE_PURPOSE,
  REGFORM_PANE_TITLE,
  regformRouteFor,
} from "@/modules/platform-regform/signpost"
import { CONSOLE_TAB_KEYS } from "@/modules/registration-form/components/registration-form-shell"

/* Entities decoded so the assertions can be on the drawn strings themselves. */
const draw = (tenantId = 42) =>
  renderToStaticMarkup(createElement(RegformTab, { tenantId }))
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")

describe("the Registration form pane", () => {
  it("draws the title, the purpose and the link", () => {
    const html = draw()

    expect(html).toContain(REGFORM_PANE_TITLE)
    expect(html).toContain(REGFORM_PANE_PURPOSE)
    expect(html).toContain(REGFORM_PANE_OPEN_FULL_SCREEN)
  })

  it("links to THIS school, not to the picker", () => {
    expect(draw(42)).toContain(regformRouteFor(42))
    expect(draw(7)).toContain(regformRouteFor(7))
  })

  it("embeds the builder", () => {
    // B143 §1 withdrew this on record; the user reversed it on 2026-11-07
    // — "we can embed in the drawer pane and still leave the full screen
    // opener" — which is also what the canvas draws, at
    // `Marketing Intelligence.dc.html:3464`.
    expect(draw()).toContain("BUILDER")
  })

  it("keeps the opener as well as the embed", () => {
    // Both halves of the user's own words, in one assertion, because the
    // instruction was explicitly that one does not replace the other.
    const html = draw()

    expect(html).toContain("BUILDER")
    expect(html).toContain(REGFORM_PANE_OPEN_FULL_SCREEN)
  })

  it("passes the console's tab set, not the registry's", () => {
    // B141 §1.1 keeps Submissions off the console: it is student data and it
    // belongs to the registry. The default is the registry's full set, so a
    // pane that forgot this prop would put student data in the drawer.
    expect(draw()).toContain(`data-tabs="${CONSOLE_TAB_KEYS.join(",")}"`)
  })

  it("passes the write grant rather than letting it default to true", () => {
    mocks.can.mockReturnValue(false)

    expect(draw()).toContain('data-may-write="false"')

    mocks.can.mockReturnValue(true)

    expect(draw()).toContain('data-may-write="true"')
  })

  it("reads the grant it actually needs", () => {
    mocks.can.mockClear()
    draw()

    expect(mocks.can).toHaveBeenCalledWith("regforms.manage")
  })

  it("resolves a school that is not live yet to NOT live", () => {
    // B139 §6e — the console uploads the admission list until the school goes
    // live. `?? null` while the read is in flight means the cards show and a
    // late write is refused by the server's own 409; defaulting the other way
    // would withhold the upload every time the read was slow.
    mocks.institution.mockReturnValue({ data: { liveAt: null } })

    expect(draw()).toContain('data-live="false"')
  })

  it("resolves a live school to live", () => {
    mocks.institution.mockReturnValue({
      data: { liveAt: "2026-11-02T00:00:00.000Z" },
    })

    expect(draw()).toContain('data-live="true"')
  })

  it("gives the embed a scrollable, named region", () => {
    const html = draw()

    expect(html).toContain("calc(100vh - 230px)")
    expect(html).toContain('role="region"')
    expect(html).toContain('tabindex="0"')
  })
})
