import { STAFF_EMAIL_PLACEHOLDER_FALLBACK } from "@/lib/tenant/chrome"
import type {
  Institution,
  ProvisioningProgress,
  ProvisionInstitutionPayload,
} from "@/modules/institutions/types"
import {
  domainRule,
  offDomainRefusal,
} from "@/modules/portal/data/inviteLecturer"

/**
 * The onboarding wizard's primary admin (D8a) — MI39's drawn copy and the pure
 * pieces the dialog is built from.
 *
 * The admin is INVITED: the wizard collects a name and a work email and never
 * a password (bundle 58 D8a), and POST /platform/tenants refuses
 * `adminPassword` by presence. Every sentence below was extracted from the
 * bundle 39 handoff by script (scratchpad/p4wizfe/extract.py) and is pinned
 * code point for code point in the test beside this file.
 *
 * STEPS. The canvas folds the admin into step 1 ("Identity & admin",
 * MI39:8073); production keeps its 5-step split with the admin on its own
 * last step, which bundle 60 WIZARD sanctions ("5 steps is correct (admin
 * fields added a step)").
 *
 * THE PROVISIONING PANEL DRAWS NO DETAIL FOR THE INVITE STEP. MI39:4772's
 * detail ends "sent/failed lands in your bell either way", and nothing sends
 * a provisioning or invite outcome to the bell. D8 (a) (README39:859-862)
 * blocks provisioning from claiming otherwise — "the wizard says what happens
 * today" — and a ruling beats the canvas, so the clause is not shipped, and
 * the rest of the sentence is not cut down into copy nobody drew. The other
 * drawn detail for the same label (MI39:4776) is the duplicate op awaiting
 * Design's strike, and a failed invite (`primary_admin_invite_failed`) has no
 * drawn row at all (design gaps).
 */

/**
 * The wizard's done state (MI40:3566-3574), extracted by script. Bundle 64's
 * first bullet rewrote the paragraph: "A 7-day invitation went to the primary
 * admin — they can't sign in until they set a password from it." replaces
 * the struck "can sign in at {domain}" claim (README40, Bundle 64).
 */
export const PROVISIONED_BODY =
  "The tenant is live and empty. A 7-day invitation went to the primary admin — they can't sign in until they set a password from it. Nothing else happens until they do, and nobody at QHub can act inside their tenant."

/** MI40:3570's title, "{{ wizName }} is provisioned". */
export function provisionedTitle(name: string): string {
  return `${name} is provisioned`
}

/** MI40:3573. */
export const PROVISIONED_DONE = "Done"

/** The run's step that records the primary admin's invitation going out. */
export const PRIMARY_ADMIN_INVITED = "primary_admin_invited"

/**
 * Whether the run's done state is the drawn one (MI40:3566-3574).
 *
 * Only a SUCCEEDED run whose invite step was recorded as
 * `primary_admin_invited` — the mail handed over. The paragraph says "A 7-day
 * invitation went to the primary admin", and the run can finish without that
 * being true: `primary_admin_invite_failed` (the mail could not be handed
 * over, which does not fail the run) and `admin_created` (the CLI's
 * typed-password path) both complete the same step. Those keep the panel's
 * existing done rendering, which claims nothing about an invitation.
 */
export function drawsProvisionedPanel(
  progress: Pick<ProvisioningProgress, "status" | "steps"> | undefined
): boolean {
  if (progress?.status !== "SUCCEEDED") return false

  return progress.steps.some((s) => s.key === PRIMARY_ADMIN_INVITED && s.done)
}

/**
 * The done state's host line (MI40:3571 draws `{slug}.qhub.qverselearning.org`,
 * the canvas's seed pattern): the institution's own primary host, as the POST
 * answered it, the way the institutions table picks it. "" when it has none,
 * and the line collapses rather than drawing an empty one.
 */
export function provisionedHost(
  institution: Pick<Institution, "domains">
): string {
  const primary =
    institution.domains.find((d) => d.isPrimary) ?? institution.domains[0]

  return primary?.domain ?? ""
}

/**
 * The production wizard's steps. Not the canvas's four — see above.
 */
export const WIZARD_STEPS = [
  "Institution",
  "Academic profile",
  "Infrastructure",
  "Branding",
  "Administrator",
] as const

/**
 * Which fields each step validates before "Continue" moves on, so an operator
 * is never shown errors for a step they have not reached.
 *
 * `staffEmailDomain` is the drawn "Official domain" (D12: the staff
 * email-domain rule the wizard writes). `domain` is the institution's host,
 * which the API still requires and the canvas no longer draws a field for —
 * the ruled custom-host field is phase 10 (design gap).
 */
export const WIZARD_STEP_FIELDS: ReadonlyArray<
  ReadonlyArray<keyof ProvisionInstitutionPayload>
> = [
  ["name", "slug", "staffEmailDomain", "domain", "plan"],
  [
    "programCategories",
    "awardTypes",
    "regulator",
    "calendarUnit",
    "periodsPerSession",
  ],
  ["dbHost", "dbPort", "dbUsername", "dbSslCa"],
  [
    "tagline",
    "websiteUrl",
    "logoUrl",
    "supportEmail",
    "supportPhone",
    "branding",
  ],
  ["adminName", "adminEmail"],
]

