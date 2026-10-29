/**
 * WHERE THE CONSOLE'S REGISTRATION-FORM BUILDER LIVES, AND THE WORDS THAT
 * POINT AT IT — B141 §1.3, as corrected by B143 §1–§3.
 *
 * ===================================================================
 * THE ROUTE IS A FLAT SEGMENT WITH `?tenant=`, NOT §1.3's NESTED PATH
 * ===================================================================
 * §1.3 names `/platform/tenants/{tenant}/registration-form`. This route is
 * `/platform/registration-form?tenant={id}`, and the deviation is deliberate:
 *
 *  - Every shipped console page is a single flat segment. The only dynamic
 *    segment in the whole console is `[institutionId]`, and it sits at the top
 *    level rendering the estate list with a drawer open — not a per-school
 *    screen.
 *  - Both shipped signposts carry the school in `?tenant=` and read it back
 *    through ONE `tenantIdFromParam`, whose fifteen-case refusal table is what
 *    stands between a bad parameter and a request for `.../tenants/NaN/...`.
 *    A path segment has no such reader.
 *  - §1.3's string is BYTE-IDENTICAL to the API endpoint: the backend
 *    registers `GET /platform/tenants/{tenant}/registration-forms/draft` under
 *    `/api/v1`. Minting it as a page URL too would mean a path in a log or a
 *    ticket no longer said which host answered it.
 *
 * §1.3 almost certainly transcribed the endpoint path rather than ruling a URL
 * shape; its own cited precedent, Websites, is at `/platform/websites?tenant=`.
 *
 * ===================================================================
 * WHY A FULL SCREEN AT ALL — B143 §1's CORRECTED REASON
 * ===================================================================
 * B141 §1.3 justified it as avoiding "a tab bar inside a tab bar". That reason
 * is withdrawn: `ProgrammesScreen` already owns a three-tab row inside the
 * institution drawer. B143 §1 replaces it with size — **the builder needs the
 * full width**: it is seven panes deep (six here), with its own inspector and
 * preview. Programmes' three tabs fit a drawer; this does not.
 *
 * ===================================================================
 * THE CONSTANTS LIVE HERE AND NOT IN THE TAB
 * ===================================================================
 * The route helper is read by the tab that links to it AND by the page that
 * answers the link, so a change to the parameter's name cannot land in one
 * without the other. That is `platform-fee-collection/signpost.ts`'s own
 * reasoning and it holds identically.
 */

/**
 * ONE READING OF `?tenant=`, NOT A SECOND ONE — re-exported, never copied.
 *
 * Its refusals (absent, empty, a word, a float, a negative, `0x10`, `1e3`, a
 * non-safe integer) are a fifteen-case table pinned by that module's suite. A
 * private copy here would be a second table that agrees by habit until one of
 * them is corrected.
 */
export { tenantIdFromParam } from "@/modules/platform-websites/signpost"

export const REGFORM_TENANT_PARAM = "tenant"

/** `MI:3419`'s pane title, which is also the page's. */
export const REGFORM_PANE_TITLE = "Registration form"

/**
 * THE PURPOSE LINE — `MI:3419`, lifted verbatim per B143 §3.
 *
 * B141 §1.3's three-element list omitted it, which would have been us deleting
 * drawn copy; §3 confirms it stays. Both shipped signposts carry such a line
 * as a module constant, pinned by their suites.
 *
 * STRAIGHT QUOTES AROUND THE FEE STAGE, because the canvas's are straight and
 * the repo's apostrophe sweep holds curly ones at zero. The inner phrase is
 * the fee contract's own stage name, so it is quoted rather than paraphrased.
 */
export const REGFORM_PANE_PURPOSE =
  "The branded form this school's admitted students fill in. Submitting raises " +
  'the fees its contract sets for "After the registration form".'

/**
 * THE LINK — B143 §1, which withdrew B141 §1.3's "Open form builder ↗".
 *
 * The canvas draws "Open full screen ↗" at `MI:3419`, both shipped signposts
 * export exactly this string, both their suites assert it with the arrow, and
 * B94 §12 is the rule putting that link on drawer tabs and nowhere else. §1.3
 * contradicted the canvas it was ruling on; §1 settles it in the canvas's
 * favour, and no shipped surface or test changes.
 */
export const REGFORM_PANE_OPEN_FULL_SCREEN = "Open full screen ↗"

/**
 * THE WIZARD'S REVIEW ROW — `MI:9019`, lifted verbatim.
 *
 * It was withheld while the drawer had no Registration form tab, because it
 * sends an operator there in as many words. It lives HERE rather than in the
 * wizard because the tab it names is this module's, so the sentence and the
 * route it points at cannot drift apart.
 *
 * THE ARROW IS THE CANVAS'S "→", not the signpost link's "↗". One is a path
 * through the console and the other is a link that leaves the drawer; the
 * canvas distinguishes them and so does this.
 */
/**
 * B144 §G10 — the full-screen route with no school chosen yet.
 *
 * "institution" AND "open", replacing "Choose a school to see its
 * registration form." The neighbouring line at the same slot — "Opening this
 * school's registration form…", for a drawer link still resolving — is NOT
 * ruled by §G10 and is left as it is; it says "school" where this now says
 * "institution", which is a question for Design rather than a licence to
 * reword an unruled sentence.
 */
export const CHOOSE_AN_INSTITUTION =
  "Choose an institution to open its registration form."

export const REGISTRATION_FORM_AT_REVIEW =
  "A standard form is ready · brand and publish it from the institution " +
  "drawer → Registration form"

/**
 * Where the drawer's pane sends an operator.
 *
 * ONE COMPOSER FOR BOTH ENDS. The tab builds the href from this and the page
 * reads the parameter back through `tenantIdFromParam`, so the parameter's
 * name exists in one place.
 */
export function regformRouteFor(tenantId: number): string {
  return `/platform/registration-form?${REGFORM_TENANT_PARAM}=${tenantId}`
}
