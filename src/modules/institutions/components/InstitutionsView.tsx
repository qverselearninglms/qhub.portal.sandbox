"use client"

import { Suspense, useMemo, useState } from "react"
import { ownerCell } from "@/modules/institutions/components/institution-owner"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Search } from "lucide-react"

import { dayWat } from "@/lib/datetime"
import { useEstateOverview } from "@/modules/platform-observability/hooks/use-observability"
import { healthLabel } from "@/modules/platform-observability/health"
import type {
  EstateInstitution,
  EstateOverview,
  HealthStatus,
} from "@/modules/platform-observability/types"
import { ProvisionInstitutionDialog } from "@/modules/institutions/components/ProvisionInstitutionDialog"
import { InstitutionDrawer } from "@/modules/institutions/drawer/InstitutionDrawer"
import { useContactRegistry } from "@/modules/institutions/hooks/use-institution-mutations"
import {
  DRAWER_FAILED_FALLBACK,
  drawerReadState,
  drawerStaleAt,
} from "@/modules/institutions/drawer/drawer-read-state"
import {
  InstitutionDrawerFailure,
  InstitutionDrawerLoading,
  InstitutionDrawerShell,
} from "@/modules/institutions/drawer/InstitutionDrawerStates"
import { useInstitution } from "@/modules/institutions/hooks/use-institutions"
import { envelopeMessage, errorMessage, errorStatus } from "@/lib/api-error"

/*
 * The drawn table (MI:649-653), with its last column widened to hold what
 * bundle 67 ruling 18 puts on the row.
 *
 * The six drawn widths are untouched. The last one was drawn at 40px for a
 * chevron alone, and a row that also carries an action cannot keep a 40px
 * action column, so it is widened to 164px — the widest label's button
 * (12.5px Geist in a 6px/12px control, 120px at its widest) plus the drawn
 * 8px gap and the 15px chevron, with room for the fallback face the font
 * swaps in from.
 *
 * FIXED, not `auto`: this one constant sizes both the header strip and every
 * row, and the columns either side of it are `fr`. A content-sized last track
 * resolves to 0px in the header (its last cell is empty) and to the control's
 * width in a row, and the difference is redistributed through the flexible
 * columns — so every header label would sit ~75px right of the cell it names,
 * and a row reading "Contacted today" would not even line up with a row
 * reading "Contact registry". One fixed width resolves identically everywhere,
 * which is the whole reason the drawing gives the column a number at all.
 */
/*
 * MI:705's eight columns. OWNER is the second and was missing until B172's
 * pass — its 120px track is the canvas's own width for it; the rest of this
 * grid is left as shipped rather than re-cut to the canvas's other tracks,
 * which is a separate fidelity question.
 */
const GRID = "1.5fr 120px 120px 110px 130px 1.2fr 160px 164px"

/**
 * Rows a page (bundle 74). Eight, like every other console table.
 *
 * This pager is hand-rolled — Previous/Next and a page label, with no Rows
 * control drawn beside them — so eight is the whole of it here; the
 * 8 / 16 / 32 list belongs to the tables that draw the control.
 */
const PAGE_SIZE = 8

/**
 * The top-bar search's query, as the console shell writes it to `?q=`.
 *
 * Blank and absent are the same thing: no query, the whole estate.
 */
export function institutionQuery(params: Pick<URLSearchParams, "get">): string {
  return params.get("q")?.trim() ?? ""
}

/**
 * The rows the table shows for a query and the "issues only" filter.
 *
 * Client-side over the rollup the view already holds: `/platform/overview`
 * returns the whole estate in one response and takes no search parameter.
 * The match is the tenants endpoint's own search — a case-insensitive
 * substring of the name or the slug — so a query finds the same institutions
 * wherever it is asked, plus the primary domain: people look a school up by
 * the address they visit it on as readily as by its name, and a row found
 * only by name or slug is a row an operator cannot find at all.
 */
