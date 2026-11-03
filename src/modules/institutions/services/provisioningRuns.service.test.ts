import { describe, expect, it } from "vitest"

import {
  answersStillKept,
  prefillFromRuns,
  PROVISIONING_RUNS_PATH,
  provisioningRunKeys,
  wizardPrefill,
  type ProvisioningRunSummary,
} from "@/modules/institutions/services/provisioningRuns.service"

const NOW = new Date("2026-09-21T10:00:00Z")

/** What the API stored when the run was dispatched: the request body. */
const ANSWERS: Record<string, unknown> = {
  name: "University of Lagos",
  slug: "unilag",
  domain: "lms.unilag.edu.ng",
  plan: "growth",
  db_host: "db.unilag.edu.ng",
  db_port: 3306,
  db_username: "qhub",
  db_ssl_ca: "-----BEGIN CERTIFICATE-----",
  program_categories: ["DEGREE", "POSTGRADUATE"],
  award_types: ["TRANSCRIPT"],
  regulator: "NUC",
  calendar_unit: "SEMESTER",
  periods_per_session: 2,
  levels: ["100L", "200L"],
  roll_method: "CSV",
  institution_type: "POLYTECHNIC",
  tagline: "Knowledge for service",
  website_url: "https://unilag.edu.ng",
  logo_url: "https://unilag.edu.ng/logo.png",
  support_email: "support@unilag.edu.ng",
  support_phone: "+2348000000000",
  branding: {
    colors: { primary: "#0F5132", accent: "#1A7F4B", sidebar: "#06251A" },
    fontFamily: "Inter",
  },
  staff_email_domain: "unilag.edu.ng",
  admin: { name: "Ada Eze", email: "ada@unilag.edu.ng" },
}

function run(
  overrides: Partial<ProvisioningRunSummary> = {}
): ProvisioningRunSummary {
  return {
    id: 41,
    tenantId: null,
    status: "TIMED_OUT",
    name: "University of Lagos",
    slug: "unilag",
    owner: "ops@qverselearning.org",
    environment: "production",
    startedAt: "2026-09-01T09:00:00Z",
    pausedAt: "2026-09-01T09:01:00Z",
    pauseExpiresAt: "2026-09-08T09:01:00Z",
    finishedAt: "2026-09-08T09:05:00Z",
    awaitingCredential: false,
    timedOut: true,
    error: "Paused 7 days with no credential — the tenant record was removed.",
    answers: { ...ANSWERS },
    // 30 days after it ended, which is 8 October.
    answersKeptUntil: "2026-10-08T09:05:00Z",
    ...overrides,
  }
}

describe("the list itself", () => {
  it("reads the endpoint the API registered", () => {
    expect(PROVISIONING_RUNS_PATH).toBe("/platform/provisioning-runs")
  })

  it("keys the list under the console's platform namespace", () => {
    expect(provisioningRunKeys.list()).toEqual([
      "platform",
      "provisioning-runs",
      "list",
    ])
  })
})

describe("whether a run's answers are still there to start again from", () => {
  it("keeps them inside the drawn 30 days", () => {
    expect(answersStillKept(run(), NOW)).toBe(true)
  })

  /*
   * The window is the promise the drawn line makes — "kept for 30 days" — and
   * it is checked here as well as on the server. A console reading a cached
   * page, or an API whose nightly prune has stopped, must still stop offering
   * them on the day the line says.
   */
  it("stops offering them the moment the window has passed", () => {
    expect(answersStillKept(run(), new Date("2026-10-08T09:05:01Z"))).toBe(
      false
    )
  })

  it("offers nothing for a run that kept no window at all", () => {
    expect(answersStillKept(run({ answersKeptUntil: null }), NOW)).toBe(false)
  })

  /*
   * A paused run's payload is the input its own resume feeds back into the
   * build. It is not something to hand to a browser, and the API does not.
   */
  it("offers nothing for a run that is still waiting for its credential", () => {
    expect(
      answersStillKept(
        run({
          status: "PAUSED_AWAITING_CREDENTIAL",
          timedOut: false,
          awaitingCredential: true,
        }),
        NOW
      )
    ).toBe(false)
  })

  it("offers nothing once the answers have been pruned", () => {
    expect(answersStillKept(run({ answers: null }), NOW)).toBe(false)
    expect(answersStillKept(run({ answers: {} }), NOW)).toBe(false)
  })
})

