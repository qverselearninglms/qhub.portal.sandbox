/**
 * WHERE B206's JUMPS LAND — ids only, and nothing else in this file.
 *
 * ===================================================================
 * A SEPARATE MODULE BECAUSE THE IMPORTS WOULD OTHERWISE BE A CYCLE
 * ===================================================================
 * These were declared beside the components that render them, which reads
 * well and does not work: `go-live-jumps` needs the ids to build its table,
 * and `GoLiveChecklistCard` needs the table to draw a row's icon. Those two
 * importing each other is a cycle, and a cycle here does not fail loudly — the
 * id simply evaluates to `undefined` in whichever module initialises second,
 * so row 13's jump quietly scrolls nowhere and every test that checks a field
 * at a time still passes. It took a deep-equality assertion to see it.
 *
 * Ids have no dependencies of their own, so they go in the leaf.
 */

/** The go-live card itself — where "← Back to checklist" returns to (§3). */
export const GO_LIVE_ANCHOR = "go-live-checklist"

/** Row 2's target: the Identity card on Overview. */
export const SHORT_NAME_ANCHOR = "go-live-short-name"

/** Row 13's target: the test-registration box on Overview. */
export const TEST_REGISTRATION_ANCHOR = "go-live-test-registration"

/**
 * WHERE ROW 13's RING GOES, which is NOT where its scroll goes.
 *
 * B207 ask 4: "a ring on a box-less `div` reads as nothing, so ring its input
 * and Check button row instead … with radius equal to the input's own." The
 * scroll still targets the whole box, so the heading stays in view; only the
 * ring narrows to something with edges to draw.
 *
 * Row 2 needs no such split — `ShortNameCard`'s section is a real box — so its
 * ring and its scroll are the same element.
 */
export const TEST_REGISTRATION_RING = "go-live-test-registration-field"

/** Row 3's target on Payments, in its gateway variant. */
export const GATEWAY_READINESS_ANCHOR = "go-live-gateway-readiness"
