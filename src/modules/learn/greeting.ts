import { hourWat } from "@/modules/portal/data/calendar"

/**
 * The Student App's home greeting.
 *
 * Boundaries are the bundle 27 canvas's own, kept in that order so they read
 * the same way here as they do there: the small hours are evening, not
 * morning, so somebody up at 3am is not greeted with "Good morning".
 *
 * The hour is Lagos's, the same clock as every date and time in the app
 * (README bundle 63) — never the browser's. A time that cannot be read falls
 * through to the last greeting, as it always has.
 */
export function greetingFor(date: Date = new Date()): string {
  const hour = hourWat(date) ?? Number.NaN

  if (hour < 5) return "Good evening"
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"

  return "Good evening"
}
