import { describe, expect, it } from "vitest"

import {
  MATCH_CAP,
  highlightParts,
  nextHighlight,
  noMatchLine,
  optionSub,
  pickerHeading,
  pickerOptions,
  schoolMatches,
  type PickableSchool,
} from "@/modules/platform-shared/InstitutionPicker"
import {
  RECENT_CAP,
  rememberSchool,
} from "@/modules/platform-shared/recent-schools"

/**
 * §C1's rules, as pure functions. InstitutionPicker.test.tsx presses the
 * keys; this holds the matching, the caps, the captions and the sentence.
 */
function school(slug: string, name: string, shortName: string): PickableSchool {
  return { id: slug.length, name, slug, shortName }
}

/*
 * THE SHORT NAME IS NOT THE SLUG AND NOT IN THE NAME.
 *
 * "KASU" is both the slug and the obvious short name, so a fixture using it
 * cannot tell "matches the short name" from "matches the slug" — dropping
 * shortName from the predicate left the suite green. "KDSU" appears in no
 * other field, so a query for it can only be answered by the short name.
 */
const KASU = school("kasu", "Kaduna State University", "KDSU")
const UNILAG = school("unilag", "University of Lagos", "UNILAG")
const ABU = school("abu", "Ahmadu Bello University", "ABU")

const POOL = [KASU, UNILAG, ABU]

describe("§C1 · matching", () => {
  /** "searches name, short name and slug" — one case per field. */
  it("matches on the name", () => {
    expect(schoolMatches(KASU, "kaduna")).toBe(true)
  })

  it("matches on the short name, which no other field holds", () => {
    expect(schoolMatches(KASU, "KDSU")).toBe(true)

    // The premise: it really is only in the short name.
    expect(KASU.name.toLowerCase()).not.toContain("kdsu")
    expect(KASU.slug.toLowerCase()).not.toContain("kdsu")
  })

  it("matches on the slug", () => {
    expect(
      schoolMatches(school("fuoye", "Federal Varsity", "FUO"), "fuoye")
    ).toBe(true)
  })

  it("ignores case and surrounding space", () => {
    expect(schoolMatches(KASU, "  KaDuNa  ")).toBe(true)
  })

  it("matches nothing it does not contain", () => {
    expect(schoolMatches(KASU, "oxford")).toBe(false)
  })

  /**
   * AND NOT ACROSS THE JOIN. The canvas concatenates the three fields and
   * searches the join (:280), so "university kasu" — a string no single
   * field holds — is offered as a match. §C1 says "name, short name and
   * slug", three fields, so each is searched on its own.
   *
   * The pair here is consequential: the same query matches the
   * concatenation and no field, which is the only query shape that can
   * tell the two implementations apart.
   */
  it("does not match a query spanning two fields", () => {
    const joined = `${KASU.name} ${KASU.shortName} ${KASU.slug}`.toLowerCase()
    const query = "university kdsu"

    expect(joined).toContain(query)
    expect(schoolMatches(KASU, query)).toBe(false)
  })
})

describe("§C1 · what the list holds", () => {
  it('captions the empty field "RECENT" and a query "MATCHES"', () => {
    expect(pickerHeading("")).toBe("RECENT")
    expect(pickerHeading("   ")).toBe("RECENT")
    expect(pickerHeading("kasu")).toBe("MATCHES")
  })

  it("shows the remembered schools, in remembered order", () => {
    expect(pickerOptions(POOL, "", ["abu", "kasu"])).toEqual([ABU, KASU])
  })

  /**
   * A REMEMBERED SCHOOL THAT IS GONE IS DROPPED, not left as a gap — a
   * school can be deleted after it was opened, and the canvas filters for
   * exactly this (:279).
   */
  it("drops a remembered slug the pool no longer has", () => {
    expect(pickerOptions(POOL, "", ["deleted", "kasu"])).toEqual([KASU])
  })

  /**
   * NOTHING REMEMBERED FALLS BACK TO THE POOL, still captioned RECENT.
   * The canvas's own `rec.length ? … : pool`, lifted rather than
   * corrected: an empty dropdown on first use is a state nobody drew.
   */
  it("falls back to the head of the pool on a first visit", () => {
    expect(pickerOptions(POOL, "", [])).toEqual(POOL)
    expect(pickerHeading("")).toBe("RECENT")
  })

  it("caps the empty field at five", () => {
    const many = Array.from({ length: 9 }, (_, i) =>
      school(`s${i}`, `School ${i}`, `S${i}`)
    )

    expect(pickerOptions(many, "", [])).toHaveLength(RECENT_CAP)
    expect(RECENT_CAP).toBe(5)
  })

  /** "up to 8 results" — and the cap is the named one, not a literal. */
  it("caps a query at eight", () => {
    const many = Array.from({ length: 20 }, (_, i) =>
      school(`uni${i}`, `University ${i}`, `U${i}`)
    )

    expect(pickerOptions(many, "university", [])).toHaveLength(MATCH_CAP)
    expect(MATCH_CAP).toBe(8)
  })

  /**
   * THE TWO CAPS ARE DIFFERENT NUMBERS, which is why both branches need
   * their own assertion: a single cap would satisfy one of §C1's two
   * clauses and quietly break the other.
   */
  it("keeps the two caps apart", () => {
    expect(MATCH_CAP).not.toBe(RECENT_CAP)
  })

  it("is empty for a query nothing matches", () => {
    expect(pickerOptions(POOL, "oxford", [])).toEqual([])
  })
})

