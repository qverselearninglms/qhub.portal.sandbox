import { z } from "zod"

import { INSTANT_HOST_LABEL_MAX } from "@/lib/tenant/instantHost"
import { CONTRACT_FAMILIES } from "@/modules/institutions/components/wizardContract"
import { HIDEABLE_SECTIONS, THEMES } from "@/modules/platform-websites/types"
import {
  DOMAIN_INVALID,
  DOMAIN_SHAPE,
  SHORT_NAME_MAX,
  SHORT_NAME_MIN,
  SHORT_NAME_SHAPE,
} from "@/modules/institutions/wizardAdmin"

/**
 * Mirrors the API's ProvisionTenantRequest rules. The slug pattern is
 * duplicated from the backend deliberately: it is the value that ends up in a
 * CREATE DATABASE statement, so it is validated on both sides rather than the
 * client trusting the server to be the only gate (or vice versa).
 *
 * What a NEW slug may be is narrower than what an existing one is (Q14,
 * README:1042-1043): no underscore and no hyphen, and at most twenty
 * characters. The slug is the institution's address too (D5), so inside this
 * rule `{slug}.qhub.qverselearning.org` is the slug exactly — nothing is
 * mapped, and the console and the browser's address bar read the same. The
 * institutions onboarded while "_" was accepted keep their slugs; this pattern
 * governs the wizard, which only ever creates.
 */
export const INSTITUTION_SLUG_PATTERN = /^[a-z][a-z0-9]{1,19}$/

/**
 * One contract fee's answers, as step 4 collects them.
 *
 * The owner is the COLUMN's alphabet and not the canvas's: `revenue_owner`
 * stores `QVERSE` / `SCHOOL` / `SPLIT` where the canvas draws `qverse` /
 * `school` / `split`, and `feeContractChips` is where that lift happens. A
 * value in the canvas's spelling is one the API refuses.
 */
const contractFeeTermSchema = z.object({
  isActive: z.boolean(),
  amount: z.number().min(0).nullable(),
  revenueOwner: z.enum(["QVERSE", "SCHOOL", "SPLIT"]),
  /*
   * QVERSE'S SHARE OF A SHARED FEE, and nullable for the same reason `amount`
   * is: the field means nothing on the other two owners, and the API clears it
   * there rather than refusing it.
   *
   * It is NOT optional on a SPLIT fee, and that is enforced in the refinement
   * below rather than here, because the condition is a sibling field's value.
   */
  splitPct: z.number().int().nullable(),
})

export const institutionStatusSchema = z.enum([
  "PROVISIONING",
  "ACTIVE",
  "SUSPENDED",
  "ARCHIVED",
])

export const institutionDomainSchema = z.object({
  id: z.number(),
  domain: z.string(),
  isPrimary: z.boolean(),
  verifiedAt: z.string().nullable(),
})

export const provisioningRunSchema = z.object({
  id: z.number(),
  status: z.string(),
  steps: z.array(z.string()),
  error: z.string().nullable(),
  /**
   * The step the run stopped on, for the DEPLOYMENT card's drawn failure line
   * (`dRunFail`, MI:7711). Null on every run that did not fail.
   *
   * `.nullish()` and not `.nullable()`: a console deployed ahead of the API
   * that serves it would otherwise fail the whole institution read over one
   * absent key, blanking the drawer rather than one sentence in it.
   */
  failedAt: z.string().nullish(),
  finishedAt: z.string().nullable(),
})

/** One step of the run, as the progress endpoint reports it. */
export const provisioningStepSchema = z.object({
  key: z.string(),
  label: z.string(),
  done: z.boolean(),
})