export function filterInstitutions(
  all: EstateInstitution[],
  { query, issuesOnly }: { query: string; issuesOnly: boolean }
): EstateInstitution[] {
  const needle = query.trim().toLowerCase()

  return all.filter(
    (i) =>
      (!issuesOnly || i.issues > 0) &&
      (needle === "" ||
        i.name.toLowerCase().includes(needle) ||
        i.slug.toLowerCase().includes(needle) ||
        (i.domain ?? "").toLowerCase().includes(needle))
  )
}

/** Which page of a query's results the table is on. */
export type Paging = { query: string; page: number }

/**
 * The page is remembered against the query it was turned for, so a new search
 * starts again at page one rather than on a page its results may not reach.
 */
export function pageFor(paging: Paging, query: string): number {
  return paging.query === query ? paging.page : 1
}

/**
 * The line under the heading, as drawn.
 *
 * "on this page" is counted on this page: the canvas computes it from the
 * whole estate, but with a real pager of six the sentence would then name a
 * number the reader cannot see. The words are the contract; the mock's
 * arithmetic is not.
 */
export function institutionsSubtitle(counts: {
  tenants: number
  healthy: number
  attentionOnPage: number
}): string {
  return `${counts.tenants} tenants · ${counts.healthy} healthy · ${counts.attentionOnPage} on this page need attention right now`
}

/** The system-issues toggle: what it will do, or what it is already doing. */
export function issuesToggleLabel(
  issuesOnly: boolean,
  needingAttention: number
): string {
  return issuesOnly
    ? "Showing system issues only"
    : `System issues · ${needingAttention}`
}

/**
 * The footer count.
 *
 * Filtered to issues, the drawn sentence counts every matching institution
 * rather than the page — that is what "with open issues" is about. Otherwise
 * it is this page of the matching set, and the matching set is what the pager
 * pages through: with `?q=` active, "of 118" would count institutions this
 * list is not showing and cannot reach.
 */
export function institutionsFooter(counts: {
  issuesOnly: boolean
  shown: number
  matching: number
}): string {
  return counts.issuesOnly
    ? `Showing ${counts.matching} institutions with open issues`
    : `Showing ${counts.shown} of ${counts.matching} institutions`
}

/**
 * The OPEN ISSUE cell.
 *
 * The design shows the failing check's own detail text ("SIS sync failing
 * since 02:14"), and the rollup now carries it: `overviewRows()` projects the
 * worst failing check's `summary` as `openIssue`, sorted the same way the
 * HEALTH badge beside this cell is computed, so the two halves agree.
 *
 * The count survives as the fallback rather than being deleted. `summary` is
 * nullable, so a check can fail having recorded no words — saying how many
 * checks are failing is then still true, where a blank cell would read as
 * nothing being wrong. Nothing failing is "—", as drawn, rather than a word:
 * the column is about what is wrong, and nothing is.
 */
export function openIssueText(
  row: Pick<EstateInstitution, "issues" | "openIssue">
): string {
  return (
    row.openIssue ??
    (row.issues > 0
      ? `${row.issues} failing check${row.issues === 1 ? "" : "s"}`
      : "—")
  )
}

/**
 * The line under the institution's name.
 *
 * The draft puts the registry's email address there, and the rollup now
 * carries it — `tenants.primary_admin_email`, projected as `contactEmail`.
 *
 * Where no admin address was recorded the row shows where the school lives
 * instead, which is the same kind of fact and the one the search above
 * matches; and the slug stands in until a domain is recorded, because an
 * institution provisioned but not yet addressable is still a row that has to
 * say which one it is.
 */
export function institutionSecondaryLine(
  row: Pick<EstateInstitution, "contactEmail" | "domain" | "slug">
): string {
  return row.contactEmail ?? row.domain ?? row.slug
}

/** One cell of the drawn stat strip. */
export type EstateStat = {
  label: string
  value: string
  /** Absent where nothing measured can be said about the figure. */
  note?: string
  tone?: "neg" | "warn"
}

