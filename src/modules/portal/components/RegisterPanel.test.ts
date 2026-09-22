import { isValidElement, type ReactElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { LiveClasses } from "@/modules/portal/components/LiveClasses"
import { QueryClient } from "@tanstack/react-query"

import {
  onCorrectionSaved,
  RegisterCard,
  registerKey,
} from "@/modules/portal/components/RegisterPanel"
import { correctedNotice } from "@/modules/portal/data/live"

import type { WireRegisterRow } from "@/modules/portal/data/live"
import type { LiveClass } from "@/modules/portal/seed"

/**
 * The register screen, and the door on the table that opens it (Q20).
 *
 * The one rule this suite exists for is the reason: a correction stages on the
 * chip and cannot be sent until a reason has been typed, because "corrections
 * are logged" is worth nothing if the log says only that somebody changed
 * something. Save is muted AND unpressable until there is one — muted alone
 * would be a control that looks closed and is not.
 *
 * Node-only: rendered to a string for copy, walked as elements for handlers.
 */

const ROW: WireRegisterRow = {
  studentId: 41,
  name: "Adaeze Okafor",
  matric: "UNILAG/2023/41207",
  secondsInRoom: 48 * 60,
  windowSeconds: 52 * 60,
  status: "PRESENT",
  source: "LIVE_SESSION",
  correctedBy: null,
  reason: null,
  correctedAt: null,
}

const ABSENT: WireRegisterRow = {
  ...ROW,
  studentId: 42,
  name: "Tunde Bakare",
  matric: "UNILAG/2024/51102",
  secondsInRoom: 0,
  status: "ABSENT",
}

function card(
  over: Partial<Parameters<typeof RegisterCard>[0]> = {}
): ReactElement {
  return RegisterCard({
    title: "Register — CSC 201 · Recursion clinic",
    rows: [ROW, ABSENT],
    loading: false,
    failed: false,
    onRetry: () => {},
    corrections: 0,
    staged: null,
    reason: "",
    saving: false,
    saveFailed: null,
    onStage: () => {},
    onReason: () => {},
    onSave: () => {},
    onDone: () => {},
    ...over,
  })
}

function propsOf(el: ReactElement): Record<string, unknown> {
  return el.props as Record<string, unknown>
}

function childrenOf(el: ReactElement): ReactNode[] {
  const children = propsOf(el).children as ReactNode

  return Array.isArray(children) ? children : [children]
}

function text(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return `${node}`
  if (Array.isArray(node)) return node.map(text).join("")
  if (!isValidElement(node)) return ""

  return childrenOf(node).map(text).join("")
}

function all(node: ReactNode, into: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) {
    for (const child of node) all(child, into)

    return into
  }

  if (!isValidElement(node)) return into

  into.push(node)

  for (const child of childrenOf(node)) all(child, into)

  return into
}

/** Every control with this label, in row order. */
function controls(tree: ReactElement, label: string): ReactElement[] {
  return all(tree).filter((el) => el.type === "button" && text(el) === label)
}

function inputs(tree: ReactElement): ReactElement[] {
  return all(tree).filter((el) => el.type === "input")
}

describe("the register, as the room recorded it (IP:802-840)", () => {
  it("draws the four drawn columns", () => {
    const shown = renderToStaticMarkup(card())

    expect(shown).toContain("STUDENT")
    expect(shown).toContain("IN THE ROOM")
    expect(shown).toContain("RECORDED")
    expect(shown).toContain("CORRECT TO")
  })

  it("draws the machine's figure beside each student", () => {
    const shown = renderToStaticMarkup(card())

    expect(shown).toContain("Adaeze Okafor")
    expect(shown).toContain("UNILAG/2023/41207")
    expect(shown).toContain("48m of 52m")
    // Nobody the room never saw is given a nought.
    expect(shown).toContain("—")
  })

  it("says what the correction does, before any is made (IP:807)", () => {
    expect(renderToStaticMarkup(card())).toContain(
      "Correct a row and the correction is logged with your name beside the machine&#x27;s figure."
    )
  })
})