export const provisioningProgressSchema = z.object({
  status: z.string(),
  completed: z.number(),
  total: z.number(),
  percent: z.number(),
  steps: z.array(provisioningStepSchema),
  /** The step being attempted when it stopped — why a failed run is readable. */
  failedAt: z.string().nullable(),
  error: z.string().nullable(),
  /** Stopped at step 1 waiting for a dedicated server's password. */
  awaitingCredential: z.boolean().default(false),
  pauseExpiresAt: z.string().nullable().default(null),
  /** Waited past the deadline; the tenant record has been cleaned up. */
  timedOut: z.boolean().default(false),
  /**
   * When the step now in flight began — RULINGS_B158 §2's clock.
   *
   * `.nullish()` AND NOT `.nullable()`, which keeps the key OPTIONAL in the
   * inferred type. The server nulls it for every status but RUNNING, and the
   * no-run frame reports it as null, so the two absent-ish readings a client
   * meets are both honest; making it required would also redden every fixture
   * in this module that predates the field, for no behaviour gained.
   */
  currentStepStartedAt: z.string().nullish(),
})

export const institutionSchema = z.object({
  id: z.number(),
  uuid: z.string(),
  name: z.string(),
  slug: z.string(),
  /**
   * The readable short name — "KASU", not "Kaduna State University".
   *
   * Never null: the server resolves `tenants.short_name`, else the capitals
   * of the name, else the name itself cut to twenty
   * (RegistrationFormDefaults::shortNameFor). A nullable field here would
   * make every consumer carry a fallback the resolver already is.
   */
  shortName: z.string(),
  /**
   * WHETHER A HUMAN EVER AGREED TO THAT NAME — B207 ask 11.
   *
   * The field above is RESOLVED, and the resolution is the problem: with no
   * stored short name the server returns the capitals of the institution's
   * name, so "Kaduna State University" arrives as KSU where the institution
   * is KASU. Nothing in `shortName` alone distinguishes a name somebody
   * confirmed from one the server invented, and the console was printing both
   * in the same voice.
   *
   * ===================================================================
   * `.nullish()` AND NOT `.default(false)`, WHICH IS THE OTHER HABIT HERE
   * ===================================================================
   * `.nullish()` is this file's convention for a field the API may not serve
   * yet — `failedAt` and `currentStepStartedAt` both carry it, for a console
   * deployed ahead of the API that serves it. This is that case.
   *
   * Three booleans in the same file use `.default(false)` instead, and for a
   * schema that is parsed that would be the better shape. THIS ONE IS NOT
   * PARSED: nothing in production calls `institutionSchema.parse`, the read is
   * `apiClient.get<Institution>(...)` — an unchecked TypeScript cast — and all
   * 264 `apiClient.get<T>` sites in this app are the same. zod here DERIVES
   * the type; it does not guard the wire. So `.default(false)` would promise
   * consumers a `boolean` and hand them `undefined` on any deploy where the
   * console ships ahead of the API, and the two deploy separately.
   *
   * ABSENCE MEANS UNCONFIRMED. Read it with `=== true`, never as a bare
   * truthy check — see `goLiveSchoolName`. That direction fails safe: a
   * console talking to an API that has never heard of this field shows the
   * full name, which is never wrong.
   */
  shortNameConfirmed: z.boolean().nullish(),
  status: institutionStatusSchema,
  /*
   * WHEN THE SCHOOL WAS MARKED LIVE, or null.
   *
   * `status` does not answer it — a school is ACTIVE from the moment
   * provisioning finishes, long before anybody marks it live — and B139 §6e
   * gates the console's admission-list upload on exactly this instant.
   *
   * `.nullish()` rather than `.nullable()`: a console built before the API
   * served this field would otherwise fail the whole institution read on a
   * missing key.
   */
  liveAt: z.string().nullish(),
  /**
   * Who provisioned this school, and when — MI:2411's header row.
   *
   * Null on the estate list, which does not carry it: the shaper gates it on
   * the one-school read because it costs an audit query per row. Null here
   * means "not read", not "nobody" — a run with no operator behind it answers
   * 'System'.
   */
  deployedBy: z
    .object({
      name: z.string(),
      at: z.string().nullable(),
      /**
       * The DEPLOYMENT card's drawn sub-line is
       * `{{ dOwnEmail }} · {{ dOwnHow }} · {{ dOwnAt }}` (MI:2494), so the
       * row carries two more facts than the header's "Deployed by {name}".
       *
       * `.catch("")` and not `.nullable()`: a console deployed ahead of the
       * API that serves it would otherwise fail the whole institution read
       * over one absent key, blanking the drawer rather than one clause of
       * one sentence — and `ownerSubLine` already drops an empty clause with
       * its separator.
       */
      email: z
        .string()
        .nullish()
        .catch("")
        .transform((v) => v ?? ""),
      how: z
        .string()
        .nullish()
        .catch("")
        .transform((v) => v ?? ""),
    })
    .nullish(),
  plan: z.string().nullable(),
  // Null unless downtime is announced for this institution.
  maintenance: z
    .object({
      message: z.string().nullable(),
      startsAt: z.string().nullable(),
      endsAt: z.string().nullable(),
      active: z.boolean(),
    })
    .nullable()
    .optional(),
  logoUrl: z.string().nullable(),
  supportEmail: z.string().nullable(),
  supportPhone: z.string().nullable(),
  programCategories: z.array(z.string()).optional(),
  awardTypes: z.array(z.string()).optional(),
  regulator: z.string().nullable().optional(),
  calendarUnit: z.string().nullable().optional(),
  periodsPerSession: z.number().nullable().optional(),
  tagline: z.string().nullable().optional(),
  websiteUrl: z.string().nullable().optional(),
  branding: z
    .object({
      colors: z
        .object({
          primary: z.string().optional(),
          accent: z.string().optional(),
          sidebar: z.string().optional(),
        })
        .optional(),
      fontFamily: z.string().nullable().optional(),
    })
    .optional(),
  // Whether, never where — the API deliberately does not send the host.
  dedicatedDatabaseServer: z.boolean().default(false),

  /*
   * Whether today's nudge to this institution's registry has already gone.
   *
   * Bundle 67 ruling 18 (README:1496-1498) carries the bundle 6 spec
   * verbatim (README:156): "Contact registry" (one nudge/day, then
   * "Contacted today"). The row action reads its state from here rather than
   * fetching each institution's lifecycle payload to decide how one button
   * reads.
   *
   * Optional because the API carries it on the tenant reads that have the
   * column in hand; a payload without it is a payload that cannot say the
   * nudge has gone, which reads as not-yet-contacted rather than as an error.
   */
  contactedToday: z.boolean().optional(),
  provisionedAt: z.string().nullable(),
  createdAt: z.string().nullable(),
  domains: z.array(institutionDomainSchema),
  provisioningRuns: z.array(provisioningRunSchema).optional(),
})

