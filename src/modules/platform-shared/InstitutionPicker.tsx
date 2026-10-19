"use client"

import { useState } from "react"

import { useInstitutions } from "@/modules/institutions/hooks/use-institutions"
import {
  RECENT_CAP,
  readRecentSchools,
  rememberSchool,
  writeRecentSchools,
} from "@/modules/platform-shared/recent-schools"

/**
 * THE INSTITUTION PICKER — B106 §C1, drawn in Settlements
 * (Settlements.dc.html:42-48, view model :279-286).
 *
 * §C1 in full:
 *   Matching      — searches name, short name and slug.
 *   Empty field   — the 5 most recently opened schools, labelled "Recent".
 *   Typing        — up to 8 results, with the match highlighted.
 *   No match      — "No school matches “{q}”."
 *   Keyboard      — ↑ ↓ Enter Esc.
 *   Option layout — the name, with "{SHORT} · {slug}" under it.
 *
 * ===================================================================
 * ONE CONTROL, AND WHY IT IS NOT A DEDUPE
 * ===================================================================
 * There are eleven places in this console that select an institution, and
 * this replaces none of them: ten are a different shape — native selects,
 * chip multi-selects, a card wall, two of them reading a different source
 * entirely — and §C1 specifies exactly one shape, the single-select
 * always-populated typeahead. The one existing control of that shape lives
 * inside NewTaskDialog and is ruled to a 6-result cap (README:1604-1606)
 * against §C1's 8, so it keeps its own constant rather than being bent to
 * this one.
 *
 * It is shared the way DateRangeModal is shared, and for the reason that
 * component's docblock gives: one control for every surface, or they drift.
 *
 * ===================================================================
 * THE POOL IS FETCHED ONCE AND FILTERED HERE
 * ===================================================================
 * The canvas matches over its whole pool client-side (:280) and so does
 * this. That is not a shortcut — it is what makes the rest of §C1 possible:
 *
 *   - `GET /platform/tenants?search=` matches `name` and `slug` and NOT
 *     `short_name` (TenantController::index), so a server-side search could
 *     not honour "searches name, short name and slug" without an API change.
 *   - The Recent branch has five SLUGS to resolve into five schools, and
 *     there is no `slugs[]` filter to resolve them in one call.
 *
 * Both dissolve with the pool in hand. It also means no debounce is needed,
 * because no keystroke reaches the network.
 */

/** §C1: "up to 8 results". */
export const MATCH_CAP = 8

/**
 * One school as this control reads it — the three fields §C1 matches on.
 *
 * `shortName` is NEVER NULL: the server resolves `tenants.short_name`, else
 * the capitals of the name, else the name cut to twenty. A fallback here
 * would duplicate a resolver that already ran.
 */
export type PickableSchool = {
  id: number
  name: string
  slug: string
  shortName: string
}

/**
 * Whether a school matches — EACH FIELD ON ITS OWN.
 *
 * The canvas concatenates the three and searches the join
 * (`(o.name + " " + o.short + " " + o.slug)`, :280), which matches a query
 * that SPANS two fields: "kasu kad" hits "Kaduna State University KASU
 * kasu" across the name/short boundary and is offered as a match on a
 * string no field contains.
 *
 * §C1 is the authority and says "searches name, short name and slug" —
 * three fields, not their concatenation — so each is tested separately.
 * Nothing drawn changes: every query that matches a field still matches,
 * and only the cross-boundary artifact stops.
 */
export function schoolMatches(school: PickableSchool, query: string): boolean {
  const needle = query.trim().toLowerCase()

  if (needle === "") return true

  return [school.name, school.shortName, school.slug].some((field) =>
    field.toLowerCase().includes(needle)
  )
}

/**
 * What the list shows — the two branches of :280.
 *
 * TYPING: the matches, capped at 8.
 * EMPTY: the remembered schools in remembered order, capped at 5 — and when
 * nothing is remembered yet, the first 5 of the pool, STILL CAPTIONED
 * "RECENT". That fallback is the canvas's own (`rec.length ? … : pool`) and
 * is lifted rather than corrected: a control that showed an empty dropdown
 * on first use would be a state nobody drew, and the caption is §C1's.
 *
 * A remembered slug no longer in the pool is DROPPED, not rendered as a
 * gap — the canvas filters for exactly that (`rec.filter(x => all.some(…))`,
 * :279), because a school can be deleted after it was opened.
 */
