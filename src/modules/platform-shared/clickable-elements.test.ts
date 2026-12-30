import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

import { afterEach, describe, expect, it, vi } from "vitest"

/**
 * README:1419 (bundle 65 #8, second clause) — "buttons are real buttons to a
 * keyboard."
 *
 * The product-wide sweep, plus the app-router sites it found that nobody else
 * holds: the grade report's expandable row, the role card's own press, and
 * the role menu's dismiss backdrop. It lands here because this slice runs
 * last of the three, and because this is where the file-agnostic sweeps
 * already live (apostrophe-sweep, escape-overlays, confirm-sweep).
 *
 * A clickable `div`/`span`/`li`/`tr`/`td` is not automatically a bug. Three
 * different things are drawn that way in this product, and the ruling only
 * reaches the first:
 *
 *   A CONTROL — a row, a step, a card that does something when you press it.
 *     The ruling is exactly about these, and the answer is the shape the ten
 *     already-operable sites share: role, a tab stop, and a key handler that
 *     takes Enter and Space. Nothing here is asked to become a real <button>
 *     element: a `<tr>` cannot be one without leaving the table, which is why
 *     the shipped precedent (BillingShell.tsx:123) is a `<tr role="button">`.
 *
 *   A BACKDROP — the full-bleed layer whose whole job is to catch the click
 *     that lands outside an overlay. Its keyboard answer is Escape, which
 *     Q114 gave it; an Enter-to-dismiss would be inventing a control nobody
 *     drew, and a tab stop on an invisible layer is worse than none. These
 *     stay divs, and this suite holds them to staying divs.
 *
 *   A CONTAINER GUARD — the dialog panel under the backdrop, carrying nothing
 *     but `onClick={(e) => e.stopPropagation()}` so a press inside the dialog
 *     is not a press on the backdrop. Not a control either: no tabIndex, no
 *     action of its own, and every control inside it is already a real
 *     <button> whose Enter or Space arrives as a bubbling click.
 *
 * So the sweep classifies before it judges, and each class is named file by
 * file below. The lists can shrink; nothing can join one by accident.
 *
 * ON READING THE TREE RATHER THAN A LIST: a sweep told which files to look at
 * says nothing about the next clickable div anybody draws, which is the whole
 * reason the ruling needed a sweep and not eleven edits.
 *
 * The suite is node-only and holds no JSX (vitest.config.ts), so the three
 * behavioural sections at the bottom read the shipped handlers out of their
 * own source and call them. Re-typing them here would pass while the files
 * rotted.
 */

/* --------------------------------------------------------------- the scan */

const ROOT = process.cwd()

/** Every .tsx under a tree. Suites are not rendered surfaces. */
function tsxFiles(dir: string): string[] {
  const found: string[] = []

  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)

    if (statSync(full).isDirectory()) found.push(...tsxFiles(full))
    else if (full.endsWith(".tsx") && !full.endsWith(".test.tsx")) {
      found.push(full)
    }
  }

  return found
}

/**
 * The end of an opening tag: the first `>` at brace depth 0 that is not inside
 * a string, a template, a `//` comment or a `/* *\/` one.
 *
 * The comment cases are not hypothetical. TSX allows a `//` comment between
 * JSX attributes, and the sibling slices of this one used that to explain
 * their guards — in prose that says "a real <button>". A scanner that stops at
 * the first bare `>` cuts those tags off before their `onKeyDown` and reports
 * the three learn panels as unguarded, which is the one false red this sweep
 * must not ship. Two more sites (SetupStepper's stepper) were invisible to the
 * naive version for the same reason.
 */
function endOfTag(source: string, from: number): number {
  let depth = 0

  for (let i = from; i < source.length; i++) {
    const c = source[i]

    if (c === "/" && source[i + 1] === "/") {
      const nl = source.indexOf("\n", i)
      if (nl === -1) return source.length - 1
      i = nl
      continue
    }

    if (c === "/" && source[i + 1] === "*") {
      i = source.indexOf("*/", i + 2) + 1
      continue
    }

    if (c === '"' || c === "'" || c === "`") {
      i += 1
      while (i < source.length && source[i] !== c) {
        if (source[i] === "\\") i += 1
        i += 1
      }
      continue
    }

    if (c === "{") depth += 1
    else if (c === "}") depth -= 1
    else if (c === ">" && depth === 0) return i
  }

  return source.length - 1
}

