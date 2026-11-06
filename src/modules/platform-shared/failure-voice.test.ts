import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  NO_CONNECTION,
  READ_FAILED,
  WRITE_FAILED,
} from "@/modules/platform-fee-collection/drawn"

/**
 * B144 §A1 — THE CONSOLE'S FAILURE VOICE.
 *
 *   "Console failure voice: one sentence everywhere. Delete the 44 per-verb
 *    strings. A write the server failed (5xx or an unmapped code): 'Something
 *    went wrong on our side — nothing changed. Try again.' A read that failed:
 *    'This didn't load. Try again.' No connection: 'Couldn't reach Qverse.
 *    Check your connection and try again.' Typed refusals keep their own drawn
 *    sentences. Only the unexpected falls to these three."
 *
 * ===================================================================
 * THE COUNT: EIGHTY-SIX, NOT FORTY-FOUR
 * ===================================================================
 * Measured across the console's 92 `toast.error` sites before the sweep: 48
 * distinct bare headlines, 31 more living as `envelopeMessage`/`errorMessage`
 * fallbacks, and 15 more passed into two mutation factories as a `fallback`
 * parameter. Every one of them is in `DELETED` below, and none of them was
 * ever drawn — checked against all 929 committed `.dc.html` canvases, whose
 * single hit was "Provisioning failed at step {n} of 11", a drawn INLINE
 * banner that `ProvisioningPanel` still renders. The toast headline was the
 * engineer's truncation of it.
 *
 * §A1's own figure of 44 is roughly half the real one. The discrepancy is
 * reported, not resolved by deleting fewer.
 *
 * ===================================================================
 * WHAT STAYED, AND WHY EACH ONE IS NOT A §A1 STRING
 * ===================================================================
 *  - the clipboard refusal, which is not a failed request at all;
 *  - the read-only session guard ("A write went through…"), which reports a
 *    broken invariant to the platform team, not a failed action;
 *  - `API_COMING_SOON_TOAST`, a placeholder for an endpoint that isn't built;
 *  - four drawn sentences chosen before the request is sent (`better`,
 *    `blocked`, `refusal`, `change.refusal`);
 *  - `shown.words`, the custom-domain card's drawn MAPPING of the API's "must
 *    contain a dot" onto the ruling's "that doesn't look like a domain"
 *    (README:1539-1540) — it now composes on top of §A1 rather than on an
 *    engineer's fallback;
 *  - `CHANGE_NOT_SAVED`, the fee screen's own drawn last resort (`act()`,
 *    :137), re-worded by §B7 and therefore not withdrawn.
 *
 * ===================================================================
 * AND THE EXCEPTION LIST IS NOW EMPTY
 * ===================================================================
 * `COMPOSED_ELSEWHERE` held the console toasts that composed their own
 * fallback instead of taking §A1's. Both entries are gone, and neither was
 * removed by sweeping it:
 *
 *  - `StructureTab`'s delete row said "That delete did not run.", justified
 *    only by ProgrammesTab shipping the same sentence — which §A1 deleted. Its
 *    sibling, B142 §3's DRAWN `DID_NOT_SAVE`, is passed INTO the composer as
 *    the surface's own last resort rather than used instead of it.
 *  - `use-platform-settings.ts` said "That code is not right. Try the next
 *    one." for a wrong MFA code. §A1's "went wrong on our side — nothing
 *    changed" would have misreported a mistyped code, and no bundle had
 *    worded the real outcome, so the site was listed rather than swept. B144
 *    §G6 words it — "That code didn't work. Check your phone's clock and try
 *    again." — which makes the fallback DRAWN, and a drawn fallback is what
 *    `writeFailure(error, drawn)` takes. The site joined the composer.
 *
 * An empty list is the ratchet at rest, not the test going quiet: the
 * assertion below is still exact, so the first console toast to compose its
 * own fallback again reddens it and has to be argued for here.
 */

const CONSOLE = path.join(process.cwd(), "src/modules")

/** The console's own trees. The portal and the school apps are not §A1's. */
const TREES = (dirs: string[]) =>
  dirs.filter(
    (d) => d.startsWith("platform-") || d === "institutions" || d === "billing"
  )

function sources(root: string): string[] {
  const found: string[] = []

  for (const entry of readdirSync(root)) {
    const full = path.join(root, entry)

    if (statSync(full).isDirectory()) found.push(...sources(full))
    else if (
      (full.endsWith(".ts") || full.endsWith(".tsx")) &&
      !/\.test\.tsx?$/.test(full)
    ) {
      found.push(full)
    }
  }

  return found
}

function consoleSources(): string[] {
  return TREES(readdirSync(CONSOLE)).flatMap((d) =>
    sources(path.join(CONSOLE, d))
  )
}

