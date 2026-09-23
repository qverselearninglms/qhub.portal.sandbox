"use client"

import { useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { errorStatus } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"
import { dayTimeWat } from "@/lib/datetime"
import {
  MissingPermissionBanner,
  missingPermission,
} from "@/modules/platform-shared/MissingPermissionBanner"

/*
 * The console's assisted roll import — the four cards the draft draws over
 * the Students tab (MI:2385-2485, logic MI:6748-6828).
 *
 * D2: the REGISTRY owns student onboarding, on their own portal. This is the
 * same flow run on a school's behalf when they ask, against the same
 * endpoints, the same parser and the same run record — which is why these
 * cards read like the registry's own and why nothing here writes a row the
 * portal's import would not have written.
 */

/** What the assisted path uploads. The API validates the same list. */
const ACCEPTED_FILES = ".csv,.xlsx,.xls"

/** Runs the console asks about again: the ones that can still change. */
const OPEN_STATUSES = ["QUEUED", "RUNNING"]

/**
 * How the roll arrives for a school the console imports for.
 *
 * The method line and the tracker below are the Excel/CSV branch of MI:6752
 * and MI:6755, and only that branch: `roll_method` is stored on the tenant
 * (Tenant::ROLL_METHOD_LABELS) but no platform resource puts it on the wire,
 * so the drawer cannot read which of the three a school chose. CSV is what
 * the API defaults an unset method to (TenantProvisioningService:148) and it
 * is the only one the assisted path implements — the console's endpoints take
 * a file and nothing else — so the other two branches, whose primary actions
 * ("View & reissue keys", "Run first pull now") have no console endpoint at
 * all, are not drawn. Serialising `rollMethod` on the institution is what
 * closes that.
 */
const METHOD_LABEL = "Excel / CSV upload"

const METHOD_LINE =
  "Method chosen at onboarding: the registry provides an Excel or CSV export. Template issued · columns: email, matric no, name, programme, level, status, admission ref — a row must reference a registered account with an accepted admission."

/** The three-step tracker, done/now/next (MI:6755). */
const STEPS: ReadonlyArray<{
  label: string
  sub: string
  state: "done" | "now" | "next"
}> = [
  {
    label: "Template issued",
    sub: "Sent to the registry with the levels and programs this tenant was provisioned with.",
    state: "done",
  },
  {
    label: "Awaiting the sheet",
    sub: "Nothing lands until the registry exports — the platform never blocks on this.",
    state: "now",
  },
  {
    label: "Validate & import",
    sub: "Row-by-row against levels, programs, duplicates. Partial success names each rejected row.",
    state: "next",
  },
]

/**
 * The sample grid's columns (MI:2437-2443, with D-25 applied).
 *
 * The draft samples four columns — matric, name, programme, level. D-25 adds
 * email and admission ref, so the grid is the D3 row contract's own order
 * (email first, admission ref last), which is also the order the API sends
 * the cells in. Status is the one contract field D-25 does not name and is
 * not drawn here; the mapping table above already reports whether it was
 * matched.
 *
 * `field` is looked up in the answer's own `sampleColumns` rather than being
 * indexed by position, so a column added to the contract later cannot silently
 * shift a row's cells one to the left.
 */
export const SAMPLE_COLUMNS: ReadonlyArray<{ field: string; mono: boolean }> = [
  { field: "email", mono: true },
  { field: "matric_number", mono: true },
  { field: "name", mono: false },
  { field: "programme", mono: false },
  { field: "level", mono: false },
  { field: "admission_reference", mono: true },
]

const SAMPLE_GRID =
  "minmax(0,1.3fr) 170px minmax(0,1.2fr) minmax(0,1.2fr) 70px 130px"

/** Columns of the rejected-rows file, in the order the grid reads them. */
const REJECTED_ROW_COLUMNS = ["row", "reason", "fix", "owner"]

export type RollPreview = {
  file: { name: string; columnsMatched: number; columnsUnmatched: number }
  stats: {
    rowsInSheet: number
    lookValid: number
    willBeChecked: number
    alreadyOnRoll: number | null
  }
  mapping: {
    theirs: string
    ours: string | null
    field: string | null
    note: string
    matched: boolean
  }[]
  fields: { field: string; label: string; required: boolean }[]
  sampleColumns: string[]
  sample: (string | null)[][]
}

export type RejectedRow = {
  row: string
  rowNumber: number
  reason: string
  fix: string
  owner: string
}

export type RollRun = {
  ref: string
  status: string
  source: string
  file: { name: string }
  startedAt: string | null
  finishedAt: string | null
  progress: { rowsProcessed: number; percent: number | null }
  stats: {
    rowsInSheet: number
    accepted: number
    rejected: number
    rowsUpdated: number
  }
  failure: { code: string; context: Record<string, unknown> | null } | null
  rejectedRows: RejectedRow[] | null
}

/*
 * The three calls, here rather than in the operations service: this card is
 * the only caller, and the service is another slice's file.
 *
 * The two uploads carry the import timeout the console's other import uses —
 * a real roll is megabytes over somebody's office connection, and the
 * client's ten seconds is not enough for it.
 */
const AUTH = { access_token: true } as const
const UPLOAD_TIMEOUT = 120_000

async function previewRoll(tenantId: number, file: File): Promise<RollPreview> {
  const form = new FormData()

  form.append("file", file)

  return (
    await apiClient.post<{ data: RollPreview }, FormData>(
      `/platform/tenants/${tenantId}/roll-imports/preview`,
      form,
      { ...AUTH, timeout: UPLOAD_TIMEOUT }
    )
  ).data
}

async function commitRoll(tenantId: number, file: File): Promise<RollRun> {
  const form = new FormData()

  form.append("file", file)

  // No mapping travels with it: the importer cannot honour an override yet,
  // so a field the pipeline would ignore is not offered.
  return (
    await apiClient.post<{ data: RollRun }, FormData>(
      `/platform/tenants/${tenantId}/roll-imports/commit`,
      form,
      { ...AUTH, timeout: UPLOAD_TIMEOUT }
    )
  ).data
}

async function showRun(tenantId: number, ref: string): Promise<RollRun> {
  return (
    await apiClient.get<{ data: RollRun }>(
      `/platform/tenants/${tenantId}/roll-imports/${ref}`,
      AUTH
    )
  ).data
}

/** A run that can still change is one worth asking about again. */
export function isOpenRun(run: RollRun | null): boolean {
  return run !== null && OPEN_STATUSES.includes(run.status)
}

/**
 * The uploaded file's size, as the card prints it (MI:2422).
 *
 * Against 1024, because the ceiling it is read next to is: the API validates
 * the upload with `max:10240`, which is kilobytes of 1024 bytes.
 */
export function fileSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * INGESTING's reading of the bar.
 *
 * A percentage is null until the worker has opened the sheet and knows how
 * long it is. That reads as "—" and an indeterminate bar — never 0%, which
 * claims a measurement of no progress rather than no measurement.
 */
export function progressReading(run: RollRun | null): {
  label: string
  percent: number | null
} {
  const percent = run?.progress.percent ?? null

  return { label: percent === null ? "—" : `${percent}%`, percent }
}

/**
 * The result card's four-stat strip (MI:2593-2600, logic MI:7069-7074).
 *
 * The fourth stat is "Rows updated", which D-25 relabelled ahead of the canvas
 * because a matric already on the roll is an UPDATE, not a skip (bundle 60,
 * Q21). Ruling 40 (README:1546-1547) made that the design, and bundle 45 draws
 * the label and its sub together at MI:7073 - both are lifted, not written
 * here.
 */
export function resultStats(
  run: RollRun
): { label: string; value: string; sub: string; color: string }[] {
  return [
    {
      label: "Rows in the sheet",
      value: run.stats.rowsInSheet.toLocaleString(),
      sub: "as exported by the registry",
      color: "var(--txt)",
    },
    {
      label: "Accepted",
      value: run.stats.accepted.toLocaleString(),
      sub: "validated · on the roll now",
      color: "var(--accent)",
    },
    {
      label: "Rejected",
      value: run.stats.rejected.toLocaleString(),
      sub: "named below · nothing lost",
      color: "var(--warn)",
    },
    {
      label: "Rows updated",
      value: run.stats.rowsUpdated.toLocaleString(),
      sub: "already on the roll · refreshed, never duplicated",
      color: "var(--txt)",
    },
  ]
}

/** REGISTRY is the school's move, QHUB is ours (MI:2500). */
export function ownerTone(owner: string): {
  color: string
  background: string
} {
  return owner === "QHUB"
    ? { color: "var(--accent)", background: "var(--accent-soft)" }
    : { color: "var(--warn)", background: "var(--warn-bg)" }
}

/**
 * When the run finished, and which run it was (MI:6826).
 *
 * The canvas reads "Run finished just now"; a card that is still on screen
 * tomorrow morning would be lying, so the moment is the Lagos day and time
 * every other date in the console is written in. A run with no finish time
 * carries its reference alone rather than a made-up moment.
 */
export function runFinished(run: RollRun): string {
  const at = run.finishedAt === null ? "" : dayTimeWat(run.finishedAt)

  return at === "" ? `REF ${run.ref}` : `Run finished ${at} · REF ${run.ref}`
}

/**
 * A sample cell: the value the sheet held, or "—" for a column it did not
 * have at all.
 */
export function sampleCell(
  row: (string | null)[],
  columns: string[],
  field: string
): string {
  const at = columns.indexOf(field)

  if (at === -1) return "—"

  const value = row[at]

  return value === null || value === undefined || value === "" ? "—" : value
}

/**
 * The rejected rows as a CSV to fix and re-upload.
 *
 * Built here rather than fetched: the rows are already in hand from the run,
 * and the console's read has no `.csv` of its own — the registry's endpoint
 * that does is on the tenant's own routes, which the console does not call.
 *
 * Every field is quoted and inner quotes doubled, like the console's other
 * import export: a reason such as `Level "Year 7" is not provisioned` carries
 * quotes and commas of its own.
 */
export function rejectedRowsCsv(rows: RejectedRow[]): string {
  const cells = (row: RejectedRow) => [row.row, row.reason, row.fix, row.owner]

  return [REJECTED_ROW_COLUMNS, ...rows.map(cells)]
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    )
    .join("\n")
}