/**
 * Every `<div|span|li|tr|td>` opening tag in a file, attributes and all —
 * including the `motion.` ones.
 *
 * `<motion.div>` is a div. framer-motion forwards every DOM prop it does not
 * consume to the element it renders, so a clickable `motion.div` reaches the
 * keyboard exactly as a clickable `div` does, and the ruling reaches it the
 * same way. A pattern anchored on `<div` never matches it — after `<` comes
 * `m` — and this product draws four clickable ones. Two are backdrops; two
 * are controls, and one of those is the role card whose own primary action
 * this slice converts. Left out, they would be permanently invisible to the
 * sweep and this file's `src/app` assertion below would be false.
 */
function openingTags(source: string): Array<{ tag: string; at: number }> {
  const tags: Array<{ tag: string; at: number }> = []
  const starts = /<(?:motion\.)?(?:div|span|li|tr|td)\b/g
  let start: RegExpExecArray | null

  while ((start = starts.exec(source)) !== null) {
    const end = endOfTag(source, start.index)
    tags.push({ tag: source.slice(start.index, end + 1), at: start.index })
  }

  return tags
}

/**
 * An attribute's expression, brace-balanced.
 *
 * A lazy match to the first `}` would cut an arrow with a block body in half
 * and read the wrong handler off it.
 */
function attribute(tag: string, name: string): string | null {
  const at = tag.indexOf(`${name}={`)
  if (at === -1) return null

  let depth = 0
  const from = at + name.length + 1

  for (let i = from; i < tag.length; i++) {
    if (tag[i] === "{") depth += 1
    else if (tag[i] === "}" && --depth === 0) return tag.slice(from + 1, i)
  }

  return null
}

type Clickable = {
  file: string
  line: number
  role: string | null
  tabbable: boolean
  keys: string | null
  click: string
  fullBleed: boolean
}

function clickables(): Clickable[] {
  const found: Clickable[] = []

  for (const tree of ["src/modules", "src/app"]) {
    for (const file of tsxFiles(path.join(ROOT, tree))) {
      const source = readFileSync(file, "utf8")

      for (const { tag, at } of openingTags(source)) {
        const click = attribute(tag, "onClick")
        if (click === null) continue

        const role = /role="([^"]*)"/.exec(tag)

        found.push({
          file: path.relative(ROOT, file).split(path.sep).join("/"),
          line: source.slice(0, at).split("\n").length,
          role: role === null ? null : role[1],
          tabbable: /tabIndex=/.test(tag),
          keys: attribute(tag, "onKeyDown"),
          click: click.replace(/\s+/g, " ").trim(),
          // Drawn as an inline `inset: 0` on the console and portal surfaces,
          // and as Tailwind's `inset-0` on the app-router ones. Same layer.
          fullBleed: /\binset:\s*0\b/.test(tag) || /\binset-0\b/.test(tag),
        })
      }
    }
  }

  return found.sort((a, b) =>
    a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)
  )
}

const CLICKABLES = clickables()

const where = (c: Clickable) => `${c.file}:${c.line}`

/* ---------------------------------------------------------- the three sets */

/** A panel that does nothing but keep a press off the backdrop. */
const isContainerGuard = (c: Clickable) =>
  (c.role === "dialog" || c.role === "presentation") &&
  !c.tabbable &&
  /^\(\s*\w+\s*\)\s*=>\s*\w+\.stopPropagation\(\)$/.test(c.click)

/** A full-bleed layer that dismisses what is drawn over it. */
const isBackdrop = (c: Clickable) => c.fullBleed && !isContainerGuard(c)

/** Everything else: something a person presses to make something happen. */
const isControl = (c: Clickable) => !isContainerGuard(c) && !isBackdrop(c)

/**
 * The seven container guards, each named so the class cannot quietly grow.
 *
 * W5-A11Y-2-BUTTONS-LEARN and W5-A11Y-2-BUTTONS-PORTAL gave all seven a key
 * handler in the same wave as this sweep. That handler is forward symmetry —
 * Enter and Space stopped where the click is stopped — not a fix for a live
 * defect, and this list is what keeps a new panel from being waved through as
 * one of them.
 */
