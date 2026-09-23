import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  TASK_TABS,
  cancelTaskConfirm,
  countForTab,
  matchesTab,
  showsNewTask,
  teamDelta,
  teamRowFor,
} from "@/modules/platform-tasks/components/TasksPage"
import type { TeamMetric } from "@/modules/platform-tasks/types"

/**
 * The Tasks page says what the draft says (MI:5953-5967, MI:995-996,
 * MI:6041-6045).
 *
 * Two things had drifted. The tabs were All/Open/Awaiting acceptance/Resolved,
 * which is not the drawn set and has no In progress; and cancelling raised
 * window.prompt for a reason, a native dialog no draft draws and the only
 * place in the console that asks for text outside a drawn field.
 */

function task(status: string) {
  return { status }
}

describe("the drawn tabs", () => {
  it("are the four the draft draws, in its order", () => {
    expect([...TASK_TABS]).toEqual([
      "All",
      "Awaiting acceptance",
      "In progress",
      "Resolved",
    ])
  })
})

describe("which tab a task falls under", () => {
  it("puts everything under All", () => {
    for (const status of [
      "AWAITING_ACCEPTANCE",
      "ACCEPTED",
      "RESOLVED",
      "CANCELLED",
      "UNASSIGNED",
    ]) {
      expect(matchesTab(task(status), "All")).toBe(true)
    }
  })

  it("counts In progress as accepted and not yet resolved", () => {
    expect(matchesTab(task("ACCEPTED"), "In progress")).toBe(true)
    expect(matchesTab(task("AWAITING_ACCEPTANCE"), "In progress")).toBe(false)
    expect(matchesTab(task("RESOLVED"), "In progress")).toBe(false)
  })

  it("leaves a cancelled task out of In progress", () => {
    // Cancelling does not clear accepted_at, so anything re-deriving the
    // status here from the timestamps would file it as work in hand.
    expect(matchesTab(task("CANCELLED"), "In progress")).toBe(false)
    expect(matchesTab(task("CANCELLED"), "Resolved")).toBe(false)
    expect(matchesTab(task("CANCELLED"), "Awaiting acceptance")).toBe(false)
    expect(matchesTab(task("CANCELLED"), "All")).toBe(true)
  })

  it("keeps Awaiting acceptance and Resolved to their own status", () => {
    expect(matchesTab(task("AWAITING_ACCEPTANCE"), "Awaiting acceptance")).toBe(
      true
    )
    expect(matchesTab(task("UNASSIGNED"), "Awaiting acceptance")).toBe(false)
    expect(matchesTab(task("RESOLVED"), "Resolved")).toBe(true)
    expect(matchesTab(task("ACCEPTED"), "Resolved")).toBe(false)
  })
})

describe("the count on each tab", () => {
  const pool = [
    task("AWAITING_ACCEPTANCE"),
    task("AWAITING_ACCEPTANCE"),
    task("ACCEPTED"),
    task("RESOLVED"),
    task("CANCELLED"),
  ]

  it("counts the whole pool, not the tab in view", () => {
    expect(countForTab(pool, "All")).toBe(5)
    expect(countForTab(pool, "Awaiting acceptance")).toBe(2)
    expect(countForTab(pool, "In progress")).toBe(1)
    expect(countForTab(pool, "Resolved")).toBe(1)
  })

  it("is zero rather than blank where a tab has nothing", () => {
    expect(countForTab([], "In progress")).toBe(0)
  })
})

describe("the individual figures beside the team averages", () => {
  const team: TeamMetric[] = [
    {
      id: 7,
      staff: "a.rivera",
      open: 4,
      awaitingAcceptance: 2,
      avgAcceptMinutes: 32,
      avgResolveMinutes: 550,
    },
    {
      id: 9,
      staff: "k.osei",
      open: 3,
      awaitingAcceptance: 1,
      avgAcceptMinutes: 48,
      avgResolveMinutes: 680,
    },
  ]

  it("come from this account's row of the team table", () => {
    expect(teamRowFor(team, "k.osei", "9")?.id).toBe(9)
  })

  it("fall back to the platform user id when the username is absent", () => {
    expect(teamRowFor(team, null, "7")?.staff).toBe("a.rivera")
  })

  it("are undefined for an account with no task in the window", () => {
    expect(teamRowFor(team, "t.banda", "11")).toBeUndefined()
    expect(teamRowFor(undefined, "a.rivera", "7")).toBeUndefined()
  })

  it("never match on an empty username or id", () => {
    expect(teamRowFor(team, "", "")).toBeUndefined()
  })

  it("put the team average in the delta beside them", () => {
    expect(teamDelta(team, "avgAcceptMinutes")).toBe("team 40m")
    expect(teamDelta(team, "avgResolveMinutes")).toBe("team 10h")
  })

  it("say team — rather than team 0 where nothing has completed", () => {
    expect(teamDelta([], "avgAcceptMinutes")).toBe("team —")
  })
})

