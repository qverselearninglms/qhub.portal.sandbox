"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"

import {
  GRANT_LABELS,
  grantRefusal,
} from "@/modules/platform-fee-collection/drawn"
import { missingPermission } from "@/modules/platform-shared/MissingPermissionBanner"
import { REFUSAL_FALLBACK } from "@/modules/registration-form/components/refusal-copy"
import {
  admissionListIsWritable,
  useRegistrationFormHost,
} from "@/modules/registration-form/host"
import {
  CANCEL_LABEL,
  CHECK_HEADING,
  CHECK_OFF_WARNING,
  CHOOSE_FILE,
  DOWNLOAD_TEMPLATE,
  HOW_TO_IMPORT,
  IMPORT_MODES,
  LIST_COLUMNS,
  LIST_FILTERS,
  MAX_UPLOAD_MB,
  NO_STUDENTS_MATCH,
  NO_UPLOADS_YET,
  SEARCH_PLACEHOLDER,
  UNREADABLE_FILE,
  UPLOAD_ACCEPT,
  UPLOAD_HEADING,
  UPLOAD_HISTORY_HEADING,
  UPLOAD_INTRO,
  type AdmissionCheck,
  checkCounts,
  checkFileLine,
  checkRowLines,
  columnsNote,
  consoleUploadNote,
  fileRefusalSaid,
  filterChipLabel,
  importButton,
  importedToast,
  listCapNote,
  modeNote,
  oversizeUpload,
  readableUpload,
  studentLine,
  templateCsv,
  templateFilename,
  uploadLine,
} from "@/modules/registration-form/components/admission-list"
import {
  useAdmissionList,
  useAdmissionUploads,
  useCheckAdmissionList,
  useImportAdmissionList,
} from "@/modules/registration-form/hooks/use-registration-form"
import type { RegistrationDraft } from "@/modules/registration-form/types"

/** `:312` — the left column's cards. */
const CARD = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "18px 20px",
} as const

const HEADING = { fontSize: 14, fontWeight: 600 } as const

/** `:319` — the small print under a card's controls. */
const NOTE = {
  fontSize: 11.5,
  color: "var(--txt4)",
  marginTop: 8,
  lineHeight: 1.5,
} as const

const MONO = { fontFamily: "var(--font-geist-mono), monospace" } as const

/** `:415` — the chip, as every chip on this canvas is toned. */
const CHIP = (on: boolean) =>
  ({
    fontSize: 12,
    fontWeight: on ? 600 : 500,
    color: on ? "var(--txt)" : "var(--txt2)",
    background: on ? "var(--accent-soft)" : "var(--panel)",
    border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
    padding: "6px 11px",
    borderRadius: 9,
    whiteSpace: "nowrap",
    cursor: "pointer",
    fontFamily: "inherit",
  }) as const

/** `:345` / `:347` — the heading row and every student row share one grid. */
const GRID = {
  display: "grid",
  gridTemplateColumns: "140px minmax(0,1.2fr) minmax(0,1.2fr) 150px",
  columnGap: 12,
} as const

const CLIPPED = {
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
} as const

/**
 * THE ADMISSION LIST TAB — S9A.8, canvas `:309-348`.
 *
 * THE CHECK IS A SEPARATE ROUND TRIP FROM THE IMPORT, and the file is sent
 * twice. The check writes nothing and keeps nothing, so there is no
 * server-side handle to import by — which is also why the chosen file is held
 * in state here until the registrar either imports it or cancels.
 *
 * THE MODE PICKER LIVES IN THE CHECK CARD, not the upload card: the canvas
 * draws "How to import" between the skipped rows and the Import button, so
 * the registrar chooses merge-or-replace having just read what the file
 * contains. Nothing is offered before there is something to import.
 *
 * WHAT IS STILL NOT DRAWN, and why, is in admission-list.ts: three of the
 * check card's overflow line is RULED BUT NOT WRITTEN HERE — there is no
 * constant for it, deliberately. B112 §1 words it, and its sentence ends
 * "Download the check to see them all"; that export is net-new, so the line
 * is written when the control is, rather than instructing a registrar to
 * click something that is not there. `overflowCount()` has computed the
 * number since S9A.8 part one and nothing draws it.
 */
