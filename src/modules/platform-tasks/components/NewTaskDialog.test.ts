import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  DOW_LABELS,
  INSTITUTION_HIT_CAP,
  PRIORITY_LABELS,
  TIME_CHIPS,
  adminMeta,
  assignableHits,
  canCreate,
  ctaLabel,
  dueChipLabel,
  dueNote,
  dueReceipt,
  initials,
  institutionHits,
  monthCells,
  monthLabel,
  moreLine,
  newTaskPayload,
  shiftMonth,
  taskReceipt,
} from "@/modules/platform-tasks/components/NewTaskDialog"
import { TASK_PRIORITIES } from "@/modules/platform-tasks/types"
import type { AssignableAdmin } from "@/modules/platform-tasks/types"
import type { Institution } from "@/modules/institutions/types"

/**
 * The New task composer — bundle 70 (README:1599-1631), drawn at MI:927-1032
 * and MI:6084-6175.
 *
 * The suite is node-only and holds no JSX (vitest.config.ts), so the copy and
 * the decisions are asserted on the exported functions the component renders
 * through, and the drawn ORDER of the fields is read out of the source — the
 * ruling's answer 2 is that the order is the decision flow, and an order is a
 * property of the file, not of a function.
 */

const admin = (id: number, name: string, role: string): AssignableAdmin => ({
  id,
  name,
  role,
})

/** Only the three fields the picker reads; the row itself is much wider. */
const tenant = (id: number, name: string): Institution =>
  ({ id, name, status: "ACTIVE" }) as unknown as Institution

const DIRECTORY = [
  admin(1, "A. Rivera", "owner"),
  admin(2, "K. Mensah", "support, billing"),
  admin(3, "t.okonkwo", "read_only"),
]

/* ------------------------------------------------------------- the source */

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-tasks/components/NewTaskDialog.tsx"
  ),
  "utf8"
)
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^\s*\/\/.*$/gm, "")

describe("the fields are drawn in the ruled order (README:1602-1607)", () => {
  // "Dialog order = decision flow: title → description → assignee →
  // priority → institution → resolve-by." The order is the answer, so it is
  // what is pinned.
  const ORDER = [
    ">Title<",
    "Description",
    "Assign to",
    ">Priority<",
    "Institution it concerns",
    "Resolve-by",
  ]

  it("puts every drawn label in the file", () => {
    for (const label of ORDER) expect(SOURCE).toContain(label)
  })

  it("draws them in the decision flow, not some other flow", () => {
    const at = ORDER.map((label) => SOURCE.indexOf(label))

    expect(at).toEqual([...at].sort((a, b) => a - b))
  })

  it("carries each field's drawn qualifier", () => {
    expect(SOURCE).toContain("· optional")
    expect(SOURCE).toContain(
      "· tasks are internal — leave unassigned and it sits in the fleet"
    )
    expect(SOURCE).toContain("· optional — leave empty and the task is")
    expect(SOURCE).toContain("· optional · WAT")
  })

  it("carries the drawn prompts and the dialog's own two lines", () => {
    expect(SOURCE).toContain("New task")
    expect(SOURCE).toContain(
      "Internal work for the team — the assignee accepts it with a timeline"
    )
    expect(SOURCE).toContain(
      'placeholder="e.g. Reconcile UNILAG\'s September invoices"'
    )
    expect(SOURCE).toContain(
      'placeholder="What done looks like, links, context"'
    )
    expect(SOURCE).toContain('placeholder="Search platform admins…"')
    expect(SOURCE).toContain('placeholder="Search all institutions…"')
  })

  it("sends no steps[], though the endpoint validates one (answer 4)", () => {
    expect(SOURCE).not.toContain("steps")
  })
})

/* ----------------------------------------------------------------- the CTA */

describe("the CTA", () => {
  it("is inert at two characters and armed at three (README:1631)", () => {
    expect(canCreate("")).toBe(false)
    expect(canCreate("ab")).toBe(false)
    expect(canCreate("abc")).toBe(true)
  })

  it("counts the trimmed title, not the whitespace around it", () => {
    expect(canCreate("  ab  ")).toBe(false)
    expect(canCreate("  abc  ")).toBe(true)
  })

  it("relabels with an assignee (answer 5)", () => {
    expect(ctaLabel(null)).toBe("Create task")
    expect(ctaLabel(DIRECTORY[0]!)).toBe("Create & assign")
  })

  it("is drawn inert in the muted pair the canvas uses", () => {
    expect(SOURCE).toContain('armed ? "var(--accent)" : "var(--line-strong)"')
    expect(SOURCE).toContain('armed ? "#fff" : "var(--txt4)"')
  })
})

