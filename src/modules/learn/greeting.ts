/**
 * The Student App's home greeting.
 *
 * Boundaries are the bundle 27 canvas's own, kept in that order so they read
 * the same way here as they do there: the small hours are evening, not
 * morning, so somebody up at 3am is not greeted with "Good morning".
 */
export function greetingFor(date: Date = new Date()): string {
  const hour = date.getHours()

  if (hour < 5) return "Good evening"
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"

  return "Good evening"
}