/** Named after the run, so three afternoon imports leave three files. */
export function rejectedRowsFileName(ref: string): string {
  return `${ref}-rejected-rows.csv`
}

/*
 * The run reference, kept for as long as the tab is open.
 *
 * The INGESTING card promises that closing the page does not stop the import
 * and that the result waits here. The import keeps running either way — it is
 * a queued job inside the institution — but the console can only read a run
 * back BY REFERENCE, so an operator who closed the drawer would have come
 * back to a card that had forgotten which run to ask about. The reference
 * therefore outlives the drawer, in this tab, for this institution.
 *
 * sessionStorage and not localStorage: it is a working note about something
 * happening now, not a preference, and a machine shared between shifts should
 * not hand the next operator somebody else's run.
 */
const STORE = "qhub.console.roll-import"

function rememberedRef(tenantId: number): string | null {
  if (typeof window === "undefined") return null

  try {
    return window.sessionStorage.getItem(`${STORE}.${tenantId}`)
  } catch {
    // A browser with storage blocked keeps the card for this visit only.
    return null
  }
}

function rememberRef(tenantId: number, ref: string | null): void {
  if (typeof window === "undefined") return

  try {
    if (ref === null) window.sessionStorage.removeItem(`${STORE}.${tenantId}`)
    else window.sessionStorage.setItem(`${STORE}.${tenantId}`, ref)
  } catch {
    // Nothing to do: the card still works, it just forgets on a reload.
  }
}

