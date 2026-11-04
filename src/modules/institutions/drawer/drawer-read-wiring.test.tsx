// @vitest-environment happy-dom
import fs from "node:fs"
import path from "node:path"

import { act, createElement, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SESSION_POLICIES } from "@/lib/session/policy"

/**
 * That the three states are actually REACHED, and that the record survives
 * the idle deadline — B163 §3's data layer.
 *
 * The states render correctly on their own (InstitutionDrawerStates.test.tsx)
 * and their rules are right (drawer-read-state.test.ts). What neither can
 * catch is the loader handing the wrong one to the screen, which is the whole
 * of the shipped defect: `if (!data) return null` was a correct component
 * reached by a wrong rule.
 */

const mocks = vi.hoisted(() => ({
  institution: vi.fn(),
}))

vi.mock("@/modules/institutions/hooks/use-institutions", () => ({
  useInstitution: (id: number) => mocks.institution(id),
  DRAWER_GC_TIME: 0,
}))

vi.mock("@/modules/institutions/drawer/InstitutionDrawer", () => ({
  InstitutionDrawer: (props: {
    institution: { name: string }
    stale: { at: string } | null
    alreadyOpen: boolean
  }) =>
    createElement(
      "div",
      { "data-record": props.institution.name },
      props.stale === null ? "fresh" : `stale@${props.stale.at}`,
      props.alreadyOpen ? " already-open" : " slid-in"
    ),
}))

const { InstitutionDrawerLoader } =
  await import("@/modules/institutions/components/InstitutionsView")

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const render = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })
}

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  host?.remove()
  vi.clearAllMocks()
})

const RECORD = { id: 41, name: "Bayero University Kano" }

const query = (over: Record<string, unknown> = {}) => ({
  data: undefined,
  isError: false,
  isFetching: false,
  error: null,
  dataUpdatedAt: 0,
  refetch: vi.fn(),
  ...over,
})

const loader = (name: string | null = "Bayero University Kano") =>
  createElement(InstitutionDrawerLoader, {
    tenantId: 41,
    name,
    onClose: () => {},
  })

const text = () => host.textContent ?? ""

describe("which state the loader puts on screen", () => {
  it("the skeleton while the first read is in flight", async () => {
    mocks.institution.mockReturnValue(query({ isFetching: true }))

    await render(loader())

    expect(text()).toContain("Loading Bayero University Kano…")
    expect(host.querySelector("[data-record]")).toBeNull()
  })

  it("the failure card when the read failed with nothing to show", async () => {
    mocks.institution.mockReturnValue(
      query({ isError: true, error: new Error("boom") })
    )

    await render(loader())

    expect(text()).toContain("This institution didn't load")
    expect(host.querySelector("[data-record]")).toBeNull()
  })

  it("the server's own sentence in that card, when the envelope carried one", async () => {
    // Shaped like a real refusal: `{ message, error: { code } }` with a
    // status, which is the only shape `serverWords` reads words out of.
    mocks.institution.mockReturnValue(
      query({
        isError: true,
        error: {
          status: 409,
          message: "Conflict",
          data: { message: "Tenant 41 is mid-migration." },
        },
      })
    )

    await render(loader())

    expect(text()).toContain("Tenant 41 is mid-migration. Nothing was changed.")
  })

  it("the drawn fallback when the refusal carried no words", async () => {
    mocks.institution.mockReturnValue(
      query({
        isError: true,
        error: { status: 500, message: "Server error (500)" },
      })
    )

    await render(loader())

    expect(text()).toContain(
      "The read failed or your connection dropped. Nothing was changed."
    )
    // Not the HTTP status text apiClient puts on `.message`.
    expect(text()).not.toContain("Server error (500)")
  })

  it("the RECORD, not the failure card, when a later read failed", async () => {
    // 13:22 UTC is 14:22 in Lagos, which is the clock the console shows.
    mocks.institution.mockReturnValue(
      query({
        data: RECORD,
        isError: true,
        error: new Error("boom"),
        dataUpdatedAt: Date.UTC(2026, 10, 3, 13, 22),
      })
    )

    await render(loader())

    // §3: they keep their place. The chip carries when it was read.
    expect(host.querySelector("[data-record]")).not.toBeNull()
    expect(text()).toContain("stale@14:22")
    expect(text()).not.toContain("This institution didn't load")
  })

  it("the record with no chip at all when nothing has failed", async () => {
    mocks.institution.mockReturnValue(query({ data: RECORD }))

    await render(loader())

    expect(text()).toContain("fresh")
    expect(text()).not.toContain("stale@")
  })

  it("slides in when the first read was served from cache", async () => {
    mocks.institution.mockReturnValue(query({ data: RECORD }))

    await render(loader())

    expect(text()).toContain("slid-in")
  })

  it("holds the panel still when a skeleton was on screen first", async () => {
    const q = query({ isFetching: true })
    mocks.institution.mockReturnValue(q)

    await render(loader())
    expect(text()).toContain("Loading")

    // The read lands.
    mocks.institution.mockReturnValue(query({ data: RECORD }))
    await act(async () => {
      root.render(loader())
    })

    expect(text()).toContain("already-open")
    expect(text()).not.toContain("slid-in")
  })

  it("never renders nothing, in any of the four states", async () => {
    const states = [
      query({ isFetching: true }),
      query({ isError: true, error: new Error("x") }),
      query({ data: RECORD, isError: true, error: new Error("x") }),
      query({ data: RECORD }),
    ]

    for (const state of states) {
      mocks.institution.mockReturnValue(state)

      await render(loader())

      expect(host.innerHTML).not.toBe("")

      await act(async () => {
        root.unmount()
      })
      host.remove()
    }
  })
})

