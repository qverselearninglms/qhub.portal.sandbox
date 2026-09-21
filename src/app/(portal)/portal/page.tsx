"use client"

import { useEffect, useReducer, useState } from "react"

import { errorMessage } from "@/lib/api-error"
import { Overview, useNotice } from "@/modules/portal/components/Overview"
import { Announcements } from "@/modules/portal/components/Announcements"
import { CourseCatalogue } from "@/modules/portal/components/CourseCatalogue"
import { NewTicket } from "@/modules/portal/components/NewTicket"
import { Support } from "@/modules/portal/components/Support"
import { Settings } from "@/modules/portal/components/Settings"
import { Billing } from "@/modules/portal/components/Billing"
import {
  catalogueFooter,
  catalogueSub,
  toCatalogueRow,
} from "@/modules/portal/data/courses"
import {
  activeThisWeekFigure,
  registrationLabel,
  rollFigure,
  storageFigure,
} from "@/modules/portal/data/overview"
import { toAnnouncementFeed } from "@/modules/portal/data/announcements"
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
  mergeStaffRows,
  replaceRow,
  revokedNotice,
  rowResendNotice,
  toStaffRow,
  type StaffRow,
} from "@/modules/portal/data/lecturers"
import { levelsPresent, toRollStudent } from "@/modules/portal/data/students"
import { courseManagementQueryOptions } from "@/services/courseManagementApi"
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
  toNewDiscussion,
  toStaffDiscussion,
} from "@/modules/portal/data/discussions"
import { toStaffThread } from "@/modules/portal/data/messages"
import { messagesApi, messagesQueryOptions } from "@/services/messagesApi"
import { institutionBillingQueryOptions } from "@/services/institutionBillingApi"
import {
  heldPaymentsApi,
  heldPaymentsKeys,
  heldPaymentsQueryOptions,
} from "@/services/heldPaymentsApi"
import {
  institutionMediaApi,
  institutionMediaQueryOptions,
} from "@/services/institutionMediaApi"
import { institutionOverviewQueryOptions } from "@/services/institutionOverviewApi"
import { supportApi, supportQueryOptions } from "@/services/supportApi"
import {
  usersKeys,
  usersMutationOptions,
  usersQueryOptions,
} from "@/services/usersApi"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Messages } from "@/modules/portal/components/Messages"
import { Grading } from "@/modules/portal/components/Grading"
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
import { CreateLesson } from "@/modules/portal/components/CreateLesson"
import { LessonContent } from "@/modules/portal/components/LessonContent"
import { LiveClasses } from "@/modules/portal/components/LiveClasses"
import {
  scheduledReceipt,
  toSchedule,
  toStaffLiveClass,
} from "@/modules/portal/data/live"
import { liveApi, liveQueryOptions } from "@/services/liveApi"
import { ScheduleLiveClass } from "@/modules/portal/components/ScheduleLiveClass"
import { MediaLibrary } from "@/modules/portal/components/MediaLibrary"
import { UploadMedia } from "@/modules/portal/components/UploadMedia"
import { InviteLecturer } from "@/modules/portal/components/InviteLecturer"
import { PortalShell } from "@/modules/portal/components/PortalShell"
import { PortalForgotPassword } from "@/modules/portal/components/PortalForgotPassword"
import { PortalSignIn } from "@/modules/portal/components/PortalSignIn"
import {
  plainRefusal,
  portalSignInOutcome,
  SIGNED_OUT,
  signedOutCards,
} from "@/modules/portal/data/auth"
import { StudentRoll } from "@/modules/portal/components/StudentRoll"
import { TeachingStaff } from "@/modules/portal/components/TeachingStaff"
import {
  LESSONS,
  LEVELS,
  TICKETS,
  type MediaItem,
  type BuilderQuestion,
  type Lesson,
} from "@/modules/portal/seed"
import {
  portalRoleFor,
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
import { loginWithBackend, storeAuthTokens } from "@/lib/auth/backendAuth"
import { staffEmailPlaceholder, useTenantChrome } from "@/lib/tenant/chrome"

/**
 * The institution portal, from the bundle 25 canvas.
 *
 * Two roles share one shell. The canvas decides the role from a demo sign-in
 * whose password is not checked; production has real authentication, so the
 * role here comes from a query parameter until this is wired to the session —
 * `?role=lect` for the lecturer. Lifting the canvas's own login would have put
 * a sign-in form that authenticates nobody in front of a real institution.
 */

const NOTICE =
  "Scheduled maintenance Sunday 02:00–04:00 WAT — the portal pauses for up to two hours; nothing is lost."

const BELL = [
  {
    text: "Qverse delivered new media to CSC 201 — visible to 200L now",
    when: "Today · 09:12",
  },
  {
    text: "Platform maintenance window announced for Sunday 02:00 WAT",
    when: "28 Aug",
  },
  {
    text: "Ticket TKT-5102 — Qverse support replied",
    when: "Yesterday · 16:05",
  },
]

/**
 * Upload is withheld, not disabled (Q39).
 *
 * The canvas draws a file pick and a progress bar that runs to completion,
 * and there is no upload endpoint behind either — a bar that reaches 100%
 * with nothing uploaded is the same false completion as a button that says it
 * wrote a mark. Design chose withheld over disabled: the control does not
 * occupy the slot until the transport exists. Flip this and pass onUpload
 * again when it does.
 */
const UPLOAD_AVAILABLE = false

export default function PortalPage() {
  // Null until a session exists. The role comes from that session's roles —
  // never from the address typed at sign-in.
  const [role, setRole] = useState<PortalRole | null>(null)
  const [me, setMe] = useState("")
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
  const { notice, dismiss } = useNotice(NOTICE)
  const [inviting, setInviting] = useState(false)
  // Lecturers invited in this session sit above the seeded staff, as the
  // canvas concatenates lcMade ahead of its seed.
  const [invited, setInvited] = useState<StaffRow[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploaded, setUploaded] = useState<MediaItem[]>([])
  const [raising, setRaising] = useState(false)
  // Seed only, and only for a lecturer — support is admin-only on the
  // backend, so their request is never made. An admin sees server rows.
  const tickets = TICKETS
  const [scheduling, setScheduling] = useState(false)
  const [creating, setCreating] = useState(false)
  const [lessons, setLessons] = useState<Lesson[]>(LESSONS)
  const [starting, setStarting] = useState(false)
  const [building, setBuilding] = useState(false)
  const [ocrOpen, setOcrOpen] = useState(false)
  // Questions handed from an OCR pass into the builder it opens.
  const [fromOcr, setFromOcr] = useState<BuilderQuestion[]>([])
  const [bell, setBell] = useState(BELL)

  const admin = role === "admin"

  // Declared here rather than beside its first mutation: three separate
  // blocks below invalidate through it, and the earliest of them is the
  // lecturer rows'.
  const qc = useQueryClient()

  // The roll is real. It stays enabled only while a session exists, so the
  // sign-in screen never fires a request nobody is authorised to make. For a
  // lecturer it is "My students": the server bounds it to the offerings they
  // teach, and it is its own cache entry, so the whole roll an admin shell read
  // earlier in this tab is never what it draws (students.roll).
  const studentsQuery = useQuery({
    ...usersQueryOptions.students.roll(admin, { limit: 100 }),
    enabled: role !== null,
  })
  // The list endpoint answers with a { data, total } envelope, not an array.
  const roll = (studentsQuery.data?.data ?? []).map(toRollStudent)

  const tutorsQuery = useQuery({
    ...usersQueryOptions.tutors.list({ limit: 100 }),
    enabled: role !== null && admin,
  })
  const staff = (tutorsQuery.data?.data ?? []).map(toStaffRow)

  // The row whose invitation call is out. One at a time is enough: the
  // controls it disables are that row's, and nothing stops a second row being
  // acted on while the first is in flight — which is why this is an id and
  // not a boolean.
  const [busyRow, setBusyRow] = useState<number | null>(null)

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
   * Nothing is drawn for a failure here (bundle 60 REVOKED rules "toast-free
   * inline states, drawn with the rows"; IP39 draws only the successes), so
   * nothing is said. What IS done is refetch: the common refusal is 409
   * INVITATION_NOT_PENDING, which means the row on screen is stale — the
   * person set their password while the list sat open — and redrawing it from
   * the API replaces a control that cannot work with the state that is true.
   */
  const rowRefused = () => {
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
  const catalogue = (coursesQuery.data?.data ?? []).map(toCatalogueRow)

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

  // Media the institution can see. Any signed-in member may read it — a
  // lecturer's list is this same data narrowed by course, below.
  const mediaQuery = useQuery({
    ...institutionMediaQueryOptions.list(),
    enabled: role !== null,
  })
  const mediaItems = (mediaQuery.data ?? []).map(toMediaItem)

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

  const gradebookQuery = useQuery({
    ...gradebookQueryOptions.show({
      semesterId: gradeTerm,
      search: gradeSearch,
      limit: 100,
    }),
    // Both surfaces read it: Grading for a lecturer, Results for an admin.
    // One status derivation feeds both, so approving on Results is what turns
    // the lecturer's row APPROVED rather than a second source of truth.
    enabled: role !== null,
  })

  const gradebook = gradebookQuery.data?.data
  const gradebookSchemes = gradebook?.schemes ?? {}
  const gradebookRows = (gradebook?.rows ?? []).map((r) =>
    toGradebookRow(r, gradebookSchemes)
  )
  // The course filter stays client-side: the whole term is fetched in one page
  // and the chips come from the server's own course list, so pressing one
  // cannot remove the others the way a server-side course filter would.
  const gradeRowsShown = gradebookRows.filter(
    (r) => gradeCourse === "All" || r.course === gradeCourse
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
          text: `Removed failed upload — “${r.title}” · nothing was published`,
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

  /** This lecturer's conversations with their own students. */
  const messagesQuery = useQuery({
    ...messagesQueryOptions.inbox(),
    enabled: role !== null && !admin,
  })

  const [messageBusy, setMessageBusy] = useState<string | null>(null)

  const replyToStudent = useMutation({
    mutationFn: (v: { threadId: number; body: string }) => {
      const thread = (messagesQuery.data?.threads ?? []).find(
        (t) => t.id === v.threadId
      )

      if (thread === undefined) throw new Error("That conversation is gone.")

      // The student is the other person in the thread, and the server works
      // out which side is which from who is asking.
      return messagesApi.send(thread.offeringId, thread.counterpartId, v.body)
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
   * Which course's discussions are on screen.
   *
   * A thread belongs to an offering, and the drawn table has no course
   * picker of its own — so this is the first course this lecturer may set
   * work on, and the surface shows that one. A picker is Design's to draw;
   * inventing one here would be a control nobody asked for.
   */
  const discussionOfferingId =
    (authorableQuery.data ?? []).at(0)?.offeringId ?? null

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
   * `mine` answers SCHEDULED and LIVE only, so this table is upcoming-and-live
   * rather than the past-and-future one the canvas draws. The history half has
   * no endpoint behind it — empty rather than the five invented classes the
   * seed showed every lecturer in the estate.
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
   * The threads on the course this lecturer is looking at.
   *
   * Per offering, because a thread belongs to one — the seed was a flat list
   * of two, the same two for every lecturer in the estate.
   */
  const discussionsQuery = useQuery({
    ...discussionsQueryOptions.forOffering(discussionOfferingId ?? 0),
    enabled: role !== null && !admin && discussionOfferingId !== null,
  })

  const discussions = (discussionsQuery.data ?? []).map(toStaffDiscussion)

  const [discussionBusy, setDiscussionBusy] = useState<string | null>(null)

  const scoreDiscussion = useMutation({
    mutationFn: (v: { id: number; studentId: number; score: number }) =>
      discussionAuthoringApi.score(v.id, v.studentId, v.score),
    onSettled: () => {
      setDiscussionBusy(null)
      void discussionsQuery.refetch()
    },
    onError: (e: unknown) =>
      setBell(withServerReason(e, "That mark could not be saved.")),
  })

  const releaseDiscussion = useMutation({
    mutationFn: (id: number) => discussionAuthoringApi.release(id),
    onSuccess: (progress) => {
      void discussionsQuery.refetch()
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
    onSuccess: () => void discussionsQuery.refetch(),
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
   * "Refund & re-invoice" (D-36(4)).
   *
   * The answer is not read: the receipt quotes the row's own reference and
   * fee name, which the card already holds.
   */
  const refundHeld = useMutation({
    mutationFn: (row: HeldRow) => heldPaymentsApi.refund(row.paymentId),
    onSuccess: (_answer, row) =>
      setBell((n) => [{ text: refundedNotice(row), when: "Just now" }, ...n]),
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
   */
  const figures = overviewQuery.data ?? {
    roll: { count: 0, joinedThisSession: null },
    teachingStaff: 0,
    coursesInCatalogue: null,
    activeThisWeek: null,
    mediaStorage: null,
    registrationCloses: null,
    academicSession: null,
  }

  // Support is admin-only on the backend, so the request is not made at all
  // for a lecturer rather than made and refused.
  const ticketsQuery = useQuery({
    ...supportQueryOptions.tickets(),
    enabled: role !== null && admin,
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

  const serverTickets = (ticketsQuery.data ?? []).map((t) => {
    const row = toTicket(t)

    // Merge the opened ticket's thread over its list row rather than keeping
    // two sources for the same ticket.
    return openTicketQuery.data?.id === row.id
      ? toTicket(openTicketQuery.data)
      : row
  })

  /**
   * Every ticket is a server row now that raising one is a real request, so
   * there are no user-writes to merge over them. A lecturer sees the seed,
   * since support is admin-only on the backend and their request is never
   * made.
   */
  const supportTickets = admin ? serverTickets : tickets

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

            setMe(user.name.trim() !== "" ? user.name : email)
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
        name: me !== "" ? me : admin ? "R. Osei" : "Dr. F. Adeyemi",
      }}
      onSwitchRole={
        shells.dual
          ? () => {
              const next = otherShell(role)
              // The ruling's home, not the canvas's "overview" in both
              // directions: the lecturer shell opens on My courses.
              setView(shellHome(shells, next))
              setBell((n) => [
                { text: roleSwitchNotice(role), when: "Just now" },
                ...n,
              ])
              setRole(next)
            }
          : undefined
      }
      notices={bell}
      badges={{
        // Same list the Support surface and the session panel count — the
        // canvas derives all three from one ticket list, so a badge cannot
        // disagree with the page it points at.
        support: supportTickets.filter((t) => t.status === "OPEN").length,
        // Marks waiting on the head of department, from the same whole-set
        // tallies the Results pipeline reads — a badge that counted one page
        // would understate the queue it points at.
        ...(admin
          ? { results: gradebook?.statusCounts?.SUBMITTED ?? 0 }
          : { msgs: 2 }),
      }}
      onSignOut={() => {
        setRole(null)
        setMe("")
        setShells(NO_SHELLS)
        setView("overview")
        // The opened ticket closes with the session it was opened in. Its own
        // read is the one gate on the page that the role does not close on its
        // own, and an emptied cache under a still-open ticket is a request for
        // that thread again rather than nothing.
        setOpenTicket(null)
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
      }}
    >
      {view === "overview" && (
        <Overview
          notice={notice}
          onDismissNotice={dismiss}
          stats={
            admin
              ? [
                  {
                    label: "Students on the roll",
                    ...rollFigure(figures),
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
                    value: figures.teachingStaff.toLocaleString(),
                    delta: mergeStaffRows(invited, staff).some(
                      (l) => l.status === "INVITED"
                    )
                      ? "invites pending"
                      : "all active",
                  },
                  { label: "Media storage", ...storageFigure(figures) },
                ]
              : [
                  {
                    label: "My courses",
                    value: "2",
                    delta: "CSC 201 · CSC 305",
                  },
                  {
                    label: "My students",
                    value: "2,140",
                    delta: "across both",
                  },
                  { label: "My media", value: "6", delta: "in the library" },
                  {
                    label: "Engagement",
                    value: "72%",
                    delta: "active this month",
                    deltaTone: "accent",
                  },
                ]
          }
          chartTitle={admin ? "Institution activity" : "My courses — activity"}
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
                      supportTickets.filter((t) => t.status === "OPEN").length
                    ),
                    tone: "accent" as const,
                  },
                  // Platform health is omitted until the console exposes it —
                  // bundle 34. We have no source, and inventing a health state
                  // on a dashboard is the worst place to invent one.
                ]
              : [
                  { k: "CSC 201 · engagement", v: "78%", tone: "accent" },
                  { k: "CSC 305 · engagement", v: "64%" },
                  { k: "Media awaiting transcode", v: "0" },
                  { k: "Next teaching week", v: "Week 7" },
                ]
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
                // invented numbers. The lecturer cards below stay: theirs
                // are real.
                []
              : [
                  {
                    title: "Live class attendance",
                    sub: "Your last three classes",
                    rows: [
                      { k: "Recursion clinic", v: "84%", pct: 84 },
                      { k: "Week 5 review", v: "71%", pct: 71 },
                      { k: "Sorting walkthrough", v: "66%", pct: 66 },
                    ],
                  },
                  {
                    title: "Discussion involvement",
                    sub: "Participants who posted",
                    rows: [
                      { k: "Quicksort vs mergesort", v: "62%", pct: 62 },
                      { k: "When does AVL beat a hash?", v: "44%", pct: 44 },
                      { k: "Week 6 reading questions", v: "37%", pct: 37 },
                    ],
                  },
                  {
                    title: "Marks by status",
                    sub: "your grade rows this term",
                    rows: marksByStatus(gradebook?.statusCounts ?? {}),
                  },
                ]
          }
        />
      )}

      {view === "students" && (
        <StudentRoll
          students={roll}
          levels={levelsPresent(roll)}
          loading={studentsQuery.isPending}
          title={admin ? "Student roll" : "My students"}
          sub={
            admin
              ? "The register of record — status is derived from enrolment, never set by hand"
              : `Students enrolled in ${courseList(myCodes)}`
          }
        />
      )}

      {view === "billing" && admin && (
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
      )}

      {view === "settings" && admin && (
        // Postgraduate is a level for targeting but not a year of study, so
        // it sits after the years rather than among them.
        <Settings levels={[...LEVELS, "Postgraduate"]} />
      )}

      {view === "msgs" && !admin && (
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
            courses={gradebook?.courses ?? []}
            caps={schemeCaps(gradebookSchemes)}
            terms={gradebook?.terms ?? []}
            termLabel={gradeTermLabel}
            termReadOnly={gradebook?.termReadOnly ?? false}
            search={gradeSearch}
            onSearch={setGradeSearch}
            course={gradeCourse}
            onCourse={setGradeCourse}
            onTerm={setGradeTerm}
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
            loading={gradebookQuery.isPending}
          />
        </div>
      )}

      {view === "results" && admin && (
        <Results
          rows={gradebookRows}
          counts={gradebook?.statusCounts ?? {}}
          termLabel={gradeTermLabel}
          releasedAt={gradebook?.semester?.resultsReleasedAt ?? null}
          onApprove={(r) => {
            if (r.gradeId !== null) approveMark.mutate(r.gradeId)
          }}
          onReturn={(r, reason) => {
            if (r.gradeId !== null) {
              returnMark.mutate({ gradeId: r.gradeId, remarks: reason })
            }
          }}
          onRelease={() => {
            const id = gradebook?.semester?.id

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
            setFromOcr([])
            setBuilding(true)
          }}
        />
      )}

      {ocrOpen && (
        <OcrQuestions
          onClose={() => setOcrOpen(false)}
          onAccept={(questions, text) => {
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
          onStart={() => setStarting(true)}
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
          lessons={lessons}
          courses={myCodes}
          onCreate={() => setCreating(true)}
        />
      )}

      {creating && (
        <CreateLesson
          courses={myCodes}
          onClose={() => setCreating(false)}
          onPublish={(lesson, text) => {
            setLessons((all) => [lesson, ...all])
            setBell((n) => [{ text, when: "Just now" }, ...n])
            setCreating(false)
          }}
        />
      )}

      {view === "live" && !admin && (
        <LiveClasses
          classes={(liveQuery.data ?? [])
            .map((s) => toStaffLiveClass(s))
            .filter((c) => c !== null)}
          onSchedule={() => setScheduling(true)}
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
          tickets={supportTickets}
          loading={admin && ticketsQuery.isPending}
          onOpen={(ref) =>
            setOpenTicket(serverTickets.find((t) => t.ref === ref)?.id ?? null)
          }
          onNew={() => setRaising(true)}
          onReply={async (ref, text) => {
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
          onClose={() => setRaising(false)}
          onRaise={async ({ subject, body }) => {
            // Bundle 30 removed the priority chips: the platform team sets
            // priority when they pick a ticket up, which is what the endpoint
            // already did. With nothing left for it to discard, raising a
            // ticket is a real request rather than a session-local one.
            const created = await supportApi.raise({ subject, body })
            await ticketsQuery.refetch()

            setBell((n) => [
              {
                text: `Ticket ${created.reference} raised — the platform team has it and will set its priority`,
                when: "Just now",
              },
              ...n,
            ])
            setRaising(false)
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
          // Uploaded-this-session first, then the server's, per the README's
          // merge rule. The lecturer narrowing is the canvas's own and stays
          // on the client: a server-side "own courses" scope would drop every
          // estate-wide item, which is the defect this surface just fixed.
          items={[...uploaded, ...mediaItems].filter(
            (m) => admin || myCodes.includes(m.course)
          )}
          title={admin ? "Media library" : "My media"}
          sub={
            admin
              ? "Everything delivered to your students — by the platform on your behalf, or uploaded here"
              : `Media for ${courseList(myCodes)} — uploads are credited to you`
          }
          onUpload={UPLOAD_AVAILABLE ? () => setUploading(true) : undefined}
          onRemove={admin ? (m) => removeMedia.mutate(m.id) : undefined}
        />
      )}

      {uploading && (
        <UploadMedia
          courses={
            admin
              ? catalogue
              : catalogue.filter((c) => myCodes.includes(c.code))
          }
          isAdmin={admin}
          onClose={() => setUploading(false)}
          onUploaded={(item, text) => {
            setUploaded((v) => [item, ...v])
            setBell((n) => [{ text, when: "Just now" }, ...n])
          }}
        />
      )}

      {view === "courses" && (
        <CourseCatalogue
          courses={
            admin
              ? catalogue
              : catalogue.filter((c) => myCodes.includes(c.code))
          }
          loading={coursesQuery.isPending}
          title={admin ? "Course catalogue" : "My courses"}
          sub={catalogueSub(admin, catalogue.length)}
          footer={catalogueFooter(admin)}
          isAdmin={admin}
          myCodes={myCodes}
          onImport={() =>
            setBell((n) => [
              {
                text: "Course import queued — validation report lands in notifications when it finishes",
                when: "Just now",
              },
              ...n,
            ])
          }
          actionsFor={() => [
            {
              label: "Create lesson",
              run: () => {
                setView("lessons")
                setCreating(true)
              },
            },
            {
              label: "Schedule live class",
              run: () => {
                setView("live")
                setScheduling(true)
              },
            },
            {
              label: "New quiz or exam",
              run: () => {
                setView("assess")
                setFromOcr([])
                setBuilding(true)
              },
            },
            {
              label: "Start discussion",
              run: () => {
                setView("disc")
                setStarting(true)
              },
            },
            { label: "Open gradebook", run: () => setView("grades") },
          ]}
        />
      )}

      {view === "lect" && admin && (
        <TeachingStaff
          lecturers={mergeStaffRows(invited, staff)}
          loading={tutorsQuery.isPending}
          busyId={busyRow}
          onInvite={() => setInviting(true)}
          onResend={(row) => {
            setBusyRow(row.id)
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
            setBusyRow(row.id)
            revokeRow.mutate(row.id, {
              onSuccess: (res) =>
                rowAnswered(
                  toStaffRow(res.data),
                  revokedNotice(res.data.user.email)
                ),
            })
          }}
          onInviteAgain={(row) => {
            setBusyRow(row.id)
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
