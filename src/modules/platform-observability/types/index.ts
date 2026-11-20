export type HealthStatus = "OK" | "WARN" | "FAIL"

export type EstateInstitution = {
  id: number
  name: string
  slug: string

  /**
   * The institution's primary host.
   *
   * Null where none is recorded yet — provisioned, but not yet addressable.
   * The console's search matches it, because people look a school up by the
   * address they visit it on as readily as by its name.
   */
  domain: string | null

  status: string

  /**
   * The staff member who deployed this instance — MI:705's OWNER column.
   *
   * THE NAME ALONE. The drawer's `deployedBy` object carries three more
   * facts (the email, the instant and the "how" sentence) for its DEPLOYMENT
   * card, and each costs more queries; the estate list draws none of them,
   * so the rollup serves one string resolved for the whole estate in two
   * queries by `TenantDeploymentOwnerService::namesFor()`.
   *
   * NULL MEANS NOBODY RECORDED, which the cell draws as "Not recorded". A
   * school stood up by an unattended run answers 'System' — a recorded
   * owner, and a different fact.
   */
  ownerName: string | null

  plan: string | null
  programCategories: string[]
  health: HealthStatus
  issues: number

  /**
   * What is wrong, in the worst failing check's own words.
   *
   * The OPEN ISSUE column is drawn as a sentence, not a count. Null when every
   * check passes — and also when the worst failing one recorded no summary, in
   * which case the count is still the honest thing to say.
   */
  openIssue: string | null

  /**
   * The registry's address for this institution, drawn under its name.
   *
   * Null where provisioning recorded no admin address; the row then falls back
   * to where the school lives.
   */
  contactEmail: string | null

  /**
   * Whether today's nudge to this institution's registry has already gone.
   *
   * Bundle 67 ruling 18, carrying the bundle 6 spec: "Contact registry" (one
   * nudge/day, then "Contacted today"). The estate row's action reads its
   * state here, so the list can draw the control without a detail request per
   * row. Optional: a rollup that does not carry it cannot say the nudge has
   * gone, which the row reads as not-yet-contacted rather than as an error.
   */
  contactedToday?: boolean
  students: number
  lecturers: number
  programs: number
  activity24h: number
  capturedAt: string | null

  /** The four figures the designed health panel shows on an expanded row. */
  healthScore: number | null
  modules: string[]
  integrations: {
    sis?: { name: string; detail: string }
    [key: string]: { name: string; detail: string } | undefined
  }
  storage: {
    usedBytes: number
    /** Null means no ceiling, which is not the same as a ceiling of zero. */
    quotaBytes: number | null
  }
}

export type EstateOverview = {
  institutions: EstateInstitution[]
  totals: {
    institutions: number
    active: number
    suspended: number
    students: number
    lecturers: number
    programs: number
    activity24h: number
    databaseBytes: number

    /** The rest of the designed KPI strip, all measured. */
    sessionsNow: number
    openTickets: number
    failedJobs24h: number
    /** Null until something has been served — not 100%. */
    uptime30d: number | null
  }
  health: {
    failing: number
    warning: number
    healthy: number
    /** Never collected — usually means the scheduler is not running. */
    unknown: number
  }
  lastCapturedAt: string | null
}

export type HealthCheck = {
  key: string
  status: HealthStatus
  summary: string | null
  detail: Record<string, unknown> | null
  checkedAt: string | null
  failingSince: string | null
}

export type MetricPoint = {
  capturedAt: string | null
  /** Null on captures taken before the score was recorded. */
  healthScore: number | null
  students: number
  activeStudents: number
  lecturers: number
  programs: number
  courses: number
  enrollments: number
  activity24h: number
  logins24h: number
  invoicedTotal: number
  collectedTotal: number
  databaseBytes: number
}

export type InstitutionObservability = {
  health: HealthStatus
  checks: HealthCheck[]
  /**
   * When an incident that reached this school was last closed, or null.
   *
   * Read by Open issues' healthy row, whose drawn meta is "Last incident
   * resolved {n} days ago" (canvas:9016). Optional on the type because a
   * console deployed ahead of the API that serves it would otherwise lose the
   * whole detail read over one absent key.
   */
  lastIncidentResolvedAt?: string | null
  current: {
    users?: number
    students?: number
    lecturers?: number
    staff?: number
    programs?: number
    courses?: number
    /** True when the institution's database could not be read just now. */
    stale: boolean
  }
  series: MetricPoint[]
}

export type ActivityEntry = {
  id: number
  action: string
  actor: string | null
  entityType: string | null
  entityId: string | null
  ipAddress: string | null
  createdAt: string | null
  /**
   * Derived server-side from the action, so the filter and the row agree —
   * the same contract the fleet feed already has (`platform-team/schemas`).
   *
   * OPTIONAL, AND THE OPTIONALITY IS LOAD-BEARING. This read is a cast and
   * not a parse (`observability.service.ts`), so nothing supplies a default
   * at runtime: a tenant whose database could not be read is served
   * `{ data: [], error }`, and an older deploy serves rows without the field
   * at all. The render site falls back to the client map when it is absent.
   */
  category?: string
}

/** One day of the estate's shape, for the Trends chart. */
export type TrendPoint = {
  day: string
  students: number
  activity: number
  logins: number
  institutions: number
  /**
   * Percentage of requests that returned a 5xx.
   *
   * Null when nothing was served that day — no requests means no rate, and a
   * plotted 0% would draw a healthy flat line across an outage.
   */
  errorRate: number | null
}
