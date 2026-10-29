"use client"

import { useState } from "react"
import { toast } from "sonner"

import { envelopeMessage, errorCode, errorEnvelope } from "@/lib/api-error"
import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import {
  ADD_DEPARTMENT,
  ADD_FACULTY,
  DEPARTMENTS_NOTE,
  DEPARTMENTS_TITLE,
  DEPARTMENT_CODE_LABEL,
  DEPARTMENT_CODE_PLACEHOLDER,
  DEPARTMENT_COLUMNS,
  DEPARTMENT_FACULTY_REQUIRED,
  DEPARTMENT_PLACEHOLDER,
  FACULTIES_TITLE,
  FACULTY_CODE_LABEL,
  FACULTY_CODE_PLACEHOLDER,
  FACULTY_PLACEHOLDER,
  NO_DEPARTMENTS,
  NO_FACULTIES,
  REMOVE,
  departmentAdded,
  departmentMadeActive,
  departmentMadeInactive,
  departmentRefusal,
  departmentRows,
  departmentStatus,
  departmentStatusTone,
  facultiesNote,
  facultyAdded,
  facultyDisplayName,
  facultyOptions,
  facultyRefusal,
  facultyRemovable,
  facultyRemoved,
  facultySubLine,
  codeAlreadyUsed,
  codeHelper,
  codeToSend,
} from "@/modules/platform-structure/drawn"
import {
  useCreateDepartment,
  useCreateFaculty,
  useRemoveFaculty,
  useSetDepartmentActive,
} from "@/modules/platform-structure/hooks/use-structure-mutations"
import { useTenantStructure } from "@/modules/platform-structure/hooks/use-tenant-structure"
import { STRUCTURE_CODE_MAX } from "@/modules/platform-structure/schemas"
import type { StructureFaculty } from "@/modules/platform-structure/types"

/**
 * FACULTIES & DEPARTMENTS — B139 §6b, `Programmes.dc.html:37-58` (`tStruct`),
 * the second of the Programmes screen's three tabs.
 *
 * ===================================================================
 * WHY THIS SCREEN EXISTS AT ALL
 * ===================================================================
 * A school cannot be taken live without departments. Fee rules keyed on
 * faculty or level read them, the registration form reads them, and the
 * console's own programme-create dialog refuses to open at zero departments —
 * so this also unblocks the go-live clause `a_programme_is_open`, and the new
 * clause `has_academic_structure` in front of it. Until §6b the only way in
 * was `platform:set-structure` on a terminal, which is not a step the runbook's
 * readers can follow.
 *
 * ===================================================================
 * WHAT IS DRAWN HERE AND WHAT IS NOT
 * ===================================================================
 * Two cards, and §6b is explicit about the verbs: a faculty is ADDED by name
 * and REMOVED while it has no departments; a department is ADDED with a name
 * and a faculty and TOGGLED active or inactive. There is no rename, no
 * re-parenting, no dean and no HOD — the API host declines those for the same
 * reason, and they stay in the school's own portal where the people they name
 * exist.
 *
 * NO STATUS TREATMENT FOR A FACULTY. The read carries `isActive` for faculties
 * too, and the drawn card has no column, chip or toggle for it. A faculty gets
 * one verb here, which the server implements as a delete precisely so that the
 * drawn empty state can come back.
 *
 * ===================================================================
 * THE ONE CONTROL THE CANVAS DOES NOT DRAW
 * ===================================================================
 * Each add row carries a CODE input beside the name. `:44`/`:53` draw no such
 * box, and this is a deviation the user sanctioned explicitly: both create
 * requests require `code` (`max:10`, unique, NOT NULL), the school's own
 * equivalent dialogs collect the same value with the examples "Faculty of
 * Science (code: SCI)" and "Department of Computer Science (code: CSC)", and
 * the school's own screens display it. An earlier pass derived it from the
 * name out of sight; that derivation disagreed with the school's convention in
 * both of the only two examples that exist, and the value is permanent. So the
 * operator types it and this surface sends it unchanged — nothing here
 * uppercases, truncates or disambiguates it. `drawn.ts`'s authored section
 * holds its four strings and says what Design is owed.
 *
 * ===================================================================
 * WHERE EACH REFUSAL COMES FROM
 * ===================================================================
 * The five pre-flight refusals are §6b's own sentences, checked here before a
 * request is made (`drawn.ts` lists them and says why each one has no server
 * counterpart). The sixth — "A faculty with departments can't be removed." —
 * IS the server's, carried in a 409's envelope, and is rendered from there.
 * There is deliberately no copy of that sentence in this module.
 *
 * The add refusals go to the cards' own error slots (`:45`, `:54`), which is
 * where the canvas puts them. The two act refusals — a removal and a toggle —
 * have no drawn slot, and their outcomes are the canvas's toasts, so that is
 * the channel they use.
 *
 * AND NOTHING IS ADDED FOR THE CODE. A blank code and a taken code are both
 * the server's refusals, rendered in the server's words in the same slot. No
 * "Enter the faculty's code." is written here: §6b has no sentence for a field
 * it does not draw, and the drawn checks above still run first, so a blank
 * name or an unchosen faculty is still refused in Design's words before any
 * request leaves.
 */