describe("the answers a re-run prefills with", () => {
  it("hands every stored answer back under the field that collected it", () => {
    expect(wizardPrefill(run(), NOW)).toEqual({
      name: "University of Lagos",
      slug: "unilag",
      domain: "lms.unilag.edu.ng",
      plan: "growth",
      dbHost: "db.unilag.edu.ng",
      dbPort: 3306,
      dbUsername: "qhub",
      dbSslCa: "-----BEGIN CERTIFICATE-----",
      programCategories: ["DEGREE", "POSTGRADUATE"],
      awardTypes: ["TRANSCRIPT"],
      regulator: "NUC",
      calendarUnit: "SEMESTER",
      periodsPerSession: 2,
      levels: ["100L", "200L"],
      rollMethod: "CSV",
      institutionType: "POLYTECHNIC",
      tagline: "Knowledge for service",
      websiteUrl: "https://unilag.edu.ng",
      logoUrl: "https://unilag.edu.ng/logo.png",
      supportEmail: "support@unilag.edu.ng",
      supportPhone: "+2348000000000",
      branding: {
        colors: { primary: "#0F5132", accent: "#1A7F4B", sidebar: "#06251A" },
        fontFamily: "Inter",
      },
      staffEmailDomain: "unilag.edu.ng",
      adminName: "Ada Eze",
      adminEmail: "ada@unilag.edu.ng",
    })
  })

  it("prefills nothing once the answers are older than 30 days", () => {
    expect(wizardPrefill(run(), new Date("2026-10-09T00:00:00Z"))).toBeNull()
  })

  /*
   * A password cannot reach this mapper — `db_password` is never written to
   * the stored payload and the CLI path's `admin.password` is stripped by the
   * API — and nothing here reads one either, so a payload that somehow
   * carried one still could not seed a form field with it.
   */
  it("never carries a secret into a form field", () => {
    const values = wizardPrefill(
      run({
        answers: {
          ...ANSWERS,
          db_password: "hunter2",
          admin: { ...(ANSWERS.admin as object), password: "hunter2" },
        },
      }),
      NOW
    )

    expect(JSON.stringify(values)).not.toContain("hunter2")
    expect(JSON.stringify(values)).not.toContain("password")
  })

  /*
   * The stored answers are as old as the run. A value the wizard's own schema
   * would now refuse is left out, so the form opens on a default the operator
   * can act on rather than on an error they have to hunt for.
   */
  it("leaves out an answer the form would refuse, and keeps the rest", () => {
    const values = wizardPrefill(
      run({
        answers: {
          ...ANSWERS,
          levels: ["100L", "Year 9"],
          regulator: "OFSTED",
          periods_per_session: "two",
          branding: { colors: { primary: "green" } },
        },
      }),
      NOW
    )

    expect(values?.levels).toEqual(["100L"])
    expect(values).not.toHaveProperty("regulator")
    expect(values).not.toHaveProperty("periodsPerSession")
    expect(values).not.toHaveProperty("branding")
    expect(values?.name).toBe("University of Lagos")
  })

  /*
   * The slug rule was narrowed after these runs were stored: no separator and
   * at most twenty characters, where the wizard that recorded them proposed
   * `lagos_model_college`. That is the one stored answer old enough to be
   * refused by a rule that changed under it, so it is left out like any other
   * — the form falls back to its default and to the suggestion the restored
   * name produces, rather than opening on a field the operator never typed
   * that will not let them past step one.
   */
  it("leaves out a slug the narrowed rule no longer accepts", () => {
    const values = wizardPrefill(
      run({
        answers: { ...ANSWERS, slug: "lagos_model_college" },
      }),
      NOW
    )

    expect(values).not.toHaveProperty("slug")
    expect(values?.name).toBe("University of Lagos")
    expect(values?.domain).toBe("lms.unilag.edu.ng")
  })

  it("leaves out a slug longer than the address keeps", () => {
    const values = wizardPrefill(
      run({ answers: { ...ANSWERS, slug: "a".repeat(21) } }),
      NOW
    )

    expect(values).not.toHaveProperty("slug")
    expect(values?.name).toBe("University of Lagos")
  })

  it("leaves an empty answer to the wizard's own default", () => {
    const values = wizardPrefill(
      run({ answers: { ...ANSWERS, plan: null, tagline: "" } }),
      NOW
    )

    expect(values).not.toHaveProperty("plan")
    expect(values).not.toHaveProperty("tagline")
  })
})

/**
 * B160 §6's institution type, through the resume path.
 *
 * The exhaustive `toEqual` above already pins that a stored type comes back;
 * these two cover the cases it cannot express.
 */
describe("the institution type a re-run prefills with", () => {
  /**
   * A DRAFT PAUSED BEFORE THE QUESTION EXISTED ARRIVES WITHOUT IT, rather
   * than with a guess.
   *
   * This is the reason the payload field is not required until the control
   * ships: `one()` yields undefined for an answer the schema cannot read and
   * `put()` skips undefined, so the key is ABSENT and the operator answers it
   * once. A default here would put an answer nobody gave on the Review row.
   */
  it("omits the type for a run that never collected one", () => {
    const answers = { ...run().answers }
    delete (answers as Record<string, unknown>).institution_type

    const prefill = wizardPrefill({ ...run(), answers }, NOW)

    expect(prefill).not.toBeNull()
    expect(prefill).not.toHaveProperty("institutionType")
  })

  /** And an answer the vocabulary does not know is dropped, not passed through. */
  it("omits a type it cannot read", () => {
    const answers = { ...run().answers, institution_type: "FEDERAL_INSTITUTE" }

    expect(wizardPrefill({ ...run(), answers }, NOW)).not.toHaveProperty(
      "institutionType"
    )
  })
})

describe("which run a fresh wizard starts from", () => {
  it("takes the first row whose answers survived", () => {
    const pruned = run({ id: 44, answers: null })
    const kept = run({ id: 42 })

    expect(prefillFromRuns([pruned, kept], NOW)).toEqual({
      runId: 42,
      values: wizardPrefill(kept, NOW),
    })
  })

  it("starts the wizard empty when nothing is left to offer", () => {
    expect(prefillFromRuns([], NOW)).toBeNull()
    expect(
      prefillFromRuns(
        [run({ timedOut: false, status: "PAUSED_AWAITING_CREDENTIAL" })],
        NOW
      )
    ).toBeNull()
  })
})
