import { readFileSync } from "node:fs"
import path from "node:path"

import { afterEach, describe, expect, it, vi } from "vitest"

/**
 * Q114 on the learn shell, README:663 — "every dismissible overlay takes
 * Escape."
 *
 * The message composer was the one learn overlay that missed it. The runner's
 * leave confirm, the announcement modal, the join dialog and the media viewer
 * all call useEscape; the composer could only be dismissed by aiming at the
 * scrim behind it or at the ✕, so the key people reach for without deciding
 * to did nothing.
 *
 * Escape and the backdrop must stay one close path rather than two that can
 * drift, which is what these tests hold to: the hook is driven by hand — the
 * suite is node-only, holds no JSX and has no DOM, so React's effect is run
 * against a stub document — and the composer's wiring is read out of its own
 * source, the pattern the runner's leave tests on this surface already use.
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

/** Opens the overlay the way `{composing && <Composer …>}` does. Returns the close. */
function openComposer(onClose: () => void): () => void {
  const before = effects.cleanups.length
  useEscape(onClose)
  const mounted = effects.cleanups.splice(before)

  return () => {
    for (const cleanup of mounted) cleanup()
  }
}

afterEach(() => {
  for (const cleanup of effects.cleanups.splice(0)) cleanup()
  listeners.clear()
})

const MESSAGES = readFileSync(
  path.join(process.cwd(), "src/modules/learn/components/Messages.tsx"),
  "utf8"
)

/** The composer only — what the thread list does with keys is not this slice. */
const COMPOSER = MESSAGES.slice(MESSAGES.indexOf("function Composer({"))

describe("the learn message composer takes Escape (Q114)", () => {
  it("closes on an Escape keydown, once", () => {
    const onClose = vi.fn()
    const close = openComposer(onClose)

    press("Escape")

    expect(onClose).toHaveBeenCalledTimes(1)
    close()
  })

  it("is not closed by any other key", () => {
    const onClose = vi.fn()
    const close = openComposer(onClose)

    press("Enter")
    press("Esc")
    press(" ")

    expect(onClose).not.toHaveBeenCalled()
    close()
  })

  it("does nothing once the overlay is shut", () => {
    const onClose = vi.fn()

    openComposer(onClose)()
    press("Escape")

    expect(onClose).not.toHaveBeenCalled()
  })

  it("dismisses through the same close path as the backdrop", () => {
    expect(MESSAGES).toContain(
      'import { useEscape } from "@/modules/learn/useEscape"'
    )
    expect(COMPOSER).toContain("useEscape(onClose)")

    const backdrop = COMPOSER.slice(
      0,
      COMPOSER.indexOf('background: "rgba(8,12,18,.45)"')
    )

    expect(backdrop).toContain("onClick={onClose}")
  })
})
