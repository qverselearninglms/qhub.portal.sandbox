import {
  daysFromToday,
  weekdayDay,
  weekdayOf,
} from "@/modules/portal/data/calendar"
import type { WireInstitutionOverview } from "@/services/institutionOverviewApi"

/**
 * The dashboard's figures, wire shape to the shape the canvas draws.
 *
 * Bundle 34's rule throughout: a figure the institution cannot answer shows an
 * em dash with the reason in words, never a placeholder number. The wording is
 * Design's where they gave it.
 */

/** The dash a tile shows when its figure cannot be computed. */
export const EMPTY = "—"

/** The canvas's own day names, rather than a locale's. */
const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
]

/** Warn tone once storage passes this share of the quota. */
const STORAGE_WARN_AT = 0.85

/**
 * "9.3 GB", and "15 GB" for a whole number.
 *
 * The canvas writes the used figure with a decimal and the quota without —
 * "9.3 GB" against "of 15 GB" — which is one rule, not two: a trailing .0 is
 * dropped.
 */
export function formatGb(bytes: number): string {
  const gb = (bytes / 1_000_000_000).toFixed(1)

  return `${gb.endsWith(".0") ? gb.slice(0, -2) : gb} GB`
}

export type OverviewFigure = {
  value: string
  delta: string
  tone?: "warn"
}

/** Students on the roll, and how many joined this session. */
export function rollFigure(o: WireInstitutionOverview): OverviewFigure {
  return {
    value: o.roll.count.toLocaleString(),
    // Dropped when the session has no start date: "+0 this session" asserts
    // nobody joined, which is not the same as not knowing.
    delta:
      o.roll.joinedThisSession === null
        ? ""
        : `+${o.roll.joinedThisSession.toLocaleString()} this session`,
  }
}

/** Distinct students seen this week, as a share of the roll. */
export function activeThisWeekFigure(
  o: WireInstitutionOverview
): OverviewFigure {
  if (o.activeThisWeek === null) {
    return { value: EMPTY, delta: "not measured yet" }
  }

  const share =
    o.roll.count === 0
      ? null
      : Math.round((o.activeThisWeek / o.roll.count) * 100)

  return {
    value: o.activeThisWeek.toLocaleString(),
    delta: share === null ? "of the roll" : `${share}% of roll`,
  }
}

/**
 * Bytes used against the platform-set FILE-storage quota.
 *
 * The delta names which quota it is a share of. Two ceilings exist —
 * file storage and the database — and a bare "of 15 GB · 62%" beside a
 * dashboard that also reports a database limit lets one be read as the
 * other: comfortable against a ceiling that does not govern you, or warned
 * by one you are nowhere near.
 */
export function storageFigure(o: WireInstitutionOverview): OverviewFigure {
  if (o.mediaStorage === null) {
    return { value: EMPTY, delta: "no quota set" }
  }

  const { usedBytes, quotaBytes } = o.mediaStorage

  // A quota with no reading behind it. The file tree is only walked by the
  // platform's own sweep, so an institution can hold a quota and files for
  // months with nothing measured — and "0 GB · 0%" is a stronger claim than
  // a blank: it says the school is storing nothing. No share, so no warn
  // tint either; there is nothing to be 85% of.
  if (usedBytes === null) {
    return { value: EMPTY, delta: "not measured yet" }
  }

  const share = Math.round((usedBytes / quotaBytes) * 100)

  return {
    value: formatGb(usedBytes),
    delta: `of the ${formatGb(quotaBytes)} file-storage quota · ${share}% — database quota is separate`,
    // The canvas draws this tile in warn tone; bundle 34 says at 85%, so
    // below that it reads like any other figure.
    ...(usedBytes / quotaBytes >= STORAGE_WARN_AT
      ? { tone: "warn" as const }
      : {}),
  }
}

/**
 * When registration closes — "Friday" as the canvas draws it (IP39:2296).
 *
 * A weekday alone is unambiguous only inside the coming week, so beyond that
 * the date is named too, in the weekday form bundle 63 rules for a weekday
 * ahead of a date: "Fri 25 Sep". Bundle 34 gives the source and the omission
 * rule; the within-the-week form is the canvas's.
 */
export function registrationLabel(iso: string, now = new Date()): string {
  // Counted from Lagos's today, never the browser's (README bundle 60).
  if (daysFromToday(iso, now) <= 6) {
    return DAYS[weekdayOf(iso)]!
  }

  return weekdayDay(iso)
}