/**
 * A file's source with its comments removed.
 *
 * The docblock above quotes several of the deleted strings by name, and so do
 * the comments left at the sites that lost them. A scan that read prose would
 * match its own explanation and could never fail.
 */
function code(full: string): string {
  return readFileSync(full, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
}

/** Every `toast.error(…)` call's top-level arguments, as source text. */
export function toastCalls(source: string): string[][] {
  const calls: string[][] = []
  const found = /toast\.error\(/g
  let m: RegExpExecArray | null

  while ((m = found.exec(source)) !== null) {
    let i = m.index + m[0].length
    let depth = 1
    let quote: string | null = null
    const args: string[] = []
    let current = ""

    while (i < source.length && depth > 0) {
      const ch = source[i]
      const prev = source[i - 1]

      if (quote !== null) {
        if (ch === quote && prev !== "\\") quote = null
      } else if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch
      } else if (ch === "(" || ch === "[" || ch === "{") {
        depth += 1
      } else if (ch === ")" || ch === "]" || ch === "}") {
        depth -= 1
      } else if (ch === "," && depth === 1) {
        args.push(current.trim())
        current = ""
        i += 1
        continue
      }

      if (depth > 0) current += ch
      i += 1
    }

    if (current.trim() !== "") args.push(current.trim())
    calls.push(args)
  }

  return calls
}

/** The toasts that still compose a fallback of their own — see the docblock. */
const COMPOSED_ELSEWHERE: string[] = []

/** The 86 per-verb strings §A1 deleted. */
const DELETED = [
  "The escalation was not raised.",
  "The export was not prepared.",
  "That key could not be saved.",
  "That did not work.",
  "The note was not saved",
  "That step could not run.",
  "That operation did not run",
  "That account could not be added.",
  "That account could not be verified.",
  "Those terms could not be saved.",
  "That contact could not be added.",
  "That contact could not be removed.",
  "That short name was refused.",
  "Could not change status",
  "Could not retry provisioning",
  "Could not resume provisioning",
  "Could not change that feature",
  "Could not schedule that",
  "Could not clear that",
  "Could not upload that",
  "Could not read that file",
  "Import failed",
  "That restore did not complete",
  "Could not start that move",
  "Could not request a certificate",
  "Compute writes were not opened",
  "Could not set that quota",
  "Could not log that upgrade",
  "Could not open that incident",
  "That anomaly could not be acknowledged.",
  "Detection could not run.",
  "Could not export that view",
  "That session could not be opened.",
  "That photo could not be uploaded.",
  "That report could not be generated.",
  "That schedule could not be created.",
  "That re-run could not start.",
  "That report could not be deleted.",
  "That schedule could not change.",
  "That password could not be changed.",
  "Enrolment could not be started.",
  "That session could not be ended.",
  "That preference could not be saved.",
  "That course was not unassigned.",
  "That move did not run.",
  "That delete did not run.",
  "That lecturer was not removed.",
  "That lecturer was not assigned.",
  "That delete did not run.",
  "Could not change that plan",
  "Could not raise that invoice",
  "Could not create that plan",
  "Could not update that plan",
  "Could not start that subscription",
  "Could not cancel that subscription",
  "Could not update that subscription",
  "Could not set that rate",
  "Could not count that institution's roll",
  "Could not raise that bill",
  "Could not record that payment",
  "Could not void that invoice",
  "The billing run did not complete",
  "That reminder could not be sent.",
  "Could not add that account",
  "Could not update that account",
  "Could not create that role",
  "Could not update that role",
  "Could not delete that role",
  "Could not save permissions",
  "That file could not be downloaded.",
  "Could not download the certificate",
  "Those settings could not be saved.",
  "The sections could not be reordered.",
  "That section could not be shown or hidden.",
  "That section could not be saved.",
  "That logo could not be uploaded.",
  "That logo could not be removed.",
  "This site could not be published.",
  "That version could not be copied to the draft.",
  "That task could not be created.",
  "That task could not be accepted.",
  "That task could not be resolved.",
  "That task could not be cancelled.",
  "That step could not be added.",
  "That step could not be ticked.",
  "That person could not be tagged.",
  "Nothing was downloaded.",
  "Nothing was invoiced.",
]

describe("B144 §A1 — the console's failure voice", () => {
  it("words §A1's three sentences exactly", () => {
    expect(WRITE_FAILED).toBe(
      "Something went wrong on our side — nothing changed. Try again."
    )
    expect(READ_FAILED).toBe("This didn't load. Try again.")
    expect(NO_CONNECTION).toBe(
      "Couldn't reach Qverse. Check your connection and try again."
    )
  })

  it("ships none of the 86 deleted per-verb strings", () => {
    const left: string[] = []

    for (const full of consoleSources()) {
      const source = code(full)

      for (const said of DELETED) {
        if (source.includes(said)) {
          left.push(`${path.relative(CONSOLE, full)}: ${said}`)
        }
      }
    }

    expect(left).toEqual([])
  })

  it("gives every console failure toast exactly one argument", () => {
    /*
     * THE SECOND ARGUMENT WAS THE SENTENCE THAT SAID ANYTHING. sonner's shape
     * is `toast.error(headline, { description })`, and the console's habit was
     * a per-verb headline over the server's own words. §A1 inverts that: the
     * useful sentence IS the toast. Arity one is the mechanical form of "one
     * sentence everywhere".
     */
    const wrong: string[] = []

    for (const full of consoleSources()) {
      for (const args of toastCalls(code(full))) {
        if (args.length !== 1) {
          wrong.push(`${path.relative(CONSOLE, full)}: ${args.length} args`)
        }
      }
    }

    expect(wrong).toEqual([])
  })

  it("leaves only the recorded exceptions composing their own fallback", () => {
    const composing: string[] = []

    for (const full of consoleSources()) {
      const rel = path.relative(CONSOLE, full)

      for (const args of toastCalls(code(full))) {
        const said = args[0] ?? ""

        if (/\b(envelopeMessage|errorMessage|serverWords)\(/.test(said)) {
          composing.push(rel)
        }
      }
    }

    expect([...new Set(composing)].sort()).toEqual(COMPOSED_ELSEWHERE)
  })

  it("passes a drawn fallback only where one is drawn", () => {
    /*
     * §A1's composer takes an optional sentence for a surface whose canvas
     * drew its own last resort, and this pins the closed set of them: that
     * each still passes it, and that nothing else has quietly started to —
     * which would be a per-verb string again, wearing the composer's clothes.
     *
     * THE MFA ENTRY ARRIVED WITH B144 §G6. The MFA confirm used to be §A1's
     * one exception, composing privately because no bundle had worded a wrong
     * code; §G6 worded it, so its fallback is drawn and it joined the
     * composer rather than staying listed.
     *
     * THE LIST IS PER CALL, NOT PER FILE, which is why fee-collection appears
     * three times: its mode card, its payment-API settings and its API key
     * each write through their own hook, and all three fall back to the same
     * drawn `CHANGE_NOT_SAVED` because the canvas drew that sentence for this
     * screen's writes (`act()`, :137) rather than for one of them. Counting
     * files instead would hide a fourth hook arriving with a fallback of its
     * own invention, which is the drift this guard exists to catch.
     */
    const passing = consoleSources()
      .flatMap((full) =>
        toastCalls(code(full))
          .filter((args) => /^writeFailure\([^)]*,/.test(args[0] ?? ""))
          .map((args) => `${path.relative(CONSOLE, full)}  ${args[0]}`)
      )
      .sort()

    expect(passing).toEqual([
      // The mode card, the payment-API settings and the API key — one hook
      // each, one drawn sentence between them. See the note above.
      "platform-fee-collection/hooks/use-fee-collection-mutations.ts  writeFailure(error, CHANGE_NOT_SAVED)",
      "platform-fee-collection/hooks/use-fee-collection-mutations.ts  writeFailure(error, CHANGE_NOT_SAVED)",
      "platform-fee-collection/hooks/use-fee-collection-mutations.ts  writeFailure(error, CHANGE_NOT_SAVED)",
      "platform-settings/hooks/use-platform-settings.ts  writeFailure(e, PLATFORM_MFA_CODE_REFUSED)",
      "platform-structure/components/StructureTab.tsx  writeFailure(error, DID_NOT_SAVE)",
    ])
  })

  it("reads real calls, so the three guards above can fail", () => {
    /*
     * THE WALKER IS THE GUARD. Without this, a walker that silently matched
     * nothing would report empty lists three times over and read as a pass.
     */
    expect(toastCalls('toast.error(SAID, { description: "a, b" })')).toEqual([
      ["SAID", '{ description: "a, b" }'],
    ])
    expect(toastCalls("toast.error(writeFailure(error))")).toEqual([
      ["writeFailure(error)"],
    ])
    expect(toastCalls('toast.error(envelopeMessage(e, "x"))')).toEqual([
      ['envelopeMessage(e, "x")'],
    ])
    expect(toastCalls('toast.error("one, two")')).toEqual([['"one, two"']])
    expect(toastCalls("const x = 1")).toEqual([])
  })

  it("reads the console and not an empty tree", () => {
    /*
     * A GUARD THAT SCANS NOTHING PASSES. The figure is the one §A1's sweep was
     * measured against; it is asserted loosely because new console surfaces
     * are expected, and tightly enough that a broken tree walk reddens.
     */
    const files = consoleSources()

    expect(files.length).toBeGreaterThan(200)
    expect(
      files.filter((f) => toastCalls(code(f)).length > 0).length
    ).toBeGreaterThan(25)
  })
})