/**
 * ROLL PENDING → PREVIEW → INGESTING → RESULT, over the Students tab.
 *
 * `rollPending` is the tab's own reading of an empty roll, unfiltered: the
 * card announces a school that has not sent its students yet, and a Suspended
 * segment that happens to match nobody is not that.
 *
 * Unreadable-file, preview-refused and run-failed states are next bundle
 * (README 1237-1238) and are deliberately not drawn here. A refusal for want
 * of the permission is not one of those three — it is the console's own
 * banner, which names the permission to ask for.
 *
 * All three endpoints, the READ included, are gated on `tenant_data.import`:
 * a rejection reason quotes a student's address back, so reading a run is as
 * privileged as starting one. The card is therefore drawn for everybody and
 * refuses on press, rather than hiding and leaving nothing to ask about — and
 * nothing is read until an operator has started a run, so an account without
 * the grant meets the refusal on its own click rather than on opening a tab.
 */
export function RollImportCards({
  tenantId,
  rollPending,
}: {
  tenantId: number
  rollPending: boolean
}) {
  const input = useRef<HTMLInputElement>(null)

  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<RollPreview | null>(null)
  const [ref, setRef] = useState<string | null>(() => rememberedRef(tenantId))
  const [parsing, setParsing] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)

  /*
   * That this tab has imported a roll already.
   *
   * `rollPending` is the directory's answer from before the import, and it
   * does not refresh itself — so without this, dismissing the result card
   * would put "No students yet" back over a roll that has just had eighteen
   * thousand students written to it. The table underneath is the stale one
   * until the operator turns a page or reopens the drawer; the card at least
   * does not contradict its own result.
   */
  const [imported, setImported] = useState(false)

  /*
   * The run the commit handed back, before the first poll has answered.
   *
   * The 202 carries the run itself, so the INGESTING card can take over from
   * the preview in the same breath rather than letting ROLL PENDING flash
   * back into the gap between committing and the first read.
   */
  const [opened, setOpened] = useState<RollRun | null>(null)

  const { data, isError, error } = useQuery({
    // Asking for nothing when there is no run to ask about: the query is
    // disabled, and the function is honest about it either way.
    queryKey: ["platform", "roll-import", tenantId, ref],
    queryFn: () => (ref === null ? null : showRun(tenantId, ref)),
    enabled: ref !== null,
    refetchInterval: (query) =>
      isOpenRun((query.state.data as RollRun | null) ?? null) ? 2000 : false,
  })

  /*
   * A reference this institution no longer knows is a reference to forget —
   * a run kept in a tab that has outlived the database it named. Only a 404:
   * a refusal or a dropped connection says nothing about the run.
   */
  if (ref !== null && isError && errorStatus(error) === 404) {
    rememberRef(tenantId, null)
  }

  const run =
    ref === null || (isError && errorStatus(error) === 404)
      ? null
      : ((data as RollRun | null) ??
        (opened !== null && opened.ref === ref ? opened : null))

  const refused = (thrown: unknown) => {
    const permission = missingPermission(thrown)

    // Everything else is a state the next bundle draws (README 1237-1238):
    // unreadable file, refused preview, failed run. Nothing is invented for
    // them here.
    if (permission !== null) setRefusal(permission)
  }

  const choose = () => {
    setRefusal(null)

    // Cleared before the picker opens, so choosing the SAME file again is a
    // change the input reports: the corrected sheet an operator re-uploads
    // usually has the name the rejected one had.
    if (input.current) input.current.value = ""

    input.current?.click()
  }

  const onChoose = async (chosen: File) => {
    setFile(chosen)
    setParsing(true)
    setRefusal(null)

    try {
      setPreview(await previewRoll(tenantId, chosen))
    } catch (thrown) {
      refused(thrown)
    } finally {
      setParsing(false)
    }
  }

  const cancel = () => {
    setFile(null)
    setPreview(null)
    if (input.current) input.current.value = ""
  }

  const write = async () => {
    if (file === null) return

    try {
      const started = await commitRoll(tenantId, file)

      setPreview(null)
      setDismissed(false)
      setOpened(started)
      setRef(started.ref)
      rememberRef(tenantId, started.ref)
    } catch (thrown) {
      refused(thrown)
    }
  }

  /** The result, put away — by fixing the rejected rows or by closing it. */
  const close = () => {
    setImported(true)
    setDismissed(true)
    setOpened(null)
    setRef(null)
    rememberRef(tenantId, null)
  }

  const reupload = () => {
    close()
    choose()
  }

  const dismiss = () => {
    close()
    cancel()
  }

  const download = () => {
    if (run === null || run.rejectedRows === null) return

    // The BOM is what the console's other exports write, and for the same
    // reason: without it Excel reads a UTF-8 CSV as Latin-1.
    const url = URL.createObjectURL(
      new Blob([`\uFEFF${rejectedRowsCsv(run.rejectedRows)}`], {
        type: "text/csv;charset=utf-8",
      })
    )
    const link = document.createElement("a")

    link.href = url
    link.download = rejectedRowsFileName(run.ref)
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const ingesting = isOpenRun(run)
  const result = run !== null && run.status === "COMPLETED" && !dismissed

  /*
   * A run that is neither open nor finished is a FAILED one, and the card for
   * that is next bundle (README 1237-1238). It is not drawn — and it does not
   * take the ROLL PENDING card down with it either, because an operator left
   * with nothing on the tab could not even try again.
   */
  const pending =
    rollPending && !imported && preview === null && !ingesting && !result

  return (
    <>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_FILES}
        aria-label="Choose the roll to import"
        style={{ display: "none" }}
        onChange={(e) => {
          const chosen = e.target.files?.[0]

          if (chosen) void onChoose(chosen)
        }}
      />

      {refusal !== null && (
        <div style={{ marginBottom: 16 }}>
          <MissingPermissionBanner
            permission={refusal}
            onDismiss={() => setRefusal(null)}
          />
        </div>
      )}

      {pending && (
        <RollPendingCard
          onUpload={choose}
          parsing={parsing}
          fileName={file?.name ?? null}
        />
      )}

      {preview !== null && (
        <PreviewCard
          preview={preview}
          size={file === null ? null : fileSize(file.size)}
          onCancel={cancel}
          onWrite={() => void write()}
        />
      )}

      {ingesting && run !== null && <IngestingCard run={run} />}

      {result && run !== null && (
        <ResultCard
          run={run}
          onDismiss={dismiss}
          onReupload={reupload}
          onDownload={download}
        />
      )}
    </>
  )
}