/**
 * The six figures above the table, as drawn.
 *
 * Every drawn delta that has no source is withheld rather than invented:
 * "+4 this quarter", "3 tenants", "+3.1%", "78% of pool" and "6 breaching
 * SLA" are all quantities the rollup does not carry. Where the figure itself
 * has no source the value is "—" — "Sync failures (24h)" has none. The queue's
 * failed jobs are the nearest number the payload holds, and the operations
 * console already shows them under their own name ("Failed jobs · 24h"):
 * relabelling that count as sync failures here would make two consoles
 * disagree about what one number means.
 */
export function estateStats(data: EstateOverview | undefined): EstateStat[] {
  const failing = data?.health.failing ?? 0

  return [
    {
      label: "Institutions",
      value: compact(data?.totals.institutions ?? 0),
      note: `${data?.totals.active ?? 0} active`,
    },
    {
      label: "Degraded now",
      value: compact(failing),
      // Nothing degraded needs no action; the drawn sentence assumes it does.
      note: failing > 0 ? "needs action" : undefined,
      tone: "neg",
    },
    { label: "Sync failures (24h)", value: "—" },
    {
      label: "Learners on platform",
      value: compact(data?.totals.students ?? 0),
      note: "estate-wide",
    },
    {
      label: "Storage consumed",
      value: formatBytes(storageConsumed(data?.institutions ?? [])),
      note: "estate-wide",
    },
    {
      label: "Open tickets",
      value: compact(data?.totals.openTickets ?? 0),
      note: "unresolved",
    },
  ]
}

/**
 * Files held across the estate.
 *
 * The same figure the operations console labels "Storage Consumed" on one
 * school, added up. The estate has no single pool to compare it against —
 * a null quota is no ceiling rather than a ceiling of zero — so the drawn
 * "78% of pool" has nothing to divide by.
 */
export function storageConsumed(institutions: EstateInstitution[]): number {
  return institutions.reduce((sum, i) => sum + i.storage.usedBytes, 0)
}

/**
 * The estate, lifted from the draft.
 *
 * One rollup query feeds both the stat strip and the table — the whole point
 * of the rollup is that this costs the same whether there are five
 * institutions or five hundred.
 */
export function InstitutionsView(
  props: {
    /**
     * Opens straight into one institution's drawer.
     *
     * `/platform/<id>` is a real address people link to and bookmark, and it
     * should land on the same drawer the list opens rather than a second,
     * differently-built page for the same institution.
     */
    initialOpenId?: number
  } = {}
) {
  return (
    // useSearchParams needs a boundary when a page is prerendered. It never
    // suspends in the browser, so the fallback is never seen there.
    <Suspense fallback={null}>
      <Institutions {...props} />
    </Suspense>
  )
}

