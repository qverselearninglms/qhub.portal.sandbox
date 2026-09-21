"use client"

import { useRef, useState } from "react"

import {
  useImportCourses,
  usePreviewCourseImport,
} from "@/modules/platform-operations/hooks/use-operations"
import type {
  CourseImportPreview,
  CourseImportResult,
  CourseImportRow,
} from "@/modules/platform-operations/types"

/**
 * What the server actually accepts.
 *
 * The canvas sub-line says "up to 50MB" (MI:3164), but
 * PlatformTenantDataController::validatedFile validates the upload with
 * `max:5120` — 5MB in kilobytes — so 50MB is a number this API refuses. The
 * drawn sentence carries the real ceiling instead of the drawn one.
 */
const UPLOAD_CEILING = "5MB"

/**
 * Columns of the errored-rows file.
 *
 * The template's columns (public/templates/courses.csv) plus the reason each
 * row was skipped, so a fixed file re-imports unchanged: the server maps
 * headers by their letters and digits alone, and ignores ones it does not
 * know — "row" and "reason" are carried for the operator and dropped by the
 * parser. `description` is one of them: validateCourseRow() returns it on
 * both the preview and the commit rows, and importCourses() writes it, so a
 * file that dropped it would blank the descriptions the operator uploaded.
 */
const ERRORED_ROW_COLUMNS = [
  "row",
  "code",
  "title",
  "credit_units",
  "course_type",
  "level",
  "department",
  "description",
  "reason",
]

/**
 * Bulk import into one institution, lifted from the draft.
 *
 * Parse, look, then commit. Nothing is written until the preview is
 * committed, because discovering you overwrote six hundred live courses is
 * not a thing an operator can undo.
 */