/* ------------------------------------------------------------ the assignee */

describe("the assignee dropdown (answer 5)", () => {
  it("matches on the name and on the role, case-insensitively", () => {
    expect(assignableHits(DIRECTORY, "rivera").map((a) => a.id)).toEqual([1])
    expect(assignableHits(DIRECTORY, "BILLING").map((a) => a.id)).toEqual([2])
    expect(assignableHits(DIRECTORY, "read_only").map((a) => a.id)).toEqual([3])
  })

  it("offers the whole directory before anything is typed, uncapped", () => {
    const wide = Array.from({ length: 20 }, (_, i) =>
      admin(i + 1, `admin ${i}`, "support")
    )

    expect(assignableHits(wide, "")).toHaveLength(20)
    expect(assignableHits(wide, "   ")).toHaveLength(20)
    // The six-hit cap belongs to the institution picker, not to this one.
    expect(assignableHits(wide, "support").length).toBeGreaterThan(
      INSTITUTION_HIT_CAP
    )
  })

  it("draws the ruled line when nothing matches", () => {
    expect(assignableHits(DIRECTORY, "nobody")).toEqual([])
    expect(SOURCE).toContain(
      "Nobody matches — only admins holding tasks.read can be"
    )
    expect(SOURCE).toContain("assigned.")
  })

  it("holds that line back until the directory has answered", () => {
    // An empty array is a real answer; a request still in flight, or one that
    // failed, is not — and the drawn line over either would be a claim about
    // a list nobody has seen. Nothing is drawn for a failed fetch, so nothing
    // is said.
    expect(SOURCE).toContain(
      "admins.length === 0 &&\n                !directory.isPending &&\n                !directory.isError"
    )
    expect(SOURCE).toContain(
      "hits.length === 0 && !tenants.isPending && !tenants.isError"
    )
  })

  it("writes the hit's meta as the role plus the permission (MI:6116)", () => {
    expect(adminMeta(DIRECTORY[0]!)).toBe("owner · holds tasks.read")
    // Several roles arrive already joined, and are shown as they arrive —
    // role names are lower-case identifiers and are not title-cased here.
    expect(adminMeta(DIRECTORY[1]!)).toBe("support, billing · holds tasks.read")
  })

  it("always has something to put in the initials circle", () => {
    expect(initials("A. Rivera")).toBe("AR")
    expect(initials("t.okonkwo")).toBe("TO")
    // The fallback name the endpoint sends for an account with no first or
    // last name is the raw username, so a single word still slices.
    expect(initials("ops")).toBe("O")
  })

  it("has no email path at all (answer 5)", () => {
    expect(SOURCE.toLowerCase()).not.toContain("email")
  })
})

/* --------------------------------------------------------- the institution */

describe("the institution picker (README:1604-1606)", () => {
  const seven = Array.from({ length: 7 }, (_, i) => tenant(i + 1, `Uni ${i}`))

  it("shows six and counts the rest", () => {
    const { hits, more } = institutionHits(seven)

    expect(hits).toHaveLength(INSTITUTION_HIT_CAP)
    expect(more).toBe(1)
    expect(moreLine(more)).toBe("and 1 more — keep typing to narrow")
  })

  it("counts every match in the estate, not the tail of one page", () => {
    // The endpoint returns six rows and says how many matched; the line has
    // to speak for the estate, which is the whole reason it exists.
    const { hits, more } = institutionHits(seven.slice(0, 6), 214)

    expect(hits).toHaveLength(6)
    expect(moreLine(more)).toBe("and 208 more — keep typing to narrow")
  })

  it("adds no line when everything matching is on screen", () => {
    expect(institutionHits(seven.slice(0, 3), 3).more).toBe(0)
  })

  it("never reports a negative remainder from a stale total", () => {
    expect(institutionHits(seven, 2).more).toBe(1)
  })

  it("draws the pinned line and the empty line as ruled", () => {
    expect(SOURCE).toContain("this task is pinned to the tenant")
    expect(SOURCE).toContain(
      "No institution matches — the task can stay estate-wide."
    )
  })

  it("asks the endpoint for exactly the drawn cap", () => {
    expect(SOURCE).toContain("perPage: INSTITUTION_HIT_CAP")
  })
})

/* ------------------------------------------------------------ the priority */

