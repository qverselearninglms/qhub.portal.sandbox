"use client"

import { useCallback, useEffect, useReducer, useRef, useState } from "react"

import { errorMessage, serverWords } from "@/lib/api-error"
import { Overview } from "@/modules/portal/components/Overview"
import { Announcements } from "@/modules/portal/components/Announcements"
import { CourseCatalogue } from "@/modules/portal/components/CourseCatalogue"
import {
  AssignLecturer,
  ASSIGN_LECTURER,
} from "@/modules/portal/components/AssignLecturer"
import { NewTicket } from "@/modules/portal/components/NewTicket"
import { Support } from "@/modules/portal/components/Support"
import {
  featureSwitchRefusal,
  healthRefusal,
  Settings,
  settingsLevels,
} from "@/modules/portal/components/Settings"
import { Billing } from "@/modules/portal/components/Billing"
import { FeeSchedule } from "@/modules/portal/components/FeeSchedule"
import {
  catalogueFooter,
  catalogueSub,
  toCatalogueRow,
} from "@/modules/portal/data/courses"
import {
  activeThisWeekFigure,
  registrationLabel,
  storageFigure,
} from "@/modules/portal/data/overview"
import {
  ENGAGEMENT_TILE,
  myCoursesTile,
  myMediaTile,
  myStudentsTile,
  rollTile,
  teachingEngagement,
  teachingSideRows,
  teachingStaffTile,
  unreadThreads,
} from "@/modules/portal/data/teaching"
import {
  bannerNotice,
  noticeLine,
  portalBell,
  toAnnouncementFeed,
} from "@/modules/portal/data/announcements"
import {
  acceptedNotice,
  clearHeldClaim,
  refundedNotice,
  toHeldCard,
  toInvoice,
  toStats,
  type HeldRow,
} from "@/modules/portal/data/billing"
import {
  courseChips,
  courseList,
  marksByStatus,
  schemeCaps,
  toGradebookRow,
} from "@/modules/portal/data/gradebook"
import { toMediaItem } from "@/modules/portal/data/media"
import { toTicket } from "@/modules/portal/data/tickets"
import {
  invitationRowFailure,
  INVITE_AGAIN,
  mergeStaffRows,
  replaceRow,
  RESEND,
  REVOKE,
  revokedNotice,
  rowResendNotice,
  toStaffRow,
  type InvitationControl,
  type StaffRow,
} from "@/modules/portal/data/lecturers"
import {
  levelChips,
  rollFilters,
  ROLL_START,
  toRollStudent,
  type RollView,
} from "@/modules/portal/data/students"
import { courseStructureQueryOptions } from "@/services/courseStructureApi"
import { courseManagementQueryOptions } from "@/services/courseManagementApi"
import {
  coursewareApi,
  coursewareQueryOptions,
  lessonKindOf,
  moduleToSend,
  toNewLessonBlock,
  type MadeModule,
} from "@/services/coursewareApi"
import {
  announcementsApi,
  announcementsQueryOptions,
} from "@/services/announcementsApi"
import {
  gradebookQueryOptions,
  gradebookWriteApi,
} from "@/services/gradebookApi"
import { markingApi, markingQueryOptions } from "@/services/markingApi"
import {
  discussionAuthoringApi,
  discussionsQueryOptions,
} from "@/services/discussionsApi"
import {
  mergeStaffDiscussions,
  toNewDiscussion,
} from "@/modules/portal/data/discussions"
import { toStaffThread } from "@/modules/portal/data/messages"
import {
  MESSAGES_POLL_MS,
  messagesApi,
  messagesQueryOptions,
} from "@/services/messagesApi"
import { institutionBillingQueryOptions } from "@/services/institutionBillingApi"
import {
  heldPaymentsApi,
  heldPaymentsKeys,
  heldPaymentsQueryOptions,
} from "@/services/heldPaymentsApi"
import {
  institutionMediaApi,
  institutionMediaQueryOptions,
  levelKeyForNumericValue,
} from "@/services/institutionMediaApi"
import { institutionOverviewQueryOptions } from "@/services/institutionOverviewApi"
import { notificationsQueryOptions } from "@/services/notificationsApi"
import { supportApi, supportQueryOptions } from "@/services/supportApi"
import {
  usersApi,
  usersKeys,
  usersMutationOptions,
  usersQueryOptions,
  type RollRun,
} from "@/services/usersApi"
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { Messages } from "@/modules/portal/components/Messages"
import {
  GRADEBOOK_PAGE_SIZE,
  Grading,
} from "@/modules/portal/components/Grading"
import { MarkingQueue } from "@/modules/portal/components/MarkingQueue"
import { Results } from "@/modules/portal/components/Results"
import {
  AssessmentBuilder,
  type ComposedPaper,
} from "@/modules/portal/components/AssessmentBuilder"
import {
  offeringFor,
  timerSeconds,
  toAssessmentRow,
  toNewQuestion,
  windowFor,
} from "@/modules/portal/data/authoring"
import {
  assessmentAuthoringApi,
  assessmentAuthoringQueryOptions,
  type WireAuthorableCourse,
} from "@/services/assessmentAuthoringApi"
import { Assessments } from "@/modules/portal/components/Assessments"
import { OcrQuestions } from "@/modules/portal/components/OcrQuestions"
import { Discussions } from "@/modules/portal/components/Discussions"
import { StartDiscussion } from "@/modules/portal/components/StartDiscussion"
import {
  CreateLesson,
  type LessonDraft,
} from "@/modules/portal/components/CreateLesson"
import {
  LessonContent,
  toLessonRows,
} from "@/modules/portal/components/LessonContent"
import { LiveClasses } from "@/modules/portal/components/LiveClasses"
import {
  endedClassNotice,
  enteredRoomNotice,
  HostRoom,
  leftRoomNotice,
} from "@/modules/portal/components/HostRoom"
import { useHostRoom } from "@/modules/portal/useHostRoom"
import {
  scheduledReceipt,
  toSchedule,
  toStaffLiveClass,
} from "@/modules/portal/data/live"
import { liveApi, liveQueryOptions } from "@/services/liveApi"
import { ScheduleLiveClass } from "@/modules/portal/components/ScheduleLiveClass"
import { RegisterPanel } from "@/modules/portal/components/RegisterPanel"
import { MediaLibrary } from "@/modules/portal/components/MediaLibrary"
import {
  UploadMedia,
  type UploadCourse,
} from "@/modules/portal/components/UploadMedia"
import { InviteLecturer } from "@/modules/portal/components/InviteLecturer"
import { PortalShell } from "@/modules/portal/components/PortalShell"
import { ModuleNotEnabled } from "@/modules/portal/components/ModuleNotEnabled"
import { Accommodation } from "@/modules/portal/components/accommodation/Accommodation"
import {
  portalModuleNotice,
  portalRestoreOpens,
  portalShowsNotEnabled,
  portalViewOpens,
  type ModuleTicket,
} from "@/modules/portal/data/moduleGate"
import { useTenantFeatures } from "@/hooks/useTenantFeatures"
import { PortalForgotPassword } from "@/modules/portal/components/PortalForgotPassword"
import { PortalSignIn } from "@/modules/portal/components/PortalSignIn"
import {
  plainRefusal,
  portalSignInOutcome,
  SIGNED_OUT,
  signedOutCards,
} from "@/modules/portal/data/auth"
import { StudentRoll } from "@/modules/portal/components/StudentRoll"
import {
  failedNotice,
  importedNotice,
  ImportRollDialog,
  isOpenRollRun,
  openRollRun,
} from "@/modules/portal/components/ImportRollDialog"
import { TeachingStaff } from "@/modules/portal/components/TeachingStaff"
import {
  LEVELS,
  type Assessment,
  type Course,
  type MediaItem,
  type BuilderQuestion,
} from "@/modules/portal/seed"
import {
  isPortalView,
  portalRoleFor,
  portalScreenLabel,
  type PortalNotice,
  type PortalRole,
  type PortalView,
} from "@/modules/portal/types"
import {
  NO_SHELLS,
  otherShell,
  roleSwitchNotice,
  shellHome,
  signInLanding,
  toPortalShells,
  type PortalShells,
} from "@/modules/portal/data/shells"
import {
  loginWithBackend,
  setTabSessionApp,
  storeAuthTokens,
} from "@/lib/auth/backendAuth"
import { seedSessionDrafts } from "@/lib/session/drafts"
import apiClient from "@/lib/clients/apiClient"
import {
  clearSessionStart,
  readSessionEnd,
  writeSessionEnd,
} from "@/lib/session/store"
import { useSessionTimeout } from "@/lib/session/useSessionTimeout"
import { staffEmailPlaceholder, useTenantChrome } from "@/lib/tenant/chrome"
import { useTenant } from "@/lib/tenant/tenant-context"
import { academicCalendarQueryOptions } from "@/modules/timetable/services/timetable.service"
import {
  portalSettingsApi,
  portalSettingsQueryOptions,
} from "@/services/portalSettingsApi"

/**
 * The institution portal, from the bundle 25 canvas.
 *
 * Two roles share one shell. The canvas decides the role from a demo sign-in
 * whose password is not checked; production has real authentication, so the
 * role here comes from a query parameter until this is wired to the session —
 * `?role=lect` for the lecturer. Lifting the canvas's own login would have put
 * a sign-in form that authenticates nobody in front of a real institution.
 */

/**
 * Upload is offered again — the transport exists now.
 *
 * It was withheld rather than disabled (Q39) because the canvas drew a file
 * pick and a progress bar that ran to completion with no endpoint behind
 * either, and a bar that reaches 100% with nothing uploaded is the same false
 * completion as a button that says it wrote a mark. The modal now posts a real
 * multipart body to POST /institution/media and draws the transport's own
 * progress, so the control takes its slot back.
 *
 * Kept as a flag rather than deleted: it is the one switch that withholds the
 * control again if the estate ever has no upload behind it.
 */
const UPLOAD_AVAILABLE = true

/**
 * Rows one read of the approval queue carries — the endpoint's own ceiling
 * (GradebookController::index validates limit at most 100).
 *
 * Every figure the Results surface prints comes from the read's whole-set
 * tallies rather than from these rows, so a queue longer than this is
 * understated nowhere; the card lists the first hundred of it.
 */
const APPROVAL_QUEUE_LIMIT = 100

