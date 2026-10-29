// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The three-tab row — `Programmes.dc.html:32-34`, `:229`.
 *
 * All three bodies are mocked: this file is about the row and about which body
 * is mounted, not about any body's contents.
 */
const mocks = vi.hoisted(() => ({
  programmes: vi.fn(),
  structure: vi.fn(),
  lecturers: vi.fn(),
}))

vi.mock("@/modules/platform-programmes/components/ProgrammesTab", () => ({
  ProgrammesTab: ({
    tenantId,
    shortName,
  }: {
    tenantId?: number
    shortName?: string
  }) => {
    mocks.programmes(tenantId, shortName)
    return <div data-testid="programmes-body" />
  },
}))

vi.mock("@/modules/platform-structure/components/StructureTab", () => ({
  StructureTab: ({
    tenantId,
    shortName,
  }: {
    tenantId?: number
    shortName?: string
  }) => {
    mocks.structure(tenantId, shortName)
    return <div data-testid="structure-body" />
  },
}))

vi.mock("@/modules/platform-programmes/components/LecturersTab", () => ({
  LecturersTab: ({
    tenantId,
    shortName,
  }: {
    tenantId?: number
    shortName?: string
  }) => {
    mocks.lecturers(tenantId, shortName)
    return <div data-testid="lecturers-body" />
  },
}))

import { ProgrammesScreen } from "@/modules/platform-programmes/components/ProgrammesScreen"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  mocks.programmes.mockReset()
  mocks.structure.mockReset()
  mocks.lecturers.mockReset()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open(tenantId: number = 7) {
  await act(async () => {
    root.render(<ProgrammesScreen tenantId={tenantId} shortName="Kano Poly" />)
  })
}

const tabs = () =>
  Array.from(host.querySelectorAll("button")).filter(
    (b) => b.getAttribute("aria-pressed") !== null
  )