const CONTAINER_GUARDS = [
  "src/modules/learn/components/HandoutPaySheet.tsx",
  "src/modules/learn/components/HandoutReceipt.tsx",
  "src/modules/learn/components/JoinLiveClass.tsx",
  "src/modules/learn/components/MediaViewer.tsx",
  "src/modules/learn/components/QuizRunner.tsx",
  "src/modules/portal/components/Grading.tsx",
  "src/modules/portal/components/Modal.tsx",
  "src/modules/portal/components/Results.tsx",
  "src/modules/portal/components/Results.tsx",
]

/**
 * The controls that are NOT yet keyboard-operable, named one by one.
 *
 * Not exceptions to the ruling — each of these is a control that ought to
 * take Enter and Space by it. None was in the thirteen this wave measured,
 * none is in any wave-5 slice's file list (InstitutionsView.tsx is held open
 * by W5-CONTACT-REGISTRY-FE for unrelated work), and converting them from
 * here would be editing another slice's tree mid-wave. The list is the record
 * of what is left; the sweep below refuses anything that is not on it, so it
 * can shrink and nothing can be added to it by accident.
 *
 * The audit row is the newest name and the reason `openingTags` was widened:
 * it is a `motion.div` log row that opens the log-detail modal, so it was
 * invisible both to the scan that scoped this ruling and to the first cut of
 * this sweep. Naming it is what makes the `src/app` assertion below true.
 */
const OUTSTANDING_CONTROLS = [
  "src/app/(dashboard)/admin/(routes)/audit/_components/AuditGroupedView.tsx:135",
  "src/modules/academics/_components/academic-year/components/SetupStepper.tsx:81",
  "src/modules/academics/_components/academic-year/components/SetupStepper.tsx:122",
  /*
   * RE-INDEXED, NOT NEWLY EXEMPTED — B144 §B6 added one import line to this
   * file and every line below it moved by one. The control is the same
   * `onClick={onOpen}` row on the institutions table that was acknowledged
   * here before, and it is still bare.
   *
   * That this list is keyed by LINE NUMBER is the fragility: any edit above a
   * named control re-points its entry, and the guard then reports the same
   * defect twice — once as unlisted and once as gone. The two halves caught it
   * correctly, which is the design working; it is the maintenance that is
   * expensive. Worth replacing with a content key.
   *
   * RE-INDEXED AGAIN at B163, 777 -> 871: the drawer's three read states
   * added a loader above this row. Twice now for the same reason, which is
   * the case for the content key rather than against the guard.
   *
   * AND A THIRD TIME, 871 -> 882: MI:705's OWNER column. The control is
   * unchanged — it is the same `<div onClick={onOpen}>` row wrapper, verified
   * against HEAD before this line was moved — and an import plus a composed
   * cell above it pushed it down eleven lines.
   *
   * Three re-indexes, none of them a real finding. The guard is right about
   * the control and wrong about how it names it: a line number is an
   * identifier that every unrelated edit invalidates, so this list reports a
   * failure whenever the file grows ABOVE a known gap. The content key the
   * note above asks for would end it, and after a third occurrence that is
   * worth doing rather than noting again.
   */
  "src/modules/institutions/components/InstitutionsView.tsx:882",
  "src/modules/institutions/drawer/BulkImportTab.tsx:178",
]

/**
 * Controls that carry the whole shape — role, tab stop, key handler — and
 * still answer only Enter.
 *
 * This one is a survey correction, not a known gap. The scan that scoped this
 * ruling counted the notification row among the ten sites that were already
 * fully keyboard-operable, because it looked only for the presence of an
 * onKeyDown. `(e) => e.key === "Enter" && handleClick()` is not what a real
 * button does: a button fires on Space too, and this row announces itself as
 * one and then ignores the key. So it is a live instance of exactly the
 * defect README:1419 names.
 *
 * It is named rather than fixed because the file is in no wave-5 slice's list
 * and already fails `prettier --check` at HEAD, unmodified — so the one-line
 * fix cannot be landed without either reddening the format check or
 * reformatting a file this slice has no business reformatting. Naming it here
 * is what stops it being counted as compliant a third time.
 */
const ENTER_ONLY = [
  "src/modules/notifications/components/NotificationItem.tsx:45",
]

