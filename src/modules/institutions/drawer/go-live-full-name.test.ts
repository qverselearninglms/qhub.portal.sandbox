import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * B207 ask 11 — THE GO-LIVE CARD NAMES THE SCHOOL IN FULL.
 *
 * ===================================================================
 * THE DEFECT THIS CLOSES
 * ===================================================================
 * `institution.shortName` is DERIVED from the school's name by the estate
 * payload when nobody has confirmed a short name. The card rendered it in the
 * same voice it uses for a confirmed one, so the console said "Mark KSU live"
 * — and put KSU in the aria-label of the dialog that hands a registry over —
 * for a school that has never agreed to be called KSU.
 *
 * Ask 11: use the full name, which is never wrong, until a
 * `shortNameConfirmed` boolean exists on the institution payload to say
 * otherwise. That field is not built, so no branch here pretends to read it.
 *
 * ===================================================================
 * WHY THE CALL SITE AND NOT A RENDER
 * ===================================================================
 * The card's own suite hands the prop in directly, so it cannot see which
 * value production passes — it would stay green through the exact regression
 * that matters. The one-line change most likely to be undone is at the call
 * site, by someone reasonably "restoring" a short name to a prop that used to
 * be called `shortName`.
 */
/**
 * COMMENTS STRIPPED, because these assertions are mostly negative and the
 * prose explaining the fix necessarily quotes the thing being removed. The
 * docblock above says `institution.shortName` and the card's own comment says
 * `REG-KASU-00001`; against the raw text every negative here would fail on
 * the explanation rather than the code. Same stripper `focus-ring.test.ts`
 * uses, and for the same reason.
 */
const read = (file: string) =>
  readFileSync(path.join(__dirname, file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

const overview = read("OverviewTab.tsx")
const card = read("GoLiveChecklistCard.tsx")

/** The props handed to the go-live card, and nothing around them. */
const callSite = overview.slice(
  overview.indexOf("<GoLiveChecklistCard"),
  overview.indexOf("/>", overview.indexOf("<GoLiveChecklistCard"))
)

describe("B207 ask 11 · the school's full name", () => {
  it("hands the card the full name", () => {
    expect(callSite).toContain("schoolName={institution.name}")
  })

  it("never hands it the derived short name", () => {
    /*
     * The regression, written out: `institution.shortName ?? institution.name`
     * reads as a careful fallback and is the bug — the left side is populated
     * with invented initials, so the fallback never fires and the card shows
     * a name nobody confirmed.
     */
    expect(callSite).not.toContain("shortName")
  })

  it("keeps the short name out of the card entirely", () => {
    // Ask 11 also rules out reading it from the short-name endpoint here: that
    // is gated on a different permission, and one inline consumer is enough.
    expect(card).not.toContain("shortName")
    expect(card).not.toContain("short-name")
  })
})

describe("B207 asks 11 and 12 · the reference placeholder", () => {
  it("is a fixed sentence, interpolating nothing", () => {
    expect(card).toContain('placeholder="Reference from the done screen"')
  })

  it("mints no reference shape of its own", () => {
    /*
     * The form issues its prefix from `registration_forms.short_name`, a
     * separate column that can differ from the tenant's short name — so any
     * prefix composed in the console is a guess that is sometimes wrong. Ask
     * 12 fixes the divergence in the API; the console's half is to stop
     * guessing.
     */
    expect(card).not.toMatch(/REG-/)
  })
})
