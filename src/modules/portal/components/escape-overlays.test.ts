import { readFileSync } from "node:fs"
import path from "node:path"

import { afterEach, describe, expect, it, vi } from "vitest"

/**
 * Q114 on the institution portal, README:663 — "every dismissible overlay
 * takes Escape."
 *
 * Three portal scrims were backdrop-click only: the approval queue's "Return
 * this mark" and "Release semester results" confirms, and the lecturer
 * roster's submit confirm. Every portal modal built on Modal.tsx already took
 * the key; these three draw their own scrim inline and so missed it, which
 * meant the key people reach for without deciding to did nothing on exactly
 * the three dialogs that stop a mark or a semester moving.
 *
 * Escape and the backdrop must stay ONE close path rather than two that can
 * drift, which is what these tests hold to: the hook is driven by hand — the
 * suite is node-only, holds no JSX and has no DOM, so React's effect is run
 * against a stub document — and each overlay's wiring is read out of its own
 * source, the pattern the learn shell's Escape tests already use.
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

const { useEscape } = await import("@/modules/learn/useEscape")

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

/**
 * Opens one overlay the way its `{state && <div …>}` block does — `active` is
 * the same condition the block is guarded by. Returns the close.
 */
function open(onEscape: () => void, active = true): () => void {
  const before = effects.cleanups.length
  useEscape(onEscape, active)
  const mounted = effects.cleanups.splice(before)

  return () => {
    for (const cleanup of mounted) cleanup()
  }
}

afterEach(() => {
  for (const cleanup of effects.cleanups.splice(0)) cleanup()
  listeners.clear()
})

function source(file: string): string {
  return readFileSync(
    path.join(process.cwd(), "src/modules/portal/components", file),
    "utf8"
  )
}

const RESULTS = source("Results.tsx")
const GRADING = source("Grading.tsx")

/** The scrim div only — the panel's own Cancel button is not the backdrop. */
function scrim(src: string, opensWith: string): string {
  const at = src.indexOf(opensWith)
  expect(at).toBeGreaterThan(-1)

  return src.slice(at, at + 200)
}

/**
 * The three overlays, each named by the setter its backdrop already calls.
 * The Escape path has to be that same setter, which is what the source
 * assertions below check; the behavioural ones drive the hook that carries it.
 */
const OVERLAYS: Array<{
  name: string
  file: string
  src: () => string
  opensWith: string
  close: string
}> = [
  {
    name: "the approval queue's return-this-mark confirm",
    file: "Results.tsx",
    src: () => RESULTS,
    opensWith: "{returning !== null && (",
    close: "onClick={() => setReturning(null)}",
  },
  {
    name: "the approval queue's release-semester confirm",
    file: "Results.tsx",
    src: () => RESULTS,
    opensWith: "{confirming && (",
    close: "onClick={() => setConfirming(false)}",
  },
  {
    name: "the lecturer roster's submit confirm",
    file: "Grading.tsx",
    src: () => GRADING,
    opensWith: "{confirm !== null && (",
    close: "onClick={() => setConfirm(null)}",
  },
]

describe.each(OVERLAYS)("$name takes Escape (Q114)", (overlay) => {
  it("closes on an Escape keydown, exactly once", () => {
    const onEscape = vi.fn()
    const close = open(onEscape)

    press("Escape")

    expect(onEscape).toHaveBeenCalledTimes(1)
    close()
  })

  it("is not closed by any other key", () => {
    const onEscape = vi.fn()
    const close = open(onEscape)

    press("Enter")
    press("Esc")
    press(" ")

    expect(onEscape).not.toHaveBeenCalled()
    close()
  })

  it("does nothing while the overlay is shut", () => {
    const onEscape = vi.fn()

    open(onEscape, false)
    press("Escape")

    expect(onEscape).not.toHaveBeenCalled()
  })

  it("does nothing once the overlay has been dismissed", () => {
    const onEscape = vi.fn()

    open(onEscape)()
    press("Escape")

    expect(onEscape).not.toHaveBeenCalled()
  })

  it("leaves the backdrop click on the same close path", () => {
    expect(overlay.src()).toContain(
      'import { useEscape } from "@/modules/learn/useEscape"'
    )
    expect(scrim(overlay.src(), overlay.opensWith)).toContain(overlay.close)
  })
})

describe("the portal's Escape wiring reuses each scrim's own setter", () => {
  it("is declared on Results, once per scrim, guarded by the same condition", () => {
    expect(RESULTS).toContain(
      "useEscape(() => setReturning(null), returning !== null)"
    )
    expect(RESULTS).toContain(
      "useEscape(() => setConfirming(false), confirming)"
    )
  })

  it("is declared on Grading, guarded by the same condition", () => {
    expect(GRADING).toContain(
      "useEscape(() => setConfirm(null), confirm !== null)"
    )
  })

  it("closes only the topmost scrim when both of Results' are open", () => {
    const returned = vi.fn()
    const released = vi.fn()

    // Declared, and so stacked, in the order the two scrims are drawn.
    const closeReturning = open(returned)
    const closeConfirming = open(released)

    press("Escape")

    expect(released).toHaveBeenCalledTimes(1)
    expect(returned).not.toHaveBeenCalled()

    closeConfirming()
    press("Escape")

    expect(returned).toHaveBeenCalledTimes(1)
    closeReturning()
  })
})