/** `:38` — the row the two cards sit in. */
const ROW: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: 16,
  marginTop: 16,
  alignItems: "flex-start",
}

/** `:39` and `:46` — one face for both cards. */
const CARD: React.CSSProperties = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "18px 20px",
}

const CARD_TITLE: React.CSSProperties = { fontSize: 15, fontWeight: 600 }

const CARD_NOTE: React.CSSProperties = {
  fontSize: 12,
  color: "var(--txt3)",
  marginTop: 2,
}

/** `:42`/`:51` — the empty states' own face. */
const EMPTY: React.CSSProperties = { fontSize: 12.5, color: "var(--txt4)" }

/**
 * `:49` and `:52` — one template for the header and the rows, so the four
 * columns cannot drift apart.
 */
const GRID: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr) 90px 90px",
  columnGap: 10,
}

/** `:44`/`:53` — the add rows' fields. No inline outline: the ring is the sheet's. */
const FIELD: React.CSSProperties = {
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "8px 11px",
  fontSize: 13,
  color: "var(--txt)",
  /* The canvas's own `input, select { font-family: Geist }`, inherited here. */
  fontFamily: "inherit",
}

/** `:44`/`:53` — the two Add buttons, drawn as the accent. */
function addButtonStyle(pending: boolean): React.CSSProperties {
  return {
    background: "var(--accent)",
    color: "#fff",
    fontSize: 12.5,
    fontWeight: 500,
    padding: "8px 14px",
    borderRadius: 10,
    border: "none",
    fontFamily: "inherit",
    cursor: pending ? "default" : "pointer",
    whiteSpace: "nowrap",
  }
}

const ERROR_SLOT: React.CSSProperties = {
  fontSize: 12,
  color: "var(--neg)",
  marginTop: 6,
}

/**
 * The fallback for a failure that carried no words of its own.
 *
 * NOT A NEW SENTENCE — B142 §3 drew it, and B144 §B7's contraction rule does
 * not reach it (§3's wording is already "didn't").
 *
 * ITS SIBLING IS GONE. There used to be a second constant here, "That delete
 * did not run.", justified by being "already this screen's, shipped in
 * `ProgrammesTab` for exactly these moments". B144 §A1 deleted ProgrammesTab's
 * copy along with the console's other 85 per-verb strings, which left that
 * justification pointing at nothing — so the delete row takes §A1's sentence
 * through `writeFailure` instead.
 */
/*
 * B142 §3's last line — "Anything unmapped shows [this]. Never `message` from
 * the response."
 *
 * THIS REPLACED "That change did not save.", which was ours. §3 both widened
 * the sentence (it now says what to do if it keeps happening) and made the
 * rule explicit: no 422 on these rows may reach the operator in the server's
 * words. `addRowRefusal` below is what keeps that true.
 */
const DID_NOT_SAVE =
  "That didn't save. Try again, or raise a ticket if it keeps happening."

