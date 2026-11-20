"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import {
  LEVELS_NOTE,
  RESET_LEVELS_BODY,
  levelsRow,
  rollImportWarning,
  rungNameFromInput,
} from "@/modules/platform-programmes/components/programme-levels"
import { useState } from "react"
import { toast } from "sonner"

import { envelopeMessage, errorCode, errorEnvelope } from "@/lib/api-error"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import { useConfirm } from "@/modules/platform-shared/ConfirmProvider"
import { errorMessage } from "@/lib/api-error"
import { reportRefusal } from "@/modules/platform-shared/MissingPermissionBanner"
import {
  CHOOSE_DEPARTMENT,
  departmentBorderTone,
  departmentFacultyLine,
  departmentFacultyTone,
  departmentOptionLabel,
  noDepartmentsSentence,
  selectableDepartments,
} from "@/modules/platform-programmes/components/programme-department"
import {
  STRUCTURE_BY_LEVEL,
  STRUCTURE_COHORT,
  capacityRefusal,
  cohortSwitchRefusal,
  durationToast,
  shortenRefusal,
  structureToast,
  type OccupiedLevel,
} from "@/modules/platform-programmes/components/programme-duration"
import { NewProgrammeDialog } from "@/modules/platform-programmes/components/NewProgrammeDialog"
import {
  DELETE_DRAFT_BODY,
  canDeleteProgramme,
  coordinatorOptionLabel,
  programmeActions,
  programmeBlockToast,
  programmeIssueLines,
  programmeStatusNote,
} from "@/modules/platform-programmes/components/programme-detail"
import { programmeLogLines } from "@/modules/platform-programmes/components/programme-history"
import { useTenantDirectory } from "@/modules/platform-operations/hooks/use-operations"
import {
  COHORT_LIST_HEADING,
  COHORT_NOTE,
  LEVEL_SET_ON_THE_COURSE,
  OFF_LADDER_NOTE,
  SEMESTER_NOT_SET,
  assignableLecturers,
  courseAcceptsLecturers,
  courseLecturerLabel,
  courseSemesterLabel,
  courseSemesterTone,
  lecturerFacultyTail,
  nextSemester,
  offLadderCourseLine,
  offLadderHeading,
  programmeCourseSummary,
  COURSE_CODE_EXAMPLE,
  addCourseRefusal,
  normalisedCourseCode,
  programmeCoursesAt,
  programmeLevelName,
  shownLevelId,
  coursesEmptyLine,
  programmeLevelChips,
} from "@/modules/platform-programmes/components/programme-courses"
import {
  NO_PROGRAMMES_BY_STATUS,
  PROGRAMME_STATUS_TONE,
  type ProgrammeStatusFilter,
  filterProgrammes,
  programmeCategoryOptions,
  programmeStatusChips,
  programmeSubLine,
} from "@/modules/platform-programmes/components/programme-list"
import {
  useAssignLecturer,
  useDeleteProgramme,
  useMoveProgrammeStatus,
  usePlatformProgramme,
  usePlatformProgrammes,
  useProgrammeCourseLadder,
  useProgrammeHistory,
  useAddProgrammeCourse,
  useRemoveProgrammeCourse,
  useTenantDepartments,
  useUpdateProgrammeCourse,
  useUnassignLecturer,
  useNameProgrammeLevels,
  useResetProgrammeLevels,
  useUpdateProgramme,
} from "@/modules/platform-programmes/hooks/use-platform-programmes"
import type {
  Programme,
  ProgrammeStatus,
} from "@/modules/platform-programmes/types"

/**
 * A SCHOOL'S PROGRAMMES — the Programmes tab of `Programmes.dc.html`
 * (markup `:36-124`, view model `:160-224`).
 *
 * Mounted in two places: the console's own ACADEMICS view and the institution
 * drawer. Nothing here is drawer- or page-specific; the header, the breadcrumb
 * and the tab row belong to whichever mounts it.
 *
 * ===================================================================
 * WHAT IS DRAWN AND NOT LIFTED, AND WHY — read before "finishing" it
 * ===================================================================
 * The canvas's record card draws eight controls. Seven are here.
 *
 *   Department    B107 ruling 1 answered this: it is a SELECT over the
 *                 school's own departments writing `departmentId`, not the
 *                 free text the first canvas drew. `forUpdate` already
 *                 validated `departmentId` as an FK, so only the options were
 *                 ever missing — `GET /platform/tenants/{tenant}/departments`
 *                 answers them. One divergence from the canvas, accepted cut
 *                 2: the placeholder is DISABLED, so a department cannot be
 *                 cleared once set. See the option itself for why.
 *   Faculty       ruling Q4 keeps `facultyName` a read-only derived hop
 *                 through `department->faculty`. It IS drawn — a dashed box
 *                 beside the picker — but it is deliberately not a control,
 *                 and the drawn select is explicitly NOT lifted.
 *   Coordinator   a select over `GET .../directory?kind=lecturers`. The
 *                 endpoint existed all along; see the hook for how a grep
 *                 missed it.
 *
 * The one still held is `+ New programme` (`:45`) — ruling 2 answers it, but
 * it draws three fields the API requires and the ruling does not name
 * (`code`, `degreeType`, `minCreditUnits`), and its "Type" is
 * `programCategory`, a different column from `degreeType`. It is not drawn as
 * a disabled button either; an improvised state is still improvised.
 *
 * SO WHAT THIS SURFACE IS: read, search and filter a school's programmes, edit
 * the record's own fields, run the full lifecycle, and read the trail. A
 * programme the institution's own wizard configured can be approved, opened,
 * closed, reopened and audited here today.
 */

/** `:38` — the rail. `:49` — the pane. The grow factors are not interchangeable. */
const RAIL = {
  flex: "1 1 260px",
  minWidth: 240,
  maxWidth: 340,
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: 14,
} as const

const PANE = {
  flex: "999 1 560px",
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  gap: 14,
} as const

const CARD = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "18px 20px",
} as const

/**
 * EVERY CONTROL CARRIES `fontFamily: "inherit"`.
 *
 * The canvas's own `<style>` block ends with
 * `input, select { font-family: Geist, sans-serif; }` (`:22`) — a per-page rule
 * with no equivalent in `platform-tokens.css`, which sets the family on
 * `.qhub-console` only. Form controls do NOT inherit font-family from an
 * ancestor, so without this every input and select on this surface renders in
 * the UA's control font.
 *
 * AND NONE CARRIES `outline: "none"`, though all nine canvas selects do.
 * `platform-tokens.css:199-202` rules that an inline `outline: none` beats the
 * `:focus-visible` rule outright and that such values are deleted rather than
 * fought with specificity. Lifting them would silently remove the ruled 2px
 * accent focus ring from the whole screen.
 */
const FIELD = {
  width: "100%",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 9,
  padding: "8px 9px",
  fontSize: 13,
  fontFamily: "inherit",
  color: "var(--txt)",
} as const

const LABEL = { fontSize: 12, color: "var(--txt3)", marginBottom: 5 } as const

/**
 * `:77` and `:81` — ONE TEMPLATE FOR THE HEADER AND THE ROWS, which is what
 * keeps them aligned. The sixth column is the 26px gutter the remove ✕ sits
 * in; it is kept empty rather than dropped so the columns match the drawn
 * header and so the write half is a pure addition.
 */
const COURSE_GRID = {
  display: "grid",
  gridTemplateColumns: "90px minmax(0,1.3fr) 54px 54px minmax(0,1.6fr) 26px",
  columnGap: 10,
} as const

const COURSE_HEAD = {
  padding: "12px 2px 7px",
  borderBottom: "1px solid var(--line-strong)",
  fontSize: 10,
  letterSpacing: ".09em",
  color: "var(--txt4)",
  fontWeight: 600,
} as const

const MONO = { fontFamily: "var(--font-geist-mono), monospace" } as const

/**
 * The canvas draws the code, title and units as borderless transparent inputs
 * (`:82-84`), which read as text until focused. Read-only here, so they ARE
 * text — at the same size and padding, so the row is the drawn row minus the
 * caret.
 */
const CELL = {
  minWidth: 0,
  padding: "4px 5px",
  color: "var(--txt)",
  overflow: "hidden",
  textOverflow: "ellipsis",
} as const

/** `:53` — the detail's status pill. `:42` — the rail row's, two sizes smaller. */
function StatusPill({
  status,
  small,
}: {
  status: ProgrammeStatus
  small?: boolean
}) {
  const tone = PROGRAMME_STATUS_TONE[status]

  return (
    <span
      style={{
        fontFamily: "var(--font-geist-mono), monospace",
        fontSize: small ? 9 : 9.5,
        letterSpacing: small ? "0.06em" : "0.07em",
        padding: small ? "2px 7px" : "4px 10px",
        borderRadius: 999,
        color: tone.color,
        background: tone.background,
        whiteSpace: "nowrap",
      }}
    >
      {status}
    </span>
  )
}

