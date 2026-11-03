import { z } from "zod"

import apiClient from "@/lib/clients/apiClient"
import {
  awardTypeSchema,
  brandingSchema,
  calendarUnitSchema,
  institutionLevelSchema,
  INSTITUTION_SLUG_PATTERN,
  institutionTypeSchema,
  programCategorySchema,
  regulatorSchema,
  rollMethodSchema,
} from "@/modules/institutions/schemas"
import type { ProvisionInstitutionPayload } from "@/modules/institutions/types"

const AUTH = { access_token: true } as const

/**
 * The onboardings that are waiting, and the ones that stopped waiting.
 *
 * Gated on `institutions.create`, not `institutions.read` — the list is the
 * route to the credential prompt the design names the onboarding permission
 * for, and a timed-out row carries the institution's whole submission. A
 * reader who lacks it is refused, which is why every caller here treats a
 * failure as "nothing to prefill with" rather than as an error state.
 */
export const PROVISIONING_RUNS_PATH = "/platform/provisioning-runs"

/** One row of TenantProvisioningRun::summary(). */
export type ProvisioningRunSummary = {
  id: number
  tenantId: number | null
  status: string
  /**
   * Null once a timed-out run's answers have been pruned.
   *
   * Expiry deletes the tenant record — nothing half-provisioned is left in
   * the estate — and the kept answers are then the only other place the
   * institution's name existed. Both null is the truthful reading: the row
   * still says an onboarding timed out on that date.
   */
  name: string | null
  slug: string | null
  owner: string | null
  environment: string | null
  startedAt: string | null
  pausedAt: string | null
  pauseExpiresAt: string | null
  finishedAt: string | null
  awaitingCredential: boolean
  timedOut: boolean
  error: string | null
  /** The wizard's own answers, as the API stored them: snake_case. */
  answers: Record<string, unknown> | null
  answersKeptUntil: string | null
}

export type ProvisioningRunsPage = {
  data: ProvisioningRunSummary[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
    /** The promise the row's own answersKeptUntil comes from. */
    answersKeptDays: number
  }
}

export const provisioningRunKeys = {
  all: ["platform", "provisioning-runs"] as const,
  list: () => [...provisioningRunKeys.all, "list"] as const,
}

export const provisioningRunsService = {
  list: (): Promise<ProvisioningRunsPage> =>
    apiClient.get<ProvisioningRunsPage>(PROVISIONING_RUNS_PATH, AUTH),
}

/**
 * Whether this run's answers are still there to start again from.
 *
 * The window is checked here as well as on the server, on purpose. The API
 * withholds the answers once the 30 days are up whether or not its nightly
 * prune has run — and this check means a console reading a stale cache, or an
 * API whose sweep has stopped, still stops offering them on the drawn day. A
 * promise kept only by a sweep is kept only while the sweep is.
 */
export function answersStillKept(
  run: ProvisioningRunSummary,
  now: Date = new Date()
): boolean {
  if (!run.timedOut) return false
  if (run.answers === null || Object.keys(run.answers).length === 0)
    return false

  const until =
    run.answersKeptUntil === null
      ? Number.NaN
      : Date.parse(run.answersKeptUntil)

  return !Number.isNaN(until) && until > now.getTime()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** A stored string, or nothing — an empty one is not an answer. */
function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined
}