describe("the cancel confirm", () => {
  it("carries the draft's copy word for word", () => {
    expect(cancelTaskConfirm("TSK-4B2K9P")).toEqual({
      title: "Cancel TSK-4B2K9P?",
      body: "Cancelling writes the cancelled timestamp — status is derived from timestamps, never set by hand. The task keeps its thread and steps, and the assigner is notified.",
      label: "Cancel task",
    })
  })

  it("is not drawn as destructive", () => {
    // The draft passes danger:false — cancelling is reversible in the sense
    // that the thread, the steps and their timestamps all survive it.
    expect(cancelTaskConfirm("TSK-1").danger).toBeUndefined()
  })

  it("asks for nothing to be typed", () => {
    expect(Object.keys(cancelTaskConfirm("TSK-1")).sort()).toEqual([
      "body",
      "label",
      "title",
    ])
  })
})

describe("the source", () => {
  const dir = path.resolve(process.cwd(), "src/modules/platform-tasks")

  function sources(root: string): string[] {
    return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(root, entry.name)

      if (entry.isDirectory()) return sources(full)

      return entry.name.endsWith(".test.ts") ? [] : [full]
    })
  }

  const page = readFileSync(
    path.join(dir, "components/TasksPage.tsx"),
    "utf8"
  ).replace(/\/\*[\s\S]*?\*\//g, "")

  it("raises no native dialog anywhere in the module", () => {
    for (const file of sources(dir)) {
      expect(readFileSync(file, "utf8")).not.toContain("window.prompt")
    }
  })

  it("cancels through the one shared confirm", () => {
    expect(page).toContain('from "@/modules/platform-shared/ConfirmProvider"')
    expect(page).toMatch(
      /await confirm\(cancelTaskConfirm\(task\.reference\)\)/
    )
    expect(page).toMatch(/cancel\.mutate\(\{ id: task\.id \}\)/)
  })

  it("puts Cancel task before Mark resolved, pushed to the right", () => {
    const row = page.slice(
      page.indexOf("Accepted {relDayTimeWat"),
      page.indexOf("Resolution steps")
    )

    const cancelAt = row.indexOf("Cancel task")
    const resolveAt = row.indexOf("Mark resolved")
    const autoAt = row.indexOf('marginLeft: "auto"')

    expect(cancelAt).toBeGreaterThan(-1)
    expect(resolveAt).toBeGreaterThan(cancelAt)
    // margin-left:auto sits on the first of the pair, per the drawing.
    expect(autoAt).toBeGreaterThan(-1)
    expect(autoAt).toBeLessThan(cancelAt)
  })

  it("draws the four stats the draft labels", () => {
    expect(page).toContain('label="Open tasks (you)"')
    expect(page).toContain("${awaitingMine} not yet accepted")
    expect(page).toContain('label="Awaiting acceptance (team)"')
    expect(page).toContain('delta="counts response time"')
    expect(page).toContain('label="Avg time to accept"')
    expect(page).toContain('label="Avg time to resolve"')
  })

  it("asks the API for the whole pool and filters the tabs here", () => {
    expect(page).toContain('useTasks(scope, "")')
    expect(page).toContain("pool.filter((task) => matchesTab(task, tab))")
  })

  it("gives Resolved a window of its own rather than the pool's tail", () => {
    // GET /platform/tasks returns at most 200 rows ordered unresolved-first
    // (PlatformTaskController::index), so a scope holding 200 open tasks
    // carries no resolved row at all. Reading the Resolved tab out of that
    // pool would draw "Resolved 0" and the empty state over real rows.
    expect(page).toMatch(/useTasks\(\s*scope,\s*"resolved"\s*\)/)
    expect(page).toContain(
      'tab === "Resolved" ? resolved : pool.filter((task) => matchesTab(task, tab))'
    )
    expect(page).toContain('label === "Resolved"')
    expect(page).toContain("resolved.length")
  })

  it("filters that window through matchesTab too", () => {
    // The endpoint's "resolved" is "has a resolved timestamp", which a task
    // cancelled after it was ticked off still has.
    expect(page).toMatch(
      /\(resolvedData\?\.data \?\? \[\]\)\.filter\(\(task\) =>\s*matchesTab\(task, "Resolved"\)\s*\)/
    )
    expect(matchesTab(task("CANCELLED"), "Resolved")).toBe(false)
  })

  it("gates the in-progress controls on the derived status", () => {
    // The action row and the add-a-step field. Cancelling clears no
    // timestamp, so "accepted and not resolved" is still true of a cancelled
    // task: the old gate offered it Cancel task, which 409s, and Mark
    // resolved, which does not — writing resolved_at on cancelled work and
    // feeding it into the avg-time-to-resolve figure this page prints.
    expect(page.match(/mine && task\.status === "ACCEPTED"/g)).toHaveLength(2)
    expect(page).not.toMatch(/mine && task\.acceptedAt && !task\.resolvedAt/)
  })
})

