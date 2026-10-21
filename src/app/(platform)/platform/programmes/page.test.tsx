// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The console's Programmes & lecturers view.
 *
 * Two mutations survived with nothing asserting this page: dropping the
 * institution picker, and hardcoding a school id instead of reading the
 * picked one. Both would have shipped — the first as a view that can only
 * ever show nothing, the second as a view showing one school's programmes
 * under every school's name.
 */
const mocks = vi.hoisted(() => ({
  tenantIds: [] as (number | undefined)[],
  shortNames: [] as (string | undefined)[],
  pick: {
    /*
     * `shortName` TRAVELS WITH THE ID. `PickableSchool` carries both and the
     * page passes both down, so a mock whose school is an id alone cannot
     * express what the picker hands back.
     */
    fire: null as null | ((school: { id: number; shortName: string }) => void),
  },
}))

vi.mock("@/modules/platform-shared/InstitutionPicker", () => ({
  InstitutionPicker: ({
    onPick,
  }: {
    onPick: (school: { id: number; shortName: string }) => void
  }) => {
    mocks.pick.fire = onPick
    return <div data-testid="picker" />
  },
}))

/**
 * THE PAGE'S DIRECT CHILD, which is the screen and not the tab.
 *
 * This first mocked `ProgrammesTab`, and kept passing after the page moved to
 * `ProgrammesScreen` — because `vi.mock` intercepts the module transitively,
 * so the real screen rendered the mocked tab and the assertions still saw
 * their id. Passing for the wrong reason: the page's own child was no longer
 * under test, and a page that stopped rendering anything at all would have
 * had to be caught by something else.
 */
vi.mock("@/modules/platform-programmes/components/ProgrammesScreen", () => ({
  ProgrammesScreen: ({
    tenantId,
    shortName,
  }: {
    tenantId?: number
    shortName?: string
  }) => {
    mocks.tenantIds.push(tenantId)
    mocks.shortNames.push(shortName)
    return <div data-testid="body" />
  },
}))

import PlatformProgrammesPage from "@/app/(platform)/platform/programmes/page"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  mocks.tenantIds = []
  mocks.shortNames = []
  mocks.pick.fire = null
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open() {
  await act(async () => {
    root.render(<PlatformProgrammesPage />)
  })
}

describe("the Programmes console view", () => {
  it("draws the view's own title and subtitle", async () => {
    await open()

    expect(host.textContent).toContain("Programmes & lecturers")
    expect(host.textContent).toContain(
      "Qverse staff create each school's programmes"
    )
  })

  /**
   * THE PICKER IS THE VIEW. Without it the body never gets a school and the
   * page can only ever show "choose an institution" — a view that cannot
   * reach its own content.
   */
  it("offers an institution picker", async () => {
    await open()

    expect(host.querySelector("[data-testid='picker']")).toBeTruthy()
  })

  /** Nothing picked means no school handed down, not a defaulted one. */
  it("starts with no school", async () => {
    await open()

    expect(mocks.tenantIds).toEqual([undefined])
  })

  /**
   * AND THE PICKED SCHOOL IS THE ONE THE BODY READS. A hardcoded id would
   * show one school's programmes under every school's name — and the id is
   * the only thing distinguishing them, since the body draws no school name
   * of its own.
   */
  it("hands the picked school's id to the body", async () => {
    await open()

    await act(async () => {
      mocks.pick.fire?.({ id: 41, shortName: "Kano Poly" })
    })

    expect(mocks.tenantIds.at(-1)).toBe(41)
  })

  /**
   * B94 §12 rules "Open full screen ↗" onto drawer tabs only and off the
   * console sidebar views — "they are already full screen" — and B106
   * re-confirms it closed. The canvas draws it because its pane is an iframe.
   */
  it("offers no open-full-screen link", async () => {
    await open()

    expect(host.textContent).not.toContain("Open full screen")
    expect(host.querySelectorAll("a")).toHaveLength(0)
  })
})

/**
 * The short name travels with the id, for ruling 1's empty-state sentence.
 * `PickableSchool.shortName` is never null, so the page always has one once a
 * school is picked.
 */
describe("the picked school's short name", () => {
  it("reaches the screen with the id", async () => {
    await open()

    await act(async () => {
      mocks.pick.fire?.({ id: 41, shortName: "Kano Poly" })
    })

    expect(mocks.shortNames.at(-1)).toBe("Kano Poly")
  })

  it("is absent before a school is picked", async () => {
    await open()

    expect(mocks.shortNames).toEqual([undefined])
  })
})