async function press(label: string) {
  await act(async () => {
    tabs()
      .find((b) => b.textContent?.trim() === label)
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

describe("the tab row", () => {
  it("draws both drawn tabs, in the drawn order", async () => {
    await open()

    expect(tabs().map((b) => b.textContent?.trim())).toEqual([
      "Programmes",
      "Faculties & departments",
      "Lecturers & teaching load",
    ])
  })

  it("opens on Programmes", async () => {
    await open()

    expect(host.querySelector("[data-testid='programmes-body']")).toBeTruthy()
    expect(tabs()[0]?.getAttribute("aria-pressed")).toBe("true")
  })

  it("switches to the lecturers table", async () => {
    await open()
    await press("Lecturers & teaching load")

    expect(host.querySelector("[data-testid='lecturers-body']")).toBeTruthy()
    expect(tabs()[2]?.getAttribute("aria-pressed")).toBe("true")
  })

  /**
   * B139 §6b — THE SECOND OF THREE, and the position is the ruling's own
   * word. A tab appended to the end would pass every other assertion in this
   * file.
   */
  it("puts Faculties & departments second, and opens it", async () => {
    await open()

    expect(tabs()[1]?.textContent?.trim()).toBe("Faculties & departments")

    await press("Faculties & departments")

    expect(host.querySelector("[data-testid='structure-body']")).toBeTruthy()
    expect(tabs()[1]?.getAttribute("aria-pressed")).toBe("true")
    expect(host.querySelector("[data-testid='programmes-body']")).toBeNull()
    expect(host.querySelector("[data-testid='lecturers-body']")).toBeNull()
  })

  /**
   * ONE TAB IS MOUNTED AT A TIME, not hidden with CSS.
   *
   * Both bodies read from the API against the same school, so a hidden tab
   * would hold a live query — two requests where the operator asked for one,
   * and a table that is already stale the moment they switch back.
   */
  it("mounts only the tab that is showing", async () => {
    await open()

    expect(mocks.structure).not.toHaveBeenCalled()
    expect(mocks.lecturers).not.toHaveBeenCalled()
    expect(host.querySelector("[data-testid='structure-body']")).toBeNull()
    expect(host.querySelector("[data-testid='lecturers-body']")).toBeNull()

    await press("Lecturers & teaching load")

    expect(host.querySelector("[data-testid='programmes-body']")).toBeNull()
    expect(host.querySelector("[data-testid='structure-body']")).toBeNull()
  })

  /** Exactly one tab reads as pressed, whichever it is. */
  it("presses exactly one tab", async () => {
    await open()

    expect(
      tabs().filter((b) => b.getAttribute("aria-pressed") === "true")
    ).toHaveLength(1)

    await press("Faculties & departments")

    expect(
      tabs().filter((b) => b.getAttribute("aria-pressed") === "true")
    ).toHaveLength(1)

    await press("Lecturers & teaching load")

    expect(
      tabs().filter((b) => b.getAttribute("aria-pressed") === "true")
    ).toHaveLength(1)
  })

  it("hands the school down to whichever tab is showing", async () => {
    await open(41)

    expect(mocks.programmes).toHaveBeenCalledWith(41, "Kano Poly")

    await press("Faculties & departments")

    expect(mocks.structure).toHaveBeenCalledWith(41, "Kano Poly")

    await press("Lecturers & teaching load")

    /*
     * THE LECTURERS TAB STOPPED NEEDING IT — B144 §B1. Its only reader was
     * the withdrawn "Adding lecturers" card, whose sentence named the school
     * ("{short} adds lecturers in its own portal…"). §B1 deleted the card, so
     * the prop went with it rather than being passed to nothing.
     */
    expect(mocks.lecturers).toHaveBeenCalledWith(41, undefined)
  })

  /** The tabs are real buttons with an inherited font, like every control here. */
  it("draws the tabs as buttons with no inline outline", async () => {
    await open()

    for (const tab of tabs()) {
      expect(tab.tagName).toBe("BUTTON")
      expect(tab.style.fontFamily).not.toBe("")
      expect(tab.style.outline).toBe("")
    }
  })
})

/**
 * THE SHORT NAME'S HOP — B107 ruling 1.
 *
 * The empty-state sentence names the institution, and the tab receives the
 * name as a prop. A mutation that dropped `shortName` here SURVIVED the whole
 * suite: the tab's own test renders the tab directly and supplies the prop
 * itself, so nothing was asserting the hop. In production the sentence would
 * have read "No departments set up for this institution yet." while every
 * test said "Kano Poly".
 */
describe("the school's short name", () => {
  it("reaches the programmes body", async () => {
    await open(7)

    expect(mocks.programmes).toHaveBeenCalledWith(7, "Kano Poly")
  })

  it("is undefined when the page has no school yet", async () => {
    await act(async () => {
      root.render(<ProgrammesScreen />)
    })

    expect(mocks.programmes).toHaveBeenCalledWith(undefined, undefined)
  })
})

/**
 * THE SHORT NAME'S SECOND HOP — B109 §1.
 *
 * The same gap as the programmes body's, found the same way: a mutation
 * dropping `shortName` from `<LecturersTab>` SURVIVED, because this mock
 * recorded only the id and the tab's own test supplies the prop itself. The
 * card would have read "This institution adds lecturers…" in production while
 * every test said "KASU".
 */
describe("the short name reaches the lecturers body too", () => {
  /* The body mounts only once its tab is pressed — the screen opens on the
     programmes one. */
  it("hands the id down, and no longer the short name", async () => {
    await open(7)
    await press("Lecturers & teaching load")

    /* B144 §B1 — see the note on the tab-row test above. */
    expect(mocks.lecturers).toHaveBeenCalledWith(7, undefined)
  })

  it("is undefined when the page has no school yet", async () => {
    await act(async () => {
      root.render(<ProgrammesScreen />)
    })
    await press("Lecturers & teaching load")

    expect(mocks.lecturers).toHaveBeenCalledWith(undefined, undefined)
  })
})

/**
 * THE SHORT NAME'S THIRD HOP — B139 §6b.
 *
 * The Faculties card's own sentence names the school ("Use {short}'s own
 * names."), which is the same hop that SURVIVED a mutation twice before on
 * this screen: the tab's own test supplies the prop itself, so only this file
 * can assert that the screen passes it.
 */
describe("the short name reaches the structure body", () => {
  it("hands it down with the id", async () => {
    await open(7)
    await press("Faculties & departments")

    expect(mocks.structure).toHaveBeenCalledWith(7, "Kano Poly")
  })

  it("is undefined when the page has no school yet", async () => {
    await act(async () => {
      root.render(<ProgrammesScreen />)
    })
    await press("Faculties & departments")

    expect(mocks.structure).toHaveBeenCalledWith(undefined, undefined)
  })
})