export default function PortalPage() {
  // Null until a session exists. The role comes from that session's roles —
  // never from the address typed at sign-in.
  const [role, setRole] = useState<PortalRole | null>(null)
  const [me, setMe] = useState("")
  /**
   * WHICH ACCOUNT this is, as the server's own id — not the name beside it.
   *
   * `me` is what the top bar draws, and two people can be called the same
   * thing; this is the identity an ended session is written down under, so that
   * the words it kept are only ever handed back to the person who typed them.
   * The machine is shared — that is the ruling's own reason for the 60-minute
   * rule — so the next sign-in on it is a different person until proven
   * otherwise. Empty while signed out.
   */
  const [meId, setMeId] = useState("")
  /**
   * Which shells this session holds (D14c), from /auth/me's own answer rather
   * than from a second reading of the role list here. Only a dual-role account
   * gets the switch pill.
   */
  const [shells, setShells] = useState<PortalShells>(NO_SHELLS)
  // Signed out, which card is up — sign-in or forgot-password — and what each
  // opens with.
  const [cards, cardsDispatch] = useReducer(signedOutCards, SIGNED_OUT)
  // The institution's own chrome for the signed-out cards, from the tenant
  // record: identity block, link host and the D12 email placeholder.
  const chrome = useTenantChrome()
  const emailPlaceholder =
    chrome?.staffEmailPlaceholder ?? staffEmailPlaceholder(null)
  /**
   * The same institution, unreduced: Settings shows the record itself — legal
   * name, the D12 domain rule, the host its links open on — where the sign-in
   * cards show only the chrome built from it.
   */
  const tenant = useTenant()
  /**
   * Which of this institution's modules are switched on (START_HERE §5 step 1,
   * GET /tenant/features). The shell's rail is filtered by it, the two
   * flag-gated views are opened or refused by it, and the restored-screen gate
   * below consults it too.
   *
   * `role !== null` is the session, as every other read on this page is
   * written: the call carries the bearer.
   */
  const { flags } = useTenantFeatures(role !== null)

  /**
   * `/portal?view=forgot` opens the forgot card with an empty address — where
   * a bad or expired reset link sends staff to ask for a fresh one.
   *
   * Read once, from the address bar rather than useSearchParams, then removed
   * so a reload or a later sign-out lands on the sign-in card. There is no
   * session on mount (this page keeps none across a load), so there is no
   * signed-in case to ignore.
   */
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") !== "forgot") {
      return
    }

    window.history.replaceState(null, "", window.location.pathname)
    // After mount, not in a lazy initialiser: the server render has no address
    // bar, and a first client render that differed from it would not hydrate.
    cardsDispatch({ type: "openForgot" })
  }, [])

  const [view, setView] = useState<PortalView>("overview")
  /**
   * Notices waved away in this tab.
   *
   * The dismissal is recorded on the server and comes back on the next read
   * as the row's own `dismissed` flag; this is what hides the banner between
   * the click and that answer, so the ✕ is not a control that appears to do
   * nothing. It is deliberately not the only record — a reload reads the
   * server's.
   */
  const [dismissedNotices, setDismissedNotices] = useState<number[]>([])
  const [inviting, setInviting] = useState(false)
  // Lecturers invited in this session sit above the seeded staff, as the
  // canvas concatenates lcMade ahead of its seed.
  const [invited, setInvited] = useState<StaffRow[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploaded, setUploaded] = useState<MediaItem[]>([])
  const [raising, setRaising] = useState(false)
  /**
   * The words the composer opens with, when something else filled them in.
   *
   * The isn't-enabled card's button raises a PRE-FILLED ticket (README B75
   * GATING; IP:4047 writes both the subject and the body). Null for the
   * composer opened from Support or from the Overview shortcut, which opens
   * empty as it always has.
   */
  const [ticketDraft, setTicketDraft] = useState<ModuleTicket | null>(null)
  const [scheduling, setScheduling] = useState(false)
  const [creating, setCreating] = useState(false)
  const [starting, setStarting] = useState(false)
  const [building, setBuilding] = useState(false)
  const [ocrOpen, setOcrOpen] = useState(false)
  // Questions handed from an OCR pass into the builder it opens.
  const [fromOcr, setFromOcr] = useState<BuilderQuestion[]>([])
  /**
   * The course a composer opened on (IP:3034-3038 — lsCourse, lvCourse,
   * dcCourse).
   *
   * One value rather than one per composer, because at most one of them is up
   * and every control that opens one sets it: a catalogue row's action to that
   * row's code, a screen's own "New…" button — and the OCR pass that opens the
   * builder behind one — to null. Without the second half the next composer
   * opened from the Lessons, Live or Assessments screen would arrive carrying
   * whichever course was last expanded in the catalogue.
   *
   * Read by the lesson, live-class and discussion composers. The assessment
   * builder takes no preselected course yet — it is being edited under
   * W3-ASMT-3 — so "New quiz or exam" still opens on none; the resets on its
   * two other entry paths are in place so that it opens on none the day the
   * prop lands, rather than on the catalogue's last-expanded row.
   */
  const [composerCourse, setComposerCourse] = useState<string | null>(null)
  /**
   * Receipts this session wrote — a mark released, a payment accepted, a
   * refusal in the server's own words. They are prepended to the
   * notifications the server holds (portalBell), never mixed into them: they
   * live in this tab and nowhere else.
   */
  const [bell, setBell] = useState<PortalNotice[]>([])

  const admin = role === "admin"
  // B123's third shell. Separate from `admin` rather than folded into it: a
  // bursary holds the admin's FINANCE actions and none of its others, so the
  // two booleans answer different questions and conflating them would hand
  // over the roll.
  const bursary = role === "bursary"

  /**
   * What this account may do, in the server's own words.
   *
   * /auth/me answers it (AuthController::me flattens the roles' permissions)
   * and loginWithBackend already fetches it; nothing here re-derives it from
   * the role, because the role names a SHELL and a permission is granted to
   * whichever roles an institution chose to put it on. Read to decide what is
   * drawn: a control the server would refuse is not offered (README product
   * rule 1), and where a whole body depends on one, the refusal names it
   * (rule 2) rather than showing an empty surface nobody measured.
   */
  const [perms, setPerms] = useState<string[]>([])
  /** The head of department's two actions on Results. */
  const mayApprove = perms.includes("grades.approve")
  /** The registry's release — and the permission that writes a mark at all. */
  const mayRelease = perms.includes("grades.manage")
  /**
   * Reading the institution's feature catalogue, and moving its own switches.
   *
   * Both are `features.manage` server-side — FeatureRegistryController::index
   * and FeatureFlagController::update — so one constant covers the Feature
   * access card's read and its toggle.
   */
  const mayManageFeatures = perms.includes("features.manage")

  /*
    B219 §32's read is `settings.manage` server-side, the same permission the
    integrations read already refuses without. Gated on the PERMISSION and not
    on the role, because that is what the server actually checks — a role gate
    would ask on behalf of a reader the server then refuses, or withhold from
    one it would have answered.
  */
  const mayManageSettings = perms.includes("settings.manage")
  /**
   * Invite, Resend, Revoke and "Invite again" on Lecturers — all four are
   * LecturerInvitationController's, and it gates all of them on this one.
   *
   * Ruling 42 (README:1560-1561) makes this the exception to product rule 1
   * on that card: the control is NOT withheld, it goes disabled and the
   * banner names the permission. An admin who cannot invite is the person
   * most likely to need the string to ask for.
   */
  const mayInviteLecturer = perms.includes("lecturers.manage")

  // Declared here rather than beside its first mutation: three separate
  // blocks below invalidate through it, and the earliest of them is the
  // lecturer rows'.
  const qc = useQueryClient()

  /**
   * What the roll is asking the server for — the page, the search, the level.
   * It lives here beside the query rather than inside the table, because it IS
   * the request: every filter the roll applies is applied by the server before
   * its limit (README bundle 47), so a level chip reaches the whole
   * institution and not the ten rows already on screen.
   */
  const [rollView, setRollView] = useState<RollView>(ROLL_START)

  // The roll is real. It stays enabled only while a session exists, so the
  // sign-in screen never fires a request nobody is authorised to make. For a
  // lecturer it is "My students": the server bounds it to the offerings they
  // teach, and it is its own cache entry, so the whole roll an admin shell read
  // earlier in this tab is never what it draws (students.roll).
  //
  // NO placeholderData. Holding the previous answer under a new key would put
  // one person's students under another person's question: the key here moves
  // with the shell (list/mine), with every filter AND with the session, and
  // the placeholder an observer hands back is its own last answer, which
  // qc.clear() on sign-out does not reach. A level chip would keep 100L's rows
  // and 100L's total under the 200L chip just pressed, and the next person to
  // sign in on this tab would open on the last one's roll. The table draws
  // "Loading…" after 400ms (useDelayed) and holds the empty sentence back
  // until a response has confirmed emptiness (bundle 33), so there is a drawn
  // state for the wait and nothing to paper over with stale rows.
  const studentsQuery = useQuery({
    ...usersQueryOptions.students.roll(admin, rollFilters(rollView)),
    enabled: role !== null,
  })
  // The list endpoint answers with a { data, total } envelope, not an array.
  const roll = (studentsQuery.data?.data ?? []).map(toRollStudent)
  // The whole roll under these filters, which is what the footer counts.
  const rollTotal = studentsQuery.data?.total ?? 0

  /* ── The roll import (D2: the registry owns onboarding) ─────────────── */

  /** Whether the four-state modal is on screen. */
  const [importing, setImporting] = useState(false)
  /** The run this tab is watching, which outlives the modal. */
  const [rollRef, setRollRef] = useState<string | null>(null)
  /**
   * The run the 202 handed back, before the first poll has answered — so
   * INGESTING takes over from the preview in the same breath instead of the
   * picker flashing back into the gap.
   */
  const [startedRun, setStartedRun] = useState<RollRun | null>(null)

  /**
   * Every verb behind "Import roll" is gated on `users.manage`
   * (RollImportController), so a session without it is not offered the
   * control — product rule 1.
   */
  const mayImportRoll = perms.includes("users.manage")

  /**
   * Runs this registry has started recently.
   *
   * "This continues if you close this window" is only true if the tab can
   * find the run again, and a ref held in a closed modal is not a way back to
   * it. Asked once when the roll opens; the run itself is polled separately.
   */
  const rollRunsQuery = useQuery({
    ...usersQueryOptions.students.rollRuns(),
    enabled: role !== null && admin && mayImportRoll,
  })

  // An import begun before this browser was closed is adopted, so the bar is
  // there to come back to. Only an OPEN one: "Import roll" opens on the
  // picker, as the canvas's own riOpen does, and this morning's result
  // reopening over this afternoon's sheet would be in the way.
  useEffect(() => {
    const open = openRollRun(rollRunsQuery.data)

    if (open !== null) setRollRef((current) => current ?? open.ref)
  }, [rollRunsQuery.data])

  const rollRunQuery = useQuery({
    ...usersQueryOptions.students.rollRun(rollRef ?? ""),
    // The same gate the list carries: reading a run is as privileged as
    // starting one, because a rejection reason quotes a student's address
    // back. Without it, a student signing in on this tab after a registrar
    // would fire a request for their run and be refused.
    enabled: role !== null && admin && mayImportRoll && rollRef !== null,
    // A run that can still change is one worth asking about again; a finished
    // one is not, so the poll stops itself.
    refetchInterval: (query) =>
      isOpenRollRun(query.state.data ?? null) ? 2000 : false,
  })

  const rollRun =
    rollRef === null
      ? null
      : (rollRunQuery.data ??
        (startedRun !== null && startedRun.ref === rollRef ? startedRun : null))

  /** A run is announced once, whichever poll happens to see it finish. */
  const announcedRun = useRef<string | null>(null)

  useEffect(() => {
    if (rollRun === null || isOpenRollRun(rollRun)) return
    if (announcedRun.current === rollRun.ref) return

    announcedRun.current = rollRun.ref

    if (rollRun.status === "COMPLETED") {
      setBell((n) => [
        { text: importedNotice(rollRun), when: "Just now" },
        ...n,
      ])

      // Students were written: the roll on screen is the one from before
      // them, and its counts are the old counts.
      void qc.invalidateQueries({ queryKey: usersKeys.students.all })

      return
    }

    setBell((n) => [{ text: failedNotice(rollRun), when: "Just now" }, ...n])
    setRollRef(null)
    setStartedRun(null)
  }, [rollRun, qc])

  // The chips are the registry's levels, not the levels of the page in front
  // of you: a set derived from ten rows would offer whichever one or two
  // levels this page happens to hold and hide the rest of the institution.
  const levelsQuery = useQuery({
    ...courseStructureQueryOptions.levels.list(),
    enabled: role !== null,
  })

  const tutorsQuery = useQuery({
    ...usersQueryOptions.tutors.list({ limit: 100 }),
    enabled: role !== null && admin,
  })
  const staff = (tutorsQuery.data?.data ?? []).map(toStaffRow)

  /**
   * The row whose invitation call is out, and WHICH of its controls sent it.
   *
   * One at a time is enough: the controls it disables are that row's, and
   * nothing stops a second row being acted on while the first is in flight —
   * which is why this is a row and not a boolean. The control travels with it
   * because bundle 67 ruling 42 (README:1562-1563) makes in-flight a label
   * swap, and only the control that was actually pressed swaps.
   */
  const [busyRow, setBusyRow] = useState<{
    id: number
    control: InvitationControl
  } | null>(null)

  /**
   * The row whose last invitation press did not land, and the sentence it
   * came back with — ruling 42's inline neg line under the row.
   */
  const [failedRow, setFailedRow] = useState<{
    id: number
    line: string
  } | null>(null)

  /**
   * A row control being pressed.
   *
   * The press takes the row busy and answers the old failure in the same
   * beat: that line was about the press before it and is no longer true of
   * anything on screen (RolesView.tsx does the same on its `onMutate`).
   */
  const rowPressed = (id: number, control: InvitationControl) => {
    setBusyRow({ id, control })
    setFailedRow(null)
  }

  /**
   * What every one of the three row controls does when the API answers.
   *
   * The returned lecturer replaces the row in place — the session list holds
   * rows that are not in the server list yet, and the server list holds the
   * rest — and the list is refetched so the two can never drift. The bell line
   * is the drawn one for whichever control was pressed, or none when the API
   * said the email did not go (rowResendNotice).
   */
  const rowAnswered = (updated: StaffRow, text: string | null) => {
    setInvited((v) => replaceRow(v, updated))
    if (text !== null) setBell((n) => [{ text, when: "Just now" }, ...n])
    void qc.invalidateQueries({ queryKey: usersKeys.tutors.all })
    setBusyRow(null)
  }

  /**
   * A refused invitation call.
   *
   * The row SAYS SO now, inline and in neg, in the words the refusal came
   * with (invitationRowFailure). Ruling 42 (README:1562-1563) rules that line
   * on both surfaces and corrects D-28, under which this card drew nothing
   * for a failure at all — bundle 60 ruled "toast-free inline states, drawn
   * with the rows" and IP39 draws only the successes, so a press that did not
   * land changed nothing and said nothing.
   *
   * The refetch stays: the common refusal is 409 INVITATION_NOT_PENDING,
   * which means the row on screen is stale — the person set their password
   * while the list sat open — and redrawing it from the API replaces a
   * control that cannot work with the state that is true.
   */
  const rowRefused = (error: unknown, id: number) => {
    setFailedRow({ id, line: invitationRowFailure(error) })
    void qc.invalidateQueries({ queryKey: usersKeys.tutors.all })
    setBusyRow(null)
  }

  // Resend (IP39:621) and "Invite again" (IP39:626) are the SAME endpoint —
  // a fresh seven-day invitation, the previous link dead. The API says so
  // itself (InvitationService::resend: "Also what the REVOKED row's 'Invite
  // again' calls"), and a revoked row cannot go through the invite endpoint,
  // which needs the whole form the modal collects. Only the bell line differs.
  const resendRow = useMutation({
    ...usersMutationOptions.resendLecturerInvitation(),
    onError: rowRefused,
  })

  const revokeRow = useMutation({
    ...usersMutationOptions.revokeLecturerInvitation(),
    onError: rowRefused,
  })

  const coursesQuery = useQuery({
    ...courseManagementQueryOptions.courses.list(),
    enabled: role !== null,
  })

  // What this person may set work on. Its own question, asked of the server:
  // the assessment builder needs offering ids, and being able to enter marks
  // for a course is not the same as being able to set work on it.
  const authorableQuery = useQuery({
    ...assessmentAuthoringQueryOptions.courses(),
    enabled: role !== null && !admin,
  })

  // The staff list reads the server now. It was a fixture, so a lecturer who
  // saved a paper watched three papers they had never set stay exactly where
  // they were.
  const authoredQuery = useQuery({
    ...assessmentAuthoringQueryOptions.list(),
    enabled: role !== null && !admin,
  })

  const [saveRefusal, setSaveRefusal] = useState<string | null>(null)

  /**
   * Saving a paper is three steps, and the order is the point: the assessment
   * exists first so each question can be gated on its own answer key as it
   * arrives, and publishing comes last so it is gated on the whole paper.
   * Doing it in one call would mean re-implementing both gates in the browser,
   * where they can be skipped.
   *
   * Not wrapped in a transaction, because there is no transaction to be had
   * across three HTTP calls. A failure part-way leaves a DRAFT holding the
   * questions that did land — which is recoverable and visible, and better
   * than losing the lecturer's typing to a rollback.
   */
  const savePaper = useMutation({
    mutationFn: async ({
      paper,
      courses,
    }: {
      paper: ComposedPaper
      courses: WireAuthorableCourse[]
    }) => {
      const offeringId = offeringFor(paper.course, courses)

      if (offeringId === null) {
        throw new Error(
          `${paper.course} is not one of your courses any more — pick another.`
        )
      }

      const created = await assessmentAuthoringApi.create({
        offeringId,
        kind: paper.kind,
        title: paper.title,
        timeLimitSeconds: timerSeconds(paper.timer),
        ...windowFor(paper.window),
      })

      for (const question of paper.questions) {
        await assessmentAuthoringApi.addQuestion(
          created.id,
          toNewQuestion(question)
        )
      }

      return paper.draft
        ? created
        : await assessmentAuthoringApi.publish(created.id)
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["assessments", "authored"] }),
  })

  /**
   * The draft whose "Publish" was pressed, and what the server said if it
   * refused it.
   *
   * The ROW rather than its id: bundle 67 ruling 42 (README45:1558-1559) puts
   * the control on the assessments-list DRAFT row behind one beat, and the
   * beat names the paper it was opened from — that row's own title, not a
   * second lookup into a list that is being refetched underneath it.
   */
  const [publishing, setPublishing] = useState<Assessment | null>(null)
  const [publishRefusal, setPublishRefusal] = useState<string | null>(null)

  /**
   * Publishing a paper that already exists — the list's act, not the
   * builder's.
   *
   * One call, because the gate is the server's: publishBlockers() answers for
   * the whole paper and the 422 it refuses with carries the reasons in words.
   * The same key `savePaper` invalidates, so the row that was published comes
   * back SCHEDULED from the server rather than being flipped here.
   */
  const publishPaper = useMutation({
    mutationFn: (a: Assessment) => assessmentAuthoringApi.publish(Number(a.id)),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["assessments", "authored"] }),
  })

  /**
   * The courses this lecturer may author on, with the offering each one is.
   *
   * The Lessons screen and the composer are drawn from it rather than from
   * the gradebook's codes: the courseware endpoints gate on the teaching
   * assignment (CoursewareService::requireTeaches, course_offering_lecturers)
   * and this list is that same table, while the gradebook's is entitlement to
   * MARK — a lecturer can have marks to enter on a course they no longer
   * teach. It is also the only list that carries an offering id, and every
   * one of these calls is addressed to an offering.
   */
  const authorable = authorableQuery.data ?? []

  /**
   * What this lecturer has written, one read per course they teach.
   *
   * The endpoint answers for one offering, so a screen that groups by course
   * asks once per course. The key is the one the composer and the
   * catalogue's expansion already use, which makes those a cache hit and
   * lets a single publish invalidate all three.
   */
  const lessonQueries = useQueries({
    queries: authorable.map((c) => ({
      ...coursewareQueryOptions.authored(c.offeringId),
      enabled: role !== null && !admin && view === "lessons",
    })),
  })

  /**
   * Every course's rows in one list, which is what the table groups.
   *
   * A course whose read has not answered contributes nothing rather than an
   * empty group: "0 lessons · 0 published" is a statement, and it would be
   * the wrong one for as long as the request takes.
   */
  const lessonRows = authorable.flatMap((c, i) => {
    const answered = lessonQueries[i]?.data

    return answered === undefined ? [] : toLessonRows(answered, c.code)
  })

  const [lessonRefusal, setLessonRefusal] = useState<string | null>(null)

  /**
   * The module this composer already wrote, if the attempt that wrote it went
   * on to fail.
   *
   * A refusal leaves the composer open with the lecturer's typing in it, and
   * the module chip they added still marked new — so a second press would
   * write the course a second module of that name, and the orphan is drawn to
   * students. Remembering the id it answered with makes the retry name it
   * instead. A ref rather than state because nothing renders from it and a
   * re-render mid-sequence would lose it.
   */
  const madeModule = useRef<MadeModule | null>(null)

  /**
   * Publishing a lesson is three calls, and the order is the server's: a new
   * module has to exist before a lesson can name it, and publishing is its
   * own verb gated on the pages having landed. `coursewareApi.publishDraft`
   * holds the sequence; this holds what the screen does with the answer.
   *
   * Nothing is prepended to a local list any more. The list is the server's
   * read, so the lesson appears because it was written — which is also why a
   * refusal now leaves the screen unchanged instead of showing a row that
   * exists nowhere.
   */
  const publishLesson = useMutation({
    mutationFn: async (draft: LessonDraft) => {
      if (draft.offeringId === null) {
        throw new Error(
          `${draft.course} is not one of your courses any more — pick another.`
        )
      }

      const offeringId = draft.offeringId

      return await coursewareApi.publishDraft(
        {
          offeringId,
          ...moduleToSend(
            {
              offeringId,
              moduleId: draft.moduleId,
              newModuleTitle: draft.moduleIsNew ? draft.module : null,
            },
            madeModule.current
          ),
          kind: lessonKindOf(draft.blocks),
          title: draft.title,
          blocks: draft.blocks.map(toNewLessonBlock),
        },
        (id) => {
          madeModule.current = { offeringId, title: draft.module, id }
        }
      )
    },
    onSuccess: () => {
      madeModule.current = null

      return qc.invalidateQueries({ queryKey: ["courseware", "authored"] })
    },
  })

  const catalogue = (coursesQuery.data?.data ?? []).map(toCatalogueRow)

  /**
   * The same catalogue, as the upload modal needs it.
   *
   * Two things the table's row has thrown away come back: the course's own id,
   * which is what the API resolves `courseId` to and what puts a course label
   * on the shelf row, and the platform level key behind "200L", which is the
   * target the upload is stored against. The level string itself is the
   * table's — read through the same mapper rather than reformatted here, so
   * the chip and the row cannot disagree about what level a course is.
   */
  const uploadCourses: UploadCourse[] = (coursesQuery.data?.data ?? []).map(
    (c) => ({
      id: c.id,
      code: c.code,
      level: toCatalogueRow(c).level,
      levelKey: levelKeyForNumericValue(c.level_value),
    })
  )

  /**
   * Which catalogue row is expanded.
   *
   * It lives here rather than in the table because the figures inside the
   * expansion are reads addressed to that course's OFFERING — how many lessons
   * are written on it, how many threads are open — and the table has no
   * offering to ask about. They were six values keyed on the course code until
   * now, so every course that was not the canvas's read the same six.
   *
   * One course at a time, which is one pair of requests rather than a pair per
   * row: the expansion is the only thing that shows them.
   */
  const [openCourse, setOpenCourse] = useState<string | null>(null)

  /**
   * The catalogue row whose "Assign lecturer" was pressed, or null.
   *
   * The row itself rather than its code: README45:1555 puts the control ON the
   * course row, and the modal it opens names the course it was opened from —
   * which is that row's own two cells, not a second lookup that could disagree
   * with them.
   */
  const [assignCourse, setAssignCourse] = useState<Course | null>(null)

  const openOffering = offeringFor(openCourse, authorableQuery.data ?? [])

  const openCoursewareQuery = useQuery({
    ...coursewareQueryOptions.authored(openOffering ?? 0),
    enabled: role !== null && !admin && openOffering !== null,
  })

  const openDiscussionsQuery = useQuery({
    ...discussionsQueryOptions.forOffering(openOffering ?? 0),
    enabled: role !== null && !admin && openOffering !== null,
  })

  // Two lists, opposite directions: what Qverse has told this institution,
  // and what the institution has told its students. The canvas shows them in
  // one feed with the notices first.
  const noticesQuery = useQuery({
    ...announcementsQueryOptions.notices(),
    enabled: role !== null,
  })
  // Whether this user may publish, and under which offices or courses. Asked
  // of the server rather than derived from the session's roles, so the
  // vocabulary and the permission rule each have one home — and so the
  // composer is never drawn for somebody whose Send would be refused.
  const officesQuery = useQuery({
    ...announcementsQueryOptions.offices(),
    enabled: role !== null,
  })
  const publisher = officesQuery.data?.canPublish === true

  // Whoever writes the institution's announcements reads the whole record,
  // drafts included. Everybody else reads what has actually gone out — which
  // includes heads of department, deans and directors: they reach this shell
  // as admins and were asking for the record they cannot have, so their
  // screen showed them only Qverse's notices and none of their own
  // institution's. Two queries rather than one with a switched key, so each
  // keeps its own cache entry and neither serves the other's rows after a
  // role change.
  const wholeRecord = admin && publisher
  const allAnnouncementsQuery = useQuery({
    ...announcementsQueryOptions.all({ limit: 50 }),
    enabled: role !== null && wholeRecord,
  })
  const publishedAnnouncementsQuery = useQuery({
    ...announcementsQueryOptions.ours({ limit: 50 }),
    enabled: role !== null && !wholeRecord,
  })

  const announcementFeed = toAnnouncementFeed(
    noticesQuery.data ?? [],
    (wholeRecord
      ? allAnnouncementsQuery.data
      : publishedAnnouncementsQuery.data
    )?.data ?? []
  )

  /**
   * The banner over the dashboard.
   *
   * The newest live notice from Qverse with a CRITICAL one pinned above the
   * rest (README ruling E), and nothing at all when there is none. What stood
   * here was a constant: one maintenance window, on every institution's
   * Overview, permanently — a sentence the estate could neither act on nor
   * get rid of.
   *
   * The feed above keeps showing a dismissed notice; only the banner drops
   * it. That is the split the server's own listing is built for.
   */
  const banner = bannerNotice(
    (noticesQuery.data ?? []).filter((n) => !dismissedNotices.includes(n.id))
  )

  /**
   * The ✕: a quiet dismissal with no confirm (ruling E).
   *
   * Recorded per reader on the server, so it is gone on this person's next
   * visit and still there for everybody else at the institution. A failed
   * write says so in the bell rather than silently — and the notice itself
   * comes back, because the optimistic hide is undone here. Without that
   * rollback the bell would report a failure the screen contradicts: the
   * server never recorded the dismissal, so the refetch below returns the
   * row with `dismissed: false`, but the id would stay in `dismissedNotices`
   * — which is cleared only on sign-out — and the banner would filter it out
   * for the rest of the session. A CRITICAL notice is exactly the one ruling
   * E pins so it cannot be missed; a dropped request must not be able to
   * suppress it.
   */
  const dismissNotice = useMutation({
    mutationFn: (id: number) => announcementsApi.dismissNotice(id),
    onError: (e, id) => {
      setDismissedNotices((ids) => ids.filter((x) => x !== id))
      setBell((n) => [
        {
          text: errorMessage(e, "That notice could not be dismissed."),
          when: "Just now",
        },
        ...n,
      ])
    },
    onSettled: () => void noticesQuery.refetch(),
  })

  /**
   * The bell's other half: this user's own notifications.
   *
   * Self-scoped server-side — there is no `userId` parameter, so nobody
   * reads anybody else's through it, an admin included — and IN_APP only,
   * which `NotificationController::index()` holds rather than this request
   * asking for it (ruling E). The same service the student app's bell reads.
   */
  const notificationsQuery = useQuery({
    ...notificationsQueryOptions.mine(20),
    enabled: role !== null,
    // THE CROSS-SCREEN SIGNAL. A student's message now raises a notice, and
    // without a poll here it was invisible until the page remounted — so a
    // lecturer marking a script would never learn a student had written.
    // This is the cheap read (20 rows, capped server-side), which is why it
    // is the one that runs from every screen rather than the inbox.
    refetchInterval: MESSAGES_POLL_MS,
    refetchIntervalInBackground: false,
  })

  // Media the institution can see. Any signed-in member may read it — a
  // lecturer's list is this same data narrowed by course, below.
  const mediaQuery = useQuery({
    ...institutionMediaQueryOptions.list(),
    enabled: role !== null,
  })
  // `.items`: the read's envelope also carries a `reason`, which only the
  // student shelf uses — staff are never narrowed to a level.
  const mediaItems = (mediaQuery.data?.items ?? []).map(toMediaItem)

  // The gradebook. Enabled for the role that actually sees it: Grading is
  // drawn for a lecturer, not an admin (`view === "grades" && !admin`), so
  // gating this on admin would fetch for the one person who never opens it
  // and never fetch for the one who does.
  //
  // Staff-only on the backend, where a student is refused: grades.read is
  // granted to the student role as well, so the permission alone would let
  // one student read the whole roster.
  const [gradeTerm, setGradeTerm] = useState<number | undefined>(undefined)
  const [gradeCourse, setGradeCourse] = useState("All")
  const [gradeSearch, setGradeSearch] = useState("")
  /** One-based, as the API counts pages. Every narrowing filter returns to it. */
  const [gradePage, setGradePage] = useState(1)

  /**
   * The term's own shape: which courses this reader holds, the schemes over
   * them, the terms to switch between, and the status tallies the Overview
   * reads.
   *
   * Deliberately asked for WITHOUT the roster's filters. `statusCounts`
   * narrows to `courseId` when one is sent (GradebookController::index), so
   * sharing one read with the roster would have let a course chip pressed on
   * the Grading screen quietly narrow a dashboard card whose own subtitle
   * says "your grade rows this term" — a count read outside the active
   * filter is the standing convention (README 527-528). `limit: 1` because
   * none of what this answers is a row: the aggregates, the schemes and the
   * tallies all describe the whole readable set.
   */
  const gradebookQuery = useQuery({
    ...gradebookQueryOptions.show({ semesterId: gradeTerm, limit: 1 }),
    enabled: role !== null,
  })

  const gradebook = gradebookQuery.data?.data

  /**
   * The course the chip names, as the server knows it.
   *
   * The chips come from the read's own course aggregate, so a chip always has
   * an id behind it; "All" has none and sends no parameter.
   */
  const gradeCourseId = (gradebook?.courses ?? []).find(
    (c) => c.courseCode === gradeCourse
  )?.courseId

  /**
   * The roster itself — one page of it.
   *
   * Course, search and page are all parameters of the read (README bundle 47:
   * a filter a screen applies is applied by the SERVER before its limit). The
   * course chip used to narrow the hundred rows one fetch carried, so past a
   * hundred enrolments a chip drew "No rows for this course yet." over a
   * roster that was simply on the next page.
   *
   * Lecturer-only, because Grading is: an admin's Results reads the approval
   * queue below instead.
   */
  const gradeRosterQuery = useQuery({
    ...gradebookQueryOptions.show({
      semesterId: gradeTerm,
      ...(gradeCourseId === undefined ? {} : { courseId: gradeCourseId }),
      search: gradeSearch,
      page: gradePage,
      limit: GRADEBOOK_PAGE_SIZE,
    }),
    enabled: role !== null && !admin,
  })

  const gradeRoster = gradeRosterQuery.data?.data
  const gradebookSchemes = gradeRoster?.schemes ?? {}
  const gradeRowsShown = (gradeRoster?.rows ?? []).map((r) =>
    toGradebookRow(r, gradebookSchemes)
  )
  const gradeRosterTotal = gradeRosterQuery.data?.meta.total ?? 0

  /**
   * The approval queue, which asks a different question from the roster.
   *
   * `?scope=approval` widens a head of department past their own teaching to
   * the departments they head, and a holder of grades.manage to the
   * institution; the server honours it only for grades.approve, so it is not
   * asked for without it. `status` is applied in SQL before the limit, and
   * the tallies that come back are computed outside it.
   *
   * It is made for grades.manage as well, without the scope parameter, and
   * for one reason: every figure the Results surface prints — the four stage
   * tiles and the APPROVED count the release button is gated on — comes from
   * this read's `statusCounts`. Gating the read on grades.approve alone put
   * the Release control out of reach of a registry reader holding
   * grades.manage and not grades.approve, whose whole job it is. The scope is
   * withheld because the server honours it only for grades.approve
   * (GradebookController::approvalScope); without it `readableOfferings`
   * falls back to the caller's own offerings, which for a registry reader
   * holding no lecturer record is the term entire, and `statusCounts` is
   * computed outside the status filter either way. The queue body stays
   * hidden for that reader because Results gates it on `canApprove`.
   */
  const approvalQuery = useQuery({
    ...gradebookQueryOptions.show({
      semesterId: gradeTerm,
      ...(mayApprove ? { scope: "approval" as const } : {}),
      status: "SUBMITTED",
      limit: APPROVAL_QUEUE_LIMIT,
    }),
    enabled: role !== null && admin && (mayApprove || mayRelease),
  })

  const approval = approvalQuery.data?.data
  const approvalRows = (approval?.rows ?? []).map((r) =>
    toGradebookRow(r, approval?.schemes ?? {})
  )
  // Posting an announcement. Created and published in one act, because the
  // composer's only control is "Send now" — a draft it cannot reach again
  // would be a row nobody could finish.
  const invalidateGradebook = () =>
    void qc.invalidateQueries({ queryKey: ["results", "gradebook"] })

  const approveMark = useMutation({
    mutationFn: gradebookWriteApi.approve,
    onSuccess: () => invalidateGradebook(),
  })

  const returnMark = useMutation({
    mutationFn: ({ gradeId, remarks }: { gradeId: number; remarks: string }) =>
      gradebookWriteApi.returnToLecturer(gradeId, remarks),
    onSuccess: () => invalidateGradebook(),
  })

  const releaseSemester = useMutation({
    mutationFn: gradebookWriteApi.releaseSemester,
    onSuccess: () => {
      invalidateGradebook()
      setBell((n) => [
        {
          text: "Semester results released — every approved mark is now visible to its student · each student is notified once",
          when: "Just now",
        },
        ...n,
      ])
    },
  })

  const sendAnnouncement = useMutation({
    mutationFn: (a: {
      title: string
      body: string
      audience: string[]
      sentAs: string | null
      sentAsCourseId: number | null
    }) =>
      announcementsApi
        .create({
          title: a.title,
          content: a.body,
          category: "general",
          audience: a.audience,
          sentAs: a.sentAs,
          sentAsCourseId: a.sentAsCourseId,
          isPublished: true,
        })
        .then((created) => ({ created, audience: a.audience })),
    onSuccess: ({ audience }) => {
      void qc.invalidateQueries({ queryKey: ["announcements"] })
      setBell((n) => [
        {
          text: `Announcement sent to ${courseList(audience)}`,
          when: "Just now",
        },
        ...n,
      ])
    },
  })

  // Clearing a failed upload. Admin-only server-side, so the control is only
  // handed to an admin here — a lecturer sees the failure and its reason but
  // does not clear it.
  const removeMedia = useMutation({
    mutationFn: institutionMediaApi.remove,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["institution", "media"] })
      setBell((n) => [
        {
          // Q57's line, with the straight quotes it is written in: copy is
          // design, and "improving" a quote mark while lifting is a
          // substitution (README:483-484, 536-537).
          text: `Removed failed upload — '${r.title}' · nothing was published`,
          when: "Just now",
        },
        ...n,
      ])
    },
  })

  const saveMark = useMutation({
    mutationFn: gradebookWriteApi.mark,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["results", "gradebook"] })
    },
  })

  // Q125: the written answers waiting on this person. Enabled for the role
  // that sees the grading view, so an admin does not fetch a lecturer's queue.
  const markingQuery = useQuery({
    ...markingQueryOptions.queue(),
    enabled: role !== null && !admin,
  })

  const markingRows = markingQuery.data ?? []

  // Which row's mark is in flight, so only its own button says "Saving…".
  const [markingBusy, setMarkingBusy] = useState<string | null>(null)

  const saveWrittenMark = useMutation({
    mutationFn: (v: { attemptId: number; questionId: number; score: number }) =>
      markingApi.score(v.attemptId, v.questionId, v.score),
    onSettled: () => {
      setMarkingBusy(null)
      void qc.invalidateQueries({ queryKey: ["assessments", "marking"] })
    },
  })

  /**
   * This lecturer's conversations with their own students.
   *
   * GATED ON THE MODULE, not on the view: `portalViewOpens("msgs", flags)`
   * passes the literal view key rather than the one being shown, so the rail
   * badge still reads from any screen while a school without the Messaging
   * add-on fires no request the API would 403. `!admin` stays — an admin has
   * no inbox here whatever the school has bought.
   *
   * POLLED ONLY WHILE THE INBOX IS ON SCREEN, the same condition the render
   * branch uses. See MESSAGES_POLL_MS: GET /messages is unpaginated, and the
   * cross-screen signal is the bell, which polls below.
   */
  const inboxPolls = view === "msgs" && !admin
  const messagesQuery = useQuery({
    ...messagesQueryOptions.inbox(),
    enabled: role !== null && !admin && portalViewOpens("msgs", flags),
    refetchInterval: inboxPolls ? MESSAGES_POLL_MS : false,
    refetchIntervalInBackground: false,
  })

  const [messageBusy, setMessageBusy] = useState<string | null>(null)

  const replyToStudent = useMutation({
    mutationFn: (v: { threadId: number; body: string }) => {
      const thread = (messagesQuery.data?.threads ?? []).find(
        (t) => t.id === v.threadId
      )

      if (thread === undefined) throw new Error("That conversation is gone.")

      /*
       * `reply`, NOT `send`, AND AN OFFICE THREAD IS WHY.
       *
       * This used to call `send(thread.offeringId, thread.counterpartId)`,
       * which asks the server to OPEN a conversation and therefore has to
       * name a course. Office threads reach this inbox today — the server
       * serves them to anybody holding the office — and they have no
       * offering, so a registrar answering a student got a refusal about
       * courses from a screen with no course on it.
       *
       * `POST /messages/{thread}` carries only the body and reads both sides
       * off the thread row, so it answers either kind without the caller
       * knowing which it has.
       */
      return messagesApi.reply(v.threadId, v.body)
    },
    onSettled: () => {
      setMessageBusy(null)
      void messagesQuery.refetch()
    },
    onError: (e: unknown) =>
      setBell(withServerReason(e, "That reply could not be sent.")),
  })

  const readMessageThread = useMutation({
    mutationFn: (threadId: number) => messagesApi.markRead(threadId),
    onSuccess: () => void messagesQuery.refetch(),
  })

  /**
   * The server's own words on a refusal.
   *
   * It says WHY — the thread is closed, the mark is more than it is out of,
   * somebody who posted is unscored — and a generic line would throw away
   * the only useful part.
   */
  const withServerReason =
    (e: unknown, fallback: string) => (n: { text: string; when: string }[]) => [
      {
        text: errorMessage(e, fallback),
        when: "Just now",
      },
      ...n,
    ]

  /**
   * The classes this lecturer has scheduled.
   *
   * `mine` answers both halves the canvas draws: what is still to come, and
   * then this semester's finished classes with the register's own figures on
   * them (W4-LIVE-BE-2). Older terms wait for a term selector.
   */
  const liveQuery = useQuery({
    ...liveQueryOptions.mine(),
    enabled: role !== null && !admin,
  })

  const scheduleClass = useMutation({
    mutationFn: (v: {
      offeringId: number
      title: string
      startsAt: string
      endsAt: string
      timezone: string
    }) => liveApi.schedule(v),
    onSuccess: () => void liveQuery.refetch(),
  })

  /**
   * The rows beside the sessions they were built from.
   *
   * The table draws `LiveClass`, which carries no id — it is a display row.
   * Entering needs the session's uuid, so the two are kept paired here rather
   * than by looking a title up again: two classes on one course can share a
   * title, and a host taken into the wrong room marks the wrong register.
   */
  const liveRows = (liveQuery.data ?? []).flatMap((session) => {
    const row = toStaffLiveClass(session)

    return row === null ? [] : [{ session, row }]
  })

  /**
   * The room the lecturer is holding a class in.
   *
   * The hook owns the SDK and the server calls; this page owns which class is
   * being held, because the room itself is told what it is rather than
   * looking it up.
   */
  const room = useHostRoom()
  const [held, setHeld] = useState<{ title: string; course: string } | null>(
    null
  )
  /**
   * The finished class whose register is open (Q20).
   *
   * The uuid comes from the row's own session rather than from a lookup by
   * title: two classes on one course can share a title, and the register of
   * the wrong class is the wrong evidence about the wrong students.
   */
  const [register, setRegister] = useState<{
    id: string
    course: string
    title: string
  } | null>(null)
  // The one beat before a room full of people is disconnected, and whether
  // the server refused it. The confirm stays open on a refusal: nothing
  // happened, and the answer belongs where the click was.
  const [endingClass, setEndingClass] = useState(false)
  const [endFailed, setEndFailed] = useState(false)
  /**
   * A room is already being opened.
   *
   * Entering is not idempotent — it mints a ticket and joins the SDK — and a
   * second click while the first is still in flight would join the same class
   * twice. A ref rather than state: the guard has to hold inside the click
   * that sets it, before React has rendered anything.
   */
  const entering = useRef(false)
  /** The same guard on the way out: one end per class, never two. */
  const ending = useRef(false)

  /**
   * The session closed under the host.
   *
   * Nothing in the room is true once that happens — the meta says LIVE since
   * you arrived, and the attendance window has shut — so the room comes down
   * rather than sitting there making claims. `end()` tears down on its own,
   * so this is the OTHER way a session closes: from the server, or from the
   * provider dropping it.
   */
  const roomStage = room.stage
  const leaveRoom = room.leave

  useEffect(() => {
    if (roomStage !== "ended") return

    setHeld(null)
    setEndingClass(false)
    setEndFailed(false)
    void leaveRoom()
  }, [roomStage, leaveRoom])

  /**
   * The threads on every course this lecturer teaches, one read per course.
   *
   * The endpoint answers for one offering, because a thread belongs to one.
   * It used to be asked for the FIRST of this lecturer's courses and no
   * other, so a thread opened on any of the rest — which the composer lets
   * you do — was invisible here and could never be scored or released. The
   * drawn table has no course picker to fix that with; it has a course
   * COLUMN, and the canvas's own rows span two codes.
   *
   * The key is the one the catalogue's expansion already uses, which makes
   * that a cache hit and lets one invalidation refresh both.
   */
  const discussionQueries = useQueries({
    queries: authorable.map((c) => ({
      ...discussionsQueryOptions.forOffering(c.offeringId),
      // The two screens that read them: the table itself, and the overview's
      // involvement card.
      enabled:
        role !== null && !admin && (view === "disc" || view === "overview"),
    })),
  })

  const discussions = mergeStaffDiscussions(
    authorable.map((c, i) => ({
      code: c.code,
      threads: discussionQueries[i]?.data,
    }))
  )

  /** Every course's threads again, after one of them has been written to. */
  const refreshDiscussions = () =>
    qc.invalidateQueries({ queryKey: ["discussions", "authored"] })

  const [discussionBusy, setDiscussionBusy] = useState<string | null>(null)

  const scoreDiscussion = useMutation({
    mutationFn: (v: { id: number; studentId: number; score: number }) =>
      discussionAuthoringApi.score(v.id, v.studentId, v.score),
    onSettled: () => {
      setDiscussionBusy(null)
      void refreshDiscussions()
    },
    onError: (e: unknown) =>
      setBell(withServerReason(e, "That mark could not be saved.")),
  })

  const releaseDiscussion = useMutation({
    mutationFn: (id: number) => discussionAuthoringApi.release(id),
    onSuccess: (progress) => {
      void refreshDiscussions()
      setBell((n) => [
        {
          text: `Scores recorded · ${progress.scored} student${progress.scored === 1 ? "" : "s"} · each sees their own score on the discussion`,
          when: "Just now",
        },
        ...n,
      ])
    },
    onSettled: () => setDiscussionBusy(null),
    onError: (e: unknown) =>
      setBell(withServerReason(e, "Those scores could not be released.")),
  })

  const startDiscussion = useMutation({
    mutationFn: (v: {
      offeringId: number
      title: string
      prompt: string
      isGraded: boolean
      points: number | null
      closesAt: string | null
    }) =>
      discussionAuthoringApi
        .create(v.offeringId, {
          title: v.title,
          prompt: v.prompt,
          isGraded: v.isGraded,
          points: v.points,
          closesAt: v.closesAt,
        })
        // Opened, not drafted: the builder's own button says "Open
        // discussion", so it goes in front of the cohort.
        .then((made) => discussionAuthoringApi.publish(made.id)),
    onSuccess: () => void refreshDiscussions(),
    onError: (e: unknown) =>
      setBell(withServerReason(e, "That discussion could not be opened.")),
  })

  const releaseAttempt = useMutation({
    mutationFn: (attemptId: number) => markingApi.release(attemptId),
    onSuccess: (_progress, attemptId) => {
      void qc.invalidateQueries({ queryKey: ["assessments", "marking"] })

      const row = markingRows.find((r) => r.attemptId === attemptId)

      // Bundle 50's own words. The line here was mine, written because the
      // canvas's promised a revise-and-resubmit that does not exist; this is
      // the replacement Design supplied. Both parts drop with their separator
      // where the row that raised this has already left the list.
      setBell((n) => [
        {
          text: [
            row?.courseCode ?? "",
            `${row?.student.name ?? "The paper"}'s paper released · they see their full mark the moment every written answer on it is marked`,
          ]
            .filter((part) => part !== "")
            .join(" — "),
          when: "Just now",
        },
        ...n,
      ])
    },
  })

  const submitCourse = useMutation({
    mutationFn: gradebookWriteApi.submitCourse,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["results", "gradebook"] })
      setBell((n) => [
        {
          // What the server actually did, not what was asked for — the
          // skipped count is the departed students it left alone.
          text: `${r.submitted} mark${r.submitted === 1 ? "" : "s"} submitted for approval${
            r.skipped > 0
              ? ` · ${r.skipped} departed-student draft${r.skipped === 1 ? "" : "s"} skipped`
              : ""
          }`,
          when: "Just now",
        },
        ...n,
      ])
    },
  })

  /**
   * The courses this lecturer actually teaches this term.
   *
   * MY_CODES was the canvas fixture's pair — "CSC 201", "CSC 305" — and this
   * institution's codes are CSC101, CSC102, GST101. Every lecturer surface
   * that narrowed by it narrowed to nothing on real data: the media shelf
   * rendered "No media of this type yet." over six items the API had just
   * returned. Q29 settled that codes are verbatim from the database, so the
   * narrowing has to read them from there too.
   *
   * The gradebook's course aggregate is that list — the offerings this reader
   * is on, for the selected term — and it is already fetched for exactly the
   * non-admin case these surfaces are drawn for.
   */
  const myCodes = admin ? [] : courseChips(gradebook?.courses ?? [])

  /**
   * The four reads behind the expanded course's figures.
   *
   * Null is "nobody has said yet" and reads as an em dash; an empty list is
   * "read, and there is nothing", which reads as a zero. The papers are
   * filtered out of the authored list already on hand rather than fetched
   * again — that list carries every paper this lecturer has set, and the
   * offering is what narrows it to this course.
   */
  const courseDetail = {
    enrolled:
      (gradebook?.courses ?? []).find((c) => c.courseCode === openCourse)
        ?.enrolledCount ?? null,
    lessons: openCoursewareQuery.data?.lessons ?? null,
    discussions: openDiscussionsQuery.data ?? null,
    papers:
      openOffering === null || authoredQuery.data === undefined
        ? null
        : authoredQuery.data.filter((a) => a.offeringId === openOffering),
  }

  /**
   * The preselected course, but only where the composer asking can act on it.
   *
   * The catalogue's rows are the courses this lecturer may MARK; the lesson,
   * live-class and discussion composers offer the ones they may SET WORK ON,
   * which the server gates on the teaching assignment and is a different list
   * — a lecturer can have marks to enter on a course they no longer teach.
   * Handing one of those in would open the composer on a course that is not
   * among its own chips, with a Save the server refuses. No course picked is
   * the honest state there.
   */
  const composerCourseHere = (authorableQuery.data ?? []).some(
    (c) => c.code === composerCourse
  )
    ? composerCourse
    : null

  /**
   * The media shelf this reader is drawn — everything for an admin, their own
   * courses' for a lecturer — uploaded-this-session first, per the README's
   * merge rule. The Media view draws it and the dashboard tile counts it, so
   * the figure and the shelf it points at cannot disagree.
   *
   * A session row is dropped from the server's half by id. It used to be
   * impossible for the two halves to hold the same item — the uploaded row was
   * invented client-side and carried a `pm{timestamp}` id no server row could
   * ever have — but an upload now returns the real row, and the next refetch
   * brings that same row back. Without this the shelf would show the lecture
   * twice and the dashboard would count it twice.
   */
  const mediaShelf = [
    ...uploaded,
    ...mediaItems.filter((m) => !uploaded.some((u) => u.id === m.id)),
  ].filter((m) => admin || myCodes.includes(m.course))

  /**
   * The same shelf as a source, or nothing yet.
   *
   * A lecturer's is narrowed by myCodes, so it is only a count once BOTH the
   * media and the gradebook that narrows it have answered — otherwise an
   * unanswered gradebook narrows six items to none and the tile says "0".
   */
  const myMediaSource =
    mediaQuery.data === undefined || gradebook === undefined ? null : mediaShelf

  const gradeTermLabel =
    gradebook?.semester === null || gradebook?.semester === undefined
      ? ""
      : `${gradebook.semester.sessionName ?? ""} · ${gradebook.semester.name}`.trim()

  // The platform's ledger for this institution. Admin-only.
  const billingQuery = useQuery({
    ...institutionBillingQueryOptions.ledger(),
    enabled: role !== null && admin,
  })
  const billingStats =
    billingQuery.data === undefined ? [] : toStats(billingQuery.data)
  const billingInvoices = (billingQuery.data?.invoices ?? []).map((i) =>
    toInvoice(i)
  )

  /**
   * The student payments held for a person to decide (bundle 66).
   *
   * A different ledger from the one above — the institution's own money, not
   * Qverse's — drawn on the same view because that is where the canvas puts
   * it (Institution Portal.dc.html:1351-1369).
   *
   * Gated on payments.manage, which is not the same set as the accounts that
   * reach this view: an admin shell is granted to STAFF, HOD, DEAN and
   * DIRECTOR too, and the endpoint refuses them. Which refusal it is decides
   * what is drawn — toHeldCard() holds that rule and its reasons — so the
   * status is read rather than `isError` alone: a 403 withholds the card, a
   * failure draws it empty-and-silent and says why in the bell.
   *
   * A 403 is not retried and a failure is retried once — retryHeldRead(),
   * which travels with the query options rather than sitting here, because
   * the app-wide default would otherwise spend four round-trips on a refusal
   * the first answer already gave (Providers.tsx).
   */
  const heldQuery = useQuery({
    ...heldPaymentsQueryOptions.list(),
    enabled: role !== null && admin,
  })
  const heldCard = toHeldCard(heldQuery)
  const heldRows: HeldRow[] | null = heldCard.rows

  /**
   * A queue that could not be read says so.
   *
   * Withholding the card on a failure would tell a bursar with held payments
   * — money already taken from payers who have been told their registry is
   * looking at it — that there is nothing held, by saying nothing at all.
   * The server's own words, through the same channel every other refusal on
   * this page uses.
   */
  useEffect(() => {
    if (!heldCard.failed) return

    setBell(
      withServerReason(
        heldQuery.error,
        "That held-payments queue could not be read."
      )
    )
    // The bell line is owed once per failed read, not once per render: the
    // error object is a new identity on every retry and would queue a line
    // each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldCard.failed])

  // The payment whose decision is with the server — an id, because the
  // controls it mutes are that row's and a second row can be decided while
  // the first is in flight. Each mutation clears only its own claim.
  const [heldBusy, setHeldBusy] = useState<number | null>(null)

  /**
   * "Accept as paid".
   *
   * The amount the confirm named is echoed back, so the write-off is taken
   * against the figure the person saw; the server re-reads the payment under
   * a row lock and refuses when anything about it has moved since. The
   * receipt quotes the server's own `writtenOffMinor` rather than the card's
   * arithmetic, and the queue is re-read either way — a refusal means the row
   * is not what it was, which is the one thing worth looking at again.
   */
  const acceptHeld = useMutation({
    mutationFn: (row: HeldRow) =>
      heldPaymentsApi.accept(row.paymentId, row.receivedMinor ?? 0),
    onSuccess: (answer, row) =>
      setBell((n) => [
        { text: acceptedNotice(row, answer.writtenOffMinor), when: "Just now" },
        ...n,
      ]),
    onError: (e) =>
      setBell(withServerReason(e, "That payment could not be accepted.")),
    onSettled: (_answer, _error, row) => {
      // Only the claim that is settling — clearHeldClaim() has the why.
      setHeldBusy((b) => clearHeldClaim(b, row.paymentId))
      void qc.invalidateQueries({ queryKey: heldPaymentsKeys.all })
    },
  })

  /**
   * "Mark refunded" (bundle 67 ruling 1, README:1450-1454; IP:3250-3253).
   *
   * The ruling made this action a RECORD of a refund the bursary takes at its
   * own bank or gateway, not a refund this platform performs, and the fee
   * goes "open again" rather than being re-issued (ruling 2). D-36(4)'s
   * two-verb control is struck: the endpoint is unchanged, but what it means
   * and what the control above it says are not.
   *
   * THE ANSWER IS READ FOR ONE THING ONLY — B222 §6's false case. The receipt
   * still quotes the row's own reference and fee name, which the card already
   * holds; what the answer supplies is whether the fee actually reopened and,
   * where it did not, which status the invoice kept.
   */
  const refundHeld = useMutation({
    mutationFn: (row: HeldRow) => heldPaymentsApi.refund(row.paymentId),
    /*
      B222 §6 — THE ANSWER IS READ NOW. It was discarded as `_answer`, which is
      why the bell said "the fee is open again" on a PAID, CANCELLED or WAIVED
      invoice where nothing was opened. Both operands were already on the wire
      and already typed; nothing new is served for this.
    */
    onSuccess: (answer, row) =>
      setBell((n) => [
        {
          text: refundedNotice(row, {
            feeReopened: answer.feeReopened,
            invoiceStatus: answer.invoice.status,
          }),
          when: "Just now",
        },
        ...n,
      ]),
    onError: (e) =>
      setBell(withServerReason(e, "That refund could not be recorded.")),
    onSettled: (_answer, _error, row) => {
      // Only the claim that is settling — clearHeldClaim() has the why.
      setHeldBusy((b) => clearHeldClaim(b, row.paymentId))
      void qc.invalidateQueries({ queryKey: heldPaymentsKeys.all })
    },
  })

  // The dashboard's own figures. Admin-only, like the surfaces it summarises.
  const overviewQuery = useQuery({
    ...institutionOverviewQueryOptions.figures(),
    enabled: role !== null && admin,
  })

  /**
   * Everything unanswerable until the request lands, which is what the tiles
   * render for a figure with no source anyway — so a dashboard mid-fetch says
   * "not measured yet" rather than a number it is about to replace.
   *
   * Two of them did not: the roll and the teaching-staff count are not
   * nullable on the wire, so the fallback's zeroes went through as figures —
   * "0" students on the roll and "0" · "all active" teaching staff, asserted
   * for as long as the request took and for good after it failed. Those two
   * tiles read the query's own answer (rollTile, teachingStaffTile) and
   * render the dash until it lands; the rest are null here and already dash
   * or drop on their own.
   */
  const overview = overviewQuery.data
  const figures = overview ?? {
    roll: { count: 0, joinedThisSession: null },
    teachingStaff: 0,
    coursesInCatalogue: null,
    activeThisWeek: null,
    mediaStorage: null,
    registrationCloses: null,
    academicSession: null,
  }

  /**
   * Both shells ask (PORTAL-07, README 409-410 and 429: Support belongs to
   * the lecturer nav as much as the admin's).
   *
   * The endpoint narrows the answer rather than the caller: an admin-shell
   * reader is served the institution's whole history, a lecturer only the
   * tickets they raised. So there is one request here and one list behind it,
   * and the role is not read a second time on this side to decide whether to
   * make it.
   */
  const ticketsQuery = useQuery({
    ...supportQueryOptions.tickets(),
    enabled: role !== null,
  })

  // The list endpoint strips messages, so a thread arrives only when a ticket
  // is opened. Until then the row renders without one, which is what the
  // canvas draws for a collapsed ticket anyway.
  const [openTicket, setOpenTicket] = useState<number | null>(null)
  const openTicketQuery = useQuery({
    ...supportQueryOptions.ticket(openTicket ?? 0),
    // Role-gated like every other read on the page, not on the opened ticket
    // alone: sign-out empties the cache, and an observer still enabled when
    // that happens asks the server again — with the bearer the tab still
    // holds — so the next person on the tab would be drawn the thread the
    // last one had open.
    enabled: role !== null && openTicket !== null,
  })

  /**
   * Every ticket on this page is a server row, in either shell. Raising one is
   * a real request, so there are no user-writes to merge over them — and
   * nothing is seeded behind a lecturer any more: a lecturer who has raised
   * nothing is drawn the empty list they actually have, not somebody else's
   * TKT-5102, and the refs the screen prints are refs the reply endpoint
   * answers to.
   */
  const serverTickets = (ticketsQuery.data ?? []).map((t) => {
    const row = toTicket(t)

    // Merge the opened ticket's thread over its list row rather than keeping
    // two sources for the same ticket.
    return openTicketQuery.data?.id === row.id
      ? toTicket(openTicketQuery.data)
      : row
  })

  /**
   * Everything this session put on the tab, gone — whether it was signed out
   * deliberately or ended on its own.
   *
   * One function for both, because they are the same act: the ruling attaches a
   * banner to one of them and not the other, and nothing else about the teardown
   * differs. A second, shorter version for the expiry is how the roll's search
   * term or a stranger's permission list survives an idle timeout and greets
   * whoever signs in next.
   *
   * The bearers are deliberately NOT cleared, which is exactly what this page's
   * Sign out has always done. /portal and /learn are served from the same
   * institution host and share one pair of localStorage keys, so clearing them
   * would sign a student out of a tab in the same browser that knows nothing
   * about it. The session itself is gone either way — this page keeps none
   * across a load, so the leftover bearer reaches no portal surface — and the
   * shared-origin question is one decision, not one this slice makes twice.
   */
  /*
   * STABLE IDENTITY, because the onUnauthorized effect below depends on it.
   * As a plain arrow this was a new function every render, so the effect
   * re-ran every render: it cleared the hook and re-registered it, and a
   * refusal arriving in that window reached nothing. Every value it touches is
   * already stable — the setters, `qc` and `cardsDispatch` — so there is no
   * stale closure to introduce by memoising it.
   */
  const endPortalSession = useCallback(() => {
    setRole(null)
    setMe("")
    // With the name, the identity: whoever signs in next is somebody else until
    // they have signed in, and a stale id here would make this session's kept
    // drafts look like theirs.
    setMeId("")
    setShells(NO_SHELLS)
    setView("overview")
    // The bell holds this session's receipts now, and a receipt names
    // what this person did — a payment accepted, a mark released, a
    // refusal they were given. None of it is the next person's to read,
    // and neither is what they waved off the top of the dashboard.
    setBell([])
    setDismissedNotices([])
    // The opened ticket closes with the session it was opened in. Its own
    // read is the one gate on the page that the role does not close on its
    // own, and an emptied cache under a still-open ticket is a request for
    // that thread again rather than nothing.
    setOpenTicket(null)
    // The roll's search box, its level chip and its page number are this
    // person's question, not the next person's. Left standing they would
    // greet whoever signs in next with a stranger's search term typed
    // into the box and a page number the new roll may not reach.
    setRollView(ROLL_START)
    // The import this registrar started is theirs. The run keeps running
    // — it is a queued job inside the institution — but the ref, the
    // modal and the run in hand go with the session that opened them.
    setImporting(false)
    setRollRef(null)
    setStartedRun(null)
    setGradePage(1)
    // The permission list belongs to the account that signed in, and the
    // next one is somebody else: left standing it would decide what the
    // first render after their sign-in draws.
    setPerms([])
    // Whoever signs in next is somebody else, and nothing this person was
    // shown is theirs to be drawn: the roll, but equally the gradebook,
    // the messages, the marking queue, the authored assessments, the
    // discussions and the support tickets, all of which the cache would
    // otherwise still hold (Providers.tsx keeps them fresh for two
    // minutes). The whole tab's cache goes.
    qc.clear()
    // Lands on an empty sign-in card, as /learn does: not the address
    // typed before a forgot trip.
    cardsDispatch({ type: "signOut" })
  }, [cardsDispatch, qc])

  /**
   * Which app's session the bearers in this tab belong to.
   *
   * /portal and /learn share this module and its two localStorage keys, so when
   * the server refuses to rotate a refresh token the refusal has to be written
   * under the right app's key — `qv-sx-portal` here. Only one of the two route
   * groups is ever mounted in a tab, so registering on mount and clearing on
   * unmount is enough to tell them apart.
   */
  useEffect(() => {
    setTabSessionApp("portal")

    return () => setTabSessionApp(null)
  }, [])

  /**
   * The portal's session, per the ruling (bundle 46 README §"Bundle 71"):
   * 12 hours from sign-in, 60 minutes idle, the warning at 58. Looser than the
   * console's because the work here is longer, and enforced at all because a
   * registry PC is shared — "so a shared registry PC doesn't stay signed in".
   *
   * `authed` is the role, which is this page's whole notion of a session: null
   * on the sign-in and forgot cards, set the moment a shell opens. So the
   * sign-in transition the hook watches for is exactly the arrival at a portal
   * screen, which is where a restored screen can be restored to.
   *
   * No `drafts` option. The portal's two composers — a reply to a student and a
   * fee amount — live inside cards several levels below this page, and each
   * names its own draft to the engine instead (`useSessionDraft`), scoped to the
   * thread or the fee it was typed against. Passing them up through here would
   * re-render the whole shell on every keystroke of a reply.
   */
  /**
   * THE SERVER'S REFUSAL, WHICH NOTHING ON THIS PAGE WAS READING.
   *
   * Every other link in this chain already existed. The effect below sets this
   * tab's session app to "portal"; `noteRefusedRefresh` writes a session-end
   * record for that app when a refresh is refused; `PortalSignIn` mounts
   * `SessionEndedBanner` to explain it. Only the consumer was missing — so the
   * record was written and never read, and the shell stayed signed-in with a
   * dead bearer.
   *
   * What that looked like: the bell polls notifications every
   * MESSAGES_POLL_MS from every screen, gated on `role !== null`. But `role`
   * is state set once when a shell opens — it records that a session existed,
   * not that a bearer is still good. So an expired session left this page
   * asking an authenticated endpoint on a cadence forever, 401 every time,
   * with no banner, no sign-in card and nothing in the interface to say why
   * the screen had quietly stopped updating.
   *
   * `/learn` has had this handler since bundle 71; this is the same shape. Two
   * deliberate differences: no drafts are gathered, because this page passes
   * no `drafts` option either — its composers name their own against the
   * thread or fee they were typed on — and the reason is left as the refusal
   * wrote it, since `endPortalSession` does not take one.
   *
   * GUARDED ON THE RECORD EXISTING, which is the only honest signal that a
   * refusal actually happened. A 401 on a request that never tried to refresh
   * — a wrong password at sign-in, most often — leaves no record, and must not
   * sign anybody out.
   */
  useEffect(() => {
    if (role === null) return

    apiClient.setHooks({
      onUnauthorized: () => {
        const refused = readSessionEnd("portal")
        if (refused === null) return

        // The refusal path cannot see which screen this tab is on: a request
        // failing in the background has no view. This fills that in, so the
        // sign-in card can return the registrar to where they were.
        writeSessionEnd("portal", {
          ...refused,
          view,
          where: portalScreenLabel(role, view),
          ...(meId === "" ? {} : { account: meId }),
        })

        endPortalSession()
      },
    })

    return () => apiClient.setHooks({ onUnauthorized: undefined })
  }, [endPortalSession, meId, role, view])

  const sx = useSessionTimeout({
    app: "portal",
    authed: role !== null,
    view,
    where: role === null ? null : portalScreenLabel(role, view),
    // Whose session this is, written into the record so the drafts it keeps can
    // be matched to the account that comes back for them.
    account: meId === "" ? null : meId,
    onEnd: endPortalSession,
    onRestore: (record) => {
      // "After sign-in the app RETURNS to that screen, with any open draft
      // restored" (README §"Bundle 71"). The view first, so the card that owns
      // a kept draft is the one that mounts; the drafts wait in the registry
      // until that card asks for them.
      //
      // BUT ONLY THIS ACCOUNT'S DRAFTS. The screen is a place and the role gate
      // below is the right gate for it; a draft is somebody's unsaved words,
      // and the device this ran on is shared — which is the ruling's own reason
      // for the 60-minute rule. Fee ids are institution-wide, so without this
      // the registrar whose session lapsed mid-edit on a fee hands their digits
      // to the bursar who signs in next on the same PC, pre-filled under the
      // bursar's name. Matched against the server's id and dropped otherwise, a
      // record carrying no id included: unknown is not a match.
      if (meId !== "" && record.account === meId) {
        seedSessionDrafts("portal", record.drafts)
      }

      // Only a screen THIS role can reach. The two shells draw different navs,
      // and the account signing in now need not be the one that was signed out
      // — a lecturer on the registry's machine after the registrar's session
      // lapsed would otherwise land on Billing, which their shell has no door
      // to and no way back from. `portalScreenLabel` answers over exactly the
      // role's own nav, which is that set.
      if (
        role !== null &&
        isPortalView(record.view) &&
        portalScreenLabel(role, record.view) !== null &&
        // And not a screen this INSTITUTION is known not to have. A module
        // switched off in the console between the sign-out and the sign-in
        // would otherwise be reopened by the back door, past a rail that no
        // longer draws a door to it.
        //
        // KNOWN not to have: this runs in the same render that first enables
        // the flags read, so `flags` is undefined here every time and a gate
        // demanding a definite "on" would refuse every gated screen always —
        // including at a school that owns the module, after a banner that
        // promised "you'll land back on {screen}". `portalRestoreOpens`
        // refuses on a definite off and on a module with no screens in this
        // build, and otherwise restores the view and lets the view's own gate
        // draw the isn't-enabled card when the answer arrives.
        portalRestoreOpens(record.view, flags)
      ) {
        setView(record.view)
      }
    },
  })

  /**
   * Settings' own two reads (Q26, product rule 6).
   *
   * Only the admin shell draws Settings, and the health read is admin-only on
   * the server, so neither is asked for until the screen that shows it is
   * open. The calendar read 404s at a school with no session yet — which is
   * why its card reads "—" from a failure rather than being told to retry.
   */
  const settingsOpen = view === "settings" && admin

  const calendarQuery = useQuery({
    ...academicCalendarQueryOptions.current(),
    // Session first, like every other read on this page: an observer still
    // enabled when sign-out empties the cache asks the server again, with the
    // bearer the tab still holds. `settingsOpen` implies a session too, but
    // the gate is written where every other one is written.
    enabled: role !== null && settingsOpen,
  })

  const integrationsQuery = useQuery({
    ...portalSettingsQueryOptions.integrations(),
    enabled: role !== null && settingsOpen,
  })

  /**
   * §32's primary contact — the school's own administrator, by name and work
   * email.
   *
   * GATED ON `settings.manage`, not merely on the screen. The Settings view
   * opens for six roles in the admin shell, and this read is the one that
   * carries a named staff member's work email, so the server refuses it
   * without that permission — asking unconditionally would 403 for the roles
   * that lack it on every open. The row simply reads "not recorded" for a
   * reader who cannot see it, which is the same thing it reads for a school
   * that has none.
   *
   * ITS OWN EXPRESSION rather than the literal the calendar and integrations
   * reads share, which Settings.test.ts pins at exactly two — and which would
   * be the wrong gate here anyway.
   */
  const primaryContactQuery = useQuery({
    ...portalSettingsQueryOptions.primaryContact(),
    enabled: role !== null && settingsOpen && mayManageSettings,
  })

  /**
   * The institution's own feature catalogue, for B176 §3's Feature access
   * card.
   *
   * GATED ON THE PERMISSION as well as the screen, which the other two
   * Settings reads are not. The Settings view opens for six roles in the
   * admin shell while `GET /portal-settings/registry` refuses without
   * `features.manage` — held by super_admin and admin alone — so asking
   * unconditionally would 403 for four of them on every open. The card draws
   * the server's own refusal when it does happen; this just stops it being
   * the normal case.
   *
   * The `enabled` expression is deliberately not the literal the other two
   * share: Settings.test.ts pins that string at exactly two occurrences, and
   * this read has a third condition anyway.
   */
  const registryQuery = useQuery({
    ...portalSettingsQueryOptions.registry(),
    // Session first, like every other read on this page — usersApi.test.ts
    // asserts it of all of them, and `settingsOpen` only implies a session.
    enabled: role !== null && settingsOpen && mayManageFeatures,
  })

  /**
   * Move one of the school's own switches.
   *
   * THE WHOLE MAP, because that is what the endpoint is built for: every
   * refusal in FeatureFlagController is decided on the switches a request
   * MOVES rather than the ones it names, so a school whose state the platform
   * left inconsistent can still save. The map is composed from the flags read
   * this page already holds, with the one key overridden.
   *
   * A refusal arrives as 400 with `fieldErrors` keyed by registry key. The
   * sentence is the server's and the card shows it verbatim — these are the
   * paid-add-on, retired, not-released and dependency sentences.
   */
  const [switchingFeature, setSwitchingFeature] = useState("")
  const switchFeature = useMutation({
    mutationFn: (v: { key: string; on: boolean }) =>
      portalSettingsApi.setFeatures({ ...(flags ?? {}), [v.key]: v.on }),
    onSettled: () => {
      setSwitchingFeature("")
      void qc.invalidateQueries({ queryKey: ["tenant", "features"] })
    },
  })

  if (role === null && cards.view === "fpw") {
    return (
      <PortalForgotPassword
        initialEmail={cards.fpwEmail}
        askSent={cards.expSent}
        placeholder={emailPlaceholder}
        onBack={() => {
          // Clears the forgot address (IP37:2218); the sign-in card comes
          // back with the address it had.
          cardsDispatch({ type: "back" })
        }}
      />
    )
  }

  if (role === null) {
    return (
      <PortalSignIn
        chrome={chrome}
        emailPlaceholder={emailPlaceholder}
        initialEmail={cards.signInEmail}
        onForgot={(email) => {
          // The typed address carries over to the forgot card (IP37:2219).
          cardsDispatch({ type: "forgot", email })
        }}
        onRenewed={(email) => {
          // Bundle 65 ruling 1: a fresh invitation asked for lands on the
          // Ask sent card with that address (IP42:2250).
          cardsDispatch({ type: "renewed", email })
        }}
        onSignIn={async (email, password) => {
          try {
            const user = await loginWithBackend({
              identifier: email,
              password,
            })
            // Both the primary role and the full list, since a lecturer who
            // also holds a staff role should reach the portal either way.
            // Nulls dropped rather than stringified: a role that could not be
            // established must be absent from the list, not the string "NULL"
            // in it. This gate stays ABOVE storeAuthTokens below.
            // portalRoleFor stays the access gate and names a single-shell
            // account's shell. A dual-role account opens the ADMIN shell
            // (D14 (c), README39:883-887) — see signInLanding.
            const shellsHeld = toPortalShells(user.portal)
            const landing = signInLanding(
              shellsHeld,
              portalRoleFor(
                [user.role, ...user.roles].filter((r) => r !== null)
              )
            )
            if (landing === null) {
              // Authenticating is not the same as belonging here; a student
              // with valid credentials still has no portal.
              return plainRefusal(
                "This account does not have portal access. Students use the student app."
              )
            }

            // Without this the bearer never reaches apiClient and every
            // authenticated request that follows answers 401 — silently, as an
            // empty list rather than an error.
            storeAuthTokens({
              accessToken: user.accessToken,
              refreshToken: user.refreshToken,
            })

            // A sign-in HERE is a new session, so the twelve hours start again
            // from this moment. The stored start is otherwise adopted rather
            // than overwritten — which is what lets a session resume instead of
            // being handed a fresh twelve — and this is the one place that can
            // tell a new session from a resumed one.
            clearSessionStart("portal")

            setMe(user.name.trim() !== "" ? user.name : email)
            // And who that is, for the session record: the server's id, which
            // is what a kept draft is matched against on the next sign-in.
            setMeId(user.id)
            // What the server says this account may do, before anything that
            // reads it is drawn.
            setPerms(user.permissions)
            // Before the role, so the pill and the shell it belongs to paint
            // in the same commit.
            setShells(shellsHeld)
            setView(landing.view)
            setRole(landing.role)
            return null
          } catch (e) {
            // Deliberately the same message for a wrong password and an
            // address with no account behind it. A deactivated account is
            // named, which the API only reveals after the password is right;
            // so are the limiter's 429 and a host with no school behind it.
            // The expired invitation also carries its fresh-invitation
            // action, for the address that was refused (bundle 64).
            return portalSignInOutcome(e, email)
          }
        }}
      />
    )
  }

  return (
    <PortalShell
      role={role}
      view={view}
      onNavigate={setView}
      identity={{
        // The institution's own record, the same chrome the sign-in cards
        // draw. The canvas's unilag name, host and "UL" are seed data.
        chrome,
        // Whoever signed in: their own name, or the address they signed in
        // with where the record carries none (setMe, above). The canvas's
        // "R. Osei" and "Dr. F. Adeyemi" are its demo accounts, and the
        // fallback put one of the two names — and its initials — on every
        // person in the estate.
        name: me,
      }}
      onSwitchRole={
        shells.dual
          ? () => {
              const next = otherShell(role)
              // The ruling's home, not the canvas's "overview" in both
              // directions: the lecturer shell opens on My courses.
              setView(shellHome(shells, next))
              // The other shell asks a different question of the roll — the
              // institution's whole register, or the students on the
              // offerings this person teaches — so it opens on an unfiltered
              // first page. Carried over, a search and a page number from the
              // admin shell would ask "My students" for page 5 of a roll of
              // three: the server answers with nothing, the table prints "No
              // students match these filters" under a footer that clamps
              // itself to "Page 1 of 1", and Prev walks back through empty
              // pages.
              setRollView(ROLL_START)
              // For the same reason, the gradebook opens on its first page:
              // the two shells read different rosters, and a page number from
              // one of them is answered with nothing by the other.
              setGradePage(1)
              setBell((n) => [
                { text: roleSwitchNotice(role), when: "Just now" },
                ...n,
              ])
              setRole(next)
            }
          : undefined
      }
      notices={portalBell(bell, notificationsQuery.data?.data ?? [])}
      badges={{
        // Same list the Support surface and the session panel count — the
        // canvas derives all three from one ticket list, so a badge cannot
        // disagree with the page it points at.
        support: serverTickets.filter((t) => t.status === "OPEN").length,
        ...(admin
          ? // Marks waiting on the head of department, from the same
            // whole-set tallies the Results surface itself reads — the
            // approval read's, so the badge counts the queue it points at
            // and not the offerings this person happens to teach, and a
            // badge that counted one page would understate it.
            { results: approval?.statusCounts?.SUBMITTED ?? 0 }
          : // Conversations with something unread in them, from the inbox the
            // Messages surface itself draws. The literal 2 badged every
            // lecturer in the estate with two messages they never had.
            { msgs: unreadThreads(messagesQuery.data?.threads) }),
      }}
      onSignOut={() => {
        // The ruling: "a sign-out in one tab signs out every tab". The engine
        // tells the other portal tabs and forgets the twelve-hour clock; the
        // teardown is this tab's own, and it is the same one an expiry runs.
        // Nothing is kept — a deliberate sign-out leaves no banner and no draft.
        sx.signOutEverywhere()
        endPortalSession()
      }}
      sessionWarning={sx}
      flags={flags}
    >
      {view === "overview" && (
        <Overview
          notice={banner === null ? null : noticeLine(banner)}
          onDismissNotice={() => {
            if (banner === null) return

            setDismissedNotices((ids) => [...ids, banner.id])
            dismissNotice.mutate(banner.id)
          }}
          stats={
            admin
              ? [
                  {
                    label: "Students on the roll",
                    ...rollTile(overview),
                    deltaTone: "accent",
                  },
                  {
                    label: "Active this week",
                    ...activeThisWeekFigure(figures),
                  },
                  {
                    label: "Teaching staff",
                    // Bundle 34: the lecturer row count. The canvas drew this
                    // count × 569, which it names as a demo device.
                    ...teachingStaffTile(
                      overview,
                      mergeStaffRows(invited, staff).some(
                        (l) => l.status === "INVITED"
                      )
                    ),
                  },
                  { label: "Media storage", ...storageFigure(figures) },
                ]
              : [
                  // Every lecturer figure was a literal, the same four shown
                  // to every lecturer in the estate: "2" courses, "2,140"
                  // students "across both", "6" media and "72%" engagement.
                  // They read the queries this page already runs now, and the
                  // one nothing measures says so (teaching.ts).
                  {
                    label: "My courses",
                    ...myCoursesTile(gradebook === undefined ? null : myCodes),
                  },
                  {
                    label: "My students",
                    ...myStudentsTile(gradebook?.courses ?? null),
                  },
                  { label: "My media", ...myMediaTile(myMediaSource) },
                  { label: "Engagement", ...ENGAGEMENT_TILE },
                ]
          }
          chartTitle={admin ? "School activity" : "My courses — activity"}
          // No measured series exists on either side yet, so neither draws
          // one. Bundle 34: real sign-ins and activity events when wired.
          chartSeed={null}
          sideTitle={admin ? "This session" : "My teaching"}
          sideRows={
            admin
              ? [
                  // Bundle 34: rows the institution cannot answer are OMITTED
                  // rather than dashed. A session panel is a list of facts, so
                  // a fact that does not exist has no row — unlike a tile,
                  // which holds its place in a fixed grid of four.
                  ...(figures.academicSession === null
                    ? []
                    : [
                        {
                          k: "Academic session",
                          v: figures.academicSession,
                        },
                      ]),
                  // Omitted outside a registration window: a past deadline is
                  // a fact about the past dressed as one about the future.
                  ...(figures.registrationCloses === null
                    ? []
                    : [
                        {
                          k: "Registration closes",
                          v: registrationLabel(figures.registrationCloses),
                          tone: "warn" as const,
                        },
                      ]),
                  ...(figures.coursesInCatalogue === null
                    ? []
                    : [
                        {
                          k: "Courses in catalogue",
                          v: figures.coursesInCatalogue.toLocaleString(),
                        },
                      ]),
                  {
                    k: "Open support tickets",
                    // The canvas counts its own ticket list; ours is the
                    // server's now, so this counts the real queue.
                    v: String(
                      serverTickets.filter((t) => t.status === "OPEN").length
                    ),
                    tone: "accent" as const,
                  },
                  // Platform health is omitted until the console exposes it —
                  // bundle 34. We have no source, and inventing a health state
                  // on a dashboard is the worst place to invent one.
                ]
              : // The same omission rule on this side. Three of the four drawn
                // rows named two fixture courses' engagement and a teaching
                // week nothing counts; only the transcode queue is a count of
                // rows (teachingSideRows).
                teachingSideRows(myMediaSource)
          }
          quickActions={
            admin
              ? [
                  {
                    label: "Invite a lecturer",
                    onClick: () => setView("lect"),
                  },
                  {
                    label: "Raise a support ticket",
                    onClick: () => {
                      setView("support")
                      setRaising(true)
                    },
                  },
                ]
              : [
                  {
                    label: "Announce to my students",
                    onClick: () => setView("announce"),
                  },
                  {
                    label: "Raise a support ticket",
                    onClick: () => {
                      setView("support")
                      setRaising(true)
                    },
                  },
                ]
          }
          engagement={
            admin
              ? // Bundle 34 drops the admin engagement row until it is
                // measured. Every figure in it was a literal — attendance
                // by faculty, discussion involvement, assessments in
                // flight — and a dashboard is the worst place to keep
                // invented numbers. The lecturer cards said "theirs are
                // real"; two of the three were three named classes and three
                // named threads nobody had opened, and they are derived or
                // dropped now (teachingEngagement).
                []
              : teachingEngagement(
                  discussions,
                  marksByStatus(gradebook?.statusCounts ?? {})
                )
          }
        />
      )}

      {view === "students" && (
        <StudentRoll
          students={roll}
          levels={levelChips(levelsQuery.data?.data)}
          total={rollTotal}
          view={rollView}
          onView={setRollView}
          loading={studentsQuery.isPending}
          /*
           * THREE READERS, THREE HEADINGS. B123 gives the bursary its own —
           * "Students · fees lookup", "Look a student up to see their invoices
           * — read-only; the registry keeps the roll" — and without it a
           * bursary officer fell through to the LECTURER's wording and was
           * told these were "My students", enrolled in courses they do not
           * teach.
           */
          title={
            bursary
              ? "Students · fees lookup"
              : admin
                ? "Student roll"
                : "My students"
          }
          sub={
            bursary
              ? "Look a student up to see their invoices — read-only; the registry keeps the roll"
              : admin
                ? "The register of record — status is derived from enrolment, never set by hand"
                : `Students enrolled in ${courseList(myCodes)}`
          }
          /*
           * No import for the bursary — B123's "no add, import or edit of
           * student records". It already resolves to undefined, because
           * `admin` is false for them; the condition is left as it is rather
           * than adding `&& !bursary`, which would read as though the two
           * could both be true.
           *
           * StudentRoll has no add or edit controls at all, so this is the
           * whole of that rule. If it ever gains them they must take the same
           * gate, and the roll stays the registry's.
           */
          onImport={
            admin && mayImportRoll ? () => setImporting(true) : undefined
          }
          /*
           * B126 §8's TA chip: "admins only". Gated on `staff.manage`, which
           * is the grant the endpoint checks — NOT `users.manage`, which gates
           * the import above. B126 gives this to the registry as a capability
           * grant, and the two are different powers: correcting a matric
           * number is not appointing a question moderator for 24,000 students.
           *
           * Withheld rather than disabled, the same way the import is, so a
           * session that would be refused is not offered the control.
           */
          onMarkTeachingAssistant={
            admin && perms.includes("staff.manage")
              ? async (matric, next) => {
                  const student = studentsQuery.data?.data?.find(
                    (s) => s.matric_number === matric
                  )

                  if (student === undefined) return

                  await usersApi.setStudentTeachingAssistant(student.id, next)
                  await studentsQuery.refetch()

                  // B126 §8: "with a toast". The bell is this portal's toast.
                  setBell((n) => [
                    {
                      text: next
                        ? `${matric} marked as a teaching assistant`
                        : `${matric} is no longer a teaching assistant`,
                      when: "Just now",
                    },
                    ...n,
                  ])
                }
              : undefined
          }
        />
      )}

      {importing && (
        <ImportRollDialog
          // The run is the page's, not the modal's: closing this window does
          // not stop the import, and the poll above is what keeps that true.
          run={rollRun}
          onStarted={(started) => {
            setStartedRun(started)
            setRollRef(started.ref)
          }}
          onForget={() => {
            setStartedRun(null)
            setRollRef(null)
          }}
          onClose={() => setImporting(false)}
          onNotice={(text) =>
            setBell((n) => [{ text, when: "Just now" }, ...n])
          }
          // Unreadable file, refused preview and failed run have no drawn
          // cards yet (README 1237-1238). They are said here, where this page
          // says its refusals, in the server's own words where it gave any.
          onRefused={(e, fallback) => setBell(withServerReason(e, fallback))}
        />
      )}

      {/*
        THE FLAG-GATED MODULES (START_HERE §5 step 1).

        A module this institution does not have answers with the drawn
        isn't-enabled card, not a 404 and not a blank frame — Accommodation at
        IP:1501-1506, Instalments at IP:1961. Admin-only, like the nav entries
        they stand in for: neither view is in the lecturer's shell.

        THE OTHER HALF OF THIS BRANCH IS `portalViewOpens`, NOT `!this`. An
        unknown flag — the read in flight, or failed — draws NEITHER this card
        nor the module: the card's first line is a sentence about what this
        institution owns, and the module is a screen for a school that owns it.
        `PORTAL_SURFACE_BUILT` — this app's half of the surface gate — is the
        second half of that condition and keeps the rail and this seam from
        drawing a door to an empty room. It is per-app because all seven
        accommodation tabs here are drawn while the student app draws one of
        its seven states, and one bit could not say both.
      */}
      {admin &&
        portalShowsNotEnabled(view, flags) &&
        (() => {
          const notice = portalModuleNotice(view, chrome?.school ?? "")

          // Null on a host whose school did not resolve: the heading is a
          // sentence about THIS institution, and the portal's rule is to draw
          // no identity rather than one that is not this one (chromeFor).
          return notice === null ? null : (
            <ModuleNotEnabled
              notice={notice}
              onRaiseTicket={(ticket) => {
                // IP:4047 — the card's button opens the Support composer with
                // the ticket already written.
                setTicketDraft(ticket)
                setView("support")
                setRaising(true)
              }}
            />
          )
        })()}

      {/*
        ACCOMMODATION & HOSTELS (B75), the staff side.

        Admin-only and flag-gated, like the nav entry it stands behind: the
        branch above draws the isn't-enabled card when the institution does
        not have the module, and this draws the module when the flag is a
        DEFINITE on and this build has the screens. The surface is
        self-contained — it owns its own reads and writes, as `FeeSchedule`
        does — so what the page hands it is the session's permission strings
        and the two reporters every other surface gets.
      */}
      {view === "acc" && admin && portalViewOpens(view, flags) && (
        <Accommodation
          school={chrome?.school ?? ""}
          canManage={perms.includes("accommodation.manage")}
          canManageResidents={perms.includes("accommodation.residents.manage")}
          canManageMaintenance={perms.includes(
            "accommodation.maintenance.manage"
          )}
          canManageRequests={perms.includes("accommodation.requests.manage")}
          canManageMoney={perms.includes("accommodation.money.manage")}
          onNotice={(text) =>
            setBell((n) => [{ text, when: "Just now" }, ...n])
          }
          /*
           * THE SERVER'S WORDS, OR DESIGN'S, OR NONE. `drawn` arrives only
           * from the one act whose refusal the canvas wrote a sentence for
           * (js:425); every other refusal speaks for itself, and one that
           * carries no words puts no line on the bell at all. That silence is
           * reported as a design gap — the accommodation canvas draws no
           * failure state — and is not papered over with a sentence this app
           * made up.
           */
          onRefused={(e, drawn) => {
            const said = drawn ?? serverWords(e)

            if (said !== null)
              setBell((n) => [{ text: said, when: "Just now" }, ...n])
          }}
          onRaiseTicket={(ticket) => {
            setTicketDraft(ticket)
            setView("support")
            setRaising(true)
          }}
        />
      )}

      {view === "billing" && admin && (
        // IP:1359-1360 stacks the billing column, and bundle 68's fee
        // schedule is the FIRST card in it — above the held queue and the
        // ledger, both of which Billing draws. The column's own spacing is
        // the drawn one, which is also the gap Billing already stacks its
        // two cards at.
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <FeeSchedule
            // Reading what the institution charges is fees.read and deciding
            // it is fees.manage; an account with only the first reads the
            // schedule and is offered no Edit on it (README:1633).
            canManage={perms.includes("fees.manage")}
            onNotice={(text) =>
              setBell((n) => [{ text, when: "Just now" }, ...n])
            }
            onRefused={(e, fallback) => setBell(withServerReason(e, fallback))}
          />
          <Billing
            stats={billingStats}
            invoices={billingInvoices}
            loading={billingQuery.isPending}
            held={heldRows}
            heldLoading={heldQuery.isFetching}
            heldFailed={heldCard.failed}
            heldBusy={heldBusy}
            onAcceptHeld={(row) => {
              setHeldBusy(row.paymentId)
              acceptHeld.mutate(row)
            }}
            onRefundHeld={(row) => {
              setHeldBusy(row.paymentId)
              refundHeld.mutate(row)
            }}
          />
        </div>
      )}

      {settingsOpen && (
        /* Every card is a read now: the institution's own record, its
           calendar, its level registry — where Postgraduate lands after the
           years, having no year of study of its own — and the same health
           checks the console drawer's Integrations card reads (Q26). */
        <Settings
          tenant={tenant}
          primaryContact={primaryContactQuery.data}
          levels={settingsLevels(levelsQuery.data?.data)}
          calendar={calendarQuery.data}
          checks={integrationsQuery.data}
          checksLoading={integrationsQuery.isPending}
          checksError={healthRefusal(
            integrationsQuery.error,
            integrationsQuery.isError
          )}
          registry={registryQuery.data}
          registryError={healthRefusal(
            registryQuery.error,
            registryQuery.isError
          )}
          flags={flags}
          short={chrome?.short ?? ""}
          onSwitchFeature={
            mayManageFeatures
              ? (key, on) => {
                  setSwitchingFeature(key)
                  switchFeature.mutate({ key, on })
                }
              : undefined
          }
          switching={switchingFeature}
          switchError={featureSwitchRefusal(
            switchFeature.error,
            switchFeature.isError
          )}
        />
      )}

      {view === "msgs" && !admin && portalViewOpens(view, flags) && (
        <Messages
          threads={(messagesQuery.data?.threads ?? []).map(toStaffThread)}
          sending={messageBusy}
          onOpen={(id) => readMessageThread.mutate(Number(id))}
          onReply={(id, body) => {
            setMessageBusy(id)
            replyToStudent.mutate({ threadId: Number(id), body })
          }}
        />
      )}

      {view === "grades" && !admin && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Above the roster, per Q125's bundle-34 placement. */}
          <MarkingQueue
            rows={markingRows}
            saving={markingBusy}
            loading={markingQuery.isPending}
            failed={markingQuery.isError}
            onRetry={() => void markingQuery.refetch()}
            onSave={(row, score) => {
              setMarkingBusy(`${row.attemptId}:${row.questionId}`)
              saveWrittenMark.mutate({
                attemptId: row.attemptId,
                questionId: row.questionId,
                score,
              })
            }}
            onRelease={(row) => releaseAttempt.mutate(row.attemptId)}
          />

          <Grading
            rows={gradeRowsShown}
            total={gradeRosterTotal}
            page={gradePage}
            onPage={setGradePage}
            courses={gradebook?.courses ?? []}
            caps={schemeCaps(gradebookSchemes)}
            terms={gradebook?.terms ?? []}
            termLabel={gradeTermLabel}
            termReadOnly={gradebook?.termReadOnly ?? false}
            search={gradeSearch}
            // Every narrowing returns to the first page: another search, or
            // another course, is another roster, and page 3 of the last one
            // is answered with nothing while the footer clamps itself to
            // "Page 1 of 1" and Prev walks back through empty pages.
            onSearch={(q) => {
              setGradeSearch(q)
              setGradePage(1)
            }}
            course={gradeCourse}
            onCourse={(c) => {
              setGradeCourse(c)
              setGradePage(1)
            }}
            onTerm={(id) => {
              setGradeTerm(id)
              setGradePage(1)
              // Another term is another course list, and a code from the last
              // one has no id in this one: the chip would stay lit over a
              // roster the server never narrowed.
              setGradeCourse("All")
            }}
            // The promise is returned, not swallowed: Grading reads a
            // rejection as "this mark did not land" and lets the same value
            // be sent again the next time the cell is left.
            onMark={(row, field, value) =>
              saveMark.mutateAsync({
                studentId: row.studentId,
                courseId: row.courseId,
                semesterId: row.semesterId,
                ...(field === "ca" ? { caScore: value } : { examScore: value }),
              })
            }
            onSubmitCourse={(courseId) =>
              submitCourse.mutate({
                courseId,
                semesterId: gradebook?.semester?.id ?? 0,
              })
            }
            saving={saveMark.isPending || submitCourse.isPending}
            loading={gradeRosterQuery.isPending}
          />
        </div>
      )}

      {view === "results" && admin && (
        <Results
          rows={approvalRows}
          // Null rather than {} while nothing has measured them: the strip
          // then says "—" instead of claiming a queue of zero to a reader
          // whose read has not answered, failed, or was never made.
          counts={approval === undefined ? null : approval.statusCounts}
          termLabel={gradeTermLabel}
          // The term is one term, whichever read answered for it: a reader
          // who may not make the approval read still sees whether this
          // term's results are out.
          releasedAt={
            approval?.semester?.resultsReleasedAt ??
            gradebook?.semester?.resultsReleasedAt ??
            null
          }
          canApprove={mayApprove}
          canRelease={mayRelease}
          // A disabled query stays `pending` for ever, so the reader who may
          // not make this read would otherwise watch a skeleton that never
          // resolves. It tracks the read's own gate, so the tiles read "—"
          // rather than a measured-looking zero while the read is out.
          loading={(mayApprove || mayRelease) && approvalQuery.isPending}
          failed={approvalQuery.isError}
          onRetry={() => void approvalQuery.refetch()}
          onApprove={(r) => {
            if (r.gradeId !== null) approveMark.mutate(r.gradeId)
          }}
          onReturn={(r, reason) => {
            if (r.gradeId !== null) {
              returnMark.mutate({ gradeId: r.gradeId, remarks: reason })
            }
          }}
          onRelease={() => {
            const id = approval?.semester?.id ?? gradebook?.semester?.id

            if (id !== undefined) releaseSemester.mutate(id)
          }}
          busy={
            approveMark.isPending ||
            returnMark.isPending ||
            releaseSemester.isPending
          }
        />
      )}

      {view === "assess" && !admin && (
        <Assessments
          assessments={(authoredQuery.data ?? []).map((a) =>
            toAssessmentRow(a, authorableQuery.data ?? [])
          )}
          onOcr={() => setOcrOpen(true)}
          onNew={() => {
            setComposerCourse(null)
            setFromOcr([])
            setBuilding(true)
          }}
          // Ruling 42's publish. Pressing the row only ASKS — opening the beat
          // clears whatever the last refusal said, so a second draft is never
          // opened under the first one's words.
          onPublish={(a) => {
            setPublishRefusal(null)
            setPublishing(a)
          }}
          publishing={publishing}
          publishFailure={publishRefusal}
          onPublishCancel={() => {
            setPublishing(null)
            setPublishRefusal(null)
          }}
          onPublishConfirm={(a) =>
            publishPaper.mutate(a, {
              // Closing is the receipt. The row it was taken on comes back
              // from the server as SCHEDULED, which is the one statement worth
              // making — a bell line here would be copy nobody drew.
              onSuccess: () => setPublishing(null),
              // The server's own words. publishBlockers() names every reason
              // the paper cannot go out — a question worth no points, a window
              // that closes before it opens — and the beat stays open holding
              // them, because a refusal is owed where the click was.
              onError: (e: unknown) =>
                setPublishRefusal(
                  errorMessage(
                    e,
                    "That could not be published just now — try again."
                  )
                ),
            })
          }
        />
      )}

      {ocrOpen && (
        <OcrQuestions
          onClose={() => setOcrOpen(false)}
          onAccept={(questions, text) => {
            setComposerCourse(null)
            setFromOcr(questions)
            setOcrOpen(false)
            setBuilding(true)
            setBell((n) => [{ text, when: "Just now" }, ...n])
          }}
        />
      )}

      {building && (
        <AssessmentBuilder
          // The courses this person may actually set work on, from the server.
          // The gradebook's codes were the nearest list to hand and are not the
          // same question — a lecturer can have marks to enter on a course they
          // no longer teach, and offering one of those here would draw a
          // control whose Save is refused.
          courses={(authorableQuery.data ?? []).map((c) => c.code)}
          initialQuestions={fromOcr}
          saving={savePaper.isPending}
          refusal={saveRefusal}
          onClose={() => {
            setBuilding(false)
            setSaveRefusal(null)
          }}
          onSave={(paper, text) => {
            setSaveRefusal(null)
            savePaper.mutate(
              { paper, courses: authorableQuery.data ?? [] },
              {
                onSuccess: () => {
                  setBell((n) => [{ text, when: "Just now" }, ...n])
                  setBuilding(false)
                  setFromOcr([])
                },
                // The server's own words. It gates publishing on every choice
                // question having an answer key and NAMES the ones that do
                // not, so repeating "could not save" would throw away the only
                // part of the message worth reading.
                onError: (e: unknown) =>
                  setSaveRefusal(
                    errorMessage(
                      e,
                      "That could not be saved just now — try again."
                    )
                  ),
              }
            )
          }}
        />
      )}

      {view === "disc" && !admin && (
        <Discussions
          discussions={discussions}
          onStart={() => {
            setComposerCourse(null)
            setStarting(true)
          }}
          busy={discussionBusy}
          onScore={(id, studentId, score) => {
            setDiscussionBusy(id)
            scoreDiscussion.mutate({ id: Number(id), studentId, score })
          }}
          onRelease={(id) => {
            setDiscussionBusy(id)
            releaseDiscussion.mutate(Number(id))
          }}
        />
      )}

      {starting && (
        <StartDiscussion
          // The courses this lecturer may author on — the teaching assignment
          // the server gates the create on, as the live-class composer's list.
          // A chip from the gradebook's list, which is entitlement to MARK,
          // could name a course with no offering to open the thread on.
          courses={(authorableQuery.data ?? []).map((c) => c.code)}
          initialCourse={composerCourseHere}
          onClose={() => setStarting(false)}
          onStart={(input, text) => {
            // The picked course's own offering, and the picked day as 23:59
            // WAT — not the first course this lecturer teaches, which opened
            // every thread in front of that one cohort whichever chip was
            // pressed.
            const made = toNewDiscussion(input, authorableQuery.data ?? [])

            if (made === null) {
              setBell(
                withServerReason(null, "That discussion could not be opened.")
              )
              setStarting(false)

              return
            }

            startDiscussion.mutate(made, {
              // The receipt waits for the server: it says the discussion is
              // open, which is only true once it is created and published.
              onSuccess: () =>
                setBell((n) => [{ text, when: "Just now" }, ...n]),
            })
            setStarting(false)
          }}
        />
      )}

      {view === "lessons" && !admin && (
        <LessonContent
          lessons={lessonRows}
          // The courses this lecturer may author on, which is what the
          // courseware endpoints gate against — see `authorable`.
          courses={authorable.map((c) => c.code)}
          // The course list is the first of the reads: with no answer to it
          // there is nothing to ask per course, so the table is in flight
          // until it lands too.
          loading={
            authorableQuery.isLoading || lessonQueries.some((q) => q.isLoading)
          }
          failed={
            authorableQuery.isError || lessonQueries.some((q) => q.isError)
          }
          onRetry={() => {
            void authorableQuery.refetch()
            lessonQueries.forEach((q) => void q.refetch())
          }}
          // Opened from the Lessons screen rather than from a course row, so
          // it opens on no course — not on whichever one the catalogue was
          // last expanded at.
          onCreate={() => {
            setComposerCourse(null)
            setLessonRefusal(null)
            setCreating(true)
          }}
        />
      )}

      {creating && (
        <CreateLesson
          courses={authorable}
          initialCourse={composerCourseHere}
          saving={publishLesson.isPending}
          refusal={lessonRefusal}
          onClose={() => {
            setCreating(false)
            setLessonRefusal(null)
            // The composer's typing goes with it, so the next one opens on a
            // module chip that has not been written yet.
            madeModule.current = null
          }}
          onPublish={(draft, text) => {
            setLessonRefusal(null)
            publishLesson.mutate(draft, {
              // The receipt waits for the server: it says the lesson is live
              // for enrolled students, which is only true once all three
              // calls have landed.
              onSuccess: () => {
                setBell((n) => [{ text, when: "Just now" }, ...n])
                setCreating(false)
              },
              // The server's own words. It names what it would not take — a
              // module on another course, a media item this institution
              // cannot use, a course this lecturer no longer teaches — and
              // repeating a generic line would throw that away.
              onError: (e: unknown) =>
                setLessonRefusal(
                  errorMessage(
                    e,
                    "That could not be published just now — try again."
                  )
                ),
            })
          }}
        />
      )}

      {view === "live" && !admin && (
        <LiveClasses
          classes={liveRows.map((r) => r.row)}
          onSchedule={() => {
            setComposerCourse(null)
            setScheduling(true)
          }}
          onEnter={async (index) => {
            const picked = liveRows[index]

            // One arrival at a time: a second click before the first join
            // answers would mint a second ticket and join the class twice.
            if (picked === undefined || entering.current) return null

            entering.current = true
            setEndingClass(false)
            setEndFailed(false)

            try {
              await room.enter(picked.session.id)

              // Read in the same tick the promise settles — the refs carry
              // the refusal before React has re-rendered with it.
              if (room.errorRef.current !== null) {
                return {
                  status: room.statusRef.current,
                  message: room.errorRef.current,
                }
              }

              const course = picked.session.courseCode ?? ""

              setHeld({ title: picked.row.title, course })
              // Arriving is the act that flips the class LIVE and opens the
              // attendance window (D7a) — the receipt says so (IP:2457), the
              // same as the two exits do.
              setBell((n) => [
                { text: enteredRoomNotice(course), when: "Just now" },
                ...n,
              ])
              // The table behind the room would otherwise still say
              // SCHEDULED on the way out.
              void liveQuery.refetch()

              return null
            } finally {
              entering.current = false
            }
          }}
          onOpenRegister={(index) => {
            const picked = liveRows[index]

            if (picked === undefined) return

            setRegister({
              id: picked.session.id,
              course: picked.session.courseCode ?? "",
              title: picked.row.title,
            })
          }}
        />
      )}

      {/* The register of a finished class, over the table it was opened from.
          Closing it re-asks `mine`, because a correction moves the row's own
          present/total behind it. */}
      {register !== null && (
        <RegisterPanel
          session={register}
          onClose={() => {
            setRegister(null)
            void liveQuery.refetch()
          }}
          onNotice={(text) =>
            setBell((n) => [{ text, when: "Just now" }, ...n])
          }
        />
      )}

      {/* The room, over everything, for as long as the host is in it. */}
      {held !== null && room.stage !== null && (
        <HostRoom
          title={held.title}
          courseCode={held.course}
          hostName={room.hostName}
          stage={room.stage}
          alone={room.alone}
          people={room.participants}
          micOn={room.micOn}
          cameraOn={room.cameraOn}
          selfVideoOn={room.selfVideoOn}
          onToggleMic={room.toggleMic}
          onToggleCamera={room.toggleCamera}
          onLeave={() => {
            const notice = leftRoomNotice(held.course)

            setHeld(null)
            setEndingClass(false)
            setEndFailed(false)
            void room.leave().then(() => {
              setBell((n) => [{ text: notice, when: "Just now" }, ...n])
            })
          }}
          confirmingEnd={endingClass}
          endFailed={endFailed}
          onEndAsk={() => {
            setEndFailed(false)
            setEndingClass(true)
          }}
          onEndCancel={() => {
            setEndingClass(false)
            setEndFailed(false)
          }}
          onEndConfirm={() => {
            // One end per class. The second call would find the session
            // already torn down, answer false and tell a lecturer whose class
            // ended cleanly that nothing changed.
            if (ending.current) return

            // Counted before the end, because ending the class empties the
            // room — the receipt names who WAS in it.
            const notice = endedClassNotice(
              held.course,
              room.participants === null ? null : room.participants.length
            )

            ending.current = true
            void room
              .end()
              .finally(() => {
                ending.current = false
              })
              .then((ended) => {
                if (!ended) {
                  // The server refused, so nothing happened: the class is
                  // still live, and the confirm says so where the click was.
                  setEndFailed(true)

                  return
                }

                setEndingClass(false)
                setHeld(null)
                setBell((n) => [{ text: notice, when: "Just now" }, ...n])
                // The row moves to ENDED (Q18) — `mine` stops answering it.
                void liveQuery.refetch()
              })
          }}
          playerRef={room.playerRef}
        />
      )}

      {scheduling && (
        <ScheduleLiveClass
          // The courses this lecturer may author on, which is the teaching
          // assignment — not the gradebook's list, which is entitlement to
          // MARK and a different question. The server gates on
          // course_offering_lecturers either way, so the wrong list here is a
          // 403 the lecturer cannot act on.
          courses={(authorableQuery.data ?? []).map((c) => c.code)}
          initialCourse={composerCourseHere}
          host=""
          onClose={() => setScheduling(false)}
          onSchedule={(c) => {
            const offeringId = offeringFor(c.course, authorableQuery.data ?? [])
            // The picker hands up an ISO day, a WAT time and a length; the
            // server stores two real instants.
            const at = toSchedule(c)

            if (offeringId === null || at === null) {
              setBell(
                withServerReason(null, "That class could not be scheduled.")
              )
              setScheduling(false)

              return
            }

            scheduleClass.mutate(
              { offeringId, title: c.title, ...at },
              {
                // The receipt waits for the server: it says the class is on
                // the students' list, which is only true once it is stored.
                onSuccess: () =>
                  setBell((n) => [
                    {
                      text: scheduledReceipt(c.course, c.when),
                      when: "Just now",
                    },
                    ...n,
                  ]),
                onError: (e) =>
                  setBell(
                    withServerReason(e, "That class could not be scheduled.")
                  ),
              }
            )
            setScheduling(false)
          }}
        />
      )}

      {view === "support" && (
        <Support
          tickets={serverTickets}
          loading={ticketsQuery.isPending}
          onOpen={(ref) =>
            setOpenTicket(serverTickets.find((t) => t.ref === ref)?.id ?? null)
          }
          onNew={() => setRaising(true)}
          onReply={async (ref, text) => {
            // Every row the screen drew came out of this same list, so the
            // lookup answers for all of them — in either shell. The guard is
            // the type's, not a case: the silent return it used to cover was
            // a lecturer replying to a seeded ticket that existed nowhere but
            // the browser, and there is no seed behind this screen now.
            const id = serverTickets.find((t) => t.ref === ref)?.id

            if (id === undefined) return

            await supportApi.reply(id, text)
            await Promise.all([
              ticketsQuery.refetch(),
              openTicketQuery.refetch(),
            ])
          }}
        />
      )}

      {raising && (
        <NewTicket
          initial={ticketDraft}
          /*
           * B126 §7: a bursary officer picks from four categories and has
           * their subject prefixed. Everybody else sends no category and the
           * API defaults it, exactly as before.
           */
          role={role}
          onClose={() => {
            setRaising(false)
            setTicketDraft(null)
          }}
          onRaise={async ({ subject, body, category }) => {
            // Bundle 30 removed the priority chips: the platform team sets
            // priority when they pick a ticket up, which is what the endpoint
            // already did. With nothing left for it to discard, raising a
            // ticket is a real request rather than a session-local one.
            // `category` is undefined for every role but the bursary, and
            // the endpoint defaults it to GENERAL — so this one call serves
            // both without a branch.
            const created = await supportApi.raise({ subject, body, category })
            await ticketsQuery.refetch()

            setBell((n) => [
              {
                text: `Ticket ${created.reference} raised — the platform team has it and will set its priority`,
                when: "Just now",
              },
              ...n,
            ])
            setRaising(false)
            setTicketDraft(null)
          }}
        />
      )}

      {view === "announce" && (
        <Announcements
          // A lecturer sees the platform notices and a shorter tail of what
          // has gone out; an admin sees the institution's whole record.
          //
          // No sent-this-session list any more: posting refetches, so the
          // server's own rows are the record. Keeping a local copy beside them
          // would mean a row could appear twice, or linger after a failure.
          items={admin ? announcementFeed : announcementFeed.slice(0, 4)}
          sub={
            admin
              ? "Platform notices first, then yours — students see only what you send"
              : "Platform notices and what has gone to your students"
          }
          composeSub={
            admin
              ? "To students, by level — delivered in-app; no student email leaves the platform"
              : `Only your own students — ${courseList(myCodes)} cohorts`
          }
          audiences={admin ? LEVELS : myCodes}
          // From the server, per sender. An empty list draws no chip row —
          // the honest state for anyone the organisation chart cannot place.
          offices={officesQuery.data?.offices ?? []}
          // A tutor speaks as one of their courses instead. The server sends
          // whichever list applies and the other comes back empty.
          courses={officesQuery.data?.courses ?? []}
          // Design's rule (Q67): any role the composer is drawn for must be a
          // role the send accepts. Heads of department, deans, directors and
          // lecturers all reach this screen and none of them may publish, so
          // all four were being offered a composer whose Send is refused.
          // Withheld until the server says otherwise, which is the same
          // treatment upload takes.
          composerAvailable={publisher}
          onSend={({ title, body, audience, sentAs, sentAsCourseId }) =>
            sendAnnouncement.mutate({
              title,
              body,
              audience,
              sentAs,
              sentAsCourseId,
            })
          }
        />
      )}

      {view === "media" && (
        <MediaLibrary
          // The shelf the dashboard tile counts (mediaShelf): uploaded-this-
          // session first, then the server's, narrowed to a lecturer's own
          // courses on the client — a server-side "own courses" scope would
          // drop every estate-wide item, which is the defect this surface
          // just fixed.
          items={mediaShelf}
          title={admin ? "Media library" : "My media"}
          sub={
            admin
              ? "Everything delivered to your students — by the platform on your behalf, or uploaded here"
              : `Media for ${courseList(myCodes)} — uploads are credited to you`
          }
          // Putting a lecture on the shelf is a write, and the route is
          // admin-only server-side (POST /institution/media carries
          // `role:admin`, exactly as the removal below does) — so the control
          // is only handed to an admin here. A lecturer offered an upload the
          // server refuses is a button that cannot work. Whether a lecturer
          // should be able to upload their own is a real question, and the
          // API's own docblock says it is Design's rather than one to settle
          // by leaving the gate open.
          onUpload={
            UPLOAD_AVAILABLE && admin ? () => setUploading(true) : undefined
          }
          onRemove={admin ? (m) => removeMedia.mutate(m.id) : undefined}
        />
      )}

      {uploading && (
        <UploadMedia
          courses={
            admin
              ? uploadCourses
              : uploadCourses.filter((c) => myCodes.includes(c.code))
          }
          isAdmin={admin}
          // The shelf credits the person who uploaded, which is whoever is
          // signed in — the sub-line above already promises "uploads are
          // credited to you".
          by={me}
          onClose={() => setUploading(false)}
          onUploaded={(item, text) => {
            setUploaded((v) => [item, ...v])
            setBell((n) => [{ text, when: "Just now" }, ...n])
          }}
          // Over-limit is a card inside the modal; every other refusal is
          // said here, where this page says its refusals. The server's own
          // sentence carries the reason — the course is not in this school's
          // catalogue, the file type is not one the shelf takes, there is
          // nowhere to keep a file yet — and the fallback only speaks when
          // the server gave no words of its own.
          onRefused={(e) =>
            setBell(withServerReason(e, "That upload could not be saved."))
          }
        />
      )}

      {view === "courses" && (
        <CourseCatalogue
          courses={
            admin
              ? catalogue
              : catalogue.filter((c) => myCodes.includes(c.code))
          }
          // Two reads stand between a lecturer and their rows, not one. The
          // list is `coursesQuery`; WHICH of its rows are theirs is `myCodes`,
          // and that comes off the gradebook (:1445). While the gradebook is
          // unanswered — or forever, if it failed — `myCodes` is [], the
          // filter above yields nothing, and with `loading` false the
          // catalogue prints ruling 42's "No courses assigned yet — your admin
          // assigns them from the catalogue." at a lecturer who may well have
          // courses, sending them to their registry over a read in flight.
          //
          // The guard is this page's settled answer to that bug class, twice
          // over: the media shelf at :1510 and the "My courses" tile at :1971
          // both withhold until `gradebook !== undefined` for exactly this
          // reason. Here it withholds by staying in the drawn loading state
          // the catalogue already has.
          loading={
            coursesQuery.isPending || (!admin && gradebook === undefined)
          }
          title={admin ? "Course catalogue" : "My courses"}
          sub={catalogueSub(admin, catalogue.length)}
          footer={catalogueFooter(admin)}
          isAdmin={admin}
          myCodes={myCodes}
          open={openCourse}
          onOpen={setOpenCourse}
          detail={courseDetail}
          // No onImport. "Import courses (CSV)" uploaded nothing and pushed a
          // notification promising a validation report that was never coming;
          // the only course import in the estate is the console's
          // POST /platform/tenants/{tenant}/courses/import, which an
          // institution's own admin cannot reach. Withheld rather than
          // disabled, as the media upload is — pass onImport again when a
          // tenant-side endpoint exists.
          actionsFor={(c) => [
            // README45:1555 (bundle 67 ruling 42): "Assign lecturer: control
            // on the course row (admin)". One control, and only this one: the
            // five in the other branch are the LECTURER's teaching actions,
            // drawn in a row the canvas opens only for `!isAdmin && mine`
            // (IP:3073 gates the toggle; IP:3078-3085 is the five). An admin's
            // row never opened before this slice, so none of them has ever
            // been offered to an admin — drawing them here would be five
            // controls nobody drew, on top of the one that was ruled.
            ...(admin
              ? [
                  {
                    label: ASSIGN_LECTURER,
                    run: () => setAssignCourse(c),
                  },
                ]
              : [
                  {
                    label: "Create lesson",
                    // Every one of these carries the course whose row it was pressed
                    // in (IP:3078-3085). They ignored it until now, so a lecturer
                    // who opened CSC 305 and pressed "Create lesson" was asked which
                    // course they meant.
                    run: () => {
                      setComposerCourse(c.code)
                      setView("lessons")
                      setCreating(true)
                    },
                  },
                  {
                    label: "Schedule live class",
                    run: () => {
                      setComposerCourse(c.code)
                      setView("live")
                      setScheduling(true)
                    },
                  },
                  {
                    label: "New quiz or exam",
                    run: () => {
                      setComposerCourse(c.code)
                      setView("assess")
                      setFromOcr([])
                      setBuilding(true)
                    },
                  },
                  {
                    label: "Start discussion",
                    run: () => {
                      setComposerCourse(c.code)
                      setView("disc")
                      setStarting(true)
                    },
                  },
                  {
                    label: "Open gradebook",
                    run: () => {
                      setGradeCourse(c.code)
                      setView("grades")
                    },
                  },
                ]),
          ]}
        />
      )}

      {view === "lect" && admin && (
        <TeachingStaff
          lecturers={mergeStaffRows(invited, staff)}
          canInvite={mayInviteLecturer}
          loading={tutorsQuery.isPending}
          busy={busyRow}
          failedRow={failedRow}
          onInvite={() => setInviting(true)}
          onResend={(row) => {
            rowPressed(row.id, RESEND)
            resendRow.mutate(row.id, {
              onSuccess: (res) =>
                rowAnswered(
                  toStaffRow(res.data),
                  rowResendNotice(
                    "resend",
                    res.data.user.email,
                    res.invitationSent
                  )
                ),
            })
          }}
          onRevoke={(row) => {
            rowPressed(row.id, REVOKE)
            revokeRow.mutate(row.id, {
              onSuccess: (res) =>
                rowAnswered(
                  toStaffRow(res.data),
                  revokedNotice(res.data.user.email)
                ),
            })
          }}
          onInviteAgain={(row) => {
            rowPressed(row.id, INVITE_AGAIN)
            resendRow.mutate(row.id, {
              onSuccess: (res) =>
                rowAnswered(
                  toStaffRow(res.data),
                  rowResendNotice(
                    "reinvite",
                    res.data.user.email,
                    res.invitationSent
                  )
                ),
            })
          }}
        />
      )}

      {assignCourse !== null && (
        <AssignLecturer
          course={assignCourse}
          // The same rows the Lecturers screen draws (:2974), not a second
          // read of them: the modal must not be able to offer somebody the
          // table says does not work here, or miss somebody it says does.
          lecturers={mergeStaffRows(invited, staff)}
          onClose={() => setAssignCourse(null)}
        />
      )}

      {inviting && (
        <InviteLecturer
          onClose={() => setInviting(false)}
          onInvited={(lecturer, text) => {
            setInvited((v) => [lecturer, ...v])
            setBell((n) => [{ text, when: "Just now" }, ...n])
            // The invited row is a real row: refetch so the list draws the
            // API's copy of it (mergeStaffRows keeps it drawn once).
            void qc.invalidateQueries({ queryKey: usersKeys.tutors.all })
          }}
          onNotice={(text) =>
            setBell((n) => [{ text, when: "Just now" }, ...n])
          }
        />
      )}
    </PortalShell>
  )
}