describe("every clickable element is classified before it is judged", () => {
  it("finds clickables by reading both trees, not by being told", () => {
    // If this ever collapses the suite asserts nothing, which is the one
    // failure a green run would hide.
    expect(CLICKABLES.length).toBeGreaterThanOrEqual(50)
    expect(CLICKABLES.some((c) => c.file.startsWith("src/app/"))).toBe(true)
    expect(CLICKABLES.some((c) => c.file.startsWith("src/modules/"))).toBe(true)
  })

  it("sees past a // comment inside an opening tag", () => {
    // The three learn panels carry their explanation between the attributes,
    // and that prose contains a bare `>`. Read naively they look unguarded.
    const guards = CLICKABLES.filter(
      (c) => c.file === "src/modules/learn/components/QuizRunner.tsx"
    ).filter(isContainerGuard)

    expect(guards).toHaveLength(1)
    expect(guards[0]?.keys).not.toBeNull()
  })

  it("puts every clickable in exactly one of the three classes", () => {
    for (const c of CLICKABLES) {
      const classes = [isControl(c), isBackdrop(c), isContainerGuard(c)].filter(
        Boolean
      )

      expect({ at: where(c), classes: classes.length }).toEqual({
        at: where(c),
        classes: 1,
      })
    }
  })
})

describe("controls are real buttons to a keyboard (README:1419)", () => {
  const controls = () => CLICKABLES.filter(isControl)

  it("gives every control a role, a tab stop and a key handler", () => {
    const bare = controls()
      .filter((c) => c.role === null || !c.tabbable || c.keys === null)
      .map(where)
      .filter((at) => !OUTSTANDING_CONTROLS.includes(at))

    expect(bare).toEqual([])
  })

  it("makes every key handler answer both Enter and Space", () => {
    const deaf = controls()
      .filter((c) => c.keys !== null)
      .filter((c) => !/"Enter"/.test(c.keys ?? "") || !/" "/.test(c.keys ?? ""))
      .map(where)
      .filter((at) => !ENTER_ONLY.includes(at))

    expect(deaf).toEqual([])
  })

  it("still answers Enter where it answers nothing else yet", () => {
    // The exemption above is for the missing Space, not for the whole
    // handler: a row that lost Enter as well would have to fail somewhere.
    for (const at of ENTER_ONLY) {
      const control = controls().find((c) => where(c) === at)

      expect(control?.keys ?? "").toContain('"Enter"')
    }
  })

  it("names every control it has not reached, and no others", () => {
    const here = new Set(controls().map(where))
    const gone = [...OUTSTANDING_CONTROLS, ...ENTER_ONLY].filter(
      (at) => !here.has(at)
    )

    // A name left here after its control went would be an exemption for
    // nothing, covering whatever took the line.
    expect(gone).toEqual([])
  })

  it("names every app-router control and which of them is operable", () => {
    // Exhaustive over the shell this slice owns, so it states something
    // true rather than something true of the sites the scanner happened to
    // see: the audit row below is the one src/app control still bare, and it
    // is named in OUTSTANDING_CONTROLS above with the reason.
    const mine = controls().filter((c) => c.file.startsWith("src/app/"))

    expect(
      mine.map((c) => [where(c), c.role, c.tabbable, c.keys !== null])
    ).toEqual([
      [
        "src/app/(dashboard)/admin/(routes)/audit/_components/AuditGroupedView.tsx:135",
        null,
        false,
        false,
      ],
      [
        "src/app/(dashboard)/admin/(routes)/configurations/roles/components/PermissionPicker.tsx:127",
        "button",
        true,
        true,
      ],
      [
        "src/app/(dashboard)/admin/(routes)/configurations/roles/components/RoleCard.tsx:69",
        "button",
        true,
        true,
      ],
      [
        "src/app/(dashboard)/director/(routes)/grades/page.tsx:285",
        "button",
        true,
        true,
      ],
    ])
  })

  it("converts the two this slice owns", () => {
    const converted = controls()
      .filter((c) => c.role === "button" && c.tabbable && c.keys !== null)
      .map(where)

    expect(converted).toContain(
      "src/app/(dashboard)/director/(routes)/grades/page.tsx:285"
    )
    expect(converted).toContain(
      "src/app/(dashboard)/admin/(routes)/configurations/roles/components/RoleCard.tsx:69"
    )
  })
})

