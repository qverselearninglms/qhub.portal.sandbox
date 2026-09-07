"use client"

import { useEffect } from "react"

/**
 * The overlays currently listening, innermost last.
 *
 * One document listener would fire for every open overlay at once, so a
 * dialog opened from inside another would take Escape with the one beneath
 * it and both would vanish. Nothing stacks two today; this is what stops the
 * first one that does from being a bug nobody looks for.
 */
const stack: Array<() => void> = []

/**
 * Escape closes it.
 *
 * Q114: every dismissible overlay takes Escape. It is the key people reach for
 * without deciding to, and an overlay that ignores it is one you have to find
 * the way out of — which is worst exactly when somebody wants out quickly.
 *
 * Deliberately NOT applied to the live room or the quiz runner themselves.
 * Those are not dismissible: you leave a class and you submit a paper, both
 * deliberate acts with their own controls. A stray Escape must not end either.
 *
 * `keydown` on the document rather than a focus trap, because these overlays
 * are drawn without one and adding focus management here would be inventing
 * behaviour nobody has drawn.
 */
export function useEscape(onEscape: () => void, active = true): void {
  useEffect(() => {
    if (!active) return

    const entry = () => onEscape()

    stack.push(entry)

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return

      // A composition in progress — an IME candidate window — takes Escape
      // for itself, and closing the dialog underneath would throw away what
      // the person was typing.
      if (e.isComposing) return

      // Only the innermost overlay closes. Every open one hears the key.
      if (stack[stack.length - 1] !== entry) return

      onEscape()
    }

    document.addEventListener("keydown", onKey)

    return () => {
      document.removeEventListener("keydown", onKey)
      stack.splice(stack.indexOf(entry), 1)
    }
  }, [onEscape, active])
}
