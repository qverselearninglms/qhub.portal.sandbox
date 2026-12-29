"use client"

import { errorMessage, fieldSentences, serverWords } from "@/lib/api-error"
import { dayWat } from "@/lib/datetime"
import type { TenantBranding } from "@/lib/tenant/types"
import {
  featureAccessRows,
  featureAccessSubLine,
  type FeatureAccessRow,
} from "@/modules/portal/data/featureAccess"
import type { FeatureFlagMap } from "@/schemas/featureFlags.schema"
import type { FeatureRegistryRecord } from "@/schemas/featureRegistry.schema"
import { useDelayed } from "@/modules/portal/useDelayed"
import type {
  AcademicCalendarMeta,
  Semester,
} from "@/modules/timetable/types/timetable.types"
import type {
  PrimaryContact,
  WireIntegrationCheck,
} from "@/services/portalSettingsApi"
import type { CurriculumLevel } from "@/types/school"

/**
 * Institution settings, lifted from the bundle 25 canvas.
 *
 * Everything here is shown rather than edited, and both footers say why: the
 * institution's identity comes from the regulator's record, and connectors are
 * changed with the Qverse team. A settings page whose fields cannot be typed
 * into owes the reader that explanation — otherwise it reads as broken rather
 * than as a record.
 *
 * The levels panel says what the groups are *for* — media, announcements and
 * cohort reports target them — because that is what makes an abstract list of
 * years worth reading.
 *
 * WHAT THE CANVAS SEEDED, AND WHAT THIS READS INSTEAD (Q26, product rule 6)
 *
 * All three cards were constant tables: one school's legal name and staff
 * domain, its address on the struck qhub.io host, a fixed 2026/2027 calendar,
 * and a pair of integration verdicts written into the source. Every
 * institution was shown that one school's record, and shown a health verdict
 * as fact whether or not anything had ever been measured — false outright for
 * a tenant taking Credo payments under a gateway row reading "not used".
 *
 * So: the identity rows come from the tenant record the page already resolves,
 * the calendar rows from the academic-calendar API in the ruled day-first form,
 * and the integration rows from GET /portal-settings/integrations — the same
 * checks the console drawer's Integrations card reads, so the two cards cannot
 * disagree. Nothing here decides a health verdict of its own.
 *
 * WHAT IS WITHHELD, AND WHY
 *
 * The canvas draws one more identity row (Regulator) and a calendar
 * "Structure" row. `regulator` and `calendar_unit` ARE on the tenant record,
 * but only the platform console can read them (Api/Platform/TenantController)
 * — /tenant/public, which is what an institution's own page resolves, carries
 * neither. A row drawn as "—" would state that nothing is recorded, which is
 * false for a school that answered the wizard. So those rows are withheld
 * until a tenant-readable field exists, rather than seeded, guessed or dashed.
 *
 * PRIMARY CONTACT IS NO LONGER ONE OF THEM — B219 §32. It was withheld
 * because it "has two candidate sources (support_email and the D8a primary
 * admin) with no ruling between them"; §32 rules for the D8a primary admin,
 * by name and work email, falling back to the next administrator the school
 * still has.
 *
 * AND IT COMES FROM THE ADMIN-ONLY API, NOT /tenant/public. The other
 * identity rows resolve from the public branding payload, whose own contract
 * is "only what a sign-in page legitimately shows a stranger"
 * (TenantPublicController) — a named staff member's work email is a different
 * class of fact from a lettermark or a support address, and that endpoint is
 * unauthenticated. §32 names the row and its contents, not its channel, so it
 * is served beside the other things this card alone reads.
 */

/** A shown row of a record card: its label and what the record says. */
export type SettingsRow = { k: string; v: string }

/** One integration, with the word and tone its verdict is drawn in. */
export type IntegrationRow = {
  key: string
  k: string
  v: string
  tone: string
  bg: string
}

/**
 * What a record shows for a field it does not carry (D-26: unset reads "—").
 * Never a seeded stand-in, and never blank — a record with a silent gap in it
 * reads as a bug rather than as an unanswered field.
 */
export const NOT_RECORDED = "—"

/** The line when the health read failed and said nothing of its own. */
export const HEALTH_UNREADABLE = "Integration health could not be loaded."