describe("backdrops stay the divs they are drawn as", () => {
  const backdrops = () => CLICKABLES.filter(isBackdrop)

  it("finds the ones this product draws", () => {
    expect(backdrops().length).toBeGreaterThanOrEqual(30)
  })

  it("gives none of them a button role or a tab stop", () => {
    // The exception the brief asks for, stated as what a backdrop may not
    // become rather than as a list of files that may stay broken.
    const promoted = backdrops()
      .filter((c) => c.role === "button" || c.tabbable)
      .map(where)

    expect(promoted).toEqual([])
  })

  it("dismisses on a click, which is what makes it a backdrop", () => {
    const inert = backdrops()
      .filter((c) => c.click.length === 0)
      .map(where)

    expect(inert).toEqual([])
  })
})

describe("container guards are guards, not controls", () => {
  const guards = () => CLICKABLES.filter(isContainerGuard)

  it("is the nine panels named here and no others", () => {
    expect(guards().map((c) => c.file)).toEqual(CONTAINER_GUARDS)
  })

  it("takes no tab stop, because a panel is not something you press", () => {
    expect(
      guards()
        .filter((c) => c.tabbable)
        .map(where)
    ).toEqual([])
  })

  it("keeps the key handler its two slices put there", () => {
    expect(
      guards()
        .filter((c) => c.keys === null)
        .map(where)
    ).toEqual([])
  })

  it("never preventDefaults, so a field inside can still take a space", () => {
    for (const guard of guards()) {
      expect({
        at: where(guard),
        pd: /preventDefault/.test(guard.keys ?? ""),
      }).toEqual({ at: where(guard), pd: false })
    }
  })

  it("leaves Escape alone, so the overlay still closes on it", () => {
    for (const guard of guards()) {
      expect({
        at: where(guard),
        esc: /Escape/.test(guard.keys ?? ""),
      }).toEqual({ at: where(guard), esc: false })
    }
  })
})

/* ------------------------------------------- the grade report's expander */

const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8")

const GRADES = read("src/app/(dashboard)/director/(routes)/grades/page.tsx")
const ROLE_CARD = read(
  "src/app/(dashboard)/admin/(routes)/configurations/roles/components/RoleCard.tsx"
)

type Press = { key: string; preventDefault: () => void }

const press = (key: string): Press => ({ key, preventDefault: vi.fn() })

/**
 * The row's shipped `onKeyDown`, as a callable.
 *
 * Nothing can be mounted here, so the handler is sliced out of the file and
 * evaluated with the two names it closes over supplied as parameters. What
 * runs below is the characters that ship.
 */
function rowKeyDown(toggleExpand: (id: number) => void, studentId: number) {
  const tag = GRADES.slice(GRADES.indexOf("className={`et-row"))
  const handler = attribute(tag, "onKeyDown")

  expect(handler).not.toBeNull()

  const built = new Function("toggleExpand", "r", `return (${handler})`)(
    toggleExpand,
    { studentId }
  ) as (e: Press) => void

  return built
}

describe("the grade report row opens from the keyboard (README:1419)", () => {
  it.each(["Enter", " "])("expands the row on %j", (key) => {
    const toggleExpand = vi.fn()

    rowKeyDown(toggleExpand, 4102)(press(key))

    expect(toggleExpand).toHaveBeenCalledTimes(1)
    expect(toggleExpand).toHaveBeenCalledWith(4102)
  })

  it("opens the same row the click opens, not a different one", () => {
    // Both paths take the record's own id: a handler that closed over the
    // loop variable instead would expand the last row in the report.
    expect(GRADES).toContain("onClick={() => toggleExpand(r.studentId)}")

    const toggleExpand = vi.fn()

    rowKeyDown(toggleExpand, 77)(press("Enter"))

    expect(toggleExpand).toHaveBeenCalledWith(77)
  })

  it("stops Space scrolling the report out from under the press", () => {
    const event = press(" ")

    rowKeyDown(vi.fn(), 1)(event)

    expect(event.preventDefault).toHaveBeenCalledTimes(1)
  })

  it.each(["Escape", "Tab", "a", "Spacebar", "ArrowDown"])(
    "leaves %j alone",
    (key) => {
      const toggleExpand = vi.fn()
      const event = press(key)

      rowKeyDown(toggleExpand, 1)(event)

      expect(toggleExpand).not.toHaveBeenCalled()
      expect(event.preventDefault).not.toHaveBeenCalled()
    }
  )

  it("says which rows are open, so the row is not a silent toggle", () => {
    expect(GRADES).toContain("aria-expanded={isOpen}")
  })
})