describe("the priority chips (README:1629-1630)", () => {
  it("offers three, and never creates at LOW (B67-13)", () => {
    expect([...TASK_PRIORITIES]).toEqual(["URGENT", "HIGH", "NORMAL"])
    expect(Object.keys(PRIORITY_LABELS)).not.toContain("LOW")
  })

  it("carries the meaning, not just the name", () => {
    expect(PRIORITY_LABELS.URGENT).toBe("URGENT — drop other work")
    expect(PRIORITY_LABELS.HIGH).toBe("HIGH — this week")
    expect(PRIORITY_LABELS.NORMAL).toBe("NORMAL")
  })
})

/* ----------------------------------------------------------- the resolve-by */

describe("the resolve-by calendar (README:1607-1609)", () => {
  it("is Monday-first", () => {
    expect([...DOW_LABELS]).toEqual(["MO", "TU", "WE", "TH", "FR", "SA", "SU"])

    // 1 Sep 2026 is a Tuesday, so one blank stands before it.
    const cells = monthCells(2026, 8, "2026-09-21")
    const first = cells.findIndex((cell) => cell.day !== null)

    expect(first).toBe(1)
    expect(cells[first]?.label).toBe("1")
    expect(cells).toHaveLength(1 + 30)
  })

  it("starts February 2026 under Sunday's column, six blanks in", () => {
    const cells = monthCells(2026, 1, "2026-09-21")

    expect(cells.findIndex((cell) => cell.day !== null)).toBe(6)
    expect(cells).toHaveLength(6 + 28)
  })

  it("makes past days inert and leaves today and after live", () => {
    const cells = monthCells(2026, 8, "2026-09-21")
    const on = (label: string) => cells.find((cell) => cell.label === label)

    expect(on("20")?.past).toBe(true)
    expect(on("21")?.past).toBe(false)
    expect(on("22")?.past).toBe(false)
  })

  it("reads that day on the Lagos clock, never the browser's", () => {
    // A `getDate()` here would grey out a day that has not passed in Lagos.
    expect(SOURCE).not.toMatch(
      /\.get(Date|Day|Month|FullYear|Hours|Minutes|Seconds)\(\)/
    )
    expect(SOURCE).toContain("todayWat()")
  })

  it("offers the four WAT chips, noon by default", () => {
    expect([...TIME_CHIPS]).toEqual(["09:00", "12:00", "15:00", "18:00"])
    expect(SOURCE).toContain('export const DEFAULT_TIME = "12:00"')
  })

  it("relabels the chip once a day is picked", () => {
    expect(dueChipLabel(null, "12:00")).toBe("Pick date & time…")
    expect(dueChipLabel("2026-09-21", "09:00")).toBe("21 Sep · 09:00 WAT")
  })

  it("steps the months and carries the year at the ends", () => {
    expect(monthLabel({ year: 2026, month: 8 })).toBe("SEP 2026")
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({
      year: 2027,
      month: 0,
    })
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({
      year: 2025,
      month: 11,
    })
  })
})

describe("the line beneath states the choice both ways (answer 3)", () => {
  it("says what a resolve-by does", () => {
    expect(dueNote(true, "A. Rivera")).toBe(
      "With a resolve-by, A. Rivera accepts in one click — the deadline is yours, and their response clock runs against it."
    )
  })

  it("says what leaving it off does", () => {
    expect(dueNote(false, "A. Rivera")).toBe(
      "Without one, A. Rivera picks their own timeline when they accept — that choice is what starts their clock."
    )
  })

  it("falls back to the assignee where nobody is picked (MI:6161-6162)", () => {
    expect(dueNote(true, null)).toContain("With a resolve-by, the assignee ")
    expect(dueNote(false, null)).toContain("Without one, the assignee ")
    expect(dueNote(false, "")).toContain("Without one, the assignee ")
  })
})

/* ------------------------------------------------------------- the payload */