export const programCategorySchema = z.enum([
  "DEGREE",
  "POSTGRADUATE",
  "CERTIFICATE",
  // B160 §6's fourth category, for polytechnics, FOURTH because the position
  // is the ruling: "Degree · Postgraduate · Certificate · Diploma ·
  // Secondary school".
  // It also closes a silent drop: `provisioningRuns.service.ts` restores a
  // paused wizard's answers with `many(programCategorySchema, …)`, which
  // parses and DISCARDS any member this enum does not know — so a resumed
  // draft would have lost its Diploma tick with no error.
  "DIPLOMA",
  "SECONDARY_SCHOOL",
])

export const awardTypeSchema = z.enum([
  "DEGREE_CERTIFICATE",
  "POSTGRADUATE_AWARD",
  "DIPLOMA",
  "CERTIFICATE_OF_COMPLETION",
  "TERM_RESULT_SHEET",
  "TRANSCRIPT",
])

export const regulatorSchema = z.enum([
  "NUC",
  // Polytechnics answer to NBTE, and without it one could only be onboarded
  // by calling itself an NUC university. Mirrors `Tenant::REGULATORS`, which
  // records the regulator and enforces nothing on it.
  "NBTE",
  "WAEC_NECO",
  "PROFESSIONAL_BODY",
  "NONE",
])