/**
 * The integrations this card draws (canvas IP:3203-3206).
 *
 * The endpoint answers every check the console drawer reads — Database and
 * Migrations as well — because it is deliberately the drawer's own read. Those
 * two are the platform's view of the school's schema, which no line of this card
 * draws, so they are carried on the wire and not rendered here.
 *
 * The labels are the card's own drawn words, and the server sends the same
 * ones; its label wins when it answered, so a rename happens in one place.
 */
const DRAWN_CHECKS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "payments", label: "Payment gateway" },
]

/** The em dash, spaced, that the canvas puts between a period's two dates. */
const RANGE = " — "

/** A recorded value, or the dash that says the record does not carry one. */
function shown(value: string | null | undefined): string {
  const text = (value ?? "").trim()

  return text === "" ? NOT_RECORDED : text
}

/**
 * The institution's identity, from the tenant record this host resolved to.
 *
 * "Official domain" is the staff email-domain rule (D12) — what the wizard
 * writes under that label and what the sign-in placeholder is built from — and
 * "Tenant address" is the host links actually open on (Q13): the instant
 * address {slug}.qhub.qverselearning.org given at provisioning, replaced by the
 * custom domain once that goes live, since the primary domain is what both the
 * emails and this row read.
 */
export function institutionRows(
  tenant: TenantBranding | null,
  contact?: PrimaryContact | null
): SettingsRow[] {
  return [
    { k: "Legal name", v: shown(tenant?.name) },
    { k: "Official domain", v: shown(tenant?.staffEmailDomain) },
    { k: "Tenant address", v: shown(tenant?.linkHost) },
    /*
      B219 §32 — the D8a primary admin, 4th as the canvas orders it (after
      Regulator, which stays withheld).

      A SEPARATE ARGUMENT, not a field on `tenant`, because it does not come
      from the public branding payload the other three read. See the head: a
      named staff member's work email does not belong on an unauthenticated
      endpoint.
    */
    { k: "Primary contact", v: shown(contactLine(contact)) },
  ]
}

/**
 * "Ada Obi · ada@mak.ac.ug", or the address alone where no name is recorded.
 *
 * THE MIDDLE DOT IS THE HOUSE SEPARATOR and the empty slot is dropped rather
 * than padded, so a contact with no name reads as an address and never as
 * " · ada@mak.ac.ug".
 *
 * IT RETURNS "" AND NOT THE DASH, so `shown()` decides the empty state once,
 * in the same place it decides it for the other three rows. A school with no
 * administrator recorded at all is the one case that is genuinely "not
 * recorded", and that is exactly what it then reads.
 */
function contactLine(contact: PrimaryContact | null | undefined): string {
  if (contact === null || contact === undefined) return ""

  return [contact.name, contact.email]
    .filter((part) => (part ?? "").trim() !== "")
    .join(" · ")
}

/**
 * The academic calendar, from GET /academic-calendar.
 *
 * The period row is labelled with the period's OWN name — "First Semester",
 * "Second Term", "Module 3", as the institution's calendar unit seeds them —
 * which is what the canvas's "1st semester" label was an instance of. A school
 * with no current period has no such row to draw, and no dates to put in one.
 *
 * Dates are day-first Lagos days throughout (bundle 60), and a range shows
 * only when both of its ends can be read: "18 Aug — " is not half a range.
 */
export function calendarRows(
  calendar: AcademicCalendarMeta | null | undefined
): SettingsRow[] {
  const period = calendar?.currentSemester ?? null

  const rows: SettingsRow[] = [
    { k: "Session", v: shown(calendar?.session.name) },
  ]

  if (period !== null && period.name.trim() !== "") {
    rows.push({ k: period.name.trim(), v: periodDates(period) })
  }

  rows.push({
    k: "Registration closes",
    v: shown(dayWat(period?.registrationEnd ?? "")),
  })

  return rows
}

/** "18 Aug — 19 Dec", or the dash when either end is missing. */
function periodDates(period: Semester): string {
  const from = dayWat(period.startDate ?? "")
  const to = dayWat(period.endDate ?? "")

  return from === "" || to === "" ? NOT_RECORDED : from + RANGE + to
}

/**
 * What a check's verdict is called — the drawer's own vocabulary
 * (institutions/drawer/OverviewTab.tsx), so one institution's health reads the
 * same word on both cards.
 *
 * A check with no verdict is "Not measured" (README:1538-1539), which is a
 * first-class state and not an error: the collector runs on a schedule, and a
 * school provisioned since its last pass has genuinely not been measured yet.
 */