function Institutions({ initialOpenId }: { initialOpenId?: number }) {
  const { data, isPending, isError } = useEstateOverview()
  const [openId, setOpenId] = useState<number | null>(initialOpenId ?? null)

  const query = institutionQuery(useSearchParams())
  const router = useRouter()
  const pathname = usePathname()
  const [issuesOnly, setIssuesOnly] = useState(false)
  const [paging, setPaging] = useState<Paging>({ query, page: 1 })

  // Adjusted during render rather than in an effect, which is the React
  // pattern for state derived from a prop that changed. `paging` is only the
  // page's memory of which query it was turned for, and leaving a stale query
  // in it means going back to an earlier one reopens that query's old page:
  // page 2 of the unfiltered list, say, after a search and a Back.
  if (paging.query !== query) setPaging({ query, page: 1 })

  const page = pageFor(paging, query)
  const setPage = (next: number) => setPaging({ query, page: next })

  const rows = useMemo(
    () => filterInstitutions(data?.institutions ?? [], { query, issuesOnly }),
    [data, query, issuesOnly]
  )

  const lastPage = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const needingAttention =
    (data?.health.failing ?? 0) + (data?.health.warning ?? 0)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div>
          <h1
            style={{
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: "-0.015em",
              color: "var(--txt)",
              margin: 0,
            }}
          >
            Institutions
          </h1>
          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
            {data
              ? institutionsSubtitle({
                  tenants: data.totals.institutions,
                  healthy: data.health.healthy,
                  attentionOnPage: pageRows.filter((r) => r.health !== "OK")
                    .length,
                })
              : "Every institution onboarded to the platform"}
          </div>
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            gap: 9,
            alignItems: "center",
          }}
        >
          {/*
            A search narrows this list from the top bar, two rows away, and
            until now nothing down here said so: an operator who arrived by
            link, or came back to the tab, read a short list as the whole
            estate. The active filter is shown and dismissed with the chrome
            the console already draws for one — the filter chip, and the ✕
            beside the audit log's date range.
          */}
          {query !== "" && (
            <div style={{ display: "flex", alignItems: "center" }}>
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 11.5,
                  fontWeight: 500,
                  color: "var(--accent)",
                  background: "var(--accent-soft)",
                  border: "1px solid var(--accent-brd)",
                  padding: "5px 11px",
                  borderRadius: 999,
                  maxWidth: 220,
                  minWidth: 0,
                }}
              >
                <Search
                  size={12}
                  aria-hidden="true"
                  style={{ flex: "0 0 12px" }}
                />
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {query}
                </span>
              </span>
              <button
                type="button"
                // The address is what the list filters on, so clearing is a
                // navigation rather than local state — the top bar's box is
                // keyed on `?q=` and empties with it.
                onClick={() => router.push(pathname)}
                aria-label="Clear search"
                style={{
                  fontSize: 12,
                  color: "var(--txt4)",
                  padding: "4px 7px",
                  cursor: "pointer",
                  background: "transparent",
                  border: "none",
                  fontFamily: "inherit",
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setIssuesOnly((v) => !v)
              setPage(1)
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              fontWeight: 500,
              padding: "10px 15px",
              borderRadius: 11,
              cursor: "pointer",
              color: issuesOnly ? "var(--neg)" : "var(--txt2)",
              background: issuesOnly ? "var(--neg-bg)" : "transparent",
              border: `1px solid ${issuesOnly ? "transparent" : "var(--line-strong)"}`,
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                background: "var(--neg)",
              }}
            />
            {issuesToggleLabel(issuesOnly, needingAttention)}
          </button>

          <ProvisionInstitutionDialog />
        </div>
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(6, 1fr)",
        }}
      >
        {estateStats(data).map((stat, i, all) => (
          <Stat key={stat.label} stat={stat} last={i === all.length - 1} />
        ))}
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: GRID,
            columnGap: 18,
            padding: "16px 24px 10px",
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
          }}
        >
          <div>INSTITUTION</div>
          <div>OWNER</div>
          <div>REGION</div>
          <div>LEARNERS</div>
          <div>LAST SYNC</div>
          <div>OPEN ISSUE</div>
          <div>HEALTH</div>
          <div />
        </div>

        {isError && (
          <div
            style={{
              padding: "26px 24px",
              borderTop: "1px solid var(--line2)",
              fontSize: 13,
              color: "var(--neg)",
            }}
            role="alert"
          >
            The estate rollup could not be read.
          </div>
        )}

        {isPending && (
          <div
            style={{
              padding: "26px 24px",
              borderTop: "1px solid var(--line2)",
              fontSize: 13,
              color: "var(--txt3)",
            }}
          >
            Loading…
          </div>
        )}

        {!isPending && !isError && pageRows.length === 0 && (
          <div
            style={{
              padding: "26px 24px",
              borderTop: "1px solid var(--line2)",
              fontSize: 13,
              color: "var(--txt3)",
            }}
          >
            No institutions match these filters.
          </div>
        )}

        {pageRows.map((row) => (
          <InstitutionRow
            key={row.id}
            row={row}
            onOpen={() => setOpenId(row.id)}
          />
        ))}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 24px",
            borderTop: "1px solid var(--line2)",
            fontSize: 12.5,
            color: "var(--txt3)",
          }}
        >
          <div>
            {institutionsFooter({
              issuesOnly,
              shown: pageRows.length,
              matching: rows.length,
            })}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 12, color: "var(--txt4)" }}>
              Page {page} of {lastPage}
            </div>
            <Pager
              label="Previous"
              disabled={page <= 1}
              onClick={() => setPage(Math.max(1, page - 1))}
            />
            <Pager
              label="Next"
              disabled={page >= lastPage}
              onClick={() => setPage(Math.min(lastPage, page + 1))}
            />
          </div>
        </div>
      </div>

      {openId !== null && (
        <InstitutionDrawerLoader
          tenantId={openId}
          /*
           * B163 §1 takes the loading line's name from "the estate list row
           * the operator clicked, which is already in hand". Read off `rows`
           * rather than stashed on the click, because the drawer also opens
           * from the URL (`initialOpenId`) with no click to have stashed it —
           * and that is the session-restore path. Null until the list lands.
           */
          name={rows.find((row) => row.id === openId)?.name ?? null}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  )
}