export const calendarUnitSchema = z.enum(["SEMESTER", "TERM", "MODULE"])

/**
 * "Levels (groups) — how their students are grouped" (MI:3641), the chips at
 * MI:8112-8115. The seven drawn labels, mirroring the API's allow-list
 * (Tenant::LEVELS) exactly: each accepted label is seeded as a row in the
 * institution's own `levels` table, and a label outside the list has no
 * numeric value to seed, so the API refuses it.
 */
export const institutionLevelSchema = z.enum([
  "100L",
  "200L",
  "300L",
  "400L",
  "Year 5",
  "Year 6",
  "Postgraduate",
])

/**
 * "Student onboarding — how the roll arrives after go-live" (MI:3676) — the
 * METHOD only, never any student data. The three stored values behind the
 * three drawn cards (MI:8119-8121), mirroring Tenant::ROLL_METHODS.
 */
export const rollMethodSchema = z.enum(["CSV", "QHUB_API", "SCHOOL_SIS"])

/**
 * WHAT KIND OF INSTITUTION THIS IS — B160 §6, five keys per B161 §3.
 *
 * FIVE, not §6's four: `MONOTECHNIC` was missing from §6's prose and present
 * in its own intake-form canvas, and §3 settles it as the fifth — colleges of
 * health technology and schools of nursing.
 *
 * ONE VALUE, which is why this is an enum and not an array of them. §3 puts
 * affiliations out of scope: "a university with a polytechnic affiliate is
 * onboarded as two institutions." The intake form's checkboxes become a
 * radio for the same reason.
 *
 * Mirrors `Tenant::INSTITUTION_TYPES`, in the order the wizard draws them.
 */
export const institutionTypeSchema = z.enum([
  "UNIVERSITY",
  "POLYTECHNIC",
  "MONOTECHNIC",
  "COLLEGE_OF_EDUCATION",
  "SECONDARY_SCHOOL",
])

const hexColor = z
  .string()
  .regex(
    /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/,
    "Use a hex colour like #0F5132"
  )

export const brandingSchema = z.object({
  colors: z.object({
    primary: hexColor,
    accent: hexColor,
    sidebar: hexColor,
  }),
  fontFamily: z.string().max(80).optional().or(z.literal("")),
})