export function pickerOptions(
  pool: readonly PickableSchool[],
  query: string,
  remembered: readonly string[]
): PickableSchool[] {
  if (query.trim() !== "") {
    return pool
      .filter((school) => schoolMatches(school, query))
      .slice(0, MATCH_CAP)
  }

  const recent = remembered
    .map((slug) => pool.find((school) => school.slug === slug))
    .filter((school): school is PickableSchool => school !== undefined)

  return (recent.length > 0 ? recent : pool).slice(0, RECENT_CAP)
}

/** The caption over the list (:283) — the two words, and only these. */
export function pickerHeading(query: string): "MATCHES" | "RECENT" {
  return query.trim() === "" ? "RECENT" : "MATCHES"
}

/**
 * The no-match sentence (:283), with §C1's CURLY QUOTES.
 *
 * The raw query goes in it, untrimmed, because it is being quoted back to
 * the person who typed it.
 */
export function noMatchLine(query: string): string {
  return `No school matches “${query}”.`
}

/**
 * The option's name split around the match, for the bold run (:286).
 *
 * MEASURED AGAINST THE NAME ALONE, which is the canvas's own `k =
 * o.name.toLowerCase().indexOf(qq)`. A query that matched only the short
 * name or the slug therefore renders with no bold run at all, and the
 * sub-line is never highlighted — §C1 says "with the match highlighted" and
 * draws it on the name, so that is where it is. Not inventing a second
 * highlight treatment for the sub-line is the point.
 */
export function highlightParts(
  name: string,
  query: string
): { pre: string; hit: string; post: string } {
  const needle = query.trim().toLowerCase()
  const at = needle === "" ? -1 : name.toLowerCase().indexOf(needle)

  if (at < 0) return { pre: name, hit: "", post: "" }

  return {
    pre: name.slice(0, at),
    hit: name.slice(at, at + needle.length),
    post: name.slice(at + needle.length),
  }
}

/** The option's sub-line (:286) — "{SHORT} · {slug}". */
export function optionSub(school: PickableSchool): string {
  return `${school.shortName} · ${school.slug}`
}

/**
 * Where the highlight goes next (:285). `null` means "this key is not
 * ours" — the caller leaves the event alone.
 *
 * CLAMPED AT BOTH ENDS AND NOT WRAPPED, which is the canvas's `Math.min(
 * list.length - 1, …)` / `Math.max(0, …)`.
 *
 * THE DOWN ARROW TAKES A FLOOR THE CANVAS DOES NOT HAVE. On an EMPTY list
 * `Math.min(length - 1, …)` is `Math.min(-1, …)` — the canvas sets its
 * highlight to -1 there, which is harmless for it because `list[-1]` is
 * undefined and Enter does nothing. It is still a negative index carried in
 * state, and the next thing to read it positionally would be wrong. The
 * floor costs nothing: for any list with something in it, `min(length - 1,
 * current + 1)` is already >= 0, so every drawn case is unchanged.
 */
export function nextHighlight(
  key: string,
  current: number,
  length: number
): number | null {
  if (key === "ArrowDown") {
    return Math.max(0, Math.min(length - 1, current + 1))
  }

  if (key === "ArrowUp") return Math.max(0, current - 1)

  return null
}