/** MI:2387-2414 — the amber card a roll-pending school's tab opens on. */
export function RollPendingCard({
  onUpload,
  parsing,
  fileName,
}: {
  onUpload: () => void
  parsing: boolean
  fileName: string | null
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
        marginBottom: 16,
        border: "1px solid var(--warn-brd, var(--line-strong))",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Pill tone="warn">ROLL PENDING</Pill>
        <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--txt)" }}>
          No students yet — the pipeline is armed, waiting on the registry
        </div>
      </div>

      <div
        style={{
          fontSize: 12.5,
          color: "var(--txt3)",
          marginTop: 6,
          lineHeight: 1.55,
        }}
      >
        {METHOD_LINE}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 10,
          marginTop: 14,
        }}
      >
        {STEPS.map((step, i) => (
          <div
            key={step.label}
            style={{
              border: `1px solid ${
                step.state === "now" ? "var(--accent)" : "var(--line)"
              }`,
              background:
                step.state === "now" ? "var(--accent-soft)" : "transparent",
              borderRadius: 12,
              padding: "12px 14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <div
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 999,
                  background:
                    step.state === "done"
                      ? "var(--good-bg)"
                      : step.state === "now"
                        ? "var(--accent)"
                        : "var(--panel)",
                  color:
                    step.state === "done"
                      ? "var(--accent)"
                      : step.state === "now"
                        ? "#fff"
                        : "var(--txt4)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10,
                  fontWeight: 600,
                }}
              >
                {i + 1}
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: step.state === "now" ? "var(--accent)" : "var(--txt)",
                }}
              >
                {step.label}
              </div>
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginTop: 6,
                lineHeight: 1.45,
              }}
            >
              {step.sub}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 14,
        }}
      >
        {/* "Switch method" and its chips are drawn beside this button and are
            NOT built: nothing writes `roll_method` after provisioning, so a
            chip would be a control the API has no verb for. */}
        <button
          type="button"
          onClick={onUpload}
          disabled={parsing}
          style={{
            background: "var(--accent)",
            color: "#fff",
            fontSize: 12.5,
            fontWeight: 500,
            padding: "9px 16px",
            borderRadius: 10,
            border: "none",
            cursor: parsing ? "default" : "pointer",
            fontFamily: "inherit",
          }}
        >
          Upload the sheet now
        </button>

        {parsing && (
          <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            Parsing {fileName ?? "the file"}…
          </div>
        )}

        <div
          style={{ marginLeft: "auto", fontSize: 11.5, color: "var(--txt4)" }}
        >
          Every row validates against this school&apos;s levels and programs ·
          partial success names the rows that failed
        </div>
      </div>
    </div>
  )
}