const provisionInstitutionFields = z.object({
  name: z.string().min(2, "Institution name is required").max(200),

  /*
   * The short name, required since B105 §A1 — and the API requires it too.
   *
   * SHAPE REFUSED HERE IN §A1'S OWN SENTENCES, which are also
   * `TenantShortName`'s: a value refused by the schema and a value refused by
   * the server must read as one rule. The upper-casing is the field's, not the
   * schema's (`typedShortName`, as MI39:8875 does it per keystroke), so by the
   * time a value reaches here it is already upper-case — and a lower-case one
   * posted by anything else is refused rather than quietly repaired, because
   * repairing it would hand somebody a short name they never typed.
   *
   * NO UNIQUENESS. The clash names the OTHER school, which only the server can
   * do; it arrives as a 422 on submit.
   */
  shortName: z
    .string()
    .trim()
    .regex(new RegExp(`^[A-Z0-9]{${SHORT_NAME_MIN},${SHORT_NAME_MAX}}$`), {
      message: SHORT_NAME_SHAPE,
    }),

  /*
   * The dedicated database server, if they bring one.
   *
   * There is deliberately no password here. A run given a host without one
   * pauses at step 1 and waits for it to be entered once, into a prompt that
   * is the only place that secret ever exists in a browser — putting it in
   * this form would defeat the whole arrangement.
   */
  dbHost: z.string().max(255).optional(),
  dbPort: z.number().int().min(1).max(65535).optional(),
  dbUsername: z.string().max(190).optional(),
  dbSslCa: z.string().max(500).optional(),
  slug: z
    .string()
    .min(2)
    .max(INSTANT_HOST_LABEL_MAX)
    .regex(
      INSTITUTION_SLUG_PATTERN,
      "Start with a letter; lowercase letters and digits only"
    ),
  /*
   * OPTIONAL, AND BLANK IS AN ANSWER.
   *
   * Claude Design's intake form asks "Own domain for the site? (optional)"
   * and the runbook's prerequisites name only the subdomain slug — so a
   * school with no domain of its own is a normal school. `.min(3)` refused
   * one on the FIRST of five screens, which is why a tester never reached
   * Review, and it refused with ZOD'S OWN DEFAULT SENTENCE ("Too small:
   * expected string to have >=3 characters"): the rule carried no message,
   * the resolver keeps the first issue, and the dialog's Field replaces the
   * drawn hint with the error — so the helper vanished and a library string
   * took its place.
   *
   * `.or(z.literal(""))` is `plan`'s own shape, one line below. The regex and
   * its drawn sentence are untouched and still apply to anything typed: this
   * stops requiring an answer, it does not stop checking one.
   */
  domain: z
    .string()
    /*
     * NO `.min(3)`. It carried no message, so it was the rule that produced
     * the raw "Too small: expected string to have >=3 characters" — and it was
     * redundant the whole time: the shortest string the hostname regex below
     * accepts is `a.b`, which is three characters. Dropping it leaves exactly
     * one refusal on this field, and it is the drawn one.
     */
    .max(255)
    .regex(
      /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i,
      "Enter a valid hostname, e.g. unilag.qhub.ng"
    )
    .optional()
    .or(z.literal("")),
  plan: z.string().max(40).optional().or(z.literal("")),

  // What the institution actually is. These drive what gets provisioned —
  // the calendar's periods, the structure scaffold, whether a certificate
  // template is created — so they are required rather than optional extras.
  programCategories: z
    .array(programCategorySchema)
    .min(1, "Select at least one programme type"),
  awardTypes: z.array(awardTypeSchema).min(1, "Select at least one award"),
  regulator: regulatorSchema,
  calendarUnit: calendarUnitSchema,
  periodsPerSession: z.number().int().min(1).max(6),

  /*
   * How their students are grouped (MI-044-26). Seeded as the institution's
   * own level rows at provisioning, which is why at least one is required —
   * the API's rule is `array|min:1` for the same reason, and an empty answer
   * to "how are their students grouped" is not one.
   */
  levels: z
    .array(institutionLevelSchema)
    .min(1, "Select at least one level")
    .max(institutionLevelSchema.options.length),

  /*
   * How the roll arrives after go-live (G02). Required here although the API
   * takes it as optional: the API defaults an absent method to CSV
   * (TenantProvisioningService:136), so a wizard that sent nothing would
   * store a method the operator never saw chosen.
   */
  rollMethod: rollMethodSchema,

  /*
   * What kind of institution this is (B160 §6). REQUIRED HERE although the
   * API takes it as optional, for the same shape of reason as `rollMethod`
   * above but a different one underneath.
   *
   * The API invents nothing for an absent type — it stores null, and §6 draws
   * the Review row with the empty slot DROPPED, so null is a real state. But
   * it is the state of an institution onboarded BEFORE the question existed,
   * not of one going through this wizard: §6 draws five chips and no "unsure",
   * and B161 §3 has step 2's category select filtered to the chosen type.
   *
   * REQUIRED NOW THAT THE CHIPS EXIST. It was optional for one phase, while
   * the field was on the step list and nothing on the screen could set it —
   * requiring it then would have stopped the wizard dead, and React Hook
   * Form's deeply partial defaults meant TypeScript could not have said so.
   */
  institutionType: institutionTypeSchema,

  tagline: z.string().max(200).optional().or(z.literal("")),
  websiteUrl: z.string().url("Enter a valid URL").optional().or(z.literal("")),
  logoUrl: z.string().url("Enter a valid URL").optional().or(z.literal("")),
  supportEmail: z
    .string()
    .email("Enter a valid email")
    .optional()
    .or(z.literal("")),
  supportPhone: z.string().max(40).optional().or(z.literal("")),
  branding: brandingSchema,

  /*
   * The drawn "Official domain" (MI39:3584): the staff email-domain setting
   * the wizard writes, NOT the host — `domain` above is the host. Required, as
   * the API requires it, so the setting is live from the institution's first
   * request.
   *
   * SHAPE-CHECKED SINCE D12'S REVERSAL. The API used to hold this value's
   * shape only by accident: the off-domain comparison meant a rule was
   * storable only if it exactly equalled the domain part of an address that
   * had passed an `email` rule. With that refusal withdrawn the API added an
   * explicit regex, and this is its mirror — raised here as well as there so
   * the operator is told on step 1 rather than at submit with a 422, which is
   * the rule the fee refusals below already follow.
   *
   * THE SENTENCE IS THE CONSOLE'S OWN FOUR WORDS, the same ones the drawer's
   * Custom domain card shows (`RULE_COPY.invalid` renders them as "that
   * doesn't look like a domain"; the wire sentence is "must contain a dot").
   * Lowercased before the test, because the API normalises before validating
   * and an operator typing UNILAG.EDU.NG is not making a mistake.
   */
  /*
   * AND NO `.min(1, …)`, WHICH WAS MEASURED RATHER THAN REASONED ABOUT. A
   * blank field failed BOTH the length check and the refinement — zod runs the
   * refinement even when the string checks have already failed — so the
   * operator saw "must contain a dot" twice under one field. The shape check
   * refuses a blank on its own (the pattern needs at least `x.y`), and the API
   * answers a blank with this same sentence from its own `required` rule, so
   * one issue is both correct and what the boundary will say.
   */
  staffEmailDomain: z
    .string()
    .trim()
    .max(190, "A staff email domain is at most 190 characters.")
    .refine(
      (typed) => DOMAIN_SHAPE.test(typed.trim().toLowerCase()),
      DOMAIN_INVALID
    ),

  /*
   * The website, as the Branding step collects it (B137 §1, the user's ruling
   * of 2026-10-26 folding Website into the canvas's Platform step).
   *
   * NO `siteTemplate`. One template exists and the API accepts no such key;
   * the block writes "Template · Campus" as a caption rather than a chooser.
   *
   * THE THEME IS AN ALLOW-LIST, not free text: `SitePage::THEMES` is what the
   * API validates against and `THEMES` is its browser-side copy, transcribed
   * from the same `website.js` the canvas runs on. A theme id outside it has
   * no palette to paint with.
   *
   * THE HIDEABLE SET EXCLUDES THE HEADER AND FOOTER AND NOTHING ELSE — which
   * means it INCLUDES the top bar, because that one is merely pinned in place
   * and may be switched off. Refused here as well as there so the operator is
   * told which choice is wrong rather than having it silently dropped by the
   * seeder.
   */
  siteTheme: z.enum(THEMES.map((theme) => theme.id) as [string, ...string[]]),
  siteHiddenSections: z.array(
    z.enum(HIDEABLE_SECTIONS as [string, ...string[]])
  ),

  /*
   * The primary admin is INVITED (D8a): a name and a work email, and no
   * password or username anywhere. The API refuses `adminPassword` by
   * presence, so it is not declared here — and an undeclared key is stripped
   * from the parsed values rather than sent.
   */
  adminName: z.string().trim().min(1).max(200),
  adminEmail: z.string().trim().email("Enter a valid email").max(200),

  /*
   * The contract, as step 4 collects it (B140 §1 and §4; `wizardContract.ts`
   * for why the step holds answers rather than mounting the builder).
   *
   * THREE FACTS PER FAMILY and no more: §4's Review line names the switch, the
   * amount and the owner, and the trigger it names fourth is already ruled per
   * family server-side. Everything else the builder draws belongs to the
   * builder, which §4 points at.
   *
   * NAIRA AND NULLABLE. `fee_types.amount` is a decimal naira column, and null
   * is "unpriced" — a different fact from zero, which is "free" (B96 r4): the
   * server reads a null as FEE_HAS_NO_AMOUNT and blocks, and a zero as
   * FEE_IS_FREE and merely warns. A `0` default would have turned every fee
   * nobody priced into a free one.
   *
   * NOT `.optional()`. The form always holds all three, so the keys are always
   * present and `activeFeeRows` can read them without a per-key guard; a fee
   * nobody touched travels as switched off and unpriced, which is exactly what
   * the seeder would have written anyway.
   */
  contractFees: z.object({
    reg: contractFeeTermSchema,
    acc: contractFeeTermSchema,
    tui: contractFeeTermSchema,
  }),
})

