// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE CONSOLE'S REGISTRATION-FORM ROUTE — B141 §1, mounted.
 *
 * The signpost's copy and the route's shape are asserted without a DOM in
 * `platform-regform/signpost.test.ts`. What only a mount shows is the three
 * facts this page supplies and nothing else does:
 *
 *  1. `mayWrite` is the GRANT and not the read's own field;
 *  2. six tabs are drawn, not seven;
 *  3. the host provider wraps the screen, so the hooks inside ask the console
 *     for the school the link named.
 *
 * (1) IS THE ONE WITH TEETH. The Screen's `mayWrite` prop defaults to TRUE on
 * a portal-only argument, and the read's own `mayWrite` is `true` for every
 * tenant — so a page that passed neither, or passed the response field, would
 * offer fifteen write controls to a SUPPORT operator the API refuses.
 *
 * `createElement`, so there is no JSX in here, and the Screen is stubbed: this
 * page's job is what it HANDS the screen, and mounting the real builder would
 * test the builder.
 */
const mocks = vi.hoisted(() => ({
  can: vi.fn(),
  institution: vi.fn(),
  params: new URLSearchParams(),
  screen: vi.fn(),
  provider: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useSearchParams: () => mocks.params,
}))

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    can: mocks.can,
    permissions: [],
  }),
}))

vi.mock("@/modules/institutions/hooks/use-institutions", () => ({
  useInstitution: (id: number) => mocks.institution(id),
}))

vi.mock("@/modules/platform-shared/InstitutionPicker", () => ({
  InstitutionPicker: () => null,
}))

vi.mock(
  "@/modules/registration-form/components/RegistrationFormScreen",
  () => ({
    RegistrationFormScreen: (props: unknown) => {
      mocks.screen(props)

      return null
    },
  })
)

vi.mock("@/modules/registration-form/host", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>

  return {
    ...actual,
    RegistrationFormHostProvider: ({
      host,
      children,
    }: {
      host: unknown
      children: unknown
    }) => {
      mocks.provider(host)

      return children
    },
  }
})

import PlatformRegistrationFormPage from "./page"
import { CONSOLE_TAB_KEYS } from "@/modules/registration-form/components/registration-form-shell"
import { CHOOSE_AN_INSTITUTION } from "@/modules/platform-regform/signpost"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

async function mount(): Promise<void> {
  await act(async () => {
    root.render(createElement(PlatformRegistrationFormPage))
  })
}

function screenProps(): Record<string, unknown> {
  return (mocks.screen.mock.calls[0]?.[0] ?? {}) as Record<string, unknown>
}

beforeEach(() => {
  mocks.can.mockReset()
  mocks.institution.mockReset()
  mocks.screen.mockReset()
  mocks.provider.mockReset()
  mocks.params = new URLSearchParams("tenant=11")

  mocks.can.mockReturnValue(false)
  mocks.institution.mockReturnValue({
    data: {
      id: 11,
      name: "Test Structure",
      slug: "teststructure",
      shortName: "TS",
    },
    isPending: false,
  })

  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe("the write gate", () => {
  /**
   * SUPPORT HOLDS `regforms.read` AND NOT `regforms.manage`, and all fifteen
   * write routes are gated on the second. This is the assertion that keeps a
   * read-only operator out of the inspector.
   */
  it("is false for an operator without regforms.manage", async () => {
    mocks.can.mockImplementation((p: string) => p === "regforms.read")

    await mount()

    expect(mocks.can).toHaveBeenCalledWith("regforms.manage")
    expect(screenProps().mayWrite).toBe(false)
  })

  it("is true for an operator who holds it", async () => {
    mocks.can.mockImplementation((p: string) => p === "regforms.manage")

    await mount()

    expect(screenProps().mayWrite).toBe(true)
  })

  /**
   * AND IT IS NOT THE RESPONSE'S OWN FIELD. The read answers a `mayWrite` and
   * it is `true` for every tenant — a gate whose predicate cannot flip reads
   * as protection and is not one. If this page ever started trusting it, `can`
   * would stop being consulted, which is what this asserts.
   */
  it("asks the session and not the read", async () => {
    await mount()

    expect(mocks.can).toHaveBeenCalledWith("regforms.manage")
    expect(screenProps().mayWrite).toBe(false)
  })
})

describe("the tabs", () => {
  /** B141 §1.1 — six, not seven. Submissions is the registry's. */
  it("are the console's six", async () => {
    await mount()

    expect(screenProps().visibleTabs).toEqual(CONSOLE_TAB_KEYS)
    expect(screenProps().visibleTabs).toHaveLength(6)
    expect(screenProps().visibleTabs).not.toContain("subs")
  })
})

describe("the host", () => {
  /**
   * THE PROVIDER IS WHAT MAKES THE MOUNT THE CONSOLE'S. Without it every hook
   * inside would default to the registry — asking the PLATFORM host for
   * `/registration-forms/draft`, which is not a route there — and every cache
   * key would carry `registry` instead of this school.
   */
  it("names the school the link carried", async () => {
    await mount()

    expect(mocks.provider).toHaveBeenCalledWith({
      kind: "console",
      tenantId: 11,
    })
  })

  /** One school by id, never the picker's paged pool. */
  it("reads that school by its id", async () => {
    await mount()

    expect(mocks.institution).toHaveBeenCalledWith(11)
  })

  /**
   * AND NO SCREEN AT ALL WITHOUT ONE. A builder mounted before the school is
   * known would ask for `/platform/tenants/0/...`.
   */
  it("draws no builder until a school is known", async () => {
    mocks.params = new URLSearchParams()
    mocks.institution.mockReturnValue({ data: undefined, isPending: false })

    await mount()

    expect(mocks.screen).not.toHaveBeenCalled()
    expect(mocks.provider).not.toHaveBeenCalled()
    /*
     * B144 §G10 — "Choose an institution to open its registration form.",
     * through the constant. Note the SIBLING state is deliberately untouched:
     * a drawer link still resolving says "Opening this school's registration
     * form…", which §G10 does not rule, so it still says "school" where this
     * says "institution".
     */
    expect(host.textContent).toContain(CHOOSE_AN_INSTITUTION)
  })

  /**
   * A LINK STILL RESOLVING IS NOT "choose a school" — the operator already
   * chose one, and that sentence would read as though their click had been
   * dropped.
   */
  it("says it is opening the school the link named", async () => {
    mocks.institution.mockReturnValue({ data: undefined, isPending: true })

    await mount()

    expect(host.textContent).toContain(
      "Opening this school's registration form"
    )
    expect(host.textContent).not.toContain("Choose a school")
  })
})