/** MI:2416-2456 — what the system believes it read, before a row lands. */
export function PreviewCard({
  preview,
  size,
  onCancel,
  onWrite,
}: {
  preview: RollPreview
  size: string | null
  onCancel: () => void
  onWrite: () => void
}) {
  const rows = preview.stats.rowsInSheet.toLocaleString()

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
        marginBottom: 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Pill tone="accent">PREVIEW</Pill>
        <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--txt)" }}>
          {preview.file.name} — {rows} rows read · nothing written yet
        </div>
        {size !== null && (
          <div
            className="qhub-mono"
            style={{ marginLeft: "auto", fontSize: 11, color: "var(--txt4)" }}
          >
            {size}
          </div>
        )}
      </div>

      <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 5 }}>
        What the system believes it read — confirm before a single row lands.
        Same shape as the billing commit: preview, then write.
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr auto 1fr 1.4fr",
          gap: "0 14px",
          marginTop: 12,
          alignItems: "center",
        }}
      >
        {preview.mapping.map((column) => (
          <MappingRow
            key={`${column.theirs}-${column.field ?? "none"}`}
            column={column}
          />
        ))}
      </div>

      <div
        style={{
          fontSize: 11,
          letterSpacing: ".08em",
          color: "var(--txt4)",
          margin: "14px 0 6px",
        }}
      >
        SAMPLE OF PARSED ROWS
      </div>

      <div style={{ overflowX: "auto" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: SAMPLE_GRID,
            gap: "0 14px",
            minWidth: 820,
            boxSizing: "border-box",
          }}
        >
          {preview.sample.map((row, i) => (
            <SampleRow
              // The sheet's own rows, in its order — nothing else identifies
              // one, and two students may share every sampled column.
              key={`sample-${i}`}
              row={row}
              columns={preview.sampleColumns}
            />
          ))}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 16,
        }}
      >
        <button
          type="button"
          onClick={onCancel}
          style={{
            fontSize: 12.5,
            color: "var(--txt2)",
            padding: "9px 8px",
            background: "transparent",
            border: "none",
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Cancel — nothing was written
        </button>
        <button
          type="button"
          onClick={onWrite}
          style={{
            marginLeft: "auto",
            background: "var(--accent)",
            color: "#fff",
            fontSize: 12.5,
            fontWeight: 500,
            padding: "10px 18px",
            borderRadius: 10,
            border: "none",
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Write {rows} rows to the roll
        </button>
      </div>

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 10 }}>
        Re-uploading this file will not duplicate students — rows are matched on
        matric number; an existing student is updated, never created twice.
      </div>
    </div>
  )
}