/**
 * The fields above, plus the one rule that spans two of them: bundle 60
 * WIZARD refuses an address off the official domain inline under the email
 * field — so the issue is raised on the email field's own path.
 */
export const provisionInstitutionSchema =
  provisionInstitutionFields.superRefine((values, ctx) => {
    /*
     * THE ADMIN-EMAIL REFUSAL THAT SPANNED TWO FIELDS IS GONE.
     *
     * Bundle 60 WIZARD refused an address off the official domain inline under
     * the email field, which is why this was a `superRefine` and not a field
     * rule at all. The product owner withdrew D12 on 2026-12-03, so the only
     * cross-field rules left here are the fee ones below — and `adminEmail`
     * needs nothing but the `email` rule it already has.
     */

    /*
     * AN ACTIVE FEE NEEDS A PRICE — the same refusal the API makes, in the
     * same words, on the amount's own path.
     *
     * "{name} has no amount." is the console's drawn sentence for
     * FEE_HAS_NO_AMOUNT (`feeContractChecks.ts:92`), which is the block a
     * school provisioned into this state can never clear. Raised here as well
     * as there so the operator is told at step 4 rather than at submit, four
     * screens later, with a 422.
     */
    for (const family of CONTRACT_FAMILIES) {
      const term = values.contractFees[family.key]

      /*
       * A SHARED FEE NEEDS ITS SHARE, AND NOT ONLY WHEN IT IS SWITCHED ON.
       *
       * The `isActive` gate above belongs to the amount — an unpriced fee that
       * is off is a legal draft. The share is different: provisioning writes
       * `revenue_owner` whatever `is_active` says
       * (`ContractFeeProvisioner::seedFor`), and `FeeOwnership::normalise()`
       * refuses a SPLIT with no percentage on every save. So a fee left OFF
       * with the split chip picked and no share detonates provisioning exactly
       * as a switched-on one does, eleven steps in. Gating this on `isActive`
       * would reproduce the defect for the quieter half of the cases.
       *
       * THE SENTENCE IS THE DRAWN ONE — `feeContractChecks.ts:101`'s
       * SPLIT_SHARE_OUT_OF_RANGE — and it covers an absent share as well as an
       * out-of-range one, because the lifted control starts at 0 and 0 is
       * outside 1-99. One sentence, one range, no second wording to drift.
       */
      if (
        term.revenueOwner === "SPLIT" &&
        (term.splitPct === null || term.splitPct < 1 || term.splitPct > 99)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["contractFees", family.key, "splitPct"],
          message: `${family.name}: Qverse's share must be between 1% and 99%.`,
        })
      }

      if (term.isActive && term.amount === null) {
        ctx.addIssue({
          code: "custom",
          path: ["contractFees", family.key, "amount"],
          message: `${family.name} has no amount.`,
        })
      }
    }
  })

export const updateInstitutionStatusSchema = z.object({
  // PROVISIONING is absent to match the API: it is a state the provisioner
  // sets, not one an operator can select.
  status: z.enum(["ACTIVE", "SUSPENDED", "ARCHIVED"]),
})