describe("a correction stages on the chip and waits for its reason", () => {
  it("offers no reason field until a chip has been pressed", () => {
    expect(inputs(card())).toHaveLength(0)
    expect(controls(card(), "Save")).toHaveLength(0)
  })

  it("stages the chip rather than saving on it", () => {
    const onStage = vi.fn()
    const onSave = vi.fn()

    const chip = controls(card({ onStage, onSave }), "ABSENT")[0]!

    ;(propsOf(chip).onClick as () => void)()

    expect(onStage).toHaveBeenCalledWith(41, "ABSENT")
    expect(onSave).not.toHaveBeenCalled()
  })

  it("opens the reason field on THAT row and nowhere else", () => {
    const staged = card({ staged: { studentId: 41, to: "ABSENT" } })

    expect(inputs(staged)).toHaveLength(1)
    expect(propsOf(inputs(staged)[0]!).placeholder).toBe(
      "Reason — required, goes to the log"
    )
  })
})

describe("Save is disabled without a reason", () => {
  const staged = { studentId: 41, to: "ABSENT" } as const

  it("is disabled and muted with no reason typed", () => {
    const save = controls(card({ staged, reason: "" }), "Save")[0]!

    expect(propsOf(save).disabled).toBe(true)
    expect(propsOf(save).style).toMatchObject({
      background: "var(--line-strong)",
      color: "var(--txt4)",
      cursor: "default",
    })
  })

  it("is disabled on a reason made only of spaces", () => {
    // The server trims and refuses one, so a Save that could send it would be
    // a control that looked ready for a 422.
    expect(
      propsOf(controls(card({ staged, reason: "   " }), "Save")[0]!).disabled
    ).toBe(true)
  })

  it("refuses the click as well as looking refused", () => {
    // `disabled` is the browser's affordance, not a guarantee: a test that
    // only read the attribute would pass on a handler that fired anyway.
    const onSave = vi.fn()
    const save = controls(card({ staged, reason: " ", onSave }), "Save")[0]!

    ;(propsOf(save).onClick as () => void)()

    expect(propsOf(save).disabled).toBe(true)
    expect(onSave).not.toHaveBeenCalled()
  })

  it("refuses a second click while the first save is still in flight", () => {
    // Two PUTs for one correction both claim to have replaced the machine's
    // verdict; the second replaced the first correction.
    const onSave = vi.fn()
    const save = controls(
      card({ staged, reason: "Bad line", saving: true, onSave }),
      "Save"
    )[0]!

    ;(propsOf(save).onClick as () => void)()

    expect(onSave).not.toHaveBeenCalled()
  })

  it("is live once a reason is there", () => {
    const onSave = vi.fn()
    const save = controls(
      card({ staged, reason: "Came in on a bad line", onSave }),
      "Save"
    )[0]!

    expect(propsOf(save).disabled).toBe(false)
    expect(propsOf(save).style).toMatchObject({
      background: "var(--accent)",
      color: "#fff",
    })
    ;(propsOf(save).onClick as () => void)()
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it("is disabled while the save it already sent is in flight", () => {
    expect(
      propsOf(
        controls(card({ staged, reason: "Bad line", saving: true }), "Save")[0]!
      ).disabled
    ).toBe(true)
  })
})

describe("what the register says about itself", () => {
  it("counts this session's corrections only once there is one (IP:2846)", () => {
    expect(renderToStaticMarkup(card())).not.toContain("this session")
    expect(renderToStaticMarkup(card({ corrections: 2 }))).toContain(
      "2 corrections this session"
    )
  })

  it("names the corrector on the row they changed", () => {
    const shown = renderToStaticMarkup(
      card({
        rows: [{ ...ROW, status: "ABSENT", correctedBy: "Femi Adeyemi" }],
      })
    )

    expect(shown).toContain("Corrected by Femi Adeyemi")
    // The machine's own figure never leaves the row it was overruled on.
    expect(shown).toContain("48m of 52m")
  })

  it("draws no author for a verdict carried in from a hand-marked slot", () => {
    // source null with nobody named: a human decided it, but not here.
    expect(
      renderToStaticMarkup(
        card({ rows: [{ ...ROW, source: null, correctedBy: null }] })
      )
    ).not.toContain("Corrected by")
  })

  it("says a refused save changed nothing, and keeps the chip staged", () => {
    const refused = card({
      staged: { studentId: 41, to: "ABSENT" },
      reason: "Bad line",
      saveFailed: "The correction was not saved.",
    })

    expect(renderToStaticMarkup(refused)).toContain(
      "The correction was not saved."
    )
    // The reason the lecturer typed is still there to press Save on again.
    expect(inputs(refused)).toHaveLength(1)
  })
})

describe("the standard treatments a table takes", () => {
  it("says it is loading, and draws no rows while it is", () => {
    const shown = renderToStaticMarkup(card({ loading: true, rows: [] }))

    expect(shown).toContain("Loading…")
    expect(shown).not.toContain("Adaeze Okafor")
  })

  it("offers the read again when it failed", () => {
    const onRetry = vi.fn()
    const failed = card({ failed: true, rows: [] })

    expect(renderToStaticMarkup(failed)).toContain(
      "The register could not be loaded."
    )
    ;(
      propsOf(
        controls(card({ failed: true, rows: [], onRetry }), "Try again")[0]!
      ).onClick as () => void
    )()
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it("says a class took no register, rather than drawing an empty roster", () => {
    // Wave 1's evidence gate: no provider delivery writes no rows at all.
    expect(renderToStaticMarkup(card({ rows: [] }))).toContain(
      "no register taken yet"
    )
  })
})

/** The table's own ENDED rows, and the link into the register. */
const CLASSES: LiveClass[] = [
  {
    course: "CSC 201",
    title: "Trees and heaps",
    when: "Tomorrow · 10:00",
    dur: "1h",
    host: "",
    status: "SCHEDULED",
    att: null,
    present: "",
  },
  {
    course: "CSC 201",
    title: "Recursion clinic",
    when: "26 Aug · 10:00",
    dur: "1h",
    host: "",
    status: "ENDED",
    att: 82,
    present: "968 of 1,180",
  },
  {
    course: "CSC 305",
    title: "Deadlock detection lab brief",
    when: "21 Aug · 14:00",
    dur: "1h",
    host: "",
    status: "ENDED",
    att: null,
    present: "",
  },
]

function table(
  over: { classes?: LiveClass[]; onOpenRegister?: (i: number) => void } = {}
): ReactElement {
  return LiveClasses({
    classes: over.classes ?? CLASSES,
    onSchedule: () => {},
    ...(over.onOpenRegister === undefined
      ? {}
      : { onOpenRegister: over.onOpenRegister }),
  })
}

describe("Open register, on the rows that have one (IP:764)", () => {
  it("offers it on the ENDED rows and not the one still to come", () => {
    expect(
      controls(table({ onOpenRegister: () => {} }), "Open register")
    ).toHaveLength(2)
  })

  it("offers it on an ENDED row with no figure at all", () => {
    // A register whose every row is EXCUSED has no percentage AND every one
    // of its rows is still correctable — withholding the link would make it
    // unreachable.
    const unmeasured = controls(
      table({ classes: [CLASSES[2]!], onOpenRegister: () => {} }),
      "Open register"
    )

    expect(unmeasured).toHaveLength(1)
  })

  it("offers none on a row that has not finalised, whatever it shows", () => {
    // `LiveClass` lets any row carry a figure, and the register only exists
    // once the class has ended and the window has closed — the server 404s
    // on anything else. The ATTENDANCE cell's own gate would hide the link on
    // today's rows by accident; this pins it to the status.
    const running: LiveClass = {
      ...CLASSES[1]!,
      status: "LIVE",
      att: 60,
      present: "700 of 1,180",
    }

    expect(
      controls(
        table({ classes: [running], onOpenRegister: () => {} }),
        "Open register"
      )
    ).toHaveLength(0)
  })

  it("offers none at all when the surface cannot open one", () => {
    // An admin reading the same table is not the class's host, and the server
    // refuses them. A door onto a 403 is worse than no door.
    expect(controls(table(), "Open register")).toHaveLength(0)
    expect(renderToStaticMarkup(table())).not.toContain("Open register")
  })

  it("opens the register of the class on THAT row, by its position", () => {
    const onOpenRegister = vi.fn()

    for (const link of controls(table({ onOpenRegister }), "Open register")) {
      ;(propsOf(link).onClick as () => void)()
    }

    // The ENDED rows are the second and the third. A row carries no session
    // id, so the index is the whole of the link back to the class — and the
    // wrong index opens the wrong students' evidence.
    expect(onOpenRegister.mock.calls).toEqual([[1], [2]])
  })
})

describe("the ENDED row's own ATTENDANCE cell", () => {
  it("draws the figure and the two counts when the register counted", () => {
    const shown = renderToStaticMarkup(table({ onOpenRegister: () => {} }))

    expect(shown).toContain("82%")
    expect(shown).toContain("968 of 1,180")
  })

  it("draws the em dash and says why, rather than a nought nobody earned", () => {
    const shown = renderToStaticMarkup(
      table({ classes: [CLASSES[2]!], onOpenRegister: () => {} })
    )

    expect(shown).toContain("—")
    expect(shown).toContain("no register taken yet")
    expect(shown).not.toContain("0%")
  })

  it("leaves a class that has not happened with no cell at all", () => {
    const shown = renderToStaticMarkup(
      table({ classes: [CLASSES[0]!], onOpenRegister: () => {} })
    )

    expect(shown).not.toContain("no register taken yet")
    expect(shown).not.toContain("Open register")
  })
})

describe("a saved correction, and the cache the register is read from", () => {
  const SESSION = { id: "s1", course: "CSC 201" }

  const CORRECTED: WireRegisterRow = {
    ...ROW,
    status: "ABSENT",
    source: null,
    correctedBy: "Dr Ngozi Eze",
    reason: "Joined from a lab machine on someone else's account",
    correctedAt: "2026-09-18T11:04:00.000Z",
  }

  /** The app's own client, as Providers.tsx builds it — the 2-minute window. */
  function client(): QueryClient {
    return new QueryClient({
      defaultOptions: { queries: { staleTime: 1000 * 60 * 2 } },
    })
  }

  function spies() {
    return {
      setCorrected: vi.fn(),
      setStaged: vi.fn(),
      setReason: vi.fn(),
      setFailed: vi.fn(),
      onNotice: vi.fn(),
    }
  }

  it("puts the server's row into the register's cache entry, over the old one", () => {
    const qc = client()
    qc.setQueryData(registerKey(SESSION.id), [ROW, ABSENT])

    onCorrectionSaved(qc, SESSION, spies())(CORRECTED)

    // Only the corrected row moves; the colleague beside her is untouched.
    expect(qc.getQueryData(registerKey(SESSION.id))).toEqual([
      CORRECTED,
      ABSENT,
    ])
  })

  it("is still there when the register is reopened inside the stale window", async () => {
    const qc = client()
    const queryFn = vi.fn(async () => [ROW, ABSENT])

    // Open, correct, close, open again — the second mount of the same key.
    await qc.fetchQuery({ queryKey: registerKey(SESSION.id), queryFn })
    onCorrectionSaved(qc, SESSION, spies())(CORRECTED)
    const reopened = await qc.fetchQuery({
      queryKey: registerKey(SESSION.id),
      queryFn,
    })

    // The reopen fetches NOTHING — the rows are two minutes fresh. That is the
    // whole reason the correction has to be written into the cache: without it
    // the lecturer's own correction is drawn away by her next click, while the
    // table behind the modal shows the corrected count.
    expect(queryFn).toHaveBeenCalledTimes(1)
    expect(reopened[0]).toEqual(CORRECTED)
    expect(reopened[0]?.correctedBy).toBe("Dr Ngozi Eze")
  })

  it("writes no cache entry at all when there is nothing cached to correct", () => {
    const qc = client()

    onCorrectionSaved(qc, SESSION, spies())(CORRECTED)

    // An empty array here would be a lie the next mount reads as fresh: on this
    // surface an empty register is the claim that no register was taken.
    expect(qc.getQueryData(registerKey(SESSION.id))).toBeUndefined()
    expect(qc.getQueryState(registerKey(SESSION.id))).toBeUndefined()
  })

  it("leaves another class's register alone", () => {
    const qc = client()
    qc.setQueryData(registerKey("s2"), [ROW, ABSENT])

    onCorrectionSaved(qc, SESSION, spies())(CORRECTED)

    expect(qc.getQueryData(registerKey("s2"))).toEqual([ROW, ABSENT])
  })

  it("keeps the row, clears the staging and rings the bell", () => {
    const qc = client()
    qc.setQueryData(registerKey(SESSION.id), [ROW, ABSENT])
    const on = spies()

    onCorrectionSaved(qc, SESSION, on)(CORRECTED)

    const keep = on.setCorrected.mock.calls[0]?.[0] as (
      c: Record<number, WireRegisterRow>
    ) => Record<number, WireRegisterRow>
    expect(keep({})).toEqual({ [CORRECTED.studentId]: CORRECTED })
    expect(on.setStaged).toHaveBeenCalledWith(null)
    expect(on.setReason).toHaveBeenCalledWith("")
    expect(on.setFailed).toHaveBeenCalledWith(null)
    expect(on.onNotice).toHaveBeenCalledWith(
      correctedNotice(
        CORRECTED.name,
        "ABSENT",
        "CSC 201",
        CORRECTED.reason ?? ""
      )
    )
  })

  it("names the key one way, so the write lands where the read looks", () => {
    expect(registerKey("s1")).toEqual(["live", "sessions", "s1", "register"])
  })
})