/**
 * Loads the full institution before opening the drawer.
 *
 * The estate rollup carries enough for a row but not enough for a profile —
 * lifecycle state, branding and maintenance all come from the tenant record.
 */
export function InstitutionDrawerLoader({
  tenantId,
  name,
  onClose,
}: {
  tenantId: number
  /**
   * The name from the estate row, for the two states that have no record to
   * read one from. Null when the drawer opened from the URL and the list that
   * would name it has not landed — which is exactly the session-restore path.
   */
  name: string | null
  onClose: () => void
}) {
  const { data, isError, isFetching, error, dataUpdatedAt, refetch } =
    useInstitution(tenantId)

  const state = drawerReadState({
    hasData: data !== undefined,
    failed: isError,
  })

  /*
   * Whether this drawer's panel is the FIRST one on screen, which decides
   * whether it slides in or renders already at rest.
   *
   * Read once, at mount, from the only question that answers it: was the
   * record already in hand? If it was — served from cache — no read state was
   * ever drawn, this panel is the first, and it slides in as the drawer
   * always has. If it was not, a skeleton or a failure card was drawn first
   * and its panel is already open, so the record must not re-animate.
   *
   * A LAZY INITIALISER rather than a ref or an effect. The value has to be
   * read during render, which rules out a ref (`react-hooks/refs`), and it is
   * fixed for the life of the mount, which rules out the effect that would
   * set it (`react-hooks/set-state-in-effect`). It never needs to change: a
   * drawer that mounts without its record has shown a read state by
   * definition, and one that mounts with it cannot retroactively have shown
   * one.
   */
  const [mountedWithRecord] = useState(() => data !== undefined)

  if (state === "loading") {
    return (
      <InstitutionDrawerShell ariaLabel={name ?? ""}>
        <InstitutionDrawerLoading name={name} onClose={onClose} />
      </InstitutionDrawerShell>
    )
  }

  if (state === "failed") {
    return (
      <InstitutionDrawerShell ariaLabel={name ?? ""}>
        <InstitutionDrawerFailure
          name={name}
          /*
           * The server's own sentence when the envelope carried one, and the
           * sentence B163 §2 DREW when it did not. `errorMessage` is
           * `serverWords` plus a caller-supplied fallback, which its own
           * header says is right "wherever that sentence is one Design drew
           * for exactly that refusal" — this one is.
           */
          why={errorMessage(error, DRAWER_FAILED_FALLBACK)}
          retrying={isFetching}
          onRetry={() => void refetch()}
          onClose={onClose}
        />
      </InstitutionDrawerShell>
    )
  }

  return (
    <InstitutionDrawer
      institution={data!}
      onClose={onClose}
      alreadyOpen={!mountedWithRecord}
      /*
       * §3: a failed REFETCH keeps the record on screen and says so in the
       * header, rather than dropping the operator onto the failure card. The
       * chip names when what they are reading was read.
       */
      stale={
        state === "stale" && drawerStaleAt(dataUpdatedAt) !== ""
          ? { at: drawerStaleAt(dataUpdatedAt), onRetry: () => void refetch() }
          : null
      }
    />
  )
}