export function statusWord(status: string | null | undefined): string {
  if (status === "OK") return "Healthy"
  if (status === "WARN") return "Degraded"
  if (status === "FAIL") return "Failing"

  return "Not measured"
}

/**
 * The pill's tone. OK and the unmeasured case are the canvas's own two
 * (accent on accent-soft, txt4 on panel); WARN and FAIL take the warn and neg
 * pill pairs this canvas already draws on its billing rows.
 */
function statusTone(status: string | null | undefined): {
  tone: string
  bg: string
} {
  if (status === "OK") {
    return { tone: "var(--accent)", bg: "var(--accent-soft)" }
  }
  if (status === "WARN") return { tone: "var(--warn)", bg: "var(--warn-bg)" }
  if (status === "FAIL") return { tone: "var(--neg)", bg: "var(--neg-bg)" }

  return { tone: "var(--txt4)", bg: "var(--panel)" }
}

/**
 * The integration rows, from the health read.
 *
 * Every row is drawn whatever the read carried: a check the endpoint did not
 * answer for is "Not measured", never a missing row, so the card's shape does
 * not itself report something.
 */
export function integrationRows(
  checks: WireIntegrationCheck[] | undefined
): IntegrationRow[] {
  return DRAWN_CHECKS.map((drawn) => {
    const check = (checks ?? []).find((c) => c.key === drawn.key)
    const status = check?.status ?? null
    const label = (check?.label ?? "").trim()

    return {
      key: drawn.key,
      k: label === "" ? drawn.label : label,
      v: statusWord(status),
      ...statusTone(status),
    }
  })
}

/**
 * What the health card says when it could not read.
 *
 * The server's own words, which name the missing permission when that is what
 * happened (product rule 2; the endpoint answers MISSING_PERMISSION ·
 * settings.manage). "" while the read is fine, so one value carries both the
 * question and the answer.
 */
export function healthRefusal(error: unknown, failed: boolean): string {
  return failed ? errorMessage(error, HEALTH_UNREADABLE) : ""
}

/**
 * What the Feature access card says when a switch was refused.
 *
 * `FeatureFlagController::update` answers 400 with
 * `{ success: false, error: "Dependency validation failed", fieldErrors: { <key>: sentence } }`,
 * and the SENTENCES ARE IN `fieldErrors` — one per switch that was refused,
 * composed from the registry's own labels. The top-level `error` is a
 * developer's summary ("Dependency validation failed") and is not the thing
 * to show a school; `serverWords` would pick exactly that, because a bare
 * string `error` is one of the places it looks.
 *
 * So: the field sentences first, joined where a whole-map save was refused on
 * more than one switch, then the envelope's own words, then "". Never a
 * sentence of this file's own — B81 #5 is explicit that clients render the
 * server's refusal verbatim and never compose their own, and `serverWords`
 * exists precisely so a surface with no drawn failure state reports the hole
 * instead of filling it.
 */
export function featureSwitchRefusal(error: unknown, failed: boolean): string {
  if (!failed) return ""

  // The field sentences first, joined where a whole-map save was refused on
  // more than one switch, then the envelope's own words, then "". Never a
  // sentence of this file's own: B81 #5 has clients render the server's
  // refusal verbatim and compose nothing.
  const sentences = fieldSentences(error)

  if (sentences.length > 0) return sentences.join(" ")

  return serverWords(error) ?? ""
}

/**
 * The institution's levels, from the registry the roll filters read.
 *
 * Their own names, in numeric order, because a level is drawn as the registry
 * records it. A level with no numeric value is not a year of study — this is
 * where Postgraduate sits — so it follows the years rather than sorting among
 * them, which is the order the canvas draws. Names repeat as one chip: two
 * registry rows sharing a name would otherwise read as two different groups.
 */
export function settingsLevels(
  levels: CurriculumLevel[] | undefined
): string[] {
  const named = (levels ?? [])
    .map((l) => ({ name: l.name.trim(), numericValue: l.numericValue }))
    .filter((l) => l.name !== "")

  const ordered = [...named].sort((a, b) => rank(a) - rank(b))

  return [...new Set(ordered.map((l) => l.name))]
}

/** Years first, in order; everything else keeps its place behind them. */
function rank(level: { numericValue: number }): number {
  return level.numericValue > 0 ? level.numericValue : Number.MAX_SAFE_INTEGER
}