describe("§3's data layer, where the ruling and this codebase disagree", () => {
  const FILE = fs.readFileSync(
    path.join(
      process.cwd(),
      "src/modules/institutions/hooks/use-institutions.ts"
    ),
    "utf8"
  )

  /*
   * THE CODE, WITHOUT ITS PROSE. The hook explains at length why it does not
   * use `placeholderData`, so a scan of the raw file matches the explanation
   * and fails on the very comment that records the decision. Stripping block
   * and line comments first is what makes the assertion about the option
   * rather than about whether anyone wrote the word down.
   */
  const SOURCE = FILE.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")

  it("keeps the record alive past the idle deadline that unmounts the tree", async () => {
    /*
     * `importActual`, because this file MOCKS that module to drive the
     * loader's four states — a plain import would read the mock's own
     * placeholder back and the assertion would be about the test.
     */
    const real = await vi.importActual<
      typeof import("@/modules/institutions/hooks/use-institutions")
    >("@/modules/institutions/hooks/use-institutions")

    // Not a guess at 30: the console policy's own number. The default gcTime
    // is five minutes, so without this the record is ALWAYS collected before
    // an idle operator can be restored to the drawer they left open.
    const deadline = SESSION_POLICIES.console.idleMinutes * 60 * 1000

    expect(real.DRAWER_GC_TIME).toBeGreaterThan(deadline)
    expect(real.DRAWER_GC_TIME).toBeGreaterThan(5 * 60 * 1000)
  })

  it("derives it from the policy rather than typing a number", async () => {
    expect(SOURCE).toContain("SESSION_POLICIES.console.idleMinutes")
  })

  it("does NOT hold one institution's record under another's id", () => {
    /*
     * B163 §3 names `placeholderData: keepPreviousData`. The key here carries
     * the institution's id, so that option would hand the previously-opened
     * institution's record to the next drawer — the operator opens Bayero and
     * reads Unilag's name until the fetch lands. `PeopleTab.test.ts` and
     * `portal/page.tsx` already guard that shape; this is the third way in.
     *
     * A failure here is a decision to re-open, not a line to delete: the
     * ruling's stated end ("nothing changes on screen during a refetch") is
     * already how an unchanged key behaves.
     */
    expect(SOURCE).not.toContain("keepPreviousData")
    expect(SOURCE).not.toContain("placeholderData:")
  })
})