/**
 * The estate row's registry nudge, in the words the ruling gives it.
 *
 * Bundle 67 ruling 18 (README:1496-1498) carries the bundle 6 spec verbatim
 * (README:156): "Contact registry" (one nudge/day, then "Contacted today").
 * The second reading is a state rather than a second action, which is why the
 * control goes inert instead of disappearing: an operator who comes back to
 * the list has to be able to see that today's nudge has already gone.
 */
export function contactRegistryLabel(contactedToday: boolean): string {
  return contactedToday ? "Contacted today" : "Contact registry"
}

/**
 * What a press on the registry control does.
 *
 * Exported because one-nudge-a-day is the behaviour worth pinning and this
 * suite renders nothing. The API enforces the limit itself
 * (TenantLifecycleService::contactRegistry refuses the second nudge with a
 * 409), and the console must not spend that refusal to find out what the row
 * already says.
 */
export function pressContactRegistry({
  contactedToday,
  pending,
  contact,
}: {
  contactedToday: boolean
  pending: boolean
  contact: () => void
}): void {
  if (contactedToday || pending) return

  contact()
}

/**
 * Whether today's nudge has gone, as far as the row can tell.
 *
 * Three ways to know, and the list is only the first of them. A nudge that
 * has just been stamped is true before the refreshed rollup lands, and so is
 * a refused one: the API refuses the second nudge of the day with a 409
 * (TenantLifecycleService::contactRegistry), which is the API telling this row
 * that its `listed` value is stale. Reading it keeps the console from offering
 * a press the API will only refuse again — one nudge a day, README:156.
 *
 * Any other failure says nothing about the state, so it leaves it alone.
 */
export function contactedTodayState({
  listed,
  succeeded,
  error,
}: {
  listed: boolean | undefined
  succeeded: boolean
  error: unknown
}): boolean {
  return listed === true || succeeded || errorStatus(error) === 409
}

/**
 * The words a refused nudge carried, or null while nothing is refused.
 *
 * Read through `envelopeMessage` because the refusal's own sentence is the
 * only useful thing to show — "This institution has already been contacted
 * today." names the row and the reason — and it arrives as the body's
 * top-level `message` rather than inside the typed envelope. The fallback
 * follows the sibling row action's ("The escalation was not raised.",
 * EscalateDialog:63) for a failure the server gave no words to.
 */
export function contactRefusal(error: unknown): string | null {
  if (error === null || error === undefined) return null

  return envelopeMessage(error, "The registry was not contacted.")
}

/**
 * The row action itself.
 *
 * Its own component so that the four states it has — idle, in flight, already
 * nudged, refused — can be read without a browser: the row above it holds the
 * mutation, and this holds nothing.
 *
 * Nothing about it is drawn: ruling 18 gives the strings and says where they
 * belong, and the canvas's estate row (MI:653) has no action on it at all. So
 * it is the console's own small control, the one the pager below this table
 * is already built from, rather than a shape invented for it.
 */
export function ContactRegistryControl({
  contactedToday,
  pending,
  onPress,
}: {
  contactedToday: boolean
  pending: boolean
  onPress: () => void
}) {
  const inert = contactedToday || pending

  return (
    <button
      type="button"
      // The row around it opens the drawer, as it is drawn to (MI:653).
      // Nudging the registry is not asking to read the profile.
      onClick={(event) => {
        event.stopPropagation()
        onPress()
      }}
      disabled={inert}
      style={{
        padding: "6px 12px",
        borderRadius: 9,
        background: "var(--panel)",
        border: "none",
        color: inert ? "var(--txt4)" : "var(--txt2)",
        fontSize: 12.5,
        cursor: inert ? "default" : "pointer",
        fontFamily: "inherit",
        whiteSpace: "nowrap",
      }}
    >
      {contactRegistryLabel(contactedToday)}
    </button>
  )
}