describe('the "New task" header button', () => {
  /*
    Bundle 70 answer 1 (README:1599-1601), drawn at MI:1038-1044: the accent
    button sits in the My Tasks header and is SHOWN only with tasks.manage —
    not disabled beside a MissingPermissionBanner, because an empty header is
    the reader's normal rather than a refusal.

    The suite is node-only and holds no JSX (vitest.config.ts), so the gate is
    proved on the exported predicate the component renders through, and the
    three things a render test would look at — that the label is drawn once,
    that it is drawn INSIDE the gate, and that nothing stands in its place —
    are read out of the source. Comments are stripped first so prose about a
    banner cannot pass for a banner.
  */

  const SOURCE = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-tasks/components/TasksPage.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")

  const ROW =
    '<div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>'

  /** The header row, from the drawn flex row down to the stat strip. */
  const HEADER = SOURCE.slice(
    SOURCE.indexOf(ROW),
    SOURCE.indexOf('boxShadow: "var(--shadow-card)"')
  )

  const GATE_AT = HEADER.indexOf("{canRaise && (")

  /** The gated control alone — everything from the gate to the end of the row. */
  const BUTTON = HEADER.slice(GATE_AT)

  it("asks for tasks.manage and for nothing else", () => {
    const asked: string[] = []

    showsNewTask((permission) => {
      asked.push(permission)

      return false
    })

    expect(asked).toEqual(["tasks.manage"])
  })

  it("shows the control to an account holding tasks.manage", () => {
    const held = ["tasks.read", "tasks.manage"]

    expect(showsNewTask((permission) => held.includes(permission))).toBe(true)
  })

  it("withholds it from an account that only reads the queue", () => {
    const held = ["tasks.read"]

    expect(showsNewTask((permission) => held.includes(permission))).toBe(false)
    expect(showsNewTask(() => false)).toBe(false)
  })

  it("wraps the header in the drawn flex row", () => {
    // MI:1038 — display:flex; align-items:flex-start; gap:12px.
    expect(SOURCE).toContain(ROW)
    expect(GATE_AT).toBeGreaterThan(-1)
  })

  it("leaves the h1 and the sub-line exactly as they were", () => {
    const flat = HEADER.replace(/\s+/g, " ")

    expect(flat).toContain("> My Tasks </h1>")
    expect(flat).toContain(
      "Tickets and escalations assigned to you · accepting starts your response clock, and whoever assigned it sees whether you have"
    )
    // Both still sit in the inner div, ahead of the button.
    expect(HEADER.indexOf("My Tasks")).toBeLessThan(GATE_AT)
    expect(HEADER.indexOf("Tickets and escalations")).toBeLessThan(GATE_AT)
  })

  it("labels it the drawn string, character for character, once", () => {
    // MI:1044. Nowhere else in the page — the import and the state are
    // NewTaskDialog and newTask, neither of which is the drawn label.
    expect(SOURCE.match(/New task/g)).toHaveLength(1)
    expect(BUTTON).toContain("New task")
  })

  it("draws the button only inside the gate", () => {
    expect(HEADER.indexOf("New task")).toBeGreaterThan(GATE_AT)
    expect(HEADER.indexOf("<button")).toBeGreaterThan(GATE_AT)
  })

  it("puts no banner and no disabled control in the withheld case", () => {
    // The ruling's whole point: without tasks.manage the header holds the h1
    // and the sub-line and nothing else.
    expect(SOURCE).not.toContain("MissingPermissionBanner")
    expect(BUTTON).not.toContain("disabled")
    expect(BUTTON).not.toContain("var(--line-strong)")
  })

  it("is a real button, so the product-wide focus ring reaches it", () => {
    expect(BUTTON).toMatch(/<button\s+type="button"/)
    expect(BUTTON).not.toContain('outline: "none"')
  })

  it("carries the drawn geometry", () => {
    // MI:1044, declaration for declaration.
    for (const decl of [
      'marginLeft: "auto"',
      'background: "var(--accent)"',
      'color: "#fff"',
      "fontSize: 12.5",
      "fontWeight: 500",
      'padding: "9px 16px"',
      "borderRadius: 10",
      'whiteSpace: "nowrap"',
    ]) {
      expect(BUTTON).toContain(decl)
    }
  })

  it("opens the composer, mounted only while it is open", () => {
    expect(BUTTON).toContain("onClick={() => setNewTask(true)}")
    expect(SOURCE).toContain(
      'import { NewTaskDialog } from "@/modules/platform-tasks/components/NewTaskDialog"'
    )
    expect(SOURCE).toContain(
      "{newTask && <NewTaskDialog onClose={() => setNewTask(false)} />}"
    )
    // Mounted once and conditionally — a fresh mount is what clears the draft
    // between raises, as the draft's nkOpen does (MI:6103).
    expect(SOURCE.match(/<NewTaskDialog/g)).toHaveLength(1)
  })
})