export function BulkImportTab({
  tenantId,
  institution,
}: {
  tenantId: number
  institution: string
}) {
  const input = useRef<HTMLInputElement>(null)

  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<CourseImportPreview | null>(null)
  const [result, setResult] = useState<CourseImportResult | null>(null)

  const parse = usePreviewCourseImport(tenantId)
  const commit = useImportCourses(tenantId)

  const reset = () => {
    setFile(null)
    setPreview(null)
    setResult(null)
    if (input.current) input.current.value = ""
  }

  const onChoose = async (chosen: File) => {
    setFile(chosen)
    setResult(null)

    const parsed = await parse.mutateAsync(chosen).catch(() => null)

    setPreview(parsed)
  }

  const creates =
    preview?.rows.filter((r) => r.valid && r.outcome === "create").length ?? 0
  const updates =
    preview?.rows.filter((r) => r.valid && r.outcome === "update").length ?? 0

  const errored = erroredRowsFrom(result, preview)

  /**
   * Hand the errored rows back as a file to fix and re-import.
   *
   * Built here rather than fetched: the rows are already in hand from the
   * commit, and the API has no endpoint that hands the same rows back — a
   * second upload to get them would re-parse the file the operator is trying
   * to correct.
   */
  const downloadErroredRows = () => {
    // The BOM is what the audit export writes, and for the same reason:
    // without it Excel reads a UTF-8 CSV as Latin-1.
    const url = URL.createObjectURL(
      new Blob([`\uFEFF${erroredRowsCsv(errored)}`], {
        type: "text/csv;charset=utf-8",
      })
    )
    const link = document.createElement("a")

    link.href = url
    link.download = erroredRowsFileName(file?.name ?? null)
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      {/* The draft's link treatment (MI:60-61), for the two links this tab
          draws. The errored-rows one is a button, because it builds its file
          on the spot rather than pointing at a URL — this makes it read as
          the link it is drawn as. */}
      <style>{`
        .qhub-import-link {
          color: var(--accent);
          text-decoration: none;
          background: none;
          border: none;
          padding: 0;
          font: inherit;
          cursor: pointer;
        }
        .qhub-import-link:hover {
          color: var(--accent-link-hover);
          text-decoration: underline;
        }
      `}</style>

      <div style={{ fontSize: 15, fontWeight: 600 }}>
        Bulk import — courses &amp; mappings
      </div>
      <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 3 }}>
        CSV or XLSX. Nothing is written until you commit the parsed preview.
      </div>

      <input
        ref={input}
        type="file"
        accept=".csv,.xlsx,.xls"
        aria-label="Choose a file to import"
        onChange={(e) => {
          const chosen = e.target.files?.[0]

          if (chosen) void onChoose(chosen)
        }}
        style={{ display: "none" }}
      />

      {preview === null && result === null && !parse.isPending && (
        /*
         * The drawn box is one click target with a link inside it
         * (MI:3162-3165). A link cannot live inside a button, so the box
         * carries the click and the button inside it keeps the keyboard route
         * to the picker — its click bubbles up to the same handler, so the
         * picker opens once either way, and the template link stops the event
         * so downloading the template does not also open it.
         */
        <div
          onClick={() => input.current?.click()}
          style={{
            border: "1.5px dashed var(--line-strong)",
            borderRadius: 14,
            padding: 34,
            textAlign: "center",
            marginTop: 16,
            cursor: "pointer",
            color: "var(--txt)",
          }}
        >
          <button
            type="button"
            style={{
              display: "block",
              width: "100%",
              border: "none",
              background: "transparent",
              padding: 0,
              color: "inherit",
              cursor: "pointer",
              fontFamily: "inherit",
              fontSize: 13.5,
              fontWeight: 500,
            }}
          >
            Drop a file here or click to browse
          </button>
          <div style={{ fontSize: 12, color: "var(--txt4)", marginTop: 5 }}>
            courses.csv · imported into {institution} only · up to{" "}
            {UPLOAD_CEILING} · a template with the required columns is{" "}
            <a
              className="qhub-import-link"
              href="/templates/courses.csv"
              download="courses.csv"
              onClick={(e) => e.stopPropagation()}
            >
              here
            </a>
          </div>
        </div>
      )}

      {parse.isPending && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 10,
              marginTop: 18,
            }}
          >
            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
              Parsing {file?.name ?? "the file"}…
            </div>
          </div>
          <Bar />
        </>
      )}

      {commit.isPending && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 10,
              marginTop: 18,
            }}
          >
            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
              Writing rows…
            </div>
          </div>
          <Bar />
        </>
      )}

      {preview !== null && result === null && !commit.isPending && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              marginTop: 16,
              fontSize: 12.5,
              flexWrap: "wrap",
            }}
          >
            <span className="qhub-mono" style={{ color: "var(--txt3)" }}>
              {file?.name ?? "file"} · {preview.rows.length} rows parsed
            </span>
            <span style={{ color: "var(--accent)", fontWeight: 600 }}>
              {creates} create
            </span>
            <span style={{ color: "var(--txt2)", fontWeight: 600 }}>
              {updates} update
            </span>
            <span style={{ color: "var(--neg)", fontWeight: 600 }}>
              {preview.invalid} errors
            </span>
          </div>

          <div
            style={{
              border: "1px solid var(--line2)",
              borderRadius: 12,
              overflow: "hidden",
              marginTop: 12,
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "110px minmax(0,1fr) 160px",
                columnGap: 14,
                padding: "10px 16px 8px",
                fontSize: 10,
                letterSpacing: ".09em",
                color: "var(--txt4)",
              }}
            >
              <div>ROW</div>
              <div>CONTENT</div>
              <div>ACTION</div>
            </div>

            {preview.rows.map((row) => (
              <div
                key={row.row}
                style={{
                  display: "grid",
                  gridTemplateColumns: "110px minmax(0,1fr) 160px",
                  columnGap: 14,
                  padding: "9px 16px",
                  fontSize: 12.5,
                  borderTop: "1px solid var(--line2)",
                }}
              >
                <div
                  className="qhub-mono"
                  style={{ fontSize: 11, color: "var(--txt4)" }}
                >
                  {row.row}
                </div>
                <div style={{ color: "var(--txt2)", minWidth: 0 }}>
                  {row.code} · {row.title}
                  {row.valid ? "" : ` — ${row.errors.join("; ")}`}
                </div>
                <div
                  style={{
                    fontWeight: 500,
                    color: row.valid
                      ? row.outcome === "create"
                        ? "var(--accent)"
                        : "var(--txt2)"
                      : "var(--neg)",
                  }}
                >
                  {row.valid ? row.outcome : "skip"}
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
            <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
              Errored rows are skipped and returned as a downloadable file — the
              import still commits.
            </div>

            <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
              <button
                type="button"
                onClick={reset}
                style={{
                  border: "1px solid var(--line-strong)",
                  color: "var(--txt2)",
                  background: "transparent",
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: "8px 14px",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Discard
              </button>

              <button
                type="button"
                disabled={preview.valid === 0 || file === null}
                onClick={() => {
                  if (file === null) return

                  commit.mutate(file, { onSuccess: setResult })
                }}
                style={{
                  background:
                    preview.valid === 0 ? "var(--panel)" : "var(--accent)",
                  color: preview.valid === 0 ? "var(--txt4)" : "#fff",
                  border: "none",
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: "8px 16px",
                  borderRadius: 10,
                  cursor: preview.valid === 0 ? "default" : "pointer",
                  fontFamily: "inherit",
                }}
              >
                Commit {preview.valid} row{preview.valid === 1 ? "" : "s"}
              </button>
            </div>
          </div>
        </>
      )}

      {result !== null && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginTop: 16,
            background: "var(--good-bg)",
            borderRadius: 12,
            padding: "14px 16px",
            fontSize: 13,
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
            style={{ flex: "0 0 18px" }}
          >
            <path d="M4 12l5 5L20 6" />
          </svg>

          <div>
            {result.skipped > 0 ? "Partial success: " : "Imported: "}
            <b>
              {result.created} created, {result.updated} updated,{" "}
              {result.skipped} skipped.
            </b>
            {errored.length > 0 && (
              <>
                {" "}
                <button
                  type="button"
                  className="qhub-import-link"
                  onClick={downloadErroredRows}
                >
                  Download the {errored.length} errored row
                  {errored.length === 1 ? "" : "s"}
                </button>{" "}
                to fix and re-import.
              </>
            )}
          </div>

          <button
            type="button"
            onClick={reset}
            style={{
              marginLeft: "auto",
              border: "1px solid var(--line-strong)",
              color: "var(--txt2)",
              background: "transparent",
              fontSize: 12,
              fontWeight: 500,
              padding: "6px 12px",
              borderRadius: 9,
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            New import
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * The rows that were skipped, from whichever record describes them.
 *
 * The committed result is preferred: it carries the rows the preview rejected
 * AND any row the database refused on write, which the preview could not have
 * known about. Before a commit — and if a result somehow carries no rows —
 * the preview is what there is.
 */
export function erroredRowsFrom(
  result: CourseImportResult | null,
  preview: CourseImportPreview | null
): CourseImportRow[] {
  const committed = (result?.rows ?? []).filter((row) => !row.valid)

  if (committed.length > 0) return committed

  return (preview?.rows ?? []).filter((row) => !row.valid)
}

/**
 * The errored rows as a CSV the operator can fix and re-import.
 *
 * Every field is quoted and inner quotes doubled — the same shape the audit
 * export writes — because a course title with a comma in it would otherwise
 * become two columns, and a reason like `No level named "Year 7"` carries
 * quotes of its own.
 */
export function erroredRowsCsv(rows: CourseImportRow[]): string {
  const cells = (row: CourseImportRow) => [
    row.row,
    row.code,
    row.title,
    row.creditUnits,
    row.courseType,
    row.level ?? "",
    row.department ?? "",
    row.description ?? "",
    row.errors.join("; "),
  ]

  return [ERRORED_ROW_COLUMNS, ...rows.map(cells)]
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    )
    .join("\n")
}

/**
 * Name the file after the one it came from.
 *
 * An operator re-importing a corrected file should be able to tell which
 * upload it came out of — three imports in an afternoon otherwise leave three
 * identically named files in Downloads.
 */
export function erroredRowsFileName(source: string | null): string {
  const stem = (source ?? "").replace(/\.[^.]+$/, "").trim()

  return stem === "" ? "errored-rows.csv" : `${stem}-errored-rows.csv`
}

/**
 * The draft's indeterminate progress bar.
 *
 * The API does not stream row-level progress, so this animates rather than
 * claiming a percentage it cannot know — a number that is made up is worse
 * than no number.
 */
function Bar() {
  return (
    <div
      style={{
        height: 8,
        borderRadius: 999,
        background: "var(--panel)",
        marginTop: 10,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          height: "100%",
          width: "40%",
          background: "linear-gradient(90deg, var(--accent), var(--series2))",
          borderRadius: 999,
          animation: "qhub-import-sweep 1.1s ease-in-out infinite",
        }}
      />
      <style>{`
        @keyframes qhub-import-sweep {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(250%); }
        }
        @media (prefers-reduced-motion: reduce) {
          @keyframes qhub-import-sweep {
            0%, 100% { transform: translateX(0); }
          }
        }
      `}</style>
    </div>
  )
}