/**
 * One institution, and the two things that can be done to it from the list.
 *
 * The row was one <button> wrapping the whole grid, which ruling 18 makes
 * impossible: a control inside a control is not valid HTML, and a row action
 * has to be a real button to be reachable at all by keyboard. So the row is a
 * grid of cells again, as the canvas draws it (MI:653), with the name as the
 * button that opens the drawer and the last cell holding the action and the
 * chevron.
 *
 * It carries no `role="row"`: there is no table, rowgroup or grid around this
 * list — it is a card of CSS-grid rows with a header strip, a footer and a
 * pager in it — and a row role with no such ancestor is the same kind of
 * invalid structure the nested button was.
 *
 * The whole row still opens on a click, which is what the canvas draws and
 * what the chevron on the end of it promises; the name is a real button so
 * that the same thing can be done from the keyboard, which a click handler on
 * a div cannot be.
 */
function InstitutionRow({
  row,
  onOpen,
}: {
  row: EstateInstitution
  onOpen: () => void
}) {
  const contact = useContactRegistry(row.id)

  /*
   * The rollup is where the state comes from, and it is refetched on success
   * — but the nudge that has just gone is true the moment it is stamped, and
   * the control must not read as pressable again in the seconds before the
   * refreshed list lands.
   */
  const contactedToday = contactedTodayState({
    listed: row.contactedToday,
    succeeded: contact.isSuccess,
    error: contact.error,
  })
  const refusal = contactRefusal(contact.error)

  /* MI:705's OWNER cell — the four values MI:5574 composes. */
  const owner = ownerCell(row.ownerName)

  return (
    <div style={{ borderTop: "1px solid var(--line2)" }}>
      <div
        onClick={onOpen}
        style={{
          display: "grid",
          gridTemplateColumns: GRID,
          columnGap: 18,
          alignItems: "center",
          width: "100%",
          textAlign: "left",
          padding: "14px 24px",
          fontSize: 13.5,
          cursor: "pointer",
          color: "var(--txt)",
        }}
      >
        <button
          type="button"
          // The keyboard's way in. The click is handled by the row around it,
          // so this stops rather than opening the same drawer twice.
          onClick={(event) => {
            event.stopPropagation()
            onOpen()
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            minWidth: 0,
            textAlign: "left",
            padding: 0,
            border: "none",
            background: "transparent",
            cursor: "pointer",
            fontFamily: "inherit",
            fontSize: "inherit",
            color: "inherit",
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: dotFor(row.health),
              flex: "0 0 7px",
            }}
          />
          <span style={{ minWidth: 0 }}>
            <span
              style={{
                display: "block",
                fontWeight: 500,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {row.name}
            </span>
            <span
              style={{
                display: "block",
                fontSize: 11.5,
                color: "var(--txt3)",
                marginTop: 1,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {/* The registry's address, or where the school lives. */}
              {institutionSecondaryLine(row)}
            </span>
          </span>
        </button>

        {/*
          OWNER — MI:705, the staff member who deployed this instance.

          A 22px initials avatar then the name, exactly as the canvas draws
          it (MI:713), with `ownerCell()` composing the four values off
          MI:5574. The drawer has shown this fact all along, on its header
          row and its DEPLOYMENT card; the list simply never drew the column.

          `aria-hidden` on the avatar because it is the name beside it in
          two letters — a screen reader announcing "A R, A. Rivera" reads the
          owner twice.
        */}
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            minWidth: 0,
          }}
        >
          <span
            aria-hidden
            style={{
              width: 22,
              height: 22,
              borderRadius: 99,
              background: owner.background,
              color: owner.initialsColor,
              fontSize: 9.5,
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flex: "0 0 22px",
            }}
          >
            {owner.initials}
          </span>
          <span
            style={{
              fontSize: 12.5,
              color: owner.nameColor,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {owner.name}
          </span>
        </span>

        {/*
          REGION. No region or country is recorded against a tenant anywhere in
          the platform — not on the tenant record, not in the rollup — so the
          column is drawn and left unmeasured rather than filled with a guess.
        */}
        <span style={{ color: "var(--txt2)" }}>—</span>

        <span
          className="qhub-mono"
          style={{ fontSize: 12.5, color: "var(--txt2)" }}
        >
          {row.students.toLocaleString()}
        </span>

        <span style={{ color: "var(--txt2)", fontSize: 12.5 }}>
          {row.capturedAt ? dayWat(row.capturedAt) : "never"}
        </span>

        <span
          style={{
            fontSize: 12.5,
            color: issueTone(row.health),
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {openIssueText(row)}
        </span>

        <span>
          <span
            className="qhub-mono"
            style={{
              fontSize: 10.5,
              letterSpacing: ".06em",
              padding: "4px 9px",
              borderRadius: 7,
              ...healthTone(row.health),
            }}
          >
            {healthLabel(row.health)}
          </span>
        </span>

        <span
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 8,
            color: "var(--txt4)",
          }}
        >
          <ContactRegistryControl
            contactedToday={contactedToday}
            pending={contact.isPending}
            onPress={() =>
              pressContactRegistry({
                contactedToday,
                pending: contact.isPending,
                contact: () => contact.mutate(),
              })
            }
          />
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M9 6l6 6-6 6" />
          </svg>
        </span>
      </div>

      {/*
        The refusal, on the row it is about rather than in a toast.

        Under the cells rather than inside the action cell: the sentence is a
        line of prose and the cell it would sit in is 164px wide and shared
        with the whole table, so putting it there would either clip it or take
        the room out of the name and issue columns on every row at once.
      */}
      {refusal !== null && (
        <div
          role="alert"
          style={{
            padding: "0 24px 12px",
            fontSize: 12.5,
            color: "var(--neg)",
          }}
        >
          {refusal}
        </div>
      )}
    </div>
  )
}

// --- Small pieces -----------------------------------------------------------

/** 1.24M rather than 1,240,000 — the strip has six columns to fit. */
function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}k`

  return n.toLocaleString()
}

/** 1.8 TB, not 1980000000000. */
function formatBytes(n: number): string {
  if (n <= 0) return "0 MB"

  const units = ["B", "KB", "MB", "GB", "TB"]
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  const value = n / 1024 ** i

  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`
}

function dotFor(health: HealthStatus): string {
  if (health === "FAIL") return "var(--neg)"
  if (health === "WARN") return "var(--warn)"

  return "var(--accent)"
}

/** The OPEN ISSUE cell takes its colour from how bad the row is, as drawn. */
function issueTone(health: HealthStatus): string {
  if (health === "FAIL") return "var(--neg)"
  if (health === "WARN") return "var(--warn)"

  return "var(--txt4)"
}

function healthTone(health: HealthStatus) {
  if (health === "FAIL") {
    return { color: "var(--neg)", background: "var(--neg-bg)" }
  }
  if (health === "WARN") {
    return { color: "var(--warn)", background: "var(--warn-bg)" }
  }

  return { color: "var(--accent)", background: "var(--accent-soft)" }
}

function Stat({ stat, last }: { stat: EstateStat; last?: boolean }) {
  return (
    <div
      style={{
        padding: "18px 20px",
        borderRight: last ? "none" : "1px solid var(--line)",
      }}
    >
      <div style={{ fontSize: 13, color: "var(--txt3)", marginBottom: 7 }}>
        {stat.label}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 8,
          whiteSpace: "nowrap",
        }}
      >
        <div
          className="qhub-mono"
          style={{
            fontSize: 23,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color:
              stat.tone === "neg"
                ? "var(--neg)"
                : stat.tone === "warn"
                  ? "var(--warn)"
                  : "var(--txt)",
          }}
        >
          {stat.value}
        </div>
        {stat.note !== undefined && (
          <div
            style={{ fontSize: 12.5, fontWeight: 500, color: "var(--txt4)" }}
          >
            {stat.note}
          </div>
        )}
      </div>
    </div>
  )
}

function Pager({
  label,
  disabled,
  onClick,
}: {
  label: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: "6px 12px",
        borderRadius: 9,
        background: "var(--panel)",
        border: "none",
        color: disabled ? "var(--txt4)" : "var(--txt2)",
        fontSize: 12.5,
        cursor: disabled ? "default" : "pointer",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}