export function AdmissionListTab({
  draft,
  mayWrite,
  schoolIsLive = false,
}: {
  draft: RegistrationDraft | undefined
  mayWrite: boolean
  /**
   * Whether this school has passed go-live — B139 §6e's window.
   *
   * DEFAULTS TO FALSE so a caller that has not loaded it yet gets the write
   * cards rather than silently losing them. Hiding the upload whenever the
   * drawer's read is in flight would be the reported bug in a new costume.
   */
  schoolIsLive?: boolean
}) {
  const [filter, setFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [mode, setMode] = useState<"MERGE" | "REPLACE">("MERGE")
  const [chosen, setChosen] = useState<File | null>(null)
  const [check, setCheck] = useState<AdmissionCheck | undefined>(undefined)
  const [refused, setRefused] = useState<string | null>(null)
  const picker = useRef<HTMLInputElement | null>(null)

  const host = useRegistrationFormHost()
  const list = useAdmissionList(filter, search)
  const uploads = useAdmissionUploads()
  const runCheck = useCheckAdmissionList()
  const runImport = useImportAdmissionList()

  /*
   * B143 §5 — THE REFUSAL, CHECKED BEFORE ANYTHING IS DERIVED FROM THE READ.
   *
   * The order matters the way `readState`'s does: a refusal for want of a
   * grant is a DIFFERENT answer from a read that failed, and every line below
   * this point reads `list.data` — which is `undefined` on a 403, so the cap
   * note, the column headings and the empty state would all compose from
   * nothing and the tab would draw as a school with no admitted students.
   */
  const refusedGrant = list.isError ? missingPermission(list.error) : null

  /*
   * THE GATE IS THE LABEL, not `grantRefusal()`'s sentence.
   *
   * This read `grantRefusal(refusedGrant)` and used only its null-ness, which
   * is the same behaviour — §6a's composer answers null for a grant with no
   * drawn label, and such a grant "falls through to the generic failure rather
   * than being given an invented label". But it COMPOSED §6a's sentence and
   * threw it away, next to a branch that renders §5's instead, and a careful
   * reader took the discarded one for the rendered one. Reading the table
   * directly says what it means and keeps one lookup.
   */
  const refusedLabel =
    refusedGrant === null ? undefined : GRANT_LABELS[refusedGrant]

  /*
   * B139 §6e — the console writes this list until the school goes live, and
   * not after. The three write cards are WITHHELD rather than disabled for a
   * live school, which is the same distinction as before: a disabled Choose
   * file is an affordance the server would refuse (it answers 409
   * `ADMISSION_LIST_READ_ONLY_AFTER_GO_LIVE`), where withholding says the
   * capability is not this host's for this school. See
   * `admissionListIsWritable`.
   */
  const writable = admissionListIsWritable(host, schoolIsLive)

  const columns = list.data?.fields ?? {}
  const rows = checkRowLines(check, {
    matricPattern: draft?.settings?.matricPattern ?? "",
    columns,
    short: draft?.short ?? "",
  })
  const counts = checkCounts(check)
  const button = importButton(check)
  const students = list.data?.students ?? []
  const cap = listCapNote(list.data?.matching ?? 0, students.length)
  const history = uploads.data ?? []

  const headings = Object.values(columns)

  /**
   * THE DRAWN SENTENCE ON THE CARD WHERE THERE IS ONE, and a one-line toast
   * where there is not. A whole-file refusal the canvas words is part of the
   * card (`:320`); one it does not word would otherwise be silent.
   *
   * B144 §A5(b) TOOK THE SECOND LINE AWAY. This used to show the server's own
   * sentence under the headline, which §A5 forbids reaching a registrar.
   *
   * THE HEADLINE IS STILL A PARAMETER, for one reason: §A5 rules on form-
   * builder WRITE failures, and only one of this tab's two uses is a write.
   * The import passes §A5's sentence; the dry-run check that reads a chosen
   * file changes nothing, so §A5(a)'s substitution does not reach it and it
   * keeps a line no bundle has yet worded.
   */
  const refusedBy = (said: string) => (error: unknown) => {
    setChosen(null)
    setCheck(undefined)

    const drawn = fileRefusalSaid(error)

    setRefused(drawn)

    if (drawn === null) {
      toast.error(said)
    }
  }

  const download = () => {
    /*
     * HEADINGS ALONE — B144 §C2(a). The `pinned()` helper that read the
     * form's faculty, level and programme-type options is gone with the
     * sample row it fed; see `templateCsv`'s own note for why an example
     * built from the school's real values was the dangerous version.
     */
    const body = templateCsv(headings)

    const url = URL.createObjectURL(new Blob([body], { type: "text/csv" }))
    const link = document.createElement("a")

    link.href = url
    link.download = templateFilename(draft?.slug ?? "admission-list")
    link.click()
    URL.revokeObjectURL(url)
  }

  /*
   * B143 §5's BODY — "the standard grant-refusal card", and nothing else on
   * the tab.
   *
   * THE WHOLE BODY AND NOT A BANNER OVER THE LIST. §5 opens "Neither an empty
   * list nor a zero", so the list, its filters, its search and its column
   * headings all go: each of them is a claim about a roll this operator was
   * not allowed to read. The TAB ITSELF stays in the bar — §5 is explicit, and
   * gives the reason: "Hiding it would make the tab count change by role."
   *
   * ONE SENTENCE AND NO BUTTON. `ADMISSION_REFUSAL_HAS_RETRY` is false; a
   * retry on a 403 cannot clear it.
   */
  if (refusedLabel !== undefined) {
    return (
      <div style={{ ...CARD, maxWidth: 560 }}>
        {/*
          NO HEADING AND NO BUTTON, which is what "the STANDARD grant-refusal
          card" is: the fee screen's pane renders `readState().text` and, only
          where `retry` is true, the Try again button beside it. §5 says there
          is no Try again here, so the card is one sentence.
        */}
        <div
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            lineHeight: 1.55,
          }}
        >
          {/*
            B144 §A2 — the SHARED composer, not this surface's own sentence.
            `refusedLabel` is still what gates the branch (an unlabelled grant
            falls through to the ordinary body, §6a's rule), but the words come
            from one place now.
          */}
          {grantRefusal(refusedGrant as string)}
        </div>
      </div>
    )
  }

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 16,
        alignItems: "flex-start",
      }}
    >
      {/*
        §7 — the console's three write cards are withheld, not disabled: it has
        no `check`, `import` or `uploads` route to satisfy them.
      */}
      {writable ? (
        <div
          style={{
            flex: "1 1 340px",
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div style={CARD}>
            <div style={HEADING}>{UPLOAD_HEADING}</div>
            <div
              style={{
                fontSize: 12,
                color: "var(--txt3)",
                marginTop: 3,
                lineHeight: 1.55,
              }}
            >
              {UPLOAD_INTRO}
            </div>

            <input
              ref={picker}
              type="file"
              accept={UPLOAD_ACCEPT}
              /* No aria-label: `display: none` takes this out of the
               accessibility tree, so the labelled control is the button. */
              style={{ display: "none" }}
              onChange={(event) => {
                const file = event.target.files?.[0]

                /* Cleared either way, so choosing the same file twice still
                 fires a change. */
                event.target.value = ""

                if (file === undefined) {
                  return
                }

                /*
                 * THE SIZE IS CHECKED FIRST, which is the ORDER and not just
                 * the rule. The canvas tests size before extension (`:564`) and
                 * so does the server — `tooLarge()` runs ahead of the `mimes`
                 * validation — so an oversize PDF has to earn the size sentence
                 * on all three. Checking the extension first said "that file
                 * couldn't be read" about a file whose only problem was its
                 * weight, and sent the registrar to convert it.
                 *
                 * IT IS ALSO THE CHEAPER REFUSAL: the server refuses an
                 * oversize file only after receiving all of it, which over a
                 * mobile connection is the whole upload before being told no.
                 */
                if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
                  setChosen(null)
                  setCheck(undefined)
                  setRefused(oversizeUpload(MAX_UPLOAD_MB))

                  return
                }

                /*
                 * THEN THE EXTENSION. `accept` only filters the dialog, and the
                 * server's refusal for a file that walks past it is Laravel's
                 * own untyped 422 — no code, so no drawn sentence. B113 §7
                 * words this case and the parser case with the same sentence.
                 */
                if (!readableUpload(file.name)) {
                  setChosen(null)
                  setCheck(undefined)
                  setRefused(UNREADABLE_FILE)

                  return
                }

                setChosen(file)
                setRefused(null)
                runCheck.mutate(
                  { file },
                  {
                    onSuccess: (answer) => setCheck(answer),
                    onError: refusedBy("That file was not read."),
                  }
                )
              }}
            />

            <div
              style={{
                display: "flex",
                gap: 8,
                marginTop: 12,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                disabled={!mayWrite || runCheck.isPending}
                onClick={() => picker.current?.click()}
                style={{
                  background: "var(--accent)",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 500,
                  padding: "10px 15px",
                  borderRadius: 10,
                  border: "none",
                  cursor: mayWrite ? "pointer" : "default",
                  fontFamily: "inherit",
                }}
              >
                {CHOOSE_FILE}
              </button>
              <button
                type="button"
                onClick={download}
                /*
                 * NOT OFFERED UNTIL THE SERVER'S HEADINGS ARE IN HAND. Without
                 * them there is no template certain to match what the importer
                 * accepts, and no drawn sentence says so — a disabled control is
                 * the honest state rather than an invented one.
                 */
                disabled={headings.length === 0}
                style={{
                  fontSize: 12.5,
                  color: "var(--txt2)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 10,
                  padding: "9px 13px",
                  whiteSpace: "nowrap",
                  background: "none",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {DOWNLOAD_TEMPLATE}
              </button>
            </div>

            {columnsNote(headings) === null ? null : (
              <div style={NOTE}>{columnsNote(headings)}</div>
            )}

            {refused === null ? null : (
              <div
                style={{
                  background: "var(--neg-bg)",
                  color: "var(--neg)",
                  borderRadius: 10,
                  padding: "9px 12px",
                  fontSize: 12.5,
                  marginTop: 12,
                  lineHeight: 1.5,
                }}
              >
                {refused}
              </div>
            )}
          </div>

          {check === undefined ? null : (
            <div style={CARD}>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <div style={HEADING}>{CHECK_HEADING}</div>
                <span style={{ ...MONO, fontSize: 11.5, color: "var(--txt3)" }}>
                  {checkFileLine(check)}
                </span>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: 8,
                  marginTop: 12,
                }}
              >
                {counts.map((count) => (
                  <div
                    key={count.label}
                    style={{
                      background: "var(--panel)",
                      borderRadius: 10,
                      padding: "10px 12px",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 600,
                        color: count.tone,
                      }}
                    >
                      {count.value}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--txt3)" }}>
                      {count.label}
                    </div>
                  </div>
                ))}
              </div>

              {rows.map((line) => (
                <div
                  key={`${line.row}-${line.matric}`}
                  style={{
                    display: "flex",
                    gap: 10,
                    padding: "7px 0",
                    borderBottom: "1px solid var(--line)",
                    fontSize: 12,
                    lineHeight: 1.5,
                  }}
                >
                  <span
                    style={{
                      ...MONO,
                      color: "var(--txt4)",
                      flex: "0 0 46px",
                    }}
                  >
                    row {line.row}
                  </span>
                  <span style={{ ...MONO, ...CLIPPED, flex: "0 0 130px" }}>
                    {line.matric}
                  </span>
                  <span
                    style={{
                      color: line.refusing ? "var(--neg)" : "var(--warn)",
                      minWidth: 0,
                    }}
                  >
                    {line.message}
                  </span>
                </div>
              ))}

              <div
                style={{
                  fontSize: 12,
                  color: "var(--txt3)",
                  margin: "14px 0 6px",
                }}
              >
                {HOW_TO_IMPORT}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {IMPORT_MODES.map((each) => (
                  <button
                    key={each.value}
                    type="button"
                    aria-pressed={mode === each.value}
                    disabled={!mayWrite}
                    onClick={() => setMode(each.value)}
                    style={CHIP(mode === each.value)}
                  >
                    {each.label}
                  </button>
                ))}
              </div>
              <div style={{ ...NOTE, marginTop: 6 }}>{modeNote(mode)}</div>

              <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                <button
                  type="button"
                  onClick={() => {
                    setCheck(undefined)
                    setChosen(null)
                  }}
                  style={{
                    fontSize: 13,
                    color: "var(--txt2)",
                    padding: "10px 6px",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {CANCEL_LABEL}
                </button>
                <button
                  type="button"
                  disabled={
                    !mayWrite ||
                    !button.enabled ||
                    chosen === null ||
                    runImport.isPending
                  }
                  onClick={() => {
                    if (chosen === null) {
                      return
                    }

                    runImport.mutate(
                      { file: chosen, mode },
                      {
                        onSuccess: (answer) => {
                          setCheck(undefined)
                          setChosen(null)
                          toast.success(importedToast(answer.upload.counts))
                        },
                        onError: refusedBy(REFUSAL_FALLBACK),
                      }
                    )
                  }}
                  style={{
                    marginLeft: "auto",
                    fontSize: 13,
                    fontWeight: 500,
                    padding: "10px 16px",
                    borderRadius: 10,
                    border: "none",
                    fontFamily: "inherit",
                    color: button.enabled ? "#fff" : "var(--txt4)",
                    background: button.enabled
                      ? "var(--accent)"
                      : "var(--panel)",
                    cursor: button.enabled && mayWrite ? "pointer" : "default",
                  }}
                >
                  {button.label}
                </button>
              </div>
            </div>
          )}

          <div style={CARD}>
            <div style={HEADING}>{UPLOAD_HISTORY_HEADING}</div>
            {history.length === 0 ? (
              <div
                style={{
                  fontSize: 12.5,
                  color: "var(--txt4)",
                  padding: "10px 0 2px",
                  lineHeight: 1.5,
                }}
              >
                {NO_UPLOADS_YET}
              </div>
            ) : null}

            {history.map((upload, at) => {
              const line = uploadLine(upload)

              return (
                <div
                  key={`${upload.file.name}-${upload.uploadedAt ?? at}`}
                  style={{
                    padding: "9px 0",
                    borderBottom: "1px solid var(--line)",
                    fontSize: 12.5,
                  }}
                >
                  <div>{line.line}</div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--txt4)",
                      marginTop: 2,
                    }}
                  >
                    {line.sub}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        /*
          B144 §E6's NOTE, which is the withheld column's replacement. §7
          withholds the console's three write cards rather than disabling
          them — it has no `check`, `import` or `uploads` route — and a
          column that is simply absent reads as a screen that forgot
          something. Drawn in the same note treatment the tab already uses
          for `CHECK_OFF_WARNING`.
        */
        /*
          COMPOSED HERE AND NOT ABOVE. A `writable ? null : …` beside the
          other derivations was a SECOND gate on the fact this branch already
          decides, and a redundant gate is one that drifts: a mutant that
          deleted it changed nothing, because the note still only renders in
          this arm.
        */
        consoleUploadNote(draft?.short ?? "") !== null && (
          <div
            style={{
              flex: "1 1 100%",
              minWidth: 0,
              fontSize: 12,
              color: "var(--txt2)",
              background: "var(--panel)",
              borderRadius: 10,
              padding: "10px 12px",
              lineHeight: 1.5,
            }}
          >
            {consoleUploadNote(draft?.short ?? "")}
          </div>
        )
      )}

      <div
        style={{
          /*
           * `2 1 520px` BESIDE THE WRITE CARDS, and the whole row without
           * them. The canvas draws a two-column tab; the console's is a
           * one-column one, and a 520px basis in a flex row with no sibling
           * leaves the list in a narrow strip with the page empty beside it.
           */
          flex: writable ? "2 1 520px" : "1 1 100%",
          minWidth: 0,
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "16px 18px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          {LIST_FILTERS.map((each) => (
            <button
              key={each.value}
              type="button"
              aria-pressed={filter === each.value}
              onClick={() => setFilter(each.value)}
              style={CHIP(filter === each.value)}
            >
              {filterChipLabel(
                each.label,
                each.value === "all"
                  ? (list.data?.total ?? 0)
                  : each.value === "registered"
                    ? (list.data?.registered ?? 0)
                    : (list.data?.total ?? 0) - (list.data?.registered ?? 0)
              )}
            </button>
          ))}
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={SEARCH_PLACEHOLDER}
            aria-label="Search the admission list"
            style={{
              marginLeft: "auto",
              width: 220,
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 11px",
              fontSize: 12.5,
              color: "var(--txt)",
              /* The canvas's `outline:none` (`:342`) is not lifted: the
                 product-wide focus-ring guard forbids it, and killing the
                 ring on a text input is an accessibility regression rather
                 than a visual decision. */
              fontFamily: "inherit",
            }}
          />
        </div>

        {(draft?.settings?.admissionCheck ?? true) ? null : (
          <div
            style={{
              background: "var(--warn-bg)",
              color: "var(--warn)",
              borderRadius: 10,
              padding: "9px 12px",
              fontSize: 12,
              marginTop: 12,
              lineHeight: 1.5,
            }}
          >
            {CHECK_OFF_WARNING}
          </div>
        )}

        <div
          style={{
            ...GRID,
            padding: "14px 4px 8px",
            borderBottom: "1px solid var(--line-strong)",
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
            fontWeight: 600,
          }}
        >
          <div>{LIST_COLUMNS[0]}</div>
          <div>{LIST_COLUMNS[1]}</div>
          <div>{LIST_COLUMNS[2]}</div>
          <div style={{ textAlign: "right" }}>{LIST_COLUMNS[3]}</div>
        </div>

        {students.length === 0 ? (
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt4)",
              padding: "18px 4px",
            }}
          >
            {NO_STUDENTS_MATCH}
          </div>
        ) : null}

        {students.map((student) => {
          const line = studentLine(student)

          return (
            <div
              key={line.matric}
              style={{
                ...GRID,
                alignItems: "center",
                padding: "9px 4px",
                borderBottom: "1px solid var(--line)",
                fontSize: 12.5,
              }}
            >
              <div style={{ ...MONO, fontSize: 11.5 }}>{line.matric}</div>
              <div style={CLIPPED}>{line.name}</div>
              <div style={{ ...CLIPPED, color: "var(--txt2)" }}>
                {line.programme}
              </div>
              <div style={{ textAlign: "right" }}>
                <span
                  style={{
                    ...MONO,
                    fontSize: 9.5,
                    letterSpacing: ".07em",
                    padding: "3px 9px",
                    borderRadius: 999,
                    color: line.tone,
                    background: line.background,
                    whiteSpace: "nowrap",
                  }}
                >
                  {line.status}
                </span>
              </div>
            </div>
          )
        })}

        {cap === null ? null : (
          <div style={{ fontSize: 11.5, color: "var(--txt4)", paddingTop: 8 }}>
            {cap}
          </div>
        )}
      </div>
    </div>
  )
}