/* ------------------------------------------------ the role card's own press */

type Target = Record<string, never>
type CardPress = Press & { target: Target; currentTarget: Target }

const CARD: Target = {}
const NESTED_BUTTON: Target = {}

const cardPress = (key: string, target: Target = CARD): CardPress => ({
  key,
  target,
  currentTarget: CARD,
  preventDefault: vi.fn(),
})

/**
 * The card's shipped `onKeyDown`, as a callable — same reason as the row
 * above: what runs here is the characters that ship.
 *
 * The first `<motion.div` in the file is the card itself; `endOfTag` bounds
 * the read to that one opening tag so a later handler could not be picked up
 * by accident.
 */
function cardKeyDown(onView: (role: unknown) => void, role: unknown) {
  const at = ROLE_CARD.indexOf("<motion.div")

  expect(at).toBeGreaterThan(-1)

  const handler = attribute(
    ROLE_CARD.slice(at, endOfTag(ROLE_CARD, at) + 1),
    "onKeyDown"
  )

  expect(handler).not.toBeNull()

  return new Function("onView", "role", `return (${handler})`)(
    onView,
    role
  ) as (e: CardPress) => void
}

describe("the role card opens from the keyboard (README:1419)", () => {
  it.each(["Enter", " "])("views the role on %j", (key) => {
    const onView = vi.fn()
    const role = { id: 9, name: "Bursar" }

    cardKeyDown(onView, role)(cardPress(key))

    expect(onView).toHaveBeenCalledTimes(1)
    expect(onView).toHaveBeenCalledWith(role)
  })

  it("opens the same role the click opens, not a different one", () => {
    expect(ROLE_CARD).toContain("onClick={() => onView(role)}")

    const onView = vi.fn()
    const role = { id: 41 }

    cardKeyDown(onView, role)(cardPress("Enter"))

    expect(onView).toHaveBeenCalledWith(role)
  })

  it("stops Space scrolling the page out from under the press", () => {
    const event = cardPress(" ")

    cardKeyDown(vi.fn(), {})(event)

    expect(event.preventDefault).toHaveBeenCalledTimes(1)
  })

  it.each(["Escape", "Tab", "a", "Spacebar", "ArrowDown"])(
    "leaves %j alone",
    (key) => {
      const onView = vi.fn()
      const event = cardPress(key)

      cardKeyDown(onView, {})(event)

      expect(onView).not.toHaveBeenCalled()
      expect(event.preventDefault).not.toHaveBeenCalled()
    }
  )

  it.each(["Enter", " "])(
    "leaves %j on a button inside the card to that button",
    (key) => {
      // The menu trigger, Edit and Delete are real <button>s whose keydown
      // bubbles to the card. Acting on it here — and above all calling
      // preventDefault() — would cancel the button's own activation and open
      // the role instead of pressing what was focused.
      const onView = vi.fn()
      const event = cardPress(key, NESTED_BUTTON)

      cardKeyDown(onView, {})(event)

      expect(onView).not.toHaveBeenCalled()
      expect(event.preventDefault).not.toHaveBeenCalled()
    }
  )

  it("is the card that takes the tab stop, not the footer affordance", () => {
    // "View ›" is drawn in the footer as a hover affordance and is not a
    // control of its own; the card is the thing you press.
    const card = CLICKABLES.find(
      (c) =>
        c.file.endsWith("roles/components/RoleCard.tsx") &&
        c.click === "() => onView(role)"
    )

    expect(card).toBeDefined()
    expect(isControl(card as Clickable)).toBe(true)
    expect(card?.role).toBe("button")
    expect(card?.tabbable).toBe(true)
  })
})

/* ----------------------------------------------- the role menu's dismissal */

const effects = vi.hoisted(() => ({ cleanups: [] as Array<() => void> }))

