import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { keyedRing } from "@/modules/portal/components/MarkingQueue"
import type { WireMarkingRow } from "@/services/markingApi"

/**
 * The keyed answer wears the accent ring (bundle 67 ruling 42, README:1558,
 * confirming Q24 at README:1244-1246).
 *
 * Two things are pinned. The ring — accent-soft under a one-pixel accent-brd,
 * the treatment the canvas gives every accent-soft panel (IP:1409, IP:1466) —
 * and the silence around it: the ruling names a ring and no words, so the
 * block that wears it holds the key and nothing else. A label there would be
 * copy nobody drew, and the guard below is what stops one appearing later.
 *
 * The suite is node-only by design (vitest.config.ts: no JSX runner), so the
 * ring is exercised as the pure derivation it is and the markup around it is
 * read as source.
 */

const SRC = path.resolve(process.cwd(), "src")

const source = (rel: string) => readFileSync(path.join(SRC, rel), "utf8")

const queue = source("modules/portal/components/MarkingQueue.tsx")
const api = source("services/markingApi.ts")

const row = (over: Partial<WireMarkingRow> = {}): WireMarkingRow => ({
  attemptId: 1,
  questionId: 1,
  assessmentId: 1,
  assessmentTitle: "Week 6 exam",
  assessmentKind: "EXAM",
  courseCode: "CSC 201",
  attemptNo: 1,
  submittedAt: "2026-09-07T09:00:00.000Z",
  position: 1,
  prompt: "Explain why rebalancing touches at most O(log n) nodes.",
  points: 6,
  answer: "Because the insertion path is at most the height of the tree.",
  keyedAnswer: null,
  score: null,
  markedAt: null,
  student: { matric: "UNILAG/2023/41207", name: "Adaeze Okafor" },
  releasedAt: null,
  ...over,
})

describe("the ring a keyed answer wears", () => {
  it("is the canvas's accent-soft panel: accent-brd over accent-soft", () => {
    const ring = keyedRing(row({ keyedAnswer: "The height invariant." }))

    expect(ring).not.toBeNull()
    expect(ring?.border).toBe("1px solid var(--accent-brd)")
    expect(ring?.background).toBe("var(--accent-soft)")
    expect(ring?.color).toBe("var(--accent)")
  })

  it("takes the answer panel's own shape, so it reads as the same kind of box", () => {
    const ring = keyedRing(row({ keyedAnswer: "The height invariant." }))

    expect(ring?.borderRadius).toBe(11)
    expect(ring?.padding).toBe("11px 14px")
    expect(ring?.fontSize).toBe(13)
    expect(ring?.lineHeight).toBe(1.6)
    expect(ring?.whiteSpace).toBe("pre-wrap")
  })

  it("is withheld entirely where the question carries no key", () => {
    expect(keyedRing(row())).toBeNull()
    expect(keyedRing(row({ keyedAnswer: null }))).toBeNull()
  })

  it("is withheld for a blank key: an empty ring is worse than no ring", () => {
    // The server states it never sends "" for this reason; the surface holds
    // the same line rather than trusting the statement.
    expect(keyedRing(row({ keyedAnswer: "" }))).toBeNull()
    expect(keyedRing(row({ keyedAnswer: "   \n " }))).toBeNull()
  })
})

describe("the block the ring is drawn on", () => {
  it("is rendered only when there is a ring to draw", () => {
    expect(queue).toContain(
      "{ring !== null && <div style={ring}>{row.keyedAnswer}</div>}"
    )
  })

  it("holds the key and no words of its own — the ruling names no label", () => {
    const block = queue.match(
      /\{ring !== null &&\s*<div style=\{ring\}>([\s\S]*?)<\/div>\}/
    )

    expect(block).not.toBeNull()
    expect(block?.[1]).toBe("{row.keyedAnswer}")
  })

  it("leaves the student's own answer panel exactly as it was", () => {
    // The ring is the key's, not the answer's. The panel above it keeps the
    // neutral --panel it has always had and gains no border.
    const panel = queue.match(
      /background: "var\(--panel\)",\s*borderRadius: 11,[\s\S]*?\{answerText\(row\)\}/
    )

    expect(panel).not.toBeNull()
    expect(panel?.[0]).not.toContain("--accent-brd")
    expect(panel?.[0]).not.toContain("--accent-soft")
  })
})

describe("the field the ring reads", () => {
  it("travels on every row of the queue, as a string or nothing", () => {
    expect(api).toContain("keyedAnswer: string | null")
  })
})
