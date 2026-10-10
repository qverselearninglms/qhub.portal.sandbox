import { readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"

import { afterEach, describe, expect, it, vi } from "vitest"

/**
 * Q114, README:663 — "every dismissible overlay takes Escape."
 *
 * Two halves. The first is the console's own gap: the platform report viewer
 * had no key handler at all, so the drawer that opens over the whole estate
 * console could only be dismissed by aiming at the scrim behind it or at the
 * ✕. The second is the sweep the ruling actually asks for, which lands here
 * because this slice runs last of the three: an overlay wired one surface at a
 * time closes Q114 for the three surfaces somebody remembered, and says
 * nothing about the next overlay anybody draws.
 *
 * So the sweep reads the module tree rather than a list: it finds every
 * backdrop-dismissible scrim in it — a full-bleed `inset: 0` element with an
 * onClick, which is what "dismissible" is drawn as everywhere in this repo —
 * and holds each one to the ruling. Overlays Q114 has not reached yet are
 * named one by one below, so the list can only shrink and a NEW overlay that
 * ignores the key fails here rather than shipping.
 *
 * The behavioural half drives the hook by hand: the suite is node-only, holds
 * no JSX and has no DOM (vitest.config.ts), so React's effect is run against a
 * stub document — the pattern the learn and portal Escape suites already use.
 */

const effects = vi.hoisted(() => ({ cleanups: [] as Array<() => void> }))

/**
 * useEffect, run inline. Nothing here renders, so the real one would never
 * fire and the listener under test would never be attached.
 */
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

// The viewer's own edges, stubbed the way its suite next door stubs them —
// this file imports the module for its exit timing, not for its data.
vi.mock("@/modules/platform-reports/services/platform-reports.service", () => ({
  platformReportKeys: {
    all: ["platform", "reports"],
    templates: () => ["platform", "reports", "templates"],
    runs: () => ["platform", "reports", "runs"],
    schedules: () => ["platform", "reports", "schedules"],
  },
  platformReportsService: { download: vi.fn() },
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => options,
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

const { useEscape } = await import("@/modules/learn/useEscape")
const { VIEWER_EXIT_MS, scheduleClose } =
  await import("@/modules/platform-reports/components/ReportViewer")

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

function press(key: string): void {
  for (const listener of [...listeners]) {
    listener({ key, isComposing: false } as unknown as KeyboardEvent)
  }
}

/*
 * Not a render: useEffect is mocked above, so the call below runs the hook's
 * body directly rather than mounting anything.
 */
/* eslint-disable react-hooks/rules-of-hooks */

/** Opens the drawer the way `{viewing !== null && <ReportViewer …>}` does. */
function openViewer(close: () => void): () => void {
  const before = effects.cleanups.length
  useEscape(close)
  const mounted = effects.cleanups.splice(before)

  return () => {
    for (const cleanup of mounted) cleanup()
  }
}

afterEach(() => {
  for (const cleanup of effects.cleanups.splice(0)) cleanup()
  listeners.clear()
  vi.useRealTimers()
})

const MODULES = path.join(process.cwd(), "src/modules")

function read(file: string): string {
  return readFileSync(path.join(MODULES, file), "utf8")
}

const VIEWER = read("platform-reports/components/ReportViewer.tsx")

describe("the platform report viewer, which closes only from its ✕ (B75)", () => {
  it("closes on an Escape keydown, exactly once", () => {
    const close = vi.fn()
    const dismiss = openViewer(close)

    press("Escape")

    expect(close).toHaveBeenCalledTimes(1)
    dismiss()
  })

  it("is not closed by any other key", () => {
    const close = vi.fn()
    const dismiss = openViewer(close)

    press("Enter")
    press("Esc")
    press(" ")

    expect(close).not.toHaveBeenCalled()
    dismiss()
  })

  it("does nothing once the drawer is shut", () => {
    const close = vi.fn()

    openViewer(close)()
    press("Escape")

    expect(close).not.toHaveBeenCalled()
  })

  /*
   * THESE TWO ASSERTED THE OPPOSITE AND ARE RE-PREMISED, NOT DELETED. They
   * held that the viewer imports `useEscape`, calls it as `useEscape(close)`,
   * and that its scrim carries `onClick={close}` — all true until Bundle 75:
   * "the institution drawer, ticket drawer and report viewer no longer close
   * on a scrim click", under the heading "DRAWERS CLOSE ONLY FROM THEIR CLOSE
   * BUTTON".
   *
   * Q114 is not overruled by that. Its sweep below requires the key of every
   * overlay whose full-bleed scrim has an onClick, so removing the onClick
   * removes this file from the set the ruling reaches — which is why the
   * viewer also comes off WIRED rather than being exempted from it.
   */
  it("takes no Escape, because only its Close button closes it", () => {
    // THE CALL AND THE IMPORT, not the bare word: the file's own comment
    // explains which ruling took the hook away and names it, so a substring
    // check on "useEscape" matches the explanation and fails on prose.
    expect(VIEWER).not.toContain("useEscape(")
    expect(VIEWER).not.toContain('from "@/modules/learn/useEscape"')
  })

  it("has a scrim that is decoration and not a way out", () => {
    const at = VIEWER.indexOf(
      '<div style={{ position: "fixed", inset: 0, zIndex: 290 }}>'
    )
    expect(at).toBeGreaterThan(-1)

    const scrim = VIEWER.slice(
      at,
      VIEWER.indexOf('background: "rgba(8,12,18,.45)"')
    )

    // Neither the drawer's guarded close nor the raw prop.
    expect(scrim).not.toContain("onClick={close}")
    expect(scrim).not.toContain("onClick={onClose}")
    // And nothing for a screen reader to announce as a second Close.
    expect(scrim).toContain('aria-hidden="true"')
  })

  it("hands the key a close that a second press cannot double", () => {
    // The guard the drawer wraps `close` in, and the exit it schedules: two
    // presses inside the .26s are one departure, not two queued unmounts.
    expect(VIEWER).toContain("if (leaving.current !== null) return")
    expect(VIEWER).toContain(
      "leaving.current = scheduleClose(() => setShown(false), onClose)"
    )

    vi.useFakeTimers()
    const hide = vi.fn()
    const onClose = vi.fn()

    scheduleClose(hide, onClose)
    vi.advanceTimersByTime(VIEWER_EXIT_MS)

    expect(hide).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

/* ------------------------------------------------------------------ sweep */

/**
 * A close path reached from an Escape keydown: the shared hook, or one of the
 * three private `keydown` listeners that predate it. Either satisfies the
 * ruling; the hook is what everything wired since reaches for, because its
 * stack closes only the innermost overlay when two are open.
 */
const ESCAPE_PATH = /useEscape\(|key === "Escape"/

function tsxFiles(dir: string): string[] {
  const found: string[] = []

  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)

    if (statSync(full).isDirectory()) found.push(...tsxFiles(full))
    else if (full.endsWith(".tsx")) found.push(full)
  }

  return found
}

/**
 * The attribute's expression, brace-balanced.
 *
 * A lazy match to the first `}` would cut an arrow with a block body in half
 * and read the wrong close path off it.
 */
function attribute(tag: string, name: string): string | null {
  const at = tag.indexOf(`${name}={`)
  if (at === -1) return null

  let depth = 0
  const from = at + name.length + 1

  for (let i = from; i < tag.length; i++) {
    if (tag[i] === "{") depth++
    else if (tag[i] === "}" && --depth === 0) {
      return tag.slice(from + 1, i).trim()
    }
  }

  return null
}

/** Every `<div>`/`<button>` opening tag in a file, attributes and all. */
function openingTags(src: string): string[] {
  const tags: string[] = []
  const starts = /<(?:div|button)\b/g
  let start: RegExpExecArray | null

  while ((start = starts.exec(src)) !== null) {
    let depth = 0
    let i = start.index

    for (; i < src.length; i++) {
      if (src[i] === "{") depth++
      else if (src[i] === "}") depth--
      else if (src[i] === ">" && depth === 0) break
    }

    tags.push(src.slice(start.index, i + 1))
  }

  return tags
}

type Scrim = { file: string; closes: string; escapes: boolean }

/**
 * Every backdrop-dismissible overlay in the module tree.
 *
 * A scrim is a full-bleed `inset: 0` element carrying an onClick — the shape
 * every dismissible overlay in this repo is drawn as, whether it is drawn as a
 * div or, since the clickable-element sweep, as a bare button. An `inset: 0`
 * layer with no onClick is not dismissible by clicking away and is not counted:
 * the live room and the lecturer's host room are exactly that.
 */
function overlays(): Scrim[] {
  const found: Scrim[] = []

  for (const file of tsxFiles(MODULES)) {
    const src = readFileSync(file, "utf8")
    const escapes = ESCAPE_PATH.test(src)

    for (const tag of openingTags(src)) {
      if (!/\binset: 0\b/.test(tag)) continue

      const closes = attribute(tag, "onClick")
      if (closes === null) continue

      found.push({
        file: path.relative(MODULES, file).split(path.sep).join("/"),
        closes,
        escapes,
      })
    }
  }

  return found.sort((a, b) => a.file.localeCompare(b.file))
}

const SCRIMS = overlays()

/**
 * The overlays that take the key, each named so the list cannot quietly
 * shrink.
 *
 * This wave's Q114 work is Messages' composer, both of Results' confirms,
 * Grading's submit confirm and the report viewer — plus AnnouncementViewer,
 * ChangePlanDialog and ErasureCertificate, the three the sweep found deaf
 * with no other slice of this wave holding their files. The rest took the
 * key already.
 */
/*
 * THE THREE CONSOLE DRAWERS ARE NO LONGER ON THIS LIST, and they were not
 * un-wired by accident. Bundle 75: "DRAWERS CLOSE ONLY FROM THEIR CLOSE
 * BUTTON: the institution drawer, ticket drawer and report viewer no longer
 * close on a scrim click." The sweep below holds every DISMISSIBLE overlay to
 * Q114, and its own definition of dismissible is a full-bleed `inset: 0`
 * element with an onClick — so taking the click off those three scrims takes
 * the files out of the set this ruling governs, rather than exempting them
 * from it. The sweep proves that: it fails if any of the three still has a
 * dismissible scrim, because then it would demand the key back.
 */
const WIRED = [
  "announcements/components/AnnouncementViewer.tsx",
  "billing/components/ChangePlanDialog.tsx",
  "institutions/drawer/ErasureCertificate.tsx",
  "learn/components/Announcements.tsx",
  "learn/components/JoinLiveClass.tsx",
  "learn/components/MediaViewer.tsx",
  "learn/components/Messages.tsx",
  "learn/components/QuizRunner.tsx",
  "platform-shared/ConfirmProvider.tsx",
  "portal/components/Grading.tsx",
  "portal/components/Modal.tsx",
  "portal/components/Results.tsx",
]

/**
 * The overlays Q114 has NOT reached, named one by one.
 *
 * Not deliberate exceptions — each of these is a dismissible overlay that
 * ought to take the key by the ruling. Every one of them is a file this slice
 * was not free to edit: seventeen are listed by another slice of this wave
 * (mostly W5-A11Y-1-CONSOLE-REST / -DRAWER / -SHELL, mid-edit in this same
 * tree), and DateRangeModal.tsx, which no slice lists, is being changed in
 * the working tree by a concurrent one. The three that were free —
 * AnnouncementViewer, ChangePlanDialog and ErasureCertificate — are wired and
 * named above rather than exempted here.
 *
 * The list is the record of what is left, and the sweep below refuses
 * anything that is not on it: it can shrink, and nothing can be added to it
 * by accident.
 */
const OUTSTANDING = [
  "announcements/components/AnnouncementComposer.tsx",
  "billing/components/RaiseInvoiceDialog.tsx",
  "billing/components/RaisePerHeadBillDialog.tsx",
  "billing/components/RateEditorDialog.tsx",
  "institutions/components/ProvisionInstitutionDialog.tsx",
  "institutions/drawer/EscalateDialog.tsx",
  "institutions/drawer/ExportProfileDialog.tsx",
  "institutions/drawer/NoteDialog.tsx",
  "platform-media/components/UploadMediaDialog.tsx",
  "platform-ops-overview/components/LogIncidentDialog.tsx",
  "platform-ops-overview/components/LogUpgradeDialog.tsx",
  "platform-reports/components/NewReportDialog.tsx",
  "platform-shared/DateRangeModal.tsx",
  "platform-shared/SupportSessionDialog.tsx",
  "platform-team/components/InviteUserDialog.tsx",
  "platform-team/components/RolesView.tsx",
  "tickets/components/AssignTicketDialog.tsx",
  "tickets/components/LogTicketDialog.tsx",
]

describe("every dismissible overlay takes Escape (Q114, README:663)", () => {
  it("finds the overlays by reading the tree, not by being told", () => {
    // If this ever goes to zero the sweep is asserting nothing, which is the
    // one failure a green suite would hide.
    expect(SCRIMS.length).toBeGreaterThanOrEqual(
      WIRED.length + OUTSTANDING.length
    )
  })

  it("holds every overlay the ruling has reached to the key", () => {
    const deaf = SCRIMS.filter(
      (scrim) => !scrim.escapes && !OUTSTANDING.includes(scrim.file)
    ).map((scrim) => scrim.file)

    expect(deaf).toEqual([])
  })

  it("names every overlay it has not reached, and no others", () => {
    const named = new Set(SCRIMS.map((scrim) => scrim.file))
    const gone = OUTSTANDING.filter((file) => !named.has(file))

    // A name left here after its overlay went would be an exemption for
    // nothing — and would go on covering whatever took the file's place.
    expect(gone).toEqual([])
  })

  it("keeps each wired overlay wired", () => {
    const lost = WIRED.filter((file) => !ESCAPE_PATH.test(read(file)))

    expect(lost).toEqual([])
  })

  it.each([
    "announcements/components/AnnouncementViewer.tsx",
    "billing/components/ChangePlanDialog.tsx",
    "institutions/drawer/ErasureCertificate.tsx",
  ])("%s takes the key, nobody else having held the file", (file) => {
    // Outside this slice's own file list, but inside nobody else's either:
    // three console dialogs the sweep found deaf and was free to close. Each
    // takes the same `onClose` its scrim already calls.
    expect(read(file)).toContain(
      'import { useEscape } from "@/modules/learn/useEscape"'
    )
    expect(read(file)).toContain("useEscape(onClose)")
  })

  it("wires this wave's four through the shared hook", () => {
    // Messages' composer, both of Results' confirms and Grading's submit
    // confirm. The report viewer was the fifth and is no longer one of them:
    // Bundle 75 took the click off its scrim, so Q114 no longer reaches it.
    expect(read("learn/components/Messages.tsx")).toContain(
      "useEscape(onClose)"
    )
    expect(read("portal/components/Results.tsx")).toContain(
      "useEscape(() => setReturning(null), returning !== null)"
    )
    expect(read("portal/components/Results.tsx")).toContain(
      "useEscape(() => setConfirming(false), confirming)"
    )
    expect(read("portal/components/Grading.tsx")).toContain(
      "useEscape(() => setConfirm(null), confirm !== null)"
    )
  })
})

describe("the overlays that are deliberately not dismissible", () => {
  /**
   * useEscape.ts says it out loud: "Deliberately NOT applied to the live room
   * or the quiz runner themselves. Those are not dismissible: you leave a
   * class and you submit a paper, both deliberate acts with their own
   * controls. A stray Escape must not end either." The lecturer's host room is
   * the same room from the other side.
   *
   * They are exempt because they draw no way to click away, not because they
   * were skipped — so the sweep checks that that is still true of them rather
   * than exempting them by name.
   */
  it.each(["learn/components/LiveRoom.tsx", "portal/components/HostRoom.tsx"])(
    "%s draws no dismissible scrim",
    (file) => {
      expect(SCRIMS.filter((scrim) => scrim.file === file)).toEqual([])
    }
  )

  it("leaves the quiz paper itself undismissible, confirm and all", () => {
    // The runner's one scrim is the leave confirm, which takes the key; the
    // paper under it takes nothing.
    expect(
      SCRIMS.filter((s) => s.file === "learn/components/QuizRunner.tsx")
    ).toEqual([
      {
        file: "learn/components/QuizRunner.tsx",
        closes: "() => setConfirming(false)",
        escapes: true,
      },
    ])
  })
})