/** useEffect, run inline: nothing renders here, so the real one never fires. */
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>()

  return {
    ...actual,
    useEffect: (run: () => void | (() => void)) => {
      const cleanup = run()
      if (typeof cleanup === "function") effects.cleanups.push(cleanup)
    },
  }
})

type KeyListener = (event: KeyboardEvent) => void

const listeners = new Set<KeyListener>()

Object.defineProperty(globalThis, "document", {
  configurable: true,
  writable: true,
  value: {
    addEventListener: (type: string, listener: KeyListener) => {
      if (type === "keydown") listeners.add(listener)
    },
    removeEventListener: (type: string, listener: KeyListener) => {
      if (type === "keydown") listeners.delete(listener)
    },
  },
})

function pressKey(key: string): void {
  for (const listener of [...listeners]) {
    listener({ key, isComposing: false } as unknown as KeyboardEvent)
  }
}

const { useEscape } = await import("@/modules/learn/useEscape")

afterEach(() => {
  for (const cleanup of effects.cleanups.splice(0)) cleanup()
  listeners.clear()
})

/**
 * The card's shipped `useEscape(…)` arguments, evaluated.
 *
 * Read out of the file for the same reason as the row handler above: a
 * re-typed call would keep passing after the real one was changed or dropped.
 */
function roleMenuEscape(setMenuOpen: (open: boolean) => void, open: boolean) {
  // The call, paren-balanced: `setMenuOpen(false)` closes a paren of its own,
  // so the first `)` after the name is not the end of the call.
  const from = ROLE_CARD.lastIndexOf("useEscape(") + "useEscape(".length

  expect(from).toBeGreaterThan("useEscape(".length - 1)

  let depth = 1
  let i = from

  while (depth > 0 && i < ROLE_CARD.length) {
    if (ROLE_CARD[i] === "(") depth += 1
    if (ROLE_CARD[i] === ")") depth -= 1
    i += 1
  }

  expect(depth).toBe(0)

  const args = ROLE_CARD.slice(from, i - 1)

  return new Function("setMenuOpen", "menuOpen", `return [${args}]`)(
    setMenuOpen,
    open
  ) as [() => void, boolean]
}

/*
 * Not a render: useEffect is mocked above, so the call below runs the hook's
 * body directly rather than mounting anything.
 */

describe("the role card's menu closes on Escape (README:1419)", () => {
  it("is wired to the hook every other overlay uses", () => {
    expect(ROLE_CARD).toContain(
      'import { useEscape } from "@/modules/learn/useEscape"'
    )
    expect(ROLE_CARD).not.toContain("addEventListener")
  })

  it("closes the open menu on an Escape keydown, exactly once", () => {
    const setMenuOpen = vi.fn()
    const [close, active] = roleMenuEscape(setMenuOpen, true)

    expect(active).toBe(true)

    useEscape(close, active)
    pressKey("Escape")

    expect(setMenuOpen).toHaveBeenCalledTimes(1)
    expect(setMenuOpen).toHaveBeenCalledWith(false)
  })

  it("listens for nothing while the menu is shut", () => {
    const setMenuOpen = vi.fn()
    const [close, active] = roleMenuEscape(setMenuOpen, false)

    expect(active).toBe(false)

    useEscape(close, active)
    pressKey("Escape")

    expect(listeners.size).toBe(0)
    expect(setMenuOpen).not.toHaveBeenCalled()
  })

  it.each(["Enter", " ", "Tab", "a"])("ignores %j", (key) => {
    const setMenuOpen = vi.fn()
    const [close] = roleMenuEscape(setMenuOpen, true)

    useEscape(close, true)
    pressKey(key)

    expect(setMenuOpen).not.toHaveBeenCalled()
  })

  it("leaves the backdrop a plain div with its click intact", () => {
    // The dismiss layer itself takes no role and no tab stop: Escape is the
    // keyboard's answer to it, and an invisible tab stop would be a worse one.
    const backdrop = CLICKABLES.find(
      (c) => c.file.endsWith("roles/components/RoleCard.tsx") && c.fullBleed
    )

    expect(backdrop).toBeDefined()
    expect(isBackdrop(backdrop as Clickable)).toBe(true)
    expect(backdrop?.role).toBeNull()
    expect(backdrop?.tabbable).toBe(false)
    expect(backdrop?.click).toContain("setMenuOpen(false)")
  })
})