function MappingRow({ column }: { column: RollPreview["mapping"][number] }) {
  const cell = {
    padding: "9px 0",
    borderBottom: "1px solid var(--line)",
  } as const

  return (
    <>
      <div
        className="qhub-mono"
        style={{ ...cell, fontSize: 11.5, color: "var(--txt2)" }}
      >
        {column.theirs}
      </div>
      <div style={cell}>
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--txt4)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </div>
      <div
        style={{
          ...cell,
          fontSize: 12.5,
          fontWeight: 500,
          color: column.matched ? "var(--txt)" : "var(--txt4)",
        }}
      >
        {column.ours ?? "— not imported"}
      </div>
      <div style={{ ...cell, fontSize: 11.5, color: "var(--txt4)" }}>
        {column.note}
      </div>
    </>
  )
}

function SampleRow({
  row,
  columns,
}: {
  row: (string | null)[]
  columns: string[]
}) {
  return (
    <>
      {SAMPLE_COLUMNS.map((column) => (
        <div
          key={column.field}
          className={column.mono ? "qhub-mono" : undefined}
          style={{
            fontSize: column.mono ? 11.5 : 12.5,
            fontWeight: column.field === "name" ? 500 : 400,
            color: column.mono ? "var(--txt3)" : "var(--txt2)",
            padding: "8px 0",
            borderBottom: "1px solid var(--line2)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {sampleCell(row, columns, column.field)}
        </div>
      ))}
    </>
  )
}

/** MI:2458-2475 — a queued job, read back while it runs. */
export function IngestingCard({ run }: { run: RollRun }) {
  const { label, percent } = progressReading(run)

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
        marginBottom: 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Pill tone="accent">INGESTING</Pill>
        <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--txt)" }}>
          Importing the roll — {METHOD_LABEL}
        </div>
        <div
          className="qhub-mono"
          style={{ marginLeft: "auto", fontSize: 12, color: "var(--txt3)" }}
        >
          {label}
        </div>
      </div>

      <div
        style={{
          height: 7,
          borderRadius: 999,
          background: "var(--panel)",
          overflow: "hidden",
          marginTop: 12,
        }}
      >
        {/* Until the worker has read the sheet there is no length to measure
            against, so the bar sweeps rather than claiming a nought — the
            console's other import does the same. */}
        <div
          style={{
            height: "100%",
            width: percent === null ? "40%" : `${percent}%`,
            background: "linear-gradient(90deg, var(--accent), var(--series2))",
            transition: "width .2s linear",
            ...(percent === null
              ? { animation: "qhub-roll-sweep 1.1s ease-in-out infinite" }
              : {}),
          }}
        />
        <style>{`
          @keyframes qhub-roll-sweep {
            0%   { transform: translateX(-100%); }
            100% { transform: translateX(250%); }
          }
          @media (prefers-reduced-motion: reduce) {
            @keyframes qhub-roll-sweep {
              0%, 100% { transform: translateX(0); }
            }
          }
        `}</style>
      </div>

      <div
        style={{
          display: "flex",
          gap: 18,
          marginTop: 10,
          fontSize: 12,
          color: "var(--txt3)",
        }}
      >
        <div>
          {run.stats.accepted.toLocaleString()}{" "}
          <span style={{ color: "var(--txt4)" }}>accepted</span>
        </div>
        <div style={{ color: "var(--neg)" }}>
          {run.stats.rejected.toLocaleString()}{" "}
          <span style={{ color: "var(--txt4)" }}>
            rejected · named in the result
          </span>
        </div>
        <div style={{ marginLeft: "auto", color: "var(--txt4)" }}>
          Runs as a queued job — close this page and the import continues; the
          result waits here
        </div>
      </div>
    </div>
  )
}