export function InstitutionPicker({
  picked,
  onPick,
}: {
  /**
   * The school already chosen, or null for nothing yet.
   *
   * §C1's control is always populated, because the canvas picker opens on a
   * demo school; the console route it lands on reads estate-wide until a
   * school is chosen, so null is the real initial state. It is drawn as the
   * drawn placeholder with nothing in the box — the absence of a value in
   * the control §C1 specifies, rather than a second state invented for it.
   */
  picked: PickableSchool | null
  onPick: (school: PickableSchool) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [highlight, setHighlight] = useState(0)
  /*
   * READ LAZILY, ONCE, AND NOT IN AN EFFECT.
   *
   * The server has no `localStorage`, so this reads [] there and the stored
   * list on the client — which would be a hydration mismatch if it reached
   * the first paint. IT CANNOT: `remembered` feeds `options`, and `options`
   * is only rendered inside the `open &&` branch, which starts closed. The
   * server and the client therefore emit the same HTML, and the stored list
   * is in hand by the time a focus opens the list.
   *
   * `readRecentSchools()` is the SSR guard; this is why it can be called
   * during render at all.
   */
  const [remembered, setRemembered] = useState<string[]>(readRecentSchools)

  /*
   * ONE READ, BIG ENOUGH TO BE THE POOL. `perPage` is asked for explicitly
   * rather than inherited: the server's default is 25, and a picker that
   * silently searched the newest 25 of two hundred schools would look like
   * it was working.
   */
  const schools = useInstitutions({ perPage: 500 })

  const pool: PickableSchool[] = (schools.data?.data ?? []).map((school) => ({
    id: school.id,
    name: school.name,
    slug: school.slug,
    shortName: school.shortName,
  }))

  const options = pickerOptions(pool, query, remembered)
  const heading = pickerHeading(query)
  const nothingMatched = query.trim() !== "" && options.length === 0

  function pick(school: PickableSchool) {
    const next = rememberSchool(remembered, school.slug)

    setRemembered(next)
    writeRecentSchools(next)

    setOpen(false)
    setQuery("")
    setHighlight(0)

    onPick(school)
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false)
      return
    }

    if (event.key === "Enter") {
      const chosen = options[highlight]

      if (chosen !== undefined) {
        event.preventDefault()
        pick(chosen)
      }

      return
    }

    const moved = nextHighlight(event.key, highlight, options.length)

    if (moved !== null) {
      // The caret would otherwise jump to either end of the box, which on a
      // list being driven by the arrows is the opposite of what was asked.
      event.preventDefault()
      setHighlight(moved)
    }
  }

  return (
    <div style={{ position: "relative" }}>
      <input
        value={open ? query : (picked?.name ?? "")}
        placeholder="Search name, short name or slug"
        aria-label="Search for a school"
        onFocus={() => {
          setOpen(true)
          setQuery("")
          setHighlight(0)
        }}
        onChange={(event) => {
          setQuery(event.target.value)
          setOpen(true)
          setHighlight(0)
        }}
        onKeyDown={onKeyDown}
        style={{
          width: "100%",
          background: "var(--card)",
          border: "1px solid var(--line-strong)",
          borderRadius: 10,
          padding: "8px 10px",
          fontSize: 13,
          color: "var(--txt)",
        }}
      />

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            right: 0,
            zIndex: 40,
            background: "var(--surface-solid)",
            borderRadius: 12,
            boxShadow: "var(--shadow-pop)",
            padding: 6,
          }}
        >
          <div
            style={{
              fontSize: 10,
              letterSpacing: ".08em",
              color: "var(--txt4)",
              fontWeight: 600,
              padding: "6px 8px 4px",
            }}
          >
            {heading}
          </div>

          {nothingMatched && (
            <div style={{ fontSize: 12.5, color: "var(--txt3)", padding: 8 }}>
              {noMatchLine(query)}
            </div>
          )}

          {options.map((school, index) => {
            const { pre, hit, post } = highlightParts(school.name, query)

            return (
              /* A REAL BUTTON. The canvas draws these as divs with
                 onMouseDown; a clickable div is held to role + tabIndex +
                 Enter/Space by this module's own sweep, and a button is
                 all three for free. There is no blur-to-close handler
                 here — the canvas has none, it has the Close row below —
                 so onClick fires before anything can dismiss the list. */
              <button
                key={school.slug}
                type="button"
                onClick={() => pick(school)}
                onMouseEnter={() => setHighlight(index)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "7px 8px",
                  borderRadius: 8,
                  cursor: "pointer",
                  background:
                    index === highlight ? "var(--panel)" : "transparent",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                <div style={{ fontSize: 13, color: "var(--txt)" }}>
                  {pre}
                  <b style={{ fontWeight: 600 }}>{hit}</b>
                  {post}
                </div>
                <div
                  style={{
                    fontFamily: "'Geist Mono', monospace",
                    fontSize: 10.5,
                    color: "var(--txt4)",
                  }}
                >
                  {optionSub(school)}
                </div>
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setOpen(false)}
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              fontSize: 11.5,
              color: "var(--txt3)",
              padding: "6px 8px",
              cursor: "pointer",
              background: "transparent",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            Close
          </button>
        </div>
      )}
    </div>
  )
}