describe("what goes on the wire", () => {
  const draft = {
    title: "  Reconcile invoices  ",
    body: "",
    priority: "NORMAL" as const,
    assignee: null,
    institution: null,
    resolveBy: null,
  }

  it("carries no steps key, though POST /platform/tasks validates one", () => {
    // Answer 4 rules steps out of the composer: they stay the assignee's.
    const payload = newTaskPayload({
      ...draft,
      assignee: DIRECTORY[0]!,
      institution: tenant(9, "University of Lagos"),
      resolveBy: "2026-09-21T11:00:00.000Z",
    })

    expect("steps" in payload).toBe(false)
    expect(Object.keys(payload).sort()).toEqual([
      "assignedTo",
      "priority",
      "resolveBy",
      "tenantId",
      "title",
    ])
  })

  it("trims the title and leaves the empty optionals off entirely", () => {
    const payload = newTaskPayload(draft)

    expect(payload).toEqual({ title: "Reconcile invoices", priority: "NORMAL" })
    expect("body" in payload).toBe(false)
    expect("assignedTo" in payload).toBe(false)
    expect("tenantId" in payload).toBe(false)
    expect("resolveBy" in payload).toBe(false)
  })

  it("sends a description that was written", () => {
    expect(newTaskPayload({ ...draft, body: "  links  " }).body).toBe("links")
  })

  it("posts the picked ids", () => {
    const payload = newTaskPayload({
      ...draft,
      assignee: DIRECTORY[1]!,
      institution: tenant(12, "Kaduna Polytechnic"),
    })

    expect(payload.assignedTo).toBe(2)
    expect(payload.tenantId).toBe(12)
  })

  it("reads the resolve-by off the WAT wall clock", () => {
    expect(SOURCE).toContain("instantWat(dueDay, dueTime)")
  })
})

/* ------------------------------------------------------------- the receipt */

describe("the raiser's receipt (README:1615-1620, MI:6166-6174)", () => {
  it("names the assignee, the deadline and the one-click accept", () => {
    expect(
      taskReceipt({
        reference: "TSK-4512",
        title: "Reconcile UNILAG's September invoices",
        institution: null,
        assignee: "A. Rivera",
        due: "21 Sep · 12:00 WAT",
      })
    ).toBe(
      "TSK-4512 — “Reconcile UNILAG's September invoices” assigned to A. Rivera · resolve by 21 Sep · 12:00 WAT · one-click accept · they've been notified"
    )
  })

  it("swaps the clause where there is no resolve-by", () => {
    expect(
      taskReceipt({
        reference: "TSK-4512",
        title: "Reconcile invoices",
        institution: null,
        assignee: "A. Rivera",
        due: null,
      })
    ).toBe(
      "TSK-4512 — “Reconcile invoices” assigned to A. Rivera · they pick a timeline on accepting · they've been notified"
    )
  })

  it("says where an unassigned task sits", () => {
    expect(
      taskReceipt({
        reference: "TSK-4512",
        title: "Reconcile invoices",
        institution: null,
        assignee: null,
        due: "21 Sep · 12:00 WAT",
      })
    ).toBe(
      "TSK-4512 — “Reconcile invoices” created unassigned · it sits in the fleet queue until someone takes it"
    )
  })

  it("appends the institution where one was pinned (MI:6169)", () => {
    expect(
      taskReceipt({
        reference: "TSK-4512",
        title: "Reconcile invoices",
        institution: "University of Lagos",
        assignee: null,
        due: null,
      })
    ).toBe(
      "TSK-4512 — “Reconcile invoices” for University of Lagos created unassigned · it sits in the fleet queue until someone takes it"
    )
  })

  it("speaks the due in the words the composer just showed", () => {
    expect(dueReceipt(null, "12:00")).toBeNull()
    expect(dueReceipt("2026-09-21", "18:00")).toBe("21 Sep · 18:00 WAT")
  })

  it("goes out down the module's one receipt path", () => {
    // useCreateTask toasts and invalidates the bell, like every other task
    // mutation; the composer supplies the sentence because only it knows the
    // display name it offered and the institution it pinned.
    expect(SOURCE).toContain("useCreateTask")
    expect(SOURCE).toContain("receipt: (task: PlatformTask) =>")
  })
})

/* -------------------------------------------------------------- dismissing */

describe("Cancel discards with no confirm (answer 7)", () => {
  it("asks nothing and raises no native dialog", () => {
    expect(SOURCE).not.toContain("confirm(")
    expect(SOURCE).not.toContain("ConfirmProvider")
    expect(SOURCE).not.toContain("window.prompt")
  })

  it("closes straight from the button, the backdrop and the key", () => {
    expect(SOURCE).toContain("onClick={onClose}")
    expect(SOURCE).toContain("useEscape(onClose)")
  })

  it("keeps the backdrop the div it is drawn as", () => {
    // Its keyboard answer is Escape, above — not a tab stop on an invisible
    // layer.
    const backdrop = SOURCE.slice(
      SOURCE.indexOf("<div\n        onClick={onClose}")
    ).slice(0, 220)

    expect(backdrop).toContain("inset: 0")
    expect(backdrop).not.toContain("tabIndex")
    expect(backdrop).not.toContain('role="button"')
  })
})