export function Settings({
  tenant,
  primaryContact,
  levels,
  calendar,
  checks,
  checksLoading = false,
  checksError = "",
  registry,
  registryError = "",
  flags,
  short = "",
  onSwitchFeature,
  switching = "",
  switchError = "",
}: {
  /** The institution this host resolved to; null on a host with none. */
  tenant: TenantBranding | null
  /**
   * §32's primary contact, from the ADMIN-ONLY read — see the head for why it
   * is not a field on `tenant`.
   *
   * `undefined` while the read is in flight and `null` where the school has no
   * administrator recorded; the row reads "not recorded" for both, because a
   * contact that is still loading has nothing truer to say.
   */
  primaryContact?: PrimaryContact | null
  levels: string[]
  calendar: AcademicCalendarMeta | null | undefined
  checks: WireIntegrationCheck[] | undefined
  checksLoading?: boolean
  checksError?: string
  /** The institution's own feature catalogue, with its five marks. */
  registry: FeatureRegistryRecord[] | undefined
  /** The server's words when the catalogue could not be read. */
  registryError?: string
  /**
   * What is actually on, from `GET /tenant/features`.
   *
   * A SECOND READ, deliberately, and not a field on the registry: the
   * catalogue is admin-gated on `features.manage` while the flag map is
   * auth-only, so they fail independently. The state half of the card works
   * for every role the Settings screen opens for.
   */
  flags: FeatureFlagMap | undefined
  /** The institution's SHORT name, which B176 §3's notes read mid-clause. */
  short?: string
  /** Move one of the school's own switches. Absent: the card is read-only. */
  onSwitchFeature?: (key: string, on: boolean) => void
  /** The key currently being written, so its row can say so. */
  switching?: string
  /** The server's refusal for the last switch attempted. */
  switchError?: string
}) {
  // The portal's own threshold, so a fast read never flashes a loading line.
  const slowChecks = useDelayed(checksLoading)

  const accessRows = featureAccessRows(registry, flags, short)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <FeatureAccessCard
        rows={accessRows}
        short={short}
        error={registryError}
        onSwitch={onSwitchFeature}
        switching={switching}
        switchError={switchError}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
          alignItems: "start",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Card>
            <Heading>Institution</Heading>
            {institutionRows(tenant, primaryContact).map((r) => (
              <Row key={r.k} label={r.k} value={r.v} />
            ))}
            <Note>
              Name, domain and accreditation come from the regulator&apos;s
              record — changes go through Qverse support with evidence.
            </Note>
          </Card>

          <Card>
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>
              Levels (groups)
            </div>
            <div
              style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 12 }}
            >
              What media, announcements and cohort reports target
            </div>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
              {levels.map((c) => (
                <div
                  key={c}
                  style={{
                    fontSize: 12.5,
                    fontWeight: 500,
                    padding: "8px 13px",
                    borderRadius: 9,
                    color: "var(--accent)",
                    background: "var(--accent-soft)",
                    border: "1px solid var(--accent-brd)",
                  }}
                >
                  {c}
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Card>
            <Heading>Academic calendar</Heading>
            {calendarRows(calendar).map((r) => (
              <Row key={r.k} label={r.k} value={r.v} />
            ))}
          </Card>

          <Card>
            <Heading>Integrations</Heading>

            {/* A read that failed says so in the server's words — which name the
              permission when that is what stopped it. The rows are not drawn
              underneath it: an unread check is not an unmeasured one, and
              "Not measured" here would be this page's own invention. */}
            {checksError !== "" && (
              <div
                style={{
                  padding: "9px 0",
                  fontSize: 12.5,
                  color: "var(--txt4)",
                }}
              >
                {checksError}
              </div>
            )}

            {/* Nothing is drawn under a read still in flight — a row saying
              "Not measured" before the answer arrives would be this page
              guessing. Past the portal's own threshold it says it is waiting. */}
            {checksError === "" && checksLoading && slowChecks && (
              <div
                style={{
                  padding: "18px 4px",
                  fontSize: 13,
                  color: "var(--txt4)",
                  textAlign: "center",
                }}
              >
                Loading…
              </div>
            )}

            {checksError === "" &&
              !checksLoading &&
              integrationRows(checks).map((r) => (
                <div
                  key={r.key}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "9px 0",
                    borderBottom: "1px solid var(--line)",
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ color: "var(--txt2)", flex: 1 }}>{r.k}</div>
                  <span
                    className="portal-mono"
                    style={{
                      fontSize: 9.5,
                      letterSpacing: ".07em",
                      padding: "3px 9px",
                      borderRadius: 999,
                      // The canvas's pill carries its word in capitals; the word
                      // itself is the drawer's, so one status is spelled once.
                      textTransform: "uppercase",
                      color: r.tone,
                      background: r.bg,
                    }}
                  >
                    {r.v}
                  </span>
                </div>
              ))}

            <Note>
              Connector changes are made with the Qverse team — raise a ticket
              to begin.
            </Note>
          </Card>
        </div>
      </div>
    </div>
  )
}

