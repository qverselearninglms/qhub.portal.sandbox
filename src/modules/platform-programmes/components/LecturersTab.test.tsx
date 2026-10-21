// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The Lecturers & teaching load table MOUNTED — card 5.
 *
 * The sentences are asserted without a DOM in programme-lecturers.test.ts.
 * What only a mount shows is which reach the screen, the amber on the units
 * column, and the two distinct ways this read fails.
 */
const mocks = vi.hoisted(() => ({ directory: vi.fn() }))

vi.mock("@/modules/platform-operations/hooks/use-operations", () => ({
  useTenantDirectory: () => mocks.directory(),
}))

import { LecturersTab } from "@/modules/platform-programmes/components/LecturersTab"
import type { DirectoryPerson } from "@/modules/platform-operations/types"

const aLecturer = (over: Partial<DirectoryPerson> = {}): DirectoryPerson =>
  ({
    id: 9,
    identifier: "UNILAG/STAFF/118",
    name: "Dr. Amina Yusuf",
    email: "amina.yusuf@unilag.edu.ng",
    affiliation: "Microbiology",
    status: null,
    level: null,
    cgpa: null,
    lastActive: null,
    faculty: "Science",
    teachingCount: 3,
    teachingCodes: ["MCB 101", "MCB 102"],
    teachingUnits: 9,
    coordinating: null,
    designation: "Senior Lecturer",
    studentLoad: null,
    mediaCount: null,
    daysSeenThisMonth: null,
    ...over,
  }) as DirectoryPerson

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)

  mocks.directory.mockReturnValue({
    data: { data: [aLecturer()], total: 1 },
    isPending: false,
    isError: false,
    error: null,
  })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open(tenantId: number = 7) {
  await act(async () => {
    root.render(<LecturersTab tenantId={tenantId} />)
  })
}

async function openWithNoSchool() {
  await act(async () => {
    root.render(<LecturersTab />)
  })
}

/** The UNITS cell, found by its tone rather than by position. */
const unitsCell = () =>
  Array.from(host.querySelectorAll("div")).find(
    (node) =>
      (node as HTMLElement).style.fontFamily !== "" &&
      (node as HTMLElement).style.color !== ""
  ) as HTMLElement | undefined

describe("before a school is chosen", () => {
  it("asks for one", async () => {
    await openWithNoSchool()

    expect(host.textContent).toContain("Choose an institution")
  })
})

describe("the table", () => {
  it("draws the five drawn columns", async () => {
    await open()

    for (const column of [
      "LECTURER",
      "DEPARTMENT",
      "COURSES",
      "UNITS",
      "TEACHING",
    ]) {
      expect(host.textContent).toContain(column)
    }
  })

  it("draws a lecturer with their rank, department, figures and courses", async () => {
    await open()

    expect(host.textContent).toContain("Dr. Amina Yusuf")
    expect(host.textContent).toContain(
      "Senior Lecturer · amina.yusuf@unilag.edu.ng"
    )
    expect(host.textContent).toContain("Science · Microbiology")
    expect(host.textContent).toContain("MCB 101, MCB 102")
  })

  it("names the programmes a coordinator runs", async () => {
    mocks.directory.mockReturnValue({
      data: {
        data: [aLecturer({ coordinating: ["B.Sc. Microbiology"] })],
        total: 1,
      },
      isPending: false,
      isError: false,
      error: null,
    })
    await open()

    expect(host.textContent).toContain("Coordinator of B.Sc. Microbiology")
  })

  /** `:131`, verbatim — and it says what a lecturer IS on this screen. */
  it("carries the drawn footnote", async () => {
    await open()

    expect(host.textContent).toContain(
      "Units turn amber above 18 per session. Lecturers are the school's staff accounts with the Lecturer role."
    )
  })

  /**
   * NOT A DRAWN STATE, and it has to exist. The canvas's fixture always seeds
   * nine lecturers, so there is no empty table drawn — but a school that has
   * configured none is ordinary, and an empty table under a header asserts
   * nothing at all.
   */
  it("says so when the school has no lecturers", async () => {
    mocks.directory.mockReturnValue({
      data: { data: [], total: 0 },
      isPending: false,
      isError: false,
      error: null,
    })
    await open()

    expect(host.textContent).toContain(
      "No staff accounts hold the Lecturer role yet."
    )
  })
})

describe("the units column's amber", () => {
  it("leaves a normal load in the ordinary colour", async () => {
    await open()

    expect(unitsCell()?.style.color).toBe("var(--txt)")
  })

  it("ambers a load above the ceiling", async () => {
    mocks.directory.mockReturnValue({
      data: { data: [aLecturer({ teachingUnits: 21 })], total: 1 },
      isPending: false,
      isError: false,
      error: null,
    })
    await open()

    expect(unitsCell()?.style.color).toBe("var(--warn)")
  })

  /**
   * EXACTLY 18 IS NOT AMBER. The footnote says "above 18", so an off-by-one
   * here would warn about every fully-loaded lecturer in the school — the
   * amber would stop meaning anything.
   */
  it("leaves exactly the ceiling alone", async () => {
    mocks.directory.mockReturnValue({
      data: { data: [aLecturer({ teachingUnits: 18 })], total: 1 },
      isPending: false,
      isError: false,
      error: null,
    })
    await open()

    expect(unitsCell()?.style.color).toBe("var(--txt)")
  })
})

describe("the two ways this read fails", () => {
  it("draws the canvas's loading line", async () => {
    mocks.directory.mockReturnValue({ isPending: true, isError: false })
    await open()

    expect(host.textContent).toContain("Loading…")
  })

  it("says so when the request itself fails", async () => {
    mocks.directory.mockReturnValue({
      isPending: false,
      isError: true,
      error: new Error("refused"),
    })
    await open()

    expect(host.textContent).toContain("could not be read")
    expect(host.textContent).not.toContain("LECTURER")
  })

  /**
   * THE OTHER WAY, AND THE ONE A CALLER MISSES. The endpoint answers 200 with
   * an `error` string when the institution's own database could not be read —
   * deliberately, so one broken school does not take the directory down for
   * the one being viewed. A tab that only checked `isError` would draw an
   * empty table over that and assert the school has no lecturers.
   */
  it("says so when the server reports a broken institution in a 200", async () => {
    mocks.directory.mockReturnValue({
      data: { data: [], total: 0, error: "Tenant database unreachable." },
      isPending: false,
      isError: false,
      error: null,
    })
    await open()

    expect(host.textContent).toContain("Tenant database unreachable.")
    expect(host.textContent).not.toContain(
      "No staff accounts hold the Lecturer role yet."
    )
  })
})

describe("the held add-a-lecturer panel", () => {
  /**
   * The drawn tab's right-hand column creates a staff account and sends an
   * invitation (`:133-146`). Both are TENANT routes; the console has neither,
   * so the panel is not drawn and a test says so rather than leaving it to be
   * noticed.
   */
  it("is not drawn", async () => {
    await open()

    expect(host.textContent).not.toContain("Add a lecturer")
    expect(host.querySelectorAll("input")).toHaveLength(0)
    expect(host.querySelectorAll("button")).toHaveLength(0)
  })
})