/** MI:2477-2508 — the run, finished, with whose move each rejected row is. */
export function ResultCard({
  run,
  onDismiss,
  onReupload,
  onDownload,
}: {
  run: RollRun
  onDismiss: () => void
  onReupload: () => void
  onDownload: () => void
}) {
  const rejected = run.rejectedRows ?? []

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        overflow: "hidden",
        marginBottom: 16,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "18px 22px",
          borderBottom: "1px solid var(--line)",
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 999,
            background: "var(--good-bg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flex: "0 0 40px",
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 12.5l5 5L20 7" />
          </svg>
        </div>
        <div>
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--txt)" }}>
            Roll imported — {run.stats.accepted.toLocaleString()} students now
            live
          </div>
          {/* The canvas closes this line with "· the run is written to the
              school's audit log". It is not: an assisted run has no starter
              in the institution, and the tenant's own trail records nothing
              for it — only the platform trail does. The clause is withheld
              rather than reworded into a claim about a log the school cannot
              open. */}
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            Accepted rows are already live on the roll
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          style={{
            marginLeft: "auto",
            fontSize: 12,
            color: "var(--txt3)",
            cursor: "pointer",
            padding: "6px 10px",
            border: "1px solid var(--line-strong)",
            borderRadius: 9,
            background: "transparent",
            fontFamily: "inherit",
          }}
        >
          Dismiss
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)" }}>
        {resultStats(run).map((stat) => (
          <div
            key={stat.label}
            style={{
              padding: "16px 22px",
              borderRight: "1px solid var(--line)",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: "var(--txt3)",
                marginBottom: 6,
              }}
            >
              {stat.label}
            </div>
            <div
              style={{
                fontSize: 21,
                fontWeight: 600,
                letterSpacing: "-0.02em",
                color: stat.color,
              }}
            >
              {stat.value}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 3 }}>
              {stat.sub}
            </div>
          </div>
        ))}
      </div>

      <div style={{ padding: "6px 22px 18px" }}>
        {rejected.length > 0 && (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                margin: "10px 0 4px",
              }}
            >
              <span
                className="qhub-mono"
                style={{
                  fontSize: 10,
                  letterSpacing: ".08em",
                  padding: "3px 9px",
                  borderRadius: 999,
                  color: "var(--warn)",
                  background: "var(--warn-bg)",
                }}
              >
                {rejected.length} ROW{rejected.length === 1 ? "" : "S"} REJECTED
              </span>
              <div style={{ fontSize: 12, color: "var(--txt4)" }}>
                nothing partial about a row — each either landed or is named
                below
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "90px 1fr auto auto",
                gap: "0 16px",
                alignItems: "center",
              }}
            >
              {rejected.map((row) => (
                <RejectedRowCells key={row.rowNumber} row={row} />
              ))}
            </div>
          </>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 14,
          }}
        >
          {rejected.length > 0 && (
            <>
              <button
                type="button"
                onClick={onReupload}
                style={{
                  background: "var(--accent)",
                  color: "#fff",
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: "9px 16px",
                  borderRadius: 10,
                  border: "none",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Re-upload the {rejected.length} fixed row
                {rejected.length === 1 ? "" : "s"}
              </button>
              <button
                type="button"
                onClick={onDownload}
                style={{
                  fontSize: 12,
                  color: "var(--txt3)",
                  padding: "9px 6px",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Download rejected rows (.csv)
              </button>
            </>
          )}
          <div
            style={{ marginLeft: "auto", fontSize: 11.5, color: "var(--txt4)" }}
          >
            {runFinished(run)}
          </div>
        </div>
      </div>
    </div>
  )
}

function RejectedRowCells({ row }: { row: RejectedRow }) {
  const cell = {
    padding: "11px 0",
    borderBottom: "1px solid var(--line)",
  } as const

  return (
    <>
      <div
        className="qhub-mono"
        style={{ ...cell, fontSize: 12, color: "var(--neg)" }}
      >
        {row.row}
      </div>
      <div style={{ ...cell, fontSize: 12.5, color: "var(--txt2)" }}>
        {row.reason}
      </div>
      <div
        style={{
          ...cell,
          fontSize: 11.5,
          color: "var(--txt4)",
          textAlign: "right",
        }}
      >
        {row.fix}
      </div>
      <div style={cell}>
        <span
          className="qhub-mono"
          style={{
            fontSize: 9.5,
            letterSpacing: ".07em",
            padding: "3px 8px",
            borderRadius: 999,
            ...ownerTone(row.owner),
          }}
        >
          {row.owner}
        </span>
      </div>
    </>
  )
}

/** The cards' state badge — the console's mono pill. */
function Pill({
  tone,
  children,
}: {
  tone: "warn" | "accent"
  children: React.ReactNode
}) {
  return (
    <span
      className="qhub-mono"
      style={{
        fontSize: 10,
        letterSpacing: ".08em",
        padding: "4px 10px",
        borderRadius: 999,
        color: tone === "warn" ? "var(--warn)" : "var(--accent)",
        background: tone === "warn" ? "var(--warn-bg)" : "var(--accent-soft)",
      }}
    >
      {children}
    </span>
  )
}