/** MI39:3584-3586 — the D12 rule's field, its placeholder and its caption. */
export const OFFICIAL_DOMAIN_LABEL = "Official domain"
export const OFFICIAL_DOMAIN_PLACEHOLDER = "unilag.edu.ng"
export const OFFICIAL_DOMAIN_CAPTION = "Admin accounts must use this domain."

/**
 * The REQUIRED host input (`domain`), which MI39 does not draw.
 *
 * Not "Custom domain": in MI39 and the rulings that is the OPTIONAL upgrade
 * host, defaulting to lms.{domain} and live once the school's IT points it
 * (MI39:8132, MI39:4768, bundle 60 WIZARD). This input is required and its
 * value is the host the invitation link opens, so that label would give it a
 * meaning it does not have.
 *
 * Until Design draws the host field (D5 / phase 10), the input keeps the
 * treatment it shipped with before the console lift — label, hint and
 * placeholder restored verbatim from commit a3a5256 — rather than a new one
 * invented here (design gap: a stand-in, not a lift).
 */
export const HOST_LABEL = "Host"
export const HOST_HINT = "The address students and staff will use."
export const HOST_PLACEHOLDER = "unilag.qhub.ng"

/** MI39:3590-3591. */
export const ADMIN_NAME_LABEL = "Primary admin — name"
export const ADMIN_NAME_PLACEHOLDER = "R. Osei"

/** MI39:3594-3596. */
export const ADMIN_EMAIL_LABEL = "Primary admin — work email"
export const ADMIN_EMAIL_PLACEHOLDER = "registrar@unilag.edu.ng"
export const ADMIN_EMAIL_CAPTION =
  "They set their own password from a 7-day invitation — you never see or send one. An address off the official domain is refused."

/**
 * The work-email placeholder, on the official domain the operator typed in
 * step 1.
 *
 * MI39:3595's `registrar@unilag.edu.ng` is an address on the seed school, and
 * bundle 60 D12 FALLBACK rules that "Hard-coded unilag strings are seed data;
 * the lift reads the tenant setting." In the wizard the setting is the
 * "Official domain" field itself, so the drawn local part goes in front of it.
 * With nothing typed there, the ruled placeholder fallback stands in, as it
 * does in the invite modal (`emailPlaceholder`).
 */
export function adminEmailPlaceholder(
  officialDomain: string | null | undefined
): string {
  const rule = domainRule(officialDomain)
  const drawnLocalPart = ADMIN_EMAIL_PLACEHOLDER.slice(
    0,
    ADMIN_EMAIL_PLACEHOLDER.indexOf("@")
  )

  return rule === null
    ? STAFF_EMAIL_PLACEHOLDER_FALLBACK
    : `${drawnLocalPart}@${rule}`
}

/**
 * The inline refusal under the work-email field (bundle 60 WIZARD: "off-domain
 * refusal inline under the email field").
 *
 * A STAND-IN, NOT A LIFT. MI39 draws no sentence and no state for it, so
 * IP39:1444's invite-modal refusal — drawn for the PORTAL's lecturer invite,
 * not for the console's primary admin — is reused with the official domain
 * interpolated; it is the same sentence the API sends
 * (StaffEmailRule::OFF_DOMAIN) for the same rule. While it shows it also
 * replaces MI39:3596's drawn caption, because the field draws one line under
 * the input. Both are for Design (design gap).
 *
 * The comparison is the API's: exact on the domain part, case-insensitive, a
 * subdomain refused. Null while there is no domain to compare — no rule typed
 * yet, or an address with nothing after its "@" — because the ordinary email
 * check is the one that helps then, and the API skips this rule in exactly
 * those cases too.
 */
export function adminEmailRefusal(
  email: string,
  officialDomain: string | null | undefined
): string | null {
  const rule = domainRule(officialDomain)
  if (rule === null) return null

  const address = email.trim().toLowerCase()
  const at = address.lastIndexOf("@")
  if (at <= 0 || at === address.length - 1) return null

  return address.slice(at + 1) === rule ? null : offDomainRefusal(rule)
}

/**
 * The body of POST /platform/tenants from the wizard's values.
 *
 * Optional fields left blank are sent as absent rather than "", which the
 * API's `url` / `email` rules would refuse. The primary admin travels as
 * `adminName` + `adminEmail` beside `staffEmailDomain`; there is no password
 * and no username in the schema to send.
 */
export function provisionPayload(
  values: ProvisionInstitutionPayload
): ProvisionInstitutionPayload {
  return {
    ...values,
    plan: values.plan || undefined,
    tagline: values.tagline || undefined,
    websiteUrl: values.websiteUrl || undefined,
    logoUrl: values.logoUrl || undefined,
    supportEmail: values.supportEmail || undefined,
    supportPhone: values.supportPhone || undefined,
    branding: {
      ...values.branding,
      fontFamily: values.branding.fontFamily || undefined,
    },
  }
}
