import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  HEALTH_LABELS,
  HEALTH_UNKNOWN,
  healthLabel,
} from "@/modules/platform-observability/health"

/**
 * THE FOUR HEALTH WORDS — B144 §B6.
 *
 *   "four health states: Healthy · Attention · Failing · Unknown ✓ existing.
 *    Withdrawn: the canvas's HEALTHY/DEGRADED pair."
 *
 * ===================================================================
 * THE ✓ existing WAS HALF TRUE
 * ===================================================================
 * `HealthBadge` shipped exactly these four. The Operations page shipped a
 * SECOND set from a private function — `HEALTHY` · `WARNING` · `DEGRADED`,
 * upper-cased, with no fourth state — and rendered it in two places: the
 * institutions table's health chip and the drawer's score line. So an
 * institution the collector had never scored read as `HEALTHY` on one surface
 * and "Unknown" on another, which is the drift §B6 names.
 *
 * Neither of those two render sites had a test. That is why this file asserts
 * the absence over the shipped source as well as the words themselves: a
 * wording test alone would have passed throughout the period the second
 * vocabulary existed.
 */

const CONSOLE = path.join(process.cwd(), "src/modules")

/** The console's own trees — the portal and the school apps are not §B6's. */
function consoleSources(): string[] {
  const roots = readdirSync(CONSOLE).filter(
    (d) => d.startsWith("platform-") || d === "institutions" || d === "billing"
  )

  const walk = (dir: string): string[] => {
    const found: string[] = []

    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry)

      if (statSync(full).isDirectory()) found.push(...walk(full))
      else if (
        (full.endsWith(".ts") || full.endsWith(".tsx")) &&
        !/\.test\.tsx?$/.test(full)
      ) {
        found.push(full)
      }
    }

    return found
  }

  return roots.flatMap((d) => walk(path.join(CONSOLE, d)))
}

/**
 * A file's source with its comments removed.
 *
 * The docblocks above and in `health.ts` quote the withdrawn pair by name, so
 * a scan that read prose would match its own explanation.
 */
function code(full: string): string {
  return readFileSync(full, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
}

describe("B144 §B6 — the four health states", () => {
  it("words all four exactly as §B6 words them", () => {
    expect(HEALTH_LABELS).toEqual({
      OK: "Healthy",
      WARN: "Attention",
      FAIL: "Failing",
    })
    expect(HEALTH_UNKNOWN).toBe("Unknown")
  })

  it("gives a status it has no word for the fourth state", () => {
    /*
     * `HealthStatus` is "OK" | "WARN" | "FAIL", so the fourth word is the
     * ABSENCE of a status rather than one of them: a score the collector has
     * never written, or a state a newer API has added. The ops page used to
     * return "HEALTHY" for all three of those.
     */
    expect(healthLabel(undefined)).toBe("Unknown")
    expect(healthLabel(null)).toBe("Unknown")
    expect(healthLabel("DEGRADED" as never)).toBe("Unknown")
  })

  it("maps each known status to its own word", () => {
    expect(healthLabel("OK")).toBe("Healthy")
    expect(healthLabel("WARN")).toBe("Attention")
    expect(healthLabel("FAIL")).toBe("Failing")
  })

  it("ships the canvas's withdrawn pair nowhere in the console", () => {
    /*
     * "WARNING" GOES WITH THEM. §B6 names the HEALTHY/DEGRADED pair, and the
     * function that held them had a third word that is not one of the four
     * either — a two-thirds replacement would have left the middle state
     * reading differently from the other two.
     */
    const left: string[] = []

    for (const full of consoleSources()) {
      const source = code(full)

      /*
       * THE CASING IS PART OF THE RULE, and getting it wrong in either
       * direction breaks the guard.
       *
       * `DEGRADED` IS WITHDRAWN IN EVERY CASE: it is not one of §B6's four
       * words however it is spelled, and the two copies were not spelled
       * alike — the Operations page held `"DEGRADED"` for FAIL and the
       * institution drawer held `"Degraded"` for WARN. A case-sensitive scan
       * found the first and walked straight past the second.
       *
       * `HEALTHY` AND `WARNING` ARE WITHDRAWN ONLY UPPER-CASED, which is how
       * the withdrawn function rendered them. Lower-casing the scan made it
       * match §B6's OWN "Healthy", and `"warning"` is a TONE identifier on two
       * unrelated surfaces (`StatTile`'s prop, the add-lecturer toast's
       * outcome) — neither is a health label, and reporting them would have
       * been three false positives that teach the next reader to skip this
       * test.
       */
      const withdrawn: Array<[string, string]> = [
        ["DEGRADED", "iu"],
        ["HEALTHY", "u"],
        ["WARNING", "u"],
      ]

      for (const [said, flags] of withdrawn) {
        if (new RegExp(`"${said}"`, flags).test(source)) {
          left.push(`${path.relative(CONSOLE, full)}: "${said}"`)
        }
      }
    }

    expect(left).toEqual([])
  })

  it("keeps the four words out of every surface that renders them", () => {
    /*
     * A SOURCE GUARD, BECAUSE RE-INLINING IS UNOBSERVABLE. Writing "Failing"
     * back into `HealthBadge`'s own record renders the identical badge — a
     * mutant that did exactly that survived every behavioural test here — and
     * the drift it reopens is the one §B6 withdrew: two places holding the
     * same word until one of them is edited.
     *
     * So the rule is structural: `health.ts` holds the words and nothing that
     * draws them holds a copy.
     */
    const words = [...Object.values(HEALTH_LABELS), HEALTH_UNKNOWN]
    const holding: string[] = []

    for (const full of consoleSources()) {
      if (full.endsWith(path.join("platform-observability", "health.ts"))) {
        continue
      }

      const source = code(full)

      for (const word of words) {
        if (source.includes(`"${word}"`)) {
          holding.push(`${path.relative(CONSOLE, full)}: "${word}"`)
        }
      }
    }

    expect(holding).toEqual([])
  })

  it("reads the console and not an empty tree", () => {
    /* A guard that scans nothing passes. */
    const files = consoleSources()

    expect(files.length).toBeGreaterThan(200)
    expect(files.some((f) => code(f).includes("healthLabel("))).toBe(true)
  })
})