/**
 * Feature access — B176 §3, drawn at `Institution Portal.dc.html:2258-2268`.
 *
 * The canvas's own metrics, not the sibling cards': `padding:18px 22px` where
 * they use `20px 22px`, rows at `padding:11px 0` with a `border-top` where
 * their rows use `9px 0` and a `border-bottom`, and a squared 6px-radius mono
 * tag at `.06em` where every other portal chip is a 999px pill at `.07em`.
 * Those differences are deliberate on the canvas's part — it drew this card
 * beside those siblings — and normalising them to the column would be a
 * visual decision this file is not allowed to take. The one divergence is the
 * mono FAMILY, which goes through `.portal-mono` rather than an inline
 * `font-family`, because that class is how the whole portal does mono.
 *
 * The border-top on every row means a rule is drawn between the sub-line and
 * the first row, which no sibling card does. That is the canvas's, too.
 */
function FeatureAccessCard({
  rows,
  short,
  error,
  onSwitch,
  switching,
  switchError,
}: {
  rows: FeatureAccessRow[]
  short: string
  error: string
  onSwitch?: (key: string, on: boolean) => void
  switching: string
  switchError: string
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600 }}>Feature access</div>
      <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
        {featureAccessSubLine(short)}
      </div>

      {error === "" ? null : (
        <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 10 }}>
          {error}
        </div>
      )}

      {switchError === "" ? null : (
        <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 10 }}>
          {switchError}
        </div>
      )}

      <div style={{ marginTop: 12, display: "flex", flexDirection: "column" }}>
        {rows.map((r) => (
          <div
            key={r.key}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "11px 0",
              borderTop: "1px solid var(--line)",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <span
                  style={{
                    fontSize: 13.5,
                    fontWeight: 500,
                    color: r.colour,
                  }}
                >
                  {r.label}
                </span>
                {r.tag === "" ? null : (
                  <span
                    className="portal-mono"
                    style={{
                      fontSize: 9.5,
                      letterSpacing: ".06em",
                      padding: "2px 7px",
                      borderRadius: 6,
                      color: "var(--txt3)",
                      background: "var(--panel)",
                    }}
                  >
                    {r.tag}
                  </span>
                )}
              </div>
              {r.note === "" ? null : (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--txt3)",
                    marginTop: 2,
                    lineHeight: 1.45,
                  }}
                >
                  {r.note}
                </div>
              )}
            </div>

            {r.live && onSwitch ? (
              <button
                type="button"
                role="switch"
                aria-checked={r.on}
                aria-label={r.label}
                disabled={switching !== ""}
                onClick={() => onSwitch(r.key, !r.on)}
                style={{
                  position: "relative",
                  width: 36,
                  height: 20,
                  flex: "0 0 36px",
                  borderRadius: 999,
                  border: 0,
                  padding: 0,
                  background: r.on ? "var(--accent)" : "var(--line-strong)",
                  cursor: switching === "" ? "pointer" : "default",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    top: 2,
                    left: r.on ? 18 : 2,
                    width: 16,
                    height: 16,
                    borderRadius: 99,
                    background: "#fff",
                    boxShadow: "0 1px 3px rgba(8,12,18,.3)",
                  }}
                />
              </button>
            ) : (
              <span
                style={{
                  fontSize: 12,
                  color: "var(--txt3)",
                  whiteSpace: "nowrap",
                }}
              >
                {r.state}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
      }}
    >
      {children}
    </div>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>
      {children}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        gap: 12,
        padding: "9px 0",
        borderBottom: "1px solid var(--line)",
        fontSize: 12.5,
      }}
    >
      <div style={{ color: "var(--txt3)", flex: "0 0 150px" }}>{label}</div>
      <div style={{ color: "var(--txt)", fontWeight: 500 }}>{value}</div>
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 10 }}>
      {children}
    </div>
  )
}