describe("§C1 · the option and the no-match line", () => {
  it('reads "{SHORT} · {slug}" under the name', () => {
    expect(optionSub(KASU)).toBe("KDSU · kasu")
  })

  /** Curly quotes, as ruled — not the typewriter pair. */
  it("quotes the query back with curly quotes", () => {
    expect(noMatchLine("oxford")).toBe("No school matches “oxford”.")
    expect(noMatchLine("oxford")).not.toContain('"')
  })

  it("quotes the query untrimmed, as it was typed", () => {
    expect(noMatchLine(" ox ")).toBe("No school matches “ ox ”.")
  })

  it("splits the name around the match for the bold run", () => {
    expect(highlightParts("Kaduna State University", "state")).toEqual({
      pre: "Kaduna ",
      hit: "State",
      post: " University",
    })
  })

  it("keeps the matched case from the name, not the query", () => {
    expect(highlightParts("Kaduna State University", "STATE").hit).toBe("State")
  })

  /**
   * A MATCH THAT IS NOT IN THE NAME RENDERS NO BOLD RUN. The canvas
   * measures the highlight against `o.name` alone, so a slug-only or
   * short-name-only hit shows the name plain — and §C1 draws the
   * highlight on the name, so no second treatment is invented for the
   * sub-line.
   */
  it("renders no bold run when the match was in the slug alone", () => {
    expect(highlightParts("Federal Varsity", "fuoye")).toEqual({
      pre: "Federal Varsity",
      hit: "",
      post: "",
    })
  })

  it("renders no bold run for an empty query", () => {
    expect(highlightParts("Kaduna State University", "")).toEqual({
      pre: "Kaduna State University",
      hit: "",
      post: "",
    })
  })
})

describe("§C1 · the keyboard", () => {
  it("moves down and stops at the last option", () => {
    expect(nextHighlight("ArrowDown", 0, 3)).toBe(1)
    expect(nextHighlight("ArrowDown", 2, 3)).toBe(2)
  })

  it("moves up and stops at the first", () => {
    expect(nextHighlight("ArrowUp", 2, 3)).toBe(1)
    expect(nextHighlight("ArrowUp", 0, 3)).toBe(0)
  })

  /** CLAMPED, NOT WRAPPED — the canvas's min/max, both ends. */
  it("does not wrap around either end", () => {
    expect(nextHighlight("ArrowDown", 2, 3)).not.toBe(0)
    expect(nextHighlight("ArrowUp", 0, 3)).not.toBe(2)
  })

  /**
   * AND NEVER NEGATIVE. The canvas's own clamp gives -1 on an empty list
   * (`Math.min(list.length - 1, …)`), which it survives because `list[-1]`
   * is undefined — but a negative index in state is a trap for whatever
   * reads it next.
   */
  it("clamps to zero on an empty list rather than going negative", () => {
    expect(nextHighlight("ArrowDown", 0, 0)).toBe(0)
    expect(nextHighlight("ArrowUp", 0, 0)).toBe(0)
  })

  /** Null means "not ours" — the caller must leave the event alone. */
  it("claims only the two arrows", () => {
    for (const key of ["Enter", "Escape", "Tab", "a", "ArrowLeft"]) {
      expect(nextHighlight(key, 0, 3)).toBe(null)
    }
  })
})

describe("§C1 · remembering", () => {
  it("puts the newest first", () => {
    expect(rememberSchool(["abu"], "kasu")).toEqual(["kasu", "abu"])
  })

  /** Re-opening a school MOVES it rather than duplicating it. */
  it("moves a school already remembered to the front", () => {
    expect(rememberSchool(["abu", "kasu", "unilag"], "kasu")).toEqual([
      "kasu",
      "abu",
      "unilag",
    ])
  })

  it("keeps five and drops the oldest", () => {
    expect(rememberSchool(["a", "b", "c", "d", "e"], "f")).toEqual([
      "f",
      "a",
      "b",
      "c",
      "d",
    ])
  })

  it("does not mutate what it was given", () => {
    const held = ["abu"]

    rememberSchool(held, "kasu")

    expect(held).toEqual(["abu"])
  })
})