/**
 * TAKES ONLY THE SCHOOL'S ID. The drawn header — the breadcrumb, the title and
 * the `headLine` that interpolates the school's SHORT name and three counts —
 * belongs to whatever mounts this, because the console view and the drawer tab
 * draw different chrome around the same body.
 */
export function ProgrammesTab({
  tenantId,
  shortName,
}: {
  tenantId?: number
  /**
   * The school's short name, for ruling 1's empty-state sentence. It is the
   * ONLY reason this component knows the school by anything but its id — the
   * sentence names the institution, and `PickableSchool.shortName` is never
   * null, so the page already holds it.
   */
  shortName?: string
}) {
  const { can } = usePlatformPermissions()
  const confirm = useConfirm()
  const nameLevels = useNameProgrammeLevels()
  const resetLevels = useResetProgrammeLevels()

  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<ProgrammeStatusFilter>("ALL")
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [levelId, setLevelId] = useState<number | null>(null)
  const [draft, setDraft] = useState<{ id: number; name: string } | null>(null)
  /** B108 ruling 1 — whether the "+ New programme" dialog is open. */
  const [creating, setCreating] = useState(false)

  const school = tenantId ?? null
  const listing = usePlatformProgrammes(school)
  const rows = listing.data?.programmes ?? []

  /**
   * `const sel = st.progs.find(p => p.id === S.sel) || st.progs[0]` (`:184`).
   *
   * TWO THINGS HERE ARE THE CANVAS AND NOT AN ACCIDENT.
   *
   * It FALLS BACK TO THE FIRST ROW, so the pane is populated on arrival with
   * no click — initial `sel` is null (`:154`) and the first render already
   * shows `progs[0]`. Gating the pane on "nothing selected yet" would render
   * a blank right-hand column, which is the opposite of what is drawn.
   *
   * And it reads the UNFILTERED list while the rail renders the filtered one,
   * so a chip or a query that excludes the selected programme leaves the pane
   * showing a record with no row beside it. Deriving the selection from the
   * filtered list would "fix" a behaviour the canvas chose.
   */
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0]

  const detail = usePlatformProgramme(school, selected?.id ?? null)
  const history = useProgrammeHistory(school, selected?.id ?? null)
  const ladderRead = useProgrammeCourseLadder(school, selected?.id ?? null)

  /**
   * THE COORDINATOR SELECT'S OPTIONS — and this is a shipped endpoint I
   * recorded as missing.
   *
   * I grepped `routes/api/platform.php` for "lecturer", found nothing, and
   * filed the coordinator control as blocked on an endpoint nobody had built.
   * The endpoint is `GET /platform/tenants/{tenant}/directory?kind=lecturers`
   * — `lecturers` is a query parameter and the path segment is `directory`, so
   * the grep could not have found it. Read the route table, not a word you
   * expect to be in it.
   *
   * GATED ON `tenant_data.read`, which is NOT `programmes.read`: reaching
   * inside a school's records is deliberately a different grant from managing
   * the school. ONBOARDING and SUPPORT hold both; READ_ONLY holds only the
   * programme read. So a READ_ONLY account sees this card and gets no options
   * — and cannot write anyway, so it would never open the select. The gates
   * disagree without conflicting, and the select is disabled for them by
   * `mayWrite` regardless.
   */
  const lecturers = useTenantDirectory(school ?? 0, { kind: "lecturers" })

  /**
   * THE DEPARTMENT PICKER'S OPTIONS — B107 ruling 1.
   *
   * ON `programmes.read`, unlike the directory above: a department is
   * structure, not a person, so this read does not go quiet for a READ_ONLY
   * operator the way the coordinator options do.
   */
  const departments = useTenantDepartments(school)

  /**
   * The row first, the detail when it lands. The row carries everything the
   * card draws except the approval checklist, so the card paints immediately
   * and the issues panel appears a moment later rather than the whole pane
   * waiting on a second request.
   */
  const programme: Programme | undefined = detail.data ?? selected

  const courseEdit = useUpdateProgrammeCourse()
  const courseRemove = useRemoveProgrammeCourse()
  const courseAdd = useAddProgrammeCourse()

  /*
   * THE ADD ROW'S OWN DRAFT. The semester SURVIVES a successful add
   * (`nc: { code: "", title: "", units: "", sem: N.sem }`): an operator filing
   * a level's first-semester courses files several, and resetting the toggle
   * each time would make them set it again per course.
   */
  const [newCourse, setNewCourse] = useState({
    code: "",
    title: "",
    units: "",
    semester: 1,
  })
  const [newCourseError, setNewCourseError] = useState("")

  /*
   * B160 §6'S LEVELS ROW — the draft and the last refusal, both KEYED BY
   * PROGRAMME, which is the canvas's own shape (`rgDraft`/`rgErr`).
   *
   * Per programme and not a single value, because the record card is reached
   * from a list: an operator can open one programme, type into its chips,
   * open another, and come back. A single draft would carry the first
   * programme's names onto the second's card.
   */
  const [rungDraft, setRungDraft] = useState<Record<number, string[]>>({})
  const [rungError, setRungError] = useState<Record<number, string>>({})
  const assign = useAssignLecturer()
  const unassign = useUnassignLecturer()
  const update = useUpdateProgramme()
  const move = useMoveProgrammeStatus()
  const remove = useDeleteProgramme()

  const mayWrite = can("programmes.manage")
  const chips = programmeStatusChips(
    listing.data?.byStatus ?? NO_PROGRAMMES_BY_STATUS,
    listing.data?.total ?? 0,
    statusFilter
  )
  const visible = filterProgrammes(rows, query, statusFilter)
  const issues = programmeIssueLines(programme?.approval)

  /**
   * `edit()` (`:170`) writes on every keystroke, because the canvas writes to
   * localStorage. A PATCH per keystroke is not that, so the text fields hold
   * a draft and commit on blur; a select commits on change, since choosing an
   * option is already a discrete act. No control is added or removed by this —
   * it is the same five fields, saved at the moment a real API can be asked.
   */
  /**
   * B160 §6's Levels row — save, cancel and reset.
   *
   * THE SERVER'S SENTENCE IS WHAT THE ROW SHOWS. §2's three refusals live in
   * `ProgrammeLadderWriter` because the artisan command shares them, so the
   * failure path puts `error.message` into `rungError` and the derivation
   * reddens the chip it is about. Nothing is worded here.
   */
  const saveRungs = (programme: Programme, names: readonly string[]) => {
    if (school === null) {
      return
    }

    nameLevels.mutate(
      { tenantId: school, programmeId: programme.id, names },
      {
        onSuccess: () => {
          setRungDraft((drafts) => {
            const next = { ...drafts }
            delete next[programme.id]

            return next
          })
          setRungError((errors) => ({ ...errors, [programme.id]: "" }))
          toast.success(`${programme.name} levels saved.`)
        },
        onError: (error: unknown) => {
          reportRefusal(error)
          setRungError((errors) => ({
            ...errors,
            [programme.id]: errorMessage(error, writeFailure(error)),
          }))
        },
      }
    )
  }

  const cancelRungs = (programmeId: number) => {
    setRungDraft((drafts) => {
      const next = { ...drafts }
      delete next[programmeId]

      return next
    })
    setRungError((errors) => ({ ...errors, [programmeId]: "" }))
  }

  /**
   * RESET ASKS FIRST — B161 §2 draws the confirm, and it is the only one of
   * the three actions that discards work an operator cannot get back by
   * typing: the names go, and which rung each student stands on does not
   * follow them.
   *
   * ITS BODY SAYS WHAT IS *NOT* AFFECTED, which is the question the note above
   * the chips raises: if names apply to this programme only, does resetting
   * take them off the others? §2 answers it in the dialog rather than leaving
   * an operator to reason about the pivot.
   */
  const resetRungs = async (programme: Programme) => {
    if (school === null) {
      return
    }

    const ok = await confirm({
      title: `Reset ${programme.name}'s levels?`,
      body: RESET_LEVELS_BODY,
      label: "Reset levels",
      danger: true,
      focusCancel: true,
    })

    if (!ok) {
      return
    }

    resetLevels.mutate(
      { tenantId: school, programmeId: programme.id },
      {
        onSuccess: () => {
          cancelRungs(programme.id)
          toast.success(`${programme.name} is back on the school default.`)
        },
        onError: (error: unknown) => {
          reportRefusal(error)
          setRungError((errors) => ({
            ...errors,
            [programme.id]: errorMessage(error, writeFailure(error)),
          }))
        },
      }
    )
  }

  const save = (
    id: number,
    patch: Parameters<typeof update.mutate>[0]["payload"],
    said: string,
    /**
     * A refusal this particular field can word better than the server can.
     *
     * The server's own sentence is deliberately general — "Something is still
     * at a level this change would remove." — because it does not know which
     * control was used. B107 ruling 6 wants the figures and the remedy, and
     * the figures are in the envelope. Returning null falls back to the
     * server's words, which is what every other field does.
     */
    worded?: (error: unknown) => string | null
  ) => {
    if (school === null) {
      return
    }

    update.mutate(
      { tenantId: school, programmeId: id, payload: patch },
      {
        onSuccess: () => toast.success(said),
        onError: (error: unknown) => {
          reportRefusal(error)

          const better = worded?.(error) ?? null

          if (better !== null) {
            toast.error(better)

            return
          }

          toast.error(writeFailure(error))
        },
      }
    )
  }

  /**
   * Ruling 15's semester cycle — 1st → 2nd → 1st, never back to null.
   *
   * A BUTTON AND NOT A SELECT, because the ruling says "tapping it cycles":
   * two values do not need a menu, and the cell is 54px wide in the drawn
   * grid.
   */
  const cycleSemester = (courseId: number, from: number | null) => {
    if (school === null || selected === null) {
      return
    }

    const to = nextSemester(from)

    courseEdit.mutate(
      {
        tenantId: school,
        programmeId: selected.id,
        courseId,
        payload: { curriculumSemester: to },
      },
      {
        onSuccess: () =>
          toast.success(`Semester → ${to === 1 ? "1st" : "2nd"}.`),
        onError: (error: unknown) => {
          reportRefusal(error)
          toast.error(writeFailure(error))
        },
      }
    )
  }

  /**
   * Ruling 7 — the row's ✕ unassigns the COURSE from this programme.
   *
   * NO CONFIRM, which is the canvas's own choice (`:86`, a bare `rm`): the
   * pivot row is the only thing deleted, the course survives, and re-adding
   * it is one press. The word is "unassign" throughout for that reason.
   */
  const unassignCourse = (courseId: number, code: string) => {
    if (school === null || selected === null) {
      return
    }

    courseRemove.mutate(
      { tenantId: school, programmeId: selected.id, courseId },
      {
        onSuccess: () =>
          toast.success(`${code} unassigned from this programme.`),
        onError: (error: unknown) => {
          reportRefusal(error)
          toast.error(writeFailure(error))
        },
      }
    )
  }

  /**
   * S8.15 — put a course on this level.
   *
   * THE WRITE THAT MAKES A PROGRAMME OPENABLE. Approval wants a course on the
   * programme's first level and the only other way to file one was the bulk
   * course import, so a pilot school with a single programme could clear every
   * other go-live clause and never open it.
   *
   * REFUSED LOCALLY FIRST, in the canvas's own words and its own order, so the
   * common mistakes never cost a round trip — and the duplicate check needs
   * the level's courses, which only the client has in hand.
   */
  const addCourse = () => {
    const ladder = ladderRead.data

    /*
     * THE RUNG ON SCREEN, not the stored selection. The list falls back to the
     * first rung before any chip is touched, so adding must file onto that
     * same one — otherwise the operator adds a course to a level whose courses
     * they are not looking at.
     */
    const rung = shownLevelId(ladder, levelId)

    if (
      school === null ||
      selected === null ||
      ladder === undefined ||
      rung === null
    ) {
      return
    }

    const levelName = programmeLevelName(ladder, rung)

    const refusal = addCourseRefusal(
      newCourse,
      programmeCoursesAt(ladder, rung),
      levelName
    )

    if (refusal !== null) {
      setNewCourseError(refusal)

      return
    }

    const code = normalisedCourseCode(newCourse.code)

    courseAdd.mutate(
      {
        tenantId: school,
        programmeId: selected.id,
        levelId: rung,
        payload: {
          code,
          title: newCourse.title.trim(),
          creditUnits: Number(newCourse.units),
          curriculumSemester: newCourse.semester,
        },
      },
      {
        onSuccess: () => {
          toast.success(`${code} added to ${levelName}.`)
          // The semester is kept; see the draft's own note.
          setNewCourse({
            code: "",
            title: "",
            units: "",
            semester: newCourse.semester,
          })
          setNewCourseError("")
        },
        onError: (error: unknown) => {
          reportRefusal(error)
          toast.error(writeFailure(error))
        },
      }
    )
  }

  /**
   * Ruling 6, read off the guard's envelope.
   *
   * THE CODE IS CHECKED, not just the presence of `levels`: another refusal
   * carrying a field of that name would otherwise be reworded as a duration
   * refusal. `PROGRAMME_LEVELS_IN_USE` is `ProgrammeDurationGuard`'s own
   * constant value, read from the source rather than guessed from the class
   * name.
   */
  const levelsInUseRefusal = (error: unknown): string | null => {
    if (errorCode(error) !== "PROGRAMME_LEVELS_IN_USE") {
      return null
    }

    const envelope = errorEnvelope<{
      requestedDurationYears?: number
      levels?: OccupiedLevel[]
    }>(error)

    const requested = envelope?.requestedDurationYears
    const levels = envelope?.levels ?? []

    if (typeof requested !== "number" || levels.length === 0) {
      return null
    }

    return shortenRefusal(requested, levels)
  }

  /**
   * `acts` press (`:192-195`). A gated edge checks the checklist FIRST and
   * says "Fix: {first block}" rather than asking — which is the canvas's
   * choice and also saves a round trip the server would refuse anyway.
   *
   * `gated` IS READ OFF THE ACTION, never derived from its destination: two
   * drawn buttons move a programme to OPEN and only one of them is gated. The
   * server keys its own matrix by edge for exactly this reason.
   */
  const lifecycle = (
    id: number,
    to: ProgrammeStatus,
    gated: boolean,
    /**
     * What this button reports on success, when the generic
     * "{name} → {status}." will not do — B108 §3's archive and restore.
     *
     * Carried from the action for the reason `gated` is: ARCHIVED → CLOSED and
     * OPEN → CLOSED share a target, so the sentence cannot be derived from
     * `to`, and `programme.status` is live query data this very move
     * invalidates.
     */
    said?: string
  ) => {
    if (school === null) {
      return
    }

    if (gated) {
      const blocked = programmeBlockToast(programme?.approval)

      if (blocked !== null) {
        toast.error(blocked)
        return
      }
    }

    move.mutate(
      { tenantId: school, programmeId: id, status: to },
      {
        onSuccess: () => {
          const name = programme?.name ?? "Programme"

          toast.success(
            said === undefined
              ? `${name} → ${to.toLowerCase()}.`
              : `${name} ${said}.`
          )
        },
        onError: (error: unknown) => {
          reportRefusal(error)
          toast.error(writeFailure(error))
        },
      }
    )
  }

  /**
   * `addLec` (`:89`) and `l.rm` (`:87`) — S8.15 card 4.
   *
   * BOTH SAY THE SAME SENTENCE THE AUDIT TRAIL DOES: the canvas's own
   * "{lecturer} assigned to {code}" and "{lecturer} unassigned from {code}"
   * are the change log's wording for these two acts, so the toast and the
   * History row agree about what happened.
   */
  const lecturer = (
    offeringId: number,
    lecturerId: number,
    said: string,
    take: boolean
  ) => {
    if (school === null || programme === undefined) {
      return
    }

    const args = {
      tenantId: school,
      programmeId: programme.id,
      offeringId,
      lecturerId,
    }

    const settle = {
      onSuccess: () => toast.success(said),
      onError: (error: unknown) => {
        reportRefusal(error)
        toast.error(writeFailure(error))
      },
    }

    if (take) {
      unassign.mutate(args, settle)
    } else {
      assign.mutate(args, settle)
    }
  }

  /**
   * `del` (`:204`) sets `sel: null` — which, through the fallback above,
   * re-resolves to the NEW first programme rather than clearing the pane.
   * Setting it here means the same thing and must not be read as "show
   * nothing".
   *
   * Behind a confirm, which the canvas does not draw: the estate rules every
   * destructive act through one dialog so the wording cannot drift, and a
   * delete that cannot be undone is exactly what that is for.
   */
  const destroy = async (programmeToDelete: Programme) => {
    if (school === null) {
      return
    }

    const ok = await confirm({
      /*
       * B144 §G9 — "Delete {programme}?" / "It's a draft, so no student or
       * course uses it. This can't be undone." / Delete draft (danger) ·
       * Cancel, focus on Cancel.
       *
       * THREE CHANGES, AND THE TITLE CARRIES THE NAME NOW. The shipped title
       * was "Delete this draft?" — a fixed sentence naming no programme — and
       * the body opened with the name instead. An operator with two drafts
       * open reads the title first, and "this draft" names neither of them.
       *
       * THE BODY LOSES THE NAME AND THE HEDGE. "A draft nothing references
       * can be deleted" describes the RULE; §G9's "no student or course uses
       * it" states the fact about this one, which is what somebody deciding
       * needs.
       */
      title: `Delete ${programmeToDelete.name}?`,
      body: DELETE_DRAFT_BODY,
      label: "Delete draft",
      danger: true,
      /* §G9: focus on Cancel. See `focusCancel` for what Enter then means. */
      focusCancel: true,
    })

    if (!ok) {
      return
    }

    remove.mutate(
      { tenantId: school, programmeId: programmeToDelete.id },
      {
        onSuccess: () => {
          setSelectedId(null)
          toast.success(`${programmeToDelete.name} deleted.`)
        },
        onError: (error: unknown) => {
          reportRefusal(error)
          toast.error(writeFailure(error))
        },
      }
    )
  }

  if (school === null) {
    return (
      <div style={{ fontSize: 13, color: "var(--txt3)", padding: "28px 2px" }}>
        Choose an institution to see its programmes.
      </div>
    )
  }

  /** `:27` — the canvas's own loading state, verbatim. */
  if (listing.isPending) {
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

  if (listing.isError) {
    return (
      <div style={{ fontSize: 13, color: "var(--neg)", padding: "28px 2px" }}>
        {envelopeMessage(
          listing.error,
          "This institution's programmes could not be read."
        )}
      </div>
    )
  }

  return (
    /* `:37` — and the grow factors below are what make it 340 + the rest. */
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 16,
        marginTop: 16,
        alignItems: "flex-start",
      }}
    >
      <div style={RAIL}>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search programmes"
          aria-label="Search programmes"
          style={{ ...FIELD, padding: "8px 11px", fontSize: 12.5 }}
        />

        {/* `:40` — the chips. All five always, zeroes included. */}
        <div
          style={{
            display: "flex",
            gap: 5,
            flexWrap: "wrap",
            marginTop: 8,
          }}
        >
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setStatusFilter(chip.key)}
              aria-pressed={chip.active}
              style={{
                fontSize: 11.5,
                fontWeight: chip.active ? 600 : 500,
                fontFamily: "inherit",
                color: chip.active ? "var(--txt)" : "var(--txt2)",
                background: chip.active ? "var(--accent-soft)" : "var(--panel)",
                border: `1px solid ${chip.active ? "var(--accent-brd)" : "var(--line-strong)"}`,
                padding: "4px 9px",
                borderRadius: 8,
                cursor: "pointer",
              }}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            marginTop: 10,
          }}
        >
          {visible.map((row) => {
            const active = row.id === selected?.id

            return (
              <button
                key={row.id}
                type="button"
                onClick={() => setSelectedId(row.id)}
                aria-current={active}
                style={{
                  background: active ? "var(--accent-soft)" : "transparent",
                  border: `1px solid ${active ? "var(--accent-brd)" : "var(--line-strong)"}`,
                  borderRadius: 11,
                  padding: "9px 11px",
                  cursor: "pointer",
                  textAlign: "left",
                  fontFamily: "inherit",
                  color: "var(--txt)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: 13,
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {row.name}
                  </div>
                  <StatusPill status={row.status} small />
                </div>
                <div
                  style={{ fontSize: 11, color: "var(--txt4)", marginTop: 2 }}
                >
                  {programmeSubLine(row)}
                </div>
              </button>
            )
          })}

          {/* `:46` — the RAIL's filter-empty state, in the quietest token. */}
          {visible.length === 0 ? (
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt4)",
                padding: "10px 4px",
              }}
            >
              No programmes match.
            </div>
          ) : null}

          {/*
            `:45` — "+ New programme", at the FOOT of the rail and after the
            empty state, so it is reachable on a school with no programmes at
            all. A dashed accent border rather than a filled button: it adds a
            row to the list above it.

            B108 ruling 1 unblocks it. It was held because the drawn dialog
            left three of `forCreate`'s five required fields with no control,
            so everything the console created would have 422'd.
          */}
          {mayWrite ? (
            <button
              type="button"
              onClick={() => setCreating(true)}
              style={{
                marginTop: 10,
                width: "100%",
                fontSize: 12.5,
                fontWeight: 500,
                color: "var(--accent)",
                background: "none",
                border: "1px dashed var(--accent-brd)",
                borderRadius: 11,
                padding: 9,
                textAlign: "center",
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              + New programme
            </button>
          ) : null}
        </div>
      </div>

      {creating && school !== null ? (
        <NewProgrammeDialog
          tenantId={school}
          shortName={shortName ?? ""}
          departments={departments.data ?? []}
          existing={rows}
          onClose={() => setCreating(false)}
          onCreated={(programme) => {
            setCreating(false)
            /*
             * THE NEW DRAFT IS SELECTED, and the filter is cleared so it is
             * visible: the rail may be filtered to a status a DRAFT is not,
             * in which case the card would open on a programme absent from
             * the list beside it.
             */
            setSelectedId(programme.id)
            setStatusFilter("ALL")
            setQuery("")
            setLevelId(null)
          }}
        />
      ) : null}

      {programme === undefined ? null : (
        <div style={PANE}>
          <div style={CARD}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <input
                value={draft?.id === programme.id ? draft.name : programme.name}
                onChange={(event) =>
                  setDraft({ id: programme.id, name: event.target.value })
                }
                onBlur={() => {
                  const next = draft?.name.trim()

                  if (
                    draft?.id === programme.id &&
                    next &&
                    next !== programme.name
                  ) {
                    save(programme.id, { name: next }, "Name saved.")
                  }

                  setDraft(null)
                }}
                disabled={!mayWrite}
                aria-label="Programme name"
                style={{
                  flex: 1,
                  minWidth: 200,
                  fontSize: 19,
                  fontWeight: 600,
                  color: "var(--txt)",
                  background: "transparent",
                  border: "1px solid transparent",
                  borderRadius: 9,
                  padding: "4px 6px",
                  marginLeft: -7,
                  fontFamily: "inherit",
                }}
              />
              <StatusPill status={programme.status} />
            </div>

            {/* `:55` — auto-fit, so the two held controls simply leave four cells. */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                gap: 10,
                marginTop: 12,
              }}
            >
              <div>
                <div style={LABEL}>Type</div>
                <select
                  value={programme.programCategory}
                  onChange={(event) =>
                    save(
                      programme.id,
                      { programCategory: event.target.value },
                      "Type saved."
                    )
                  }
                  disabled={!mayWrite}
                  aria-label="Programme type"
                  style={FIELD}
                >
                  {programmeCategoryOptions().map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* `:57` — Department. The canvas puts it second in this grid,
                  between Type and Structure: a select over the school's own
                  departments, writing `departmentId`. */}
              <div>
                <div style={LABEL}>Department</div>

                {(departments.data ?? []).length === 0 ? (
                  /* `:57` — the warn box that replaces the select. 12px over
                     `--warn-bg`, no border, 1.45 line-height. */
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--warn)",
                      background: "var(--warn-bg)",
                      borderRadius: 9,
                      padding: "8px 10px",
                      lineHeight: 1.45,
                    }}
                  >
                    {noDepartmentsSentence(shortName ?? "")}
                  </div>
                ) : (
                  <select
                    value={
                      typeof programme.departmentId === "number"
                        ? String(programme.departmentId)
                        : ""
                    }
                    onChange={(event) =>
                      save(
                        programme.id,
                        { departmentId: Number(event.target.value) },
                        "Department saved."
                      )
                    }
                    disabled={!mayWrite}
                    aria-label="Department"
                    style={{
                      ...FIELD,
                      borderColor: departmentBorderTone(
                        programme.departmentId ?? null
                      ),
                    }}
                  >
                    {/*
                      THE PLACEHOLDER IS DISABLED, which is accepted cut 2: a
                      department cannot be cleared once set. The canvas
                      (`:223`) does clear it — `x.deptId = d ? d.id : ""` with
                      a "Department cleared" toast — but the write that would
                      carry that is deferred as backlog defect #3, so offering
                      it here would 422 on submit. The option stays drawn
                      because the select needs something to show for a
                      programme that has no department yet.
                    */}
                    <option value="" disabled>
                      {CHOOSE_DEPARTMENT}
                    </option>

                    {selectableDepartments(
                      departments.data ?? [],
                      programme.departmentId ?? null
                    ).map((department) => (
                      <option key={department.id} value={String(department.id)}>
                        {departmentOptionLabel(department)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* `:58` — Faculty, read-only and derived. A dashed box, never a
                  control: a programme's faculty IS its department's faculty,
                  so there is nothing here for an operator to set. */}
              <div>
                <div style={LABEL}>Faculty</div>
                <div
                  style={{
                    background: "transparent",
                    border: "1px dashed var(--line-strong)",
                    borderRadius: 9,
                    padding: "8px 9px",
                    fontSize: 13,
                    color: departmentFacultyTone(
                      departments.data ?? [],
                      programme.departmentId ?? null
                    ),
                  }}
                >
                  {departmentFacultyLine(
                    departments.data ?? [],
                    programme.departmentId ?? null
                  )}
                </div>
              </div>

              {/* `:59` — Structure. Ruling 4: by level, or one cohort with no
                  levels at all. */}
              <div>
                <div style={LABEL}>Structure</div>
                <select
                  value={programme.isCohortBased ? "cohort" : "levels"}
                  onChange={(event) => {
                    const toCohort = event.target.value === "cohort"

                    /*
                     * THE CLIENT HALF OF `ProgrammeCohortGuard`, which is the
                     * canvas's own behaviour (`:222` says the sentence and
                     * writes nothing). The server is still the gate; this
                     * saves a round trip that would answer the same words.
                     */
                    const refusal = toCohort
                      ? cohortSwitchRefusal(ladderRead.data)
                      : null

                    if (refusal !== null) {
                      toast.error(refusal)

                      return
                    }

                    save(
                      programme.id,
                      { isCohortBased: toCohort },
                      structureToast(toCohort)
                    )
                  }}
                  disabled={!mayWrite}
                  aria-label="Structure"
                  style={FIELD}
                >
                  <option value="levels">{STRUCTURE_BY_LEVEL}</option>
                  <option value="cohort">{STRUCTURE_COHORT}</option>
                </select>
              </div>

              <div>
                <div style={LABEL}>Duration</div>
                <select
                  value={String(programme.durationYears)}
                  onChange={(event) =>
                    save(
                      programme.id,
                      { durationYears: Number(event.target.value) },
                      /*
                       * Ruling 5 — the toast NAMES the rungs that went, and
                       * there is no confirm step because nothing was lost.
                       * The names come from the ladder because the update
                       * answers the programme, not a list of removals; the
                       * previous duration is `programme`'s, which still holds
                       * the old value while this handler runs.
                       */
                      durationToast(
                        Number(event.target.value),
                        ladderRead.data,
                        programme.durationYears
                      ),
                      levelsInUseRefusal
                    )
                  }
                  disabled={!mayWrite}
                  aria-label="Duration in years"
                  style={FIELD}
                >
                  {[1, 2, 3, 4, 5, 6].map((years) => (
                    <option key={years} value={years}>
                      {years} {years === 1 ? "year" : "years"}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div style={LABEL}>Mode</div>
                <select
                  value={programme.studyMode}
                  onChange={(event) =>
                    save(
                      programme.id,
                      { studyMode: event.target.value },
                      "Mode saved."
                    )
                  }
                  disabled={!mayWrite}
                  aria-label="Study mode"
                  style={FIELD}
                >
                  <option value="FULL_TIME">Full-time</option>
                  <option value="PART_TIME">Part-time</option>
                </select>
              </div>

              <div>
                <div style={LABEL}>Intake capacity</div>

                {/* `:61` — the figure and a "students" suffix share one
                    bordered row, so the suffix reads as part of the field and
                    not as a label beside it. */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    background: "var(--panel)",
                    border: `1px solid ${
                      capacityRefusal(
                        programme.intakeCapacity === null
                          ? ""
                          : String(programme.intakeCapacity)
                      ) === null
                        ? "var(--line-strong)"
                        : "var(--warn)"
                    }`,
                    borderRadius: 9,
                    padding: "0 9px",
                  }}
                >
                  <input
                    value={
                      programme.intakeCapacity === null
                        ? ""
                        : String(programme.intakeCapacity)
                    }
                    onChange={(event) => {
                      const digits = event.target.value.replace(/[^0-9]/g, "")

                      /*
                       * Ruling 9 — 0 and anything over 100,000 are refused
                       * HERE and never sent. The API takes either happily, so
                       * a server round trip would succeed and the operator
                       * would be told nothing; the refusal is the only thing
                       * standing between a mistyped 0 and a programme that
                       * reads as admitting nobody.
                       */
                      const refusal = capacityRefusal(digits)

                      if (refusal !== null) {
                        toast.error(refusal)

                        return
                      }

                      save(
                        programme.id,
                        {
                          /*
                           * EMPTY IS NULL AND NULL IS "NO CEILING"; 0 is
                           * "admitting nobody". Clearing the box must not be
                           * read as admitting nobody, and `:61` strips to
                           * digits exactly like this.
                           */
                          intakeCapacity: digits === "" ? null : Number(digits),
                        },
                        "Capacity saved."
                      )
                    }}
                    disabled={!mayWrite}
                    aria-label="Intake capacity"
                    /* Ruling 9 — blank is no limit, and the box says so. */
                    placeholder="No limit"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      background: "transparent",
                      border: "none",
                      /*
                       * NO `outline: none`, which the canvas's inputs all
                       * carry and this repo has never lifted — "gives every
                       * control an inherited font and no inline outline"
                       * fails on it. A borderless input inside a bordered row
                       * is exactly where the focus ring matters most, since
                       * the row's own border does not move when focus lands
                       * on the input.
                       */
                      padding: "8px 0",
                      fontSize: 13,
                      color: "var(--txt)",
                      fontFamily: "var(--font-geist-mono), monospace",
                    }}
                  />
                  <span style={{ fontSize: 12, color: "var(--txt4)" }}>
                    students
                  </span>
                </div>

                {/*
                  ONLY WHILE THE FIELD IS BLANK, which is the canvas's own
                  condition: `capNote: p.capacity == null ? "Blank means no
                  limit." : ""`. B108 restates it as "(when blank)". A note
                  that stays under a filled field is explaining a state the
                  field is no longer in.

                  B107 ruling 9 also called for an "Advisory — {n} admitted so
                  far." line here. B108 DROPPED it, for the reason I filed:
                  there is no per-programme admitted count, and a number with
                  nothing behind it shouldn't ship. `admittedCount` on the
                  serializer brings it back in a later slice, with the copy
                  "{n} admitted so far." The assertion that it is absent
                  stands, and is deliberate.
                */}
                {programme.intakeCapacity === null ? (
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      marginTop: 4,
                    }}
                  >
                    Blank means no limit.
                  </div>
                ) : null}
              </div>
            </div>

            {/*
              B160 §6's LEVELS ROW, after the field grid closes — which is
              where `b161/Programmes.dc.html` draws it, immediately below
              Intake capacity.

              Every decision this reads is `levelsRow`'s, in
              `programme-levels.ts`: whether the row appears at all, what the
              chips start with, which one the error is about, and whether
              there is anything to save. The split is there so each rule can
              be asserted once without a DOM; the markup's own wiring is
              asserted mounted, in `ProgrammesTab.test.tsx`.
            */}
            {(() => {
              const row = levelsRow({
                programCategory: programme.programCategory,
                isCohortBased: programme.isCohortBased,
                durationYears: programme.durationYears,
                /*
                 * GUARDED, because a programme read can arrive without its
                 * levels — the list's rows carry a trimmed shape, and
                 * `levelsRow` treats absent as "nothing saved" rather than as
                 * an empty ladder. A bare `.map` here crashed every test in
                 * this file on a fixture that omits the field.
                 */
                savedNames:
                  programme.levels?.map((level) => level.name) ?? null,
                draft: rungDraft[programme.id] ?? null,
                error: rungError[programme.id] ?? "",
                degreeType: programme.degreeType,
                name: programme.name,
              })

              if (!row.shown) {
                return null
              }

              const names = row.chips.map((chip) => chip.value)

              return (
                <div style={{ marginTop: 12 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 8,
                    }}
                  >
                    <div style={{ fontSize: 12, color: "var(--txt3)" }}>
                      Levels
                    </div>
                    <span style={{ fontSize: 11, color: "var(--txt4)" }}>
                      {row.hint}
                    </span>
                    <button
                      type="button"
                      onClick={() => void resetRungs(programme)}
                      style={{
                        marginLeft: "auto",
                        fontSize: 11.5,
                        color: "var(--accent)",
                        cursor: "pointer",
                        background: "none",
                        border: "none",
                        padding: 0,
                        fontFamily: "inherit",
                      }}
                    >
                      Reset to default
                    </button>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: 6,
                      flexWrap: "wrap",
                      marginTop: 6,
                    }}
                  >
                    {row.chips.map((chip, index) => (
                      <input
                        key={index}
                        value={chip.value}
                        aria-label={chip.ariaLabel}
                        onChange={(event) => {
                          const next = names.slice()
                          next[index] = rungNameFromInput(event.target.value)

                          setRungDraft((drafts) => ({
                            ...drafts,
                            [programme.id]: next,
                          }))
                          setRungError((errors) => ({
                            ...errors,
                            [programme.id]: "",
                          }))
                        }}
                        style={{
                          width: 92,
                          background: "var(--panel)",
                          border: `1px solid ${chip.borderToken}`,
                          borderRadius: 8,
                          padding: "6px 8px",
                          fontFamily: "var(--font-geist-mono), monospace",
                          fontSize: 12.5,
                          color: "var(--txt)",
                        }}
                      />
                    ))}
                  </div>

                  {/*
                    B183 §8's WARN BLOCK, "inside the Levels row, directly
                    under the ladder" — which is here, immediately after the
                    chips and before the note.

                    B183 §8 rules the tone and the size: `--warn` text on
                    `--warn-bg`, 12px, no bullet, no icon. B185 ask 2 rules the
                    one number that held this lift for two bundles —
                    `marginTop: 8`, "the largest spacing among the Levels row's
                    own children", which the row's other children bear out (6
                    on the chips, 5 on the note, 6 on the error, 8 on the save
                    pair). The radius and padding are `FeeEditor.tsx:155-167`'s
                    shipped inline warn note, not chosen here.

                    INFORMATIONAL AND NEVER AN APPROVAL ISSUE, per §8: the
                    programme stays approvable and openable, and the block
                    disappears on its own once the importer's ceiling covers
                    the ladder — so it is drawn outside `row.errorShown`, which
                    is the ladder's own validation and a different thing.

                    THE SENTENCES ARE `rollImportWarning`'s, which shipped with
                    all three cases tested and no caller. This is the caller.
                  */}
                  {(() => {
                    const warning = rollImportWarning(
                      /*
                       * GUARDED LIKE `levelsRow` ABOVE, and for the same
                       * reason: the list's rows carry a trimmed programme and
                       * can arrive with no `levels` at all. `rollImportWarning`
                       * reads absent as "no ladder" and says nothing.
                       */
                      programme.levels ?? null,
                      programme.durationYears
                    )

                    return warning === "" ? null : (
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--warn)",
                          background: "var(--warn-bg)",
                          borderRadius: 10,
                          padding: "9px 12px",
                          marginTop: 8,
                        }}
                      >
                        {warning}
                      </div>
                    )
                  })()}

                  {/* B161 §2, and the reason reading (b) was chosen. */}
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--txt4)",
                      marginTop: 5,
                    }}
                  >
                    {LEVELS_NOTE}
                  </div>

                  {row.errorShown ? (
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--neg)",
                        marginTop: 6,
                      }}
                    >
                      {row.error}
                    </div>
                  ) : null}

                  {row.dirty ? (
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <button
                        type="button"
                        onClick={() => saveRungs(programme, names)}
                        disabled={nameLevels.isPending}
                        style={{
                          background: "var(--accent)",
                          color: "#fff",
                          fontSize: 12,
                          fontWeight: 500,
                          padding: "6px 12px",
                          borderRadius: 8,
                          cursor: "pointer",
                          border: "none",
                          fontFamily: "inherit",
                        }}
                      >
                        Save levels
                      </button>
                      <button
                        type="button"
                        onClick={() => cancelRungs(programme.id)}
                        style={{
                          fontSize: 12,
                          color: "var(--txt3)",
                          padding: "6px 4px",
                          cursor: "pointer",
                          background: "none",
                          border: "none",
                          fontFamily: "inherit",
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : null}
                </div>
              )
            })()}

            {/* `:63-66` — the coordinator row, verbatim: a 12.5px label, a
                10px gap and a select whose empty option reads "Not assigned". */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginTop: 14,
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                Programme coordinator
              </span>
              <select
                value={
                  programme.coordinatorUserId === null
                    ? ""
                    : String(programme.coordinatorUserId)
                }
                onChange={(event) =>
                  save(
                    programme.id,
                    {
                      /*
                       * EMPTY CLEARS IT. "Not assigned" is a real edit — the
                       * server takes an explicit null and `NO_COORDINATOR`
                       * starts blocking again, which is the truth about a
                       * programme nobody is running.
                       */
                      coordinatorUserId:
                        event.target.value === ""
                          ? null
                          : Number(event.target.value),
                    },
                    "Coordinator saved."
                  )
                }
                disabled={!mayWrite}
                aria-label="Programme coordinator"
                style={{
                  background: "var(--panel)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 9,
                  padding: "7px 9px",
                  fontSize: 12.5,
                  fontFamily: "inherit",
                  color: "var(--txt)",
                }}
              >
                <option value="">Not assigned</option>

                {/*
                  THE PROGRAMME'S OWN COORDINATOR IS ALWAYS AN OPTION, even
                  when the directory page does not contain them. The directory
                  is paged at 50 and the select is not a search; without this
                  the control would silently show "Not assigned" for a
                  programme that HAS a coordinator, and saving any other
                  choice would read as a change from nothing.
                */}
                {/*
                  `typeof === "number"` rather than `!== null`. The serializer
                  always sends the key, so null is the only absent form the API
                  produces — but `!== null` also admits `undefined`, and that
                  renders an <option value="undefined"> which selects nothing
                  and saves NaN. A test fixture omitting the field found it;
                  a malformed payload would have found it in production.
                */}
                {typeof programme.coordinatorUserId === "number" &&
                !(lecturers.data?.data ?? []).some(
                  (row) => row.id === programme.coordinatorUserId
                ) ? (
                  <option value={String(programme.coordinatorUserId)}>
                    {programme.coordinatorName ?? "Current coordinator"}
                  </option>
                ) : null}

                {(lecturers.data?.data ?? []).map((row) => (
                  <option key={row.id} value={String(row.id)}>
                    {coordinatorOptionLabel(row)}
                  </option>
                ))}
              </select>
            </div>

            {/* `:67` — ground colour only, no border, a literal bullet. */}
            {issues.length > 0 ? (
              <div
                style={{
                  background: "var(--warn-bg)",
                  borderRadius: 10,
                  padding: "9px 12px",
                  marginTop: 14,
                }}
              >
                {issues.map((issue) => (
                  <div
                    key={issue}
                    style={{
                      fontSize: 12,
                      color: "var(--warn)",
                      lineHeight: 1.6,
                    }}
                  >
                    • {issue}
                  </div>
                ))}
              </div>
            ) : null}

            {/* `:68-71` — the note, the delete, then the actions. */}
            <div
              style={{
                display: "flex",
                gap: 8,
                marginTop: 16,
                paddingTop: 14,
                borderTop: "1px solid var(--line)",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <span
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  flex: 1,
                  minWidth: 200,
                }}
              >
                {programmeStatusNote(programme)}
              </span>

              {mayWrite && canDeleteProgramme(programme.status) ? (
                <button
                  type="button"
                  onClick={() => void destroy(programme)}
                  style={{
                    fontSize: 12.5,
                    color: "var(--neg)",
                    padding: "9px 6px",
                    cursor: "pointer",
                    background: "none",
                    border: "none",
                    fontFamily: "inherit",
                  }}
                >
                  Delete draft
                </button>
              ) : null}

              {mayWrite
                ? programmeActions(programme.status).map((action) => (
                    <button
                      key={action.label}
                      type="button"
                      onClick={() =>
                        lifecycle(
                          programme.id,
                          action.to,
                          action.gated,
                          action.said
                        )
                      }
                      style={{
                        fontSize: 13,
                        fontWeight: 500,
                        padding: "9px 15px",
                        borderRadius: 10,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        fontFamily: "inherit",
                        background: action.primary
                          ? "var(--accent)"
                          : "transparent",
                        color: action.primary ? "#fff" : "var(--txt2)",
                        border: `1px solid ${action.primary ? "var(--accent)" : "var(--line-strong)"}`,
                      }}
                    >
                      {action.label}
                    </button>
                  ))
                : null}
            </div>
          </div>

          {/*
            `:75-116` — Courses & lecturers, READ-ONLY.
            ===================================================================
            WHAT IS DRAWN HERE AND WHAT IS NOT
            ===================================================================
            The canvas's rows are editable: the code, the title and the units
            are inputs, the semester is a click-to-toggle, each lecturer chip
            carries an unassign ✕, there is an "+ Assign" select, and each row
            has a remove ✕. None of it has a console endpoint — every course
            and lecturer write in the estate is a TENANT route, and the
            platform routes carry only the CSV importer. Filed in
            DEFERRED_BACKLOG as S8.15's write gap.

            So the figures, the rungs and the rows are drawn and the controls
            are not. THE SIX-COLUMN GRID IS KEPT, including the 26px gutter the
            remove ✕ sits in, so the write half is a pure addition later rather
            than a re-template — and the columns line up with the header the
            canvas draws above them.
          */}
          {ladderRead.data === undefined ? null : (
            <div style={CARD}>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 600 }}>
                  Courses &amp; lecturers
                </div>
                <span style={{ fontSize: 12, color: "var(--txt3)" }}>
                  {programmeCourseSummary(ladderRead.data)}
                </span>
              </div>

              {/*
                Ruling 4 — A COHORT PROGRAMME HAS NO CHIPS, and the card says
                why rather than showing an empty row where they were. Keyed
                off `usesLevels`, the same read the chips come from, so the
                sentence cannot appear beside chips or go missing without
                them.
              */}
              {ladderRead.data !== undefined && !ladderRead.data.usesLevels ? (
                <div
                  style={{
                    fontSize: 12.5,
                    color: "var(--txt3)",
                    marginTop: 12,
                    lineHeight: 1.5,
                  }}
                >
                  {COHORT_NOTE}
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    gap: 5,
                    flexWrap: "wrap",
                    marginTop: 12,
                  }}
                >
                  {programmeLevelChips(ladderRead.data, levelId).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setLevelId(chip.id)}
                      aria-pressed={chip.active}
                      style={{
                        fontSize: 12,
                        fontWeight: chip.active ? 600 : 500,
                        fontFamily: "inherit",
                        color: chip.active ? "var(--txt)" : "var(--txt2)",
                        background: chip.active
                          ? "var(--accent-soft)"
                          : "var(--panel)",
                        border: `1px solid ${chip.active ? "var(--accent-brd)" : "var(--line-strong)"}`,
                        padding: "6px 11px",
                        borderRadius: 9,
                        cursor: "pointer",
                      }}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}

              {/*
                RULINGS_B158 §5 — "List heading: 'Courses'", drawn ONLY for a
                cohort programme. A levelled programme's table is already
                headed by the pressed chip immediately above it, so a second
                heading there would name the same list twice; a cohort
                programme has no chip, which is the hole §5 fills.

                KEYED OFF THE SAME `usesLevels` READ as the note and the
                chips, so the heading cannot appear beside chips or go missing
                without them.
              */}
              {ladderRead.data !== undefined && !ladderRead.data.usesLevels ? (
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: "var(--txt)",
                    marginTop: 14,
                  }}
                >
                  {COHORT_LIST_HEADING}
                </div>
              ) : null}

              <div style={{ ...COURSE_GRID, ...COURSE_HEAD }}>
                <div>CODE</div>
                <div>TITLE</div>
                <div>UNITS</div>
                <div>SEM.</div>
                <div>LECTURERS</div>
                <div />
              </div>

              {programmeCoursesAt(ladderRead.data, levelId).map((course) => (
                <div
                  key={course.id}
                  style={{
                    ...COURSE_GRID,
                    alignItems: "center",
                    padding: "8px 2px",
                    borderBottom: "1px solid var(--line)",
                  }}
                >
                  <div style={{ ...CELL, ...MONO, fontSize: 12 }}>
                    {course.code}
                  </div>
                  <div style={{ ...CELL, fontSize: 12.5 }}>{course.title}</div>
                  <div style={{ ...CELL, ...MONO, fontSize: 12 }}>
                    {course.creditUnits}
                  </div>
                  {/* `:84` — the semester cell. Ruling 15: "Not set" in warn
                      colour, and a tap cycles 1st → 2nd → 1st. */}
                  {mayWrite ? (
                    <button
                      type="button"
                      onClick={() =>
                        cycleSemester(
                          course.courseId,
                          course.curriculumSemester
                        )
                      }
                      aria-label={`Semester for ${course.code}`}
                      style={{
                        ...MONO,
                        fontSize: 11.5,
                        color: courseSemesterTone(course.curriculumSemester),
                        /*
                         * THE UA BUTTON CHROME IS RESET. A borderless button
                         * in a data row still arrives with a background, a
                         * border and centred text, which would make this one
                         * cell look unlike the four beside it.
                         */
                        background: "none",
                        border: "none",
                        padding: 0,
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      {course.curriculumSemester === null
                        ? SEMESTER_NOT_SET
                        : courseSemesterLabel(course.curriculumSemester)}
                    </button>
                  ) : (
                    <div
                      style={{
                        ...MONO,
                        fontSize: 11.5,
                        color: courseSemesterTone(course.curriculumSemester),
                      }}
                    >
                      {course.curriculumSemester === null
                        ? SEMESTER_NOT_SET
                        : courseSemesterLabel(course.curriculumSemester)}
                    </div>
                  )}
                  <div
                    style={{
                      display: "flex",
                      gap: 5,
                      flexWrap: "wrap",
                      alignItems: "center",
                      minWidth: 0,
                    }}
                  >
                    {course.lecturers.map((row) => (
                      <span
                        key={row.lecturerId}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 5,
                          fontSize: 11.5,
                          background: "var(--accent-soft)",
                          color: "var(--txt)",
                          borderRadius: 7,
                          padding: mayWrite ? "3px 4px 3px 8px" : "3px 8px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {courseLecturerLabel(row)}

                        {/* `:250` — ruling 15. The faculty trails the name in
                            muted text, and only when the server says this
                            lecturer teaches in from outside. */}
                        {lecturerFacultyTail(row) !== "" ? (
                          <span style={{ color: "var(--txt4)" }}>
                            {" · "}
                            {lecturerFacultyTail(row)}
                          </span>
                        ) : null}

                        {/* `:87` — the unassign ✕, inside the chip. */}
                        {mayWrite && course.offeringId !== null ? (
                          <button
                            type="button"
                            title="Unassign"
                            aria-label={`Unassign ${row.name} from ${course.code}`}
                            onClick={() =>
                              lecturer(
                                course.offeringId as number,
                                row.lecturerId,
                                `${row.name} unassigned from ${course.code}.`,
                                true
                              )
                            }
                            style={{
                              color: "var(--txt3)",
                              cursor: "pointer",
                              padding: "0 4px",
                              background: "none",
                              border: "none",
                              fontFamily: "inherit",
                              fontSize: 11.5,
                            }}
                          >
                            ✕
                          </button>
                        ) : null}
                      </span>
                    ))}

                    {course.hasNoLecturer ? (
                      <span style={{ fontSize: 11.5, color: "var(--warn)" }}>
                        No lecturer
                      </span>
                    ) : null}

                    {/*
                      `:89` — "+ Assign". ABSENT FOR A COURSE THAT IS NOT
                      OFFERED THIS SEMESTER: an assignment is to an offering,
                      so there is nothing to attach one to, and a select that
                      refused on every press would be worse than none.
                    */}
                    {mayWrite && courseAcceptsLecturers(course) ? (
                      <select
                        value=""
                        aria-label={`Assign a lecturer to ${course.code}`}
                        onChange={(event) => {
                          const picked = Number(event.target.value)

                          if (!Number.isFinite(picked) || picked === 0) {
                            return
                          }

                          const name =
                            (lecturers.data?.data ?? []).find(
                              (row) => row.id === picked
                            )?.name ?? "Lecturer"

                          lecturer(
                            course.offeringId as number,
                            picked,
                            `${name} assigned to ${course.code}.`,
                            false
                          )
                        }}
                        style={{
                          background: "var(--panel)",
                          border: "1px solid var(--line-strong)",
                          borderRadius: 7,
                          padding: "3px 6px",
                          fontSize: 11.5,
                          fontFamily: "inherit",
                          color: "var(--txt2)",
                          maxWidth: 140,
                        }}
                      >
                        <option value="">+ Assign</option>
                        {assignableLecturers(
                          course,
                          (lecturers.data?.data ?? []).map((row) => ({
                            id: row.id,
                            name: row.name,
                            faculty: row.faculty,
                          })),
                          programme.facultyName
                        ).map((option) => (
                          <option key={option.id} value={String(option.id)}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>

                  {/* `:86` — the 26px gutter the remove ✕ sits in. Ruling 7:
                      it unassigns the course FROM THIS PROGRAMME, which is
                      the pivot row and not the course. */}
                  <div>
                    {mayWrite ? (
                      <button
                        type="button"
                        title="Unassign from this programme"
                        aria-label={`Unassign ${course.code} from this programme`}
                        onClick={() =>
                          unassignCourse(course.courseId, course.code)
                        }
                        style={{
                          background: "none",
                          border: "none",
                          padding: 0,
                          fontSize: 12,
                          lineHeight: 1,
                          color: "var(--txt4)",
                          cursor: "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        ✕
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}

              {/* `:79` — the empty state. Ruling 4 gives it two forms: it
                  names the level for a by-level programme and says "cohort"
                  for one that has none. */}
              {programmeCoursesAt(ladderRead.data, levelId).length === 0 ? (
                <div
                  style={{
                    fontSize: 12.5,
                    color: "var(--txt4)",
                    padding: "14px 2px",
                  }}
                >
                  {coursesEmptyLine(ladderRead.data, levelId)}
                </div>
              ) : null}

              {/*
                Ruling 15's "Courses outside the ladder". UNDER THE LIST AND
                NOT INSIDE IT: these courses sit on no rung this programme
                runs through, so there is no chip that would ever show them —
                without this box they are invisible on every level.

                READ-ONLY. The ruling's "Place at a level…" select is one of
                the four accepted cuts: placing a course writes
                `courses.level_id`, which is shared by every programme
                teaching it, so the control would change other programmes'
                ladders from a screen showing only this one.
              */}
              {(ladderRead.data?.coursesOutsideTheLadder ?? []).length > 0 ? (
                <div
                  style={{
                    background: "var(--warn-bg)",
                    borderRadius: 12,
                    padding: "10px 12px",
                    marginTop: 12,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: "var(--warn)",
                    }}
                  >
                    {offLadderHeading(
                      (ladderRead.data?.coursesOutsideTheLadder ?? []).length
                    )}
                  </div>
                  {/* ONE PARAGRAPH, both sentences — the canvas puts them in
                      a single div, and the second explains why the box has no
                      control. */}
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt2)",
                      marginTop: 2,
                      lineHeight: 1.45,
                    }}
                  >
                    {OFF_LADDER_NOTE}
                  </div>

                  {(ladderRead.data?.coursesOutsideTheLadder ?? []).map(
                    (course) => (
                      <div
                        key={course.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                          fontSize: 11.5,
                          color: "var(--txt2)",
                          marginTop: 7,
                        }}
                      >
                        <span style={{ ...MONO, fontSize: 12 }}>
                          {course.code}
                        </span>
                        <span
                          style={{ fontSize: 12.5, flex: 1, minWidth: 120 }}
                        >
                          {offLadderCourseLine(course)}
                        </span>

                        {/*
                          NOT THE COURSE'S LEVEL NAME, which the first lift
                          drew here. B108 puts the literal "Level set on the
                          course" in this cell — it is where the ruled-out
                          "Place at a level…" select used to sit, so the cell
                          says why there is no control rather than repeating a
                          level the operator cannot act on.
                        */}
                        <span style={{ fontSize: 11.5, color: "var(--txt3)" }}>
                          {LEVEL_SET_ON_THE_COURSE}
                        </span>
                      </div>
                    )
                  )}
                </div>
              ) : null}

              {/*
                `:121-128` — the add row, under the list and under the
                out-of-ladder box, exactly where the canvas puts it.

                S8.15'S LAST MILE. Everything else on this card has shipped;
                without this row a programme could not be OPENED from the
                console at all, because approval wants a course on the first
                level and the only way to file one was the bulk course import.

                WRITE-GATED LIKE THE ✕ BESIDE IT. `mayWrite` is the same
                `programmes.manage` the unassign and the semester toggle take.
              */}
              {/*
                AND ONLY WHERE THERE IS A RUNG TO FILE IT ON. A cohort
                programme has no level chips by construction
                (`programmeLevelChips` is empty for one), so `levelId` is null,
                the API takes the level as a PATH SEGMENT, and the row would
                render and silently do nothing when pressed. Offering a control
                that cannot work is worse than withholding it.

                The cohort courses card has no drawn state of its own at all —
                that is a standing Design gap, recorded in
                `programme-courses.ts` — so this withholds rather than invents
                a sentence for it.
              */}
              {mayWrite && shownLevelId(ladderRead.data, levelId) !== null ? (
                <>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      marginTop: 12,
                      flexWrap: "wrap",
                      alignItems: "center",
                    }}
                  >
                    <input
                      value={newCourse.code}
                      onChange={(event) => {
                        setNewCourse({
                          ...newCourse,
                          // Upper-cased on the way in: the API's regex is
                          // `[A-Z]{3}` and an operator typing "mcb 103" is not
                          // making a mistake worth a refusal.
                          code: event.target.value.toUpperCase(),
                        })
                        setNewCourseError("")
                      }}
                      placeholder={COURSE_CODE_EXAMPLE}
                      aria-label="Course code"
                      style={{
                        width: 100,
                        background: "var(--panel)",
                        border: "1px solid var(--line-strong)",
                        borderRadius: 9,
                        padding: "7px 9px",
                        fontFamily: "'Geist Mono', monospace",
                        fontSize: 12.5,
                        color: "var(--txt)",
                      }}
                    />

                    <input
                      value={newCourse.title}
                      onChange={(event) => {
                        setNewCourse({
                          ...newCourse,
                          title: event.target.value,
                        })
                        setNewCourseError("")
                      }}
                      placeholder="Course title"
                      aria-label="Course title"
                      style={{
                        flex: 1,
                        minWidth: 160,
                        background: "var(--panel)",
                        border: "1px solid var(--line-strong)",
                        borderRadius: 9,
                        padding: "7px 9px",
                        fontSize: 12.5,
                        color: "var(--txt)",
                      }}
                    />

                    <input
                      value={newCourse.units}
                      onChange={(event) => {
                        setNewCourse({
                          ...newCourse,
                          units: event.target.value,
                        })
                        setNewCourseError("")
                      }}
                      placeholder="Units"
                      aria-label="Credit units"
                      style={{
                        width: 64,
                        background: "var(--panel)",
                        border: "1px solid var(--line-strong)",
                        borderRadius: 9,
                        padding: "7px 9px",
                        fontFamily: "'Geist Mono', monospace",
                        fontSize: 12.5,
                        color: "var(--txt)",
                      }}
                    />

                    {/*
                      The canvas's semester toggle (`:125`), two-state: it reads
                      "1st semester" or "2nd semester" and never "Not set",
                      which is the COURSE LIST's display for a course that has
                      none. A new course is filed into one.
                    */}
                    <button
                      type="button"
                      onClick={() =>
                        setNewCourse({
                          ...newCourse,
                          semester: newCourse.semester === 1 ? 2 : 1,
                        })
                      }
                      style={{
                        fontSize: 12,
                        color: "var(--txt2)",
                        border: "1px solid var(--line-strong)",
                        borderRadius: 9,
                        padding: "7px 10px",
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        background: "transparent",
                        fontFamily: "inherit",
                      }}
                    >
                      {newCourse.semester === 1
                        ? "1st semester"
                        : "2nd semester"}
                    </button>

                    <button
                      type="button"
                      onClick={addCourse}
                      disabled={courseAdd.isPending}
                      style={{
                        background: "var(--accent)",
                        color: "#fff",
                        fontSize: 12.5,
                        fontWeight: 500,
                        padding: "8px 14px",
                        borderRadius: 9,
                        cursor: courseAdd.isPending ? "default" : "pointer",
                        border: "none",
                        fontFamily: "inherit",
                        opacity: courseAdd.isPending ? 0.6 : 1,
                      }}
                    >
                      Add course
                    </button>
                  </div>

                  {/* `:128` — the row's own refusal, in the canvas's words. */}
                  {newCourseError !== "" ? (
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--neg)",
                        marginTop: 6,
                      }}
                    >
                      {newCourseError}
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          )}

          {/* `:117-120` — History. Its own card, 16px/18px padding not 18/20. */}
          <div style={{ ...CARD, padding: "16px 18px" }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>History</div>

            {programmeLogLines(history.data ?? []).map((line) => (
              <div
                key={line.id}
                style={{
                  padding: "7px 0",
                  borderBottom: "1px solid var(--line)",
                  fontSize: 12.5,
                }}
              >
                <span>{line.sentence}</span>
                <span style={{ fontSize: 11, color: "var(--txt4)" }}>
                  {" "}
                  · {line.meta}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