function count(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function one<T>(schema: z.ZodType<T>, value: unknown): T | undefined {
  const parsed = schema.safeParse(value)

  return parsed.success ? parsed.data : undefined
}

function many<T>(schema: z.ZodType<T>, value: unknown): T[] | undefined {
  if (!Array.isArray(value)) return undefined

  const kept = value
    .map((item) => one(schema, item))
    .filter((item): item is T => item !== undefined)

  return kept.length === 0 ? undefined : kept
}

function put<K extends keyof ProvisionInstitutionPayload>(
  target: Partial<ProvisionInstitutionPayload>,
  key: K,
  value: ProvisionInstitutionPayload[K] | undefined
): void {
  if (value !== undefined) target[key] = value
}

/**
 * The wizard's answers as a re-run would prefill them, or null.
 *
 * Every value goes through the wizard's OWN schema on the way in: an answer
 * the form would refuse — a level the estate has since dropped, a colour that
 * is no longer a colour — is left out rather than seeded into a field the
 * operator then has to find and fix. What is left out falls back to the
 * wizard's default, which is what an operator starting again would have got.
 *
 * The API's payload is snake_case (it is the request body the provisioning
 * job was dispatched with); the form's fields are camelCase. This is the one
 * place the two vocabularies meet.
 *
 * Neither secret can arrive here — `db_password` is never written to the
 * stored payload and the CLI path's `admin.password` is stripped by the API
 * — and neither is read, so a future payload carrying one cannot leak into a
 * form field by accident.
 */
export function wizardPrefill(
  run: ProvisioningRunSummary,
  now: Date = new Date()
): Partial<ProvisionInstitutionPayload> | null {
  if (!answersStillKept(run, now)) return null

  const answers = run.answers ?? {}
  const admin = isRecord(answers.admin) ? answers.admin : {}
  const values: Partial<ProvisionInstitutionPayload> = {}

  put(values, "name", text(answers.name))
  // The slug goes through the wizard's own pattern, not merely through
  // `text()`. What a new slug may be was narrowed while these runs were
  // already stored — no separator, at most twenty characters — so a run
  // recorded under the old rule carries a slug the form now refuses
  // (`lagos_model_college`). Left out, it falls back to the wizard's default
  // and to the suggestion the restored name produces, which is what an
  // operator starting again would have got.
  put(
    values,
    "slug",
    one(z.string().regex(INSTITUTION_SLUG_PATTERN), answers.slug)
  )
  put(values, "domain", text(answers.domain))
  put(values, "plan", text(answers.plan))

  // The dedicated server, if they brought one. The password is not here and
  // never was: the run pauses for it, and that prompt is the only place it
  // ever exists in a browser.
  put(values, "dbHost", text(answers.db_host))
  put(values, "dbPort", count(answers.db_port))
  put(values, "dbUsername", text(answers.db_username))
  put(values, "dbSslCa", text(answers.db_ssl_ca))

  put(
    values,
    "programCategories",
    many(programCategorySchema, answers.program_categories)
  )
  put(values, "awardTypes", many(awardTypeSchema, answers.award_types))

  /*
   * B160 §6's institution type, so a RESUMED draft keeps the answer the
   * operator already gave rather than asking again.
   *
   * `one()` parses and yields undefined for anything the schema does not
   * know, and `put()` skips undefined — so a draft paused BEFORE this question
   * existed simply arrives without it and the operator answers it once. That
   * is the right behaviour and the reason the payload field is not required
   * until the control ships.
   */
  put(
    values,
    "institutionType",
    one(institutionTypeSchema, answers.institution_type)
  )
  put(values, "regulator", one(regulatorSchema, answers.regulator))
  put(values, "calendarUnit", one(calendarUnitSchema, answers.calendar_unit))
  put(values, "periodsPerSession", count(answers.periods_per_session))
  put(values, "levels", many(institutionLevelSchema, answers.levels))
  put(values, "rollMethod", one(rollMethodSchema, answers.roll_method))

  put(values, "tagline", text(answers.tagline))
  put(values, "websiteUrl", text(answers.website_url))
  put(values, "logoUrl", text(answers.logo_url))
  put(values, "supportEmail", text(answers.support_email))
  put(values, "supportPhone", text(answers.support_phone))
  put(values, "branding", one(brandingSchema, answers.branding))

  put(values, "staffEmailDomain", text(answers.staff_email_domain))
  put(values, "adminName", text(admin.name))
  put(values, "adminEmail", text(admin.email))

  return Object.keys(values).length === 0 ? null : values
}

/**
 * The run a fresh wizard starts from, and what it starts with.
 *
 * The list arrives with the runs somebody can still act on first and the
 * newest of each kind before the older ones, so the first timed-out row whose
 * answers survive is the onboarding the operator most likely came back for.
 * A run whose answers have been pruned is skipped rather than ending the
 * search: it has nothing to offer, and an older one may still have.
 */
export function prefillFromRuns(
  runs: ProvisioningRunSummary[],
  now: Date = new Date()
): { runId: number; values: Partial<ProvisionInstitutionPayload> } | null {
  for (const run of runs) {
    const values = wizardPrefill(run, now)

    if (values !== null) return { runId: run.id, values }
  }

  return null
}
