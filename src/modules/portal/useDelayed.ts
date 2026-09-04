"use client"

import { useEffect, useState } from "react"

/**
 * True once `active` has been true for `delayMs` without interruption.
 *
 * Bundle 33's loading rule: a table in flight shows nothing at all, and only
 * a request slower than ~400ms earns the word "Loading…". The threshold is
 * what keeps a fast fetch from flashing the message and removing it again —
 * the flicker reads as a fault even when nothing is wrong.
 *
 * The reset lives in the effect's cleanup rather than its body, so nothing
 * sets state synchronously during a render pass. The returned value is
 * guarded by `active` as well, so the message can never outlive the request
 * that justified it even for a frame.
 */
export function useDelayed(active: boolean, delayMs = 400): boolean {
  const [elapsed, setElapsed] = useState(false)

  useEffect(() => {
    if (!active) return

    const timer = setTimeout(() => setElapsed(true), delayMs)

    return () => {
      clearTimeout(timer)
      setElapsed(false)
    }
  }, [active, delayMs])

  return active && elapsed
}