export function StructureTab({
  tenantId,
  shortName,
}: {
  tenantId?: number
  /** `:41` names the school. */
  shortName?: string
}) {
  const school = tenantId ?? null

  const structure = useTenantStructure(school)

  const addFaculty = useCreateFaculty()
  const addDepartment = useCreateDepartment()
  const removeFaculty = useRemoveFaculty()
  const setActive = useSetDepartmentActive()

  /* `:235`/`:237` — what is typed in each add row, and each row's error slot.
     The two code boxes are the sanctioned deviation; see the header. */
  const [facultyTyped, setFacultyTyped] = useState("")
  const [facultyCodeTyped, setFacultyCodeTyped] = useState("")
  const [facultyError, setFacultyError] = useState<string | null>(null)
  const [departmentTyped, setDepartmentTyped] = useState("")
  const [departmentCodeTyped, setDepartmentCodeTyped] = useState("")
  const [departmentFaculty, setDepartmentFaculty] = useState("")
  const [departmentError, setDepartmentError] = useState<string | null>(null)

  if (school === null) {
    /* The shape both sibling tabs use before a school is picked. */
    return (
      <div style={{ fontSize: 13, color: "var(--txt3)", padding: "28px 2px" }}>
        Choose an institution to see its faculties and departments.
      </div>
    )
  }

  /** `:27` — the canvas's own loading state, verbatim. */
  if (structure.isPending) {
    return (
      <div
        style={{
          padding: 60,
          textAlign: "center",
          fontSize: 13,
          color: "var(--txt3)",
        }}
      >
        Loading…
      </div>
    )
  }

  /*
   * A FAILED READ IS SAID, NOT DRAWN AS AN EMPTY SCHOOL. The two empty states
   * below are assertions — "no faculties yet", "no departments yet" — and
   * drawing either over a refusal would tell an operator to add what is
   * already there. The sentence is the server's wherever it gave one: the read
   * is behind `infrastructure.read`, which an operator may simply not hold.
   */
  if (structure.isError) {
    return (
      <div style={{ fontSize: 13, color: "var(--neg)", padding: "28px 2px" }}>
        {envelopeMessage(
          structure.error,
          "This institution's faculties and departments could not be read."
        )}
      </div>
    )
  }

  const faculties: StructureFaculty[] = structure.data ?? []
  const rows = departmentRows(faculties)
  const options = facultyOptions(faculties)

  const pending =
    addFaculty.isPending ||
    addDepartment.isPending ||
    removeFaculty.isPending ||
    setActive.isPending

  /*
   * B142 §3 — "Every 422 on these rows maps to a drawn sentence. Anything
   * unmapped shows [the catch-all]. Never `message` from the response."
   *
   * SO THIS IS NOT `envelopeMessage`, and that is the whole point. The two
   * add rows used to render `envelopeMessage(error, DID_NOT_SAVE)`, which
   * reads the server's `message` and shows it — and the server's message for
   * a taken code was Laravel's own "The code has already been taken.", which
   * is exactly what §3 was written to remove. The only mapped code is
   * CODE_ALREADY_USED; everything else, including a request that never
   * reached the server, gets the drawn catch-all.
   *
   * THE SHORT NAME FALLS BACK TO THE SCHOOL'S DISPLAY NAME. `{short}` is the
   * central `tenants.short_name` and it is nullable, so the fallback sentence
   * would otherwise read "Another faculty at  already uses SCI."
   */
  const addRowRefusal = (error: unknown): string => {
    if (errorCode(error) !== "CODE_ALREADY_USED") {
      return DID_NOT_SAVE
    }

    return (
      codeAlreadyUsed(
        errorEnvelope<{
          subject?: unknown
          value?: unknown
          holder?: unknown
          holderFaculty?: unknown
        }>(error) ?? {},
        shortName ?? null
      ) ?? DID_NOT_SAVE
    )
  }

  const submitFaculty = () => {
    const refusal = facultyRefusal(facultyTyped, faculties, facultyCodeTyped)

    if (refusal !== null) {
      setFacultyError(refusal)

      return
    }

    /*
     * NO STRIP — B142 §4. This used to be `typedFacultyName(facultyTyped)`,
     * which removed a leading "Faculty of " because the stored name was bare.
     * §4 stores the whole name, so what the operator typed is what goes up.
     */
    const name = facultyTyped.trim()

    /*
     * THE CODE GOES UP UPPERCASE — B144 §B3, which settled the contradiction
     * this comment used to record: B142 §6 said to keep the case as typed
     * while the school's own write path uppercased, so one code typed in two
     * places became two codes. §6 is withdrawn.
     *
     * UPPERCASED AGAIN HERE, not only in the box. The box is where an
     * operator sees it; this is the guarantee. A paste that bypassed the
     * change handler, or a future control that set the state directly, would
     * otherwise send mixed case to a column the uniqueness check assumes is
     * uppercase.
     *
     * ANY CHARACTERS UP TO 10, per §B3 — "CSC-BSC stays legal" — so there is
     * no charset filter here and never was. Blank and too-long are refused
     * above, in Design's words.
     */
    addFaculty.mutate(
      { tenantId: school, name, code: codeToSend(facultyCodeTyped) },
      {
        onSuccess: () => {
          setFacultyTyped("")
          setFacultyCodeTyped("")
          setFacultyError(null)
          toast.success(facultyAdded(name))
        },
        /* The add row's own slot, which is where the canvas puts a refusal. */
        onError: (error) => setFacultyError(addRowRefusal(error)),
      }
    )
  }

  const submitDepartment = () => {
    const facultyId =
      departmentFaculty === "" ? null : Number(departmentFaculty)
    const refusal = departmentRefusal(
      departmentTyped,
      facultyId,
      faculties,
      departmentCodeTyped
    )

    if (refusal !== null) {
      setDepartmentError(refusal)

      return
    }

    /*
     * UNREACHABLE AND KEPT ANYWAY. `departmentRefusal` answers "Choose the
     * faculty it belongs to." for exactly this state, so the branch above has
     * already returned — but the id has to be a number to be sent, and a cast
     * here would be the one place this surface asserted something about the
     * refusal order instead of reading it.
     */
    if (facultyId === null) {
      setDepartmentError(DEPARTMENT_FACULTY_REQUIRED)

      return
    }

    const name = departmentTyped.trim()
    const faculty = faculties.find((entry) => entry.id === facultyId)

    addDepartment.mutate(
      {
        tenantId: school,
        facultyId,
        name,
        /* §B3, as above. */
        code: codeToSend(departmentCodeTyped),
      },
      {
        onSuccess: () => {
          /* `:240` — the name clears and the faculty stays chosen, so a run
             of departments in one faculty is typed without re-picking it. The
             code clears with the name: it is per-department and unique, so a
             left-behind one is the next row's "already taken". */
          setDepartmentTyped("")
          setDepartmentCodeTyped("")
          setDepartmentError(null)
          toast.success(departmentAdded(name, faculty?.name ?? ""))
        },
        onError: (error) => setDepartmentError(addRowRefusal(error)),
      }
    )
  }

  return (
    <div style={ROW}>
      {/* `:39` — the Faculties card. */}
      <div
        style={{
          ...CARD,
          flex: "1 1 300px",
          minWidth: 260,
          maxWidth: 400,
        }}
      >
        <div style={CARD_TITLE}>{FACULTIES_TITLE}</div>
        <div style={CARD_NOTE}>{facultiesNote(shortName ?? "")}</div>

        {faculties.length === 0 ? (
          <div style={{ ...EMPTY, padding: "12px 0 2px" }}>{NO_FACULTIES}</div>
        ) : null}

        {faculties.map((faculty) => (
          <div
            key={faculty.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 0",
              borderBottom: "1px solid var(--line)",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>
                {facultyDisplayName(faculty.name)}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                {facultySubLine(faculty.departments.length)}
              </div>
            </div>

            {/*
              `:43` — Remove is WITHHELD, not disabled, while the faculty has
              departments. The sub-line beside it already says how many.
            */}
            {facultyRemovable(faculty) ? (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  removeFaculty.mutate(
                    { tenantId: school, facultyId: faculty.id },
                    {
                      onSuccess: () =>
                        toast.success(facultyRemoved(faculty.name)),
                      /*
                       * THE SERVER'S WORDS. A 409 carries §6b's own sentence
                       * — "A faculty with departments can't be removed." —
                       * and this module keeps no copy of it: the count this
                       * card drew is stale the moment somebody else adds a
                       * department, and the refusal is the authority.
                       *
                       * `writeFailure` ASKS FOR THEM FIRST, so that holds;
                       * what changed under B144 §A1 is the sentence a refusal
                       * with no words of its own earns, and that it now names
                       * the grant where one was missing.
                       */
                      onError: (error) => toast.error(writeFailure(error)),
                    }
                  )
                }
                style={{
                  fontSize: 12,
                  color: "var(--neg)",
                  background: "none",
                  border: "none",
                  padding: 0,
                  fontFamily: "inherit",
                  cursor: pending ? "default" : "pointer",
                }}
              >
                {REMOVE}
              </button>
            ) : null}
          </div>
        ))}

        {/* `:44` — the add row. */}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <input
            value={facultyTyped}
            onChange={(event) => {
              setFacultyTyped(event.target.value)
              setFacultyError(null)
            }}
            placeholder={FACULTY_PLACEHOLDER}
            aria-label={ADD_FACULTY}
            style={{ ...FIELD, flex: 1, minWidth: 0 }}
          />

          {/*
            THE SANCTIONED DEVIATION — the header says why it is here. The
            same `FIELD` object as the name box beside it, narrower by its
            flex basis alone and by nothing else.
          */}
          {/*
            UPPERCASED AS YOU TYPE — B144 §B3, in as many words: "Codes are
            uppercased on the way in, on both hosts, as the six server call
            sites already do. The console box uppercases as you type."

            This settles the contradiction this file recorded: §6 said to keep
            the case as typed while the school's own write path uppercased, so
            the same code typed in two places became two codes. Uppercasing in
            the BOX and not only on the way out is what makes the duplicate
            check legible — an operator typing "csc" sees the value that will
            be compared.
          */}
          <input
            value={facultyCodeTyped}
            onChange={(event) => {
              setFacultyCodeTyped(event.target.value.toUpperCase())
              setFacultyError(null)
            }}
            maxLength={STRUCTURE_CODE_MAX}
            placeholder={FACULTY_CODE_PLACEHOLDER}
            aria-label={FACULTY_CODE_LABEL}
            style={{ ...FIELD, flex: "0 1 92px", minWidth: 0 }}
          />

          <button
            type="button"
            disabled={pending}
            onClick={submitFaculty}
            style={addButtonStyle(pending)}
          >
            {ADD_FACULTY}
          </button>
        </div>

        {/* B142 §2's helper line, under the boxes it describes. */}
        <div style={CARD_NOTE}>{codeHelper(shortName ?? null)}</div>

        {/* `:45` — the card's one error slot. */}
        {facultyError !== null ? (
          <div style={ERROR_SLOT}>{facultyError}</div>
        ) : null}
      </div>

      {/* `:46` — the Departments card. */}
      <div style={{ ...CARD, flex: "999 1 420px", minWidth: 0 }}>
        <div style={CARD_TITLE}>{DEPARTMENTS_TITLE}</div>
        <div style={CARD_NOTE}>{DEPARTMENTS_NOTE}</div>

        {/* `:49` — the four column heads. */}
        <div
          style={{
            ...GRID,
            padding: "12px 0 7px",
            borderBottom: "1px solid var(--line-strong)",
            fontSize: 10,
            letterSpacing: ".09em",
            color: "var(--txt4)",
            fontWeight: 600,
          }}
        >
          {DEPARTMENT_COLUMNS.map((column, index) => (
            <div
              key={column}
              style={index < 2 ? undefined : { textAlign: "right" }}
            >
              {column}
            </div>
          ))}
        </div>

        {rows.length === 0 ? (
          <div style={{ ...EMPTY, padding: "12px 0" }}>{NO_DEPARTMENTS}</div>
        ) : null}

        {rows.map((row) => (
          <div
            key={row.id}
            style={{
              ...GRID,
              alignItems: "center",
              padding: "9px 0",
              borderBottom: "1px solid var(--line)",
              fontSize: 12.5,
            }}
          >
            <div style={{ fontWeight: 500 }}>{row.name}</div>
            <div style={{ color: "var(--txt3)" }}>{row.facultyLabel}</div>
            <div
              style={{
                textAlign: "right",
                fontFamily: "var(--font-geist-mono), monospace",
              }}
            >
              {row.programmes}
            </div>

            {/*
              `:52` — the STATUS cell IS the toggle. A real button, because the
              canvas's clickable cell is a div and this repo holds that at
              zero.
            */}
            <button
              type="button"
              disabled={pending}
              aria-pressed={row.isActive}
              onClick={() =>
                setActive.mutate(
                  {
                    tenantId: school,
                    departmentId: row.id,
                    isActive: !row.isActive,
                  },
                  {
                    onSuccess: () =>
                      toast.success(
                        row.isActive
                          ? departmentMadeInactive(row.name)
                          : departmentMadeActive(row.name)
                      ),
                    /*
                     * B142 §3's DRAWN catch-all, passed to B144 §A1's
                     * composer rather than replaced by it: §A1's sentence is
                     * the default for a console write that had none drawn, and
                     * this screen has one. The arms ahead of the fallback — a
                     * dropped connection, a grant refusal — now apply here
                     * too.
                     */
                    onError: (error) =>
                      toast.error(writeFailure(error, DID_NOT_SAVE)),
                  }
                )
              }
              style={{
                textAlign: "right",
                color: departmentStatusTone(row.isActive),
                background: "none",
                border: "none",
                padding: 0,
                fontFamily: "inherit",
                fontSize: 12.5,
                cursor: pending ? "default" : "pointer",
              }}
            >
              {departmentStatus(row.isActive)}
            </button>
          </div>
        ))}

        {/* `:53` — the add row: a name, a faculty, and the button. */}
        <div
          style={{
            display: "flex",
            gap: 8,
            marginTop: 12,
            flexWrap: "wrap",
          }}
        >
          <input
            value={departmentTyped}
            onChange={(event) => {
              setDepartmentTyped(event.target.value)
              setDepartmentError(null)
            }}
            placeholder={DEPARTMENT_PLACEHOLDER}
            aria-label={ADD_DEPARTMENT}
            style={{ ...FIELD, flex: "1 1 200px", minWidth: 0 }}
          />

          {/* The same deviation, in the same shape, name first. */}
          {/* The same, per B144 §B3. */}
          <input
            value={departmentCodeTyped}
            onChange={(event) => {
              setDepartmentCodeTyped(event.target.value.toUpperCase())
              setDepartmentError(null)
            }}
            maxLength={STRUCTURE_CODE_MAX}
            placeholder={DEPARTMENT_CODE_PLACEHOLDER}
            aria-label={DEPARTMENT_CODE_LABEL}
            style={{ ...FIELD, flex: "0 1 92px", minWidth: 0 }}
          />

          <select
            value={departmentFaculty}
            onChange={(event) => {
              setDepartmentFaculty(event.target.value)
              setDepartmentError(null)
            }}
            aria-label={FACULTIES_TITLE}
            style={{ ...FIELD, padding: "8px 10px" }}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={pending}
            onClick={submitDepartment}
            style={addButtonStyle(pending)}
          >
            {ADD_DEPARTMENT}
          </button>
        </div>

        {/* B142 §2's helper line, under the boxes it describes. */}
        <div style={CARD_NOTE}>{codeHelper(shortName ?? null)}</div>

        {/* `:54` */}
        {departmentError !== null ? (
          <div style={ERROR_SLOT}>{departmentError}</div>
        ) : null}
      </div>
    </div>
  )
}
