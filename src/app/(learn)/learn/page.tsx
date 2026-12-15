"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"

import { handoutsApi, handoutQueryOptions } from "@/services/handoutsApi"
import type { WireCourseHandout } from "@/services/handoutsApi"
import { useRouter } from "next/navigation"

import { errorCode, errorMessage, serverWords } from "@/lib/api-error"
import { useTenantChrome } from "@/lib/tenant/chrome"
import { useTenantFeatures } from "@/hooks/useTenantFeatures"
import { ModuleNotEnabled } from "@/modules/learn/components/ModuleNotEnabled"
import {
  learnModuleNotice,
  learnRestoreOpens,
  learnShowsNotEnabled,
  learnViewOpens,
} from "@/modules/learn/data/moduleGate"
import { accommodationGateNotice } from "@/modules/learn/data/accommodationGate"
import {
  NOTICES as ACC_NOTICES,
  faultyItems,
  repairRows,
  requestBlockLine,
  requestRows,
} from "@/modules/learn/data/accommodation"
import { accommodationScreen } from "@/modules/learn/data/accommodationScreen"
import {
  EMPTY_DRAFT,
  editBody,
  savedNotice,
  seedFromApplication,
  submitBody,
  submittedNotice,
  type FormDraft,
  type FormStep,
} from "@/modules/learn/data/accommodationForm"
import {
  TRACKER_NOTICES,
  withdrawDialogSub,
} from "@/modules/learn/data/accommodationTracker"
import { offerCard } from "@/modules/learn/data/accommodationOffer"
import { giveUpBedCopy } from "@/modules/learn/data/accommodationSlip"
import {
  GATEWAY_NOT_CONFIGURED,
  type PayPhase,
} from "@/modules/learn/data/accommodationPay"
import { nairaFromMinor } from "@/modules/learn/data/accommodation"
import {
  myAccommodationApi,
  myAccommodationQueryOptions,
  type AcceptOfferMethod,
  type CheckOutBody,
  type ReportRepairBody,
  type RoomChangeBody,
} from "@/services/myAccommodationApi"
import { AccommodationView } from "@/modules/learn/components/accommodation/AccommodationView"
import { ReportRepairDialog } from "@/modules/learn/components/accommodation/ReportRepairDialog"
import { RoomChangeDialog } from "@/modules/learn/components/accommodation/RoomChangeDialog"
import { CheckOutEarlyDialog } from "@/modules/learn/components/accommodation/CheckOutEarlyDialog"
import { DeclineOfferDialog } from "@/modules/learn/components/accommodation/DeclineOfferDialog"
import { WithdrawApplicationDialog } from "@/modules/learn/components/accommodation/WithdrawApplicationDialog"
import { GiveUpBedDialog } from "@/modules/learn/components/accommodation/GiveUpBedDialog"
import { PayDialog } from "@/modules/learn/components/accommodation/PayDialog"
import { useInstitutionName } from "@/lib/tenant/tenant-context"
import { enrollmentsQueryOptions } from "@/services/enrollmentsApi"
import { liveQueryOptions } from "@/services/liveApi"
import { studentScheduleQueryOptions } from "@/services/studentScheduleApi"
import {
  notificationsApi,
  notificationsQueryOptions,
} from "@/services/notificationsApi"
import {
  gradesTitle,
  studentGradesQueryOptions,
} from "@/services/studentGradesApi"
import {
  announcementsApi,
  announcementsQueryOptions,
} from "@/services/announcementsApi"
import {
  institutionMediaApi,
  institutionMediaQueryOptions,
  openRefusalIsDrawn,
} from "@/services/institutionMediaApi"
import { isUnread, toNotice } from "@/modules/learn/data/bell"
import { toLiveClass } from "@/modules/learn/data/live"
import { toLatestMarks, toGradeRow } from "@/modules/learn/data/grades"
import {
  forCourse,
  isWatchable,
  toStudentAnnouncement,
  toStudentMedia,
  toStudentNotice,
} from "@/modules/learn/data/shelf"

import {
  HomeBanner,
  type HomeStat,
} from "@/modules/learn/components/HomeBanner"
import { Assessments } from "@/modules/learn/components/Assessments"
import { CourseGrade } from "@/modules/learn/components/CourseGrade"
import { ThisWeek } from "@/modules/learn/components/ThisWeek"
import { LatestMarks } from "@/modules/learn/components/LatestMarks"
import {
  RecentActivity,
  toActivityRows,
} from "@/modules/learn/components/RecentActivity"
import { TodayCard } from "@/modules/learn/components/TodayCard"
import {
  closesSegment,
  dueSegment,
  liveSegment,
} from "@/modules/learn/data/today"
import { courseGradeCards } from "@/modules/learn/data/courseGrade"
import { inWeek, toWeekRow } from "@/modules/learn/data/week"
import {
  closingLabel,
  questionIdAt,
  secondsLeft,
  toAnswerStep,
  toRunnerAnswers,
  toRunnerFlags,
  toRunnerQuestions,
} from "@/modules/learn/data/exam"
import { toSittableRow, type WireSittable } from "@/modules/learn/data/sittable"
import { dueThisWeek, dueToday } from "@/modules/learn/data/due"
import { examApi, type WireAttempt, type WireResult } from "@/services/examApi"
import { sittableQueryOptions } from "@/services/sittableApi"
import { Announcements } from "@/modules/learn/components/Announcements"
import {
  CourseHeader,
  type CourseTab,
} from "@/modules/learn/components/CourseHeader"
import { CourseHandouts } from "@/modules/learn/components/CourseHandouts"
import { HandoutPaySheet } from "@/modules/learn/components/HandoutPaySheet"
import { HandoutReader } from "@/modules/learn/components/HandoutReader"
import { HandoutReceipt } from "@/modules/learn/components/HandoutReceipt"
import { CourseHub } from "@/modules/learn/components/CourseHub"
import { LessonViewer } from "@/modules/learn/components/LessonViewer"
import { ModuleOverview } from "@/modules/learn/components/ModuleOverview"
import { Messages } from "@/modules/learn/components/Messages"
import { Grades, type GradeStat } from "@/modules/learn/components/Grades"
import {
  MediaLibrary,
  type MediaItem,
} from "@/modules/learn/components/MediaLibrary"
import { MediaViewer } from "@/modules/learn/components/MediaViewer"
import { QuizSubmitted } from "@/modules/learn/components/QuizSubmitted"
import { StudentForgotPassword } from "@/modules/learn/components/StudentForgotPassword"
import { StudentSignIn } from "@/modules/learn/components/StudentSignIn"
import { studentSignInRefusal } from "@/modules/learn/data/auth"
import { UserRole } from "@/config/nav.config"
import {
  fetchCurrentUser,
  hasStoredAccessToken,
  loginWithBackend,
  logoutFromBackend,
  setTabSessionApp,
  storeAuthTokens,
  type BackendStudentProfile,
} from "@/lib/auth/backendAuth"
import apiClient from "@/lib/clients/apiClient"
import { readSessionDrafts, seedSessionDrafts } from "@/lib/session/drafts"
import { type SessionEndReason } from "@/lib/session/policy"
import {
  clearSessionEnd,
  clearSessionLiveDrafts,
  readSessionEnd,
  writeSessionEnd,
} from "@/lib/session/store"
import { useSessionTimeout } from "@/lib/session/useSessionTimeout"
import { greetingFor } from "@/modules/learn/greeting"
import { levelLabel, standingLine, weekLabel } from "@/modules/learn/standing"
import {
  toLearnSession,
  type BackendMe,
  type LearnSession,
} from "@/modules/learn/session"
import { onLessonsSurface } from "@/modules/learn/surface"
import { QuizRunner } from "@/modules/learn/components/QuizRunner"
import { Discussions } from "@/modules/learn/components/Discussions"
import { LiveClasses } from "@/modules/learn/components/LiveClasses"
import {
  LearnShell,
  learnScreenKey,
  learnScreenLabel,
  parseLearnScreen,
  type LearnCourse,
  type LearnView,
} from "@/modules/learn/components/LearnShell"
import { toCourses } from "@/modules/learn/data/courses"
import { postReceipt, toDiscussion } from "@/modules/learn/data/discussions"
import {
  recipientParts,
  toRecipient,
  toThread,
} from "@/modules/learn/data/messages"
import {
  MESSAGES_POLL_MS,
  messagesApi,
  messagesQueryOptions,
} from "@/services/messagesApi"
import {
  discussionsApi,
  discussionsQueryOptions,
} from "@/services/discussionsApi"
import { toCourseModules, toLessonPages } from "@/modules/learn/data/courseware"
import { coursewareApi, coursewareQueryOptions } from "@/services/coursewareApi"
import type { Course, ModuleItem } from "@/modules/learn/types"

/**
 * The student app.
 *
 * One authenticated shell with the view in state, as the canvas has it — the
 * sidebar swaps the panel rather than navigating, so a lesson keeps its place
 * when you glance at Grades and come back.
 *
 * The data below is the canvas's own seed, kept while the API for this surface
 * is built. It is here rather than in the components so that swapping it for
 * real responses touches one file.
 */

// The sidebar rail is built from the student's own enrolments now, not from
// a shared seed — see `rail` below. The constant that used to live here gave
// every student at every institution the same four course codes.

/**
 * The five tiles above the fold.
 *
 * Labels, tones and order are the canvas's and do not vary. The figures come
 * from the student's own record where the institution has recorded enough to
 * compute them, and fall back to the canvas's value where it has not — a
 * fallback rather than an empty state, because the canvas designs no empty
 * state for a tile and one should not be invented here.
 *
 * "Due this week" reads the papers this student may sit. It was an em dash
 * under a comment saying assessments lived in the Moodle sync tables, which
 * stopped being true once papers were authored in QHub — the em-dash state now
 * means what the rule says it means, that there is nothing to count.
 */
/**
 * The em dash a tile shows when its figure cannot be computed.
 *
 * Bundle 29 makes this a rule rather than a choice: never a placeholder
 * number, never a hidden tile — a dash in --txt4, with the delta saying why
 * in words.
 */
const EMPTY = "\u2014"

/**
 * @param sittable The papers this student may sit, or null while the list is
 *   still loading or failed — which is the one case the tile still answers
 *   with the em dash and "nothing scheduled yet".
 */
function stats(
  profile: BackendStudentProfile | null,
  sittable: WireSittable[] | null,
  now: Date = new Date()
): HomeStat[] {
  const s = profile?.homeStats
  const due = sittable === null ? null : dueThisWeek(sittable, now)

  return [
    {
      label: "Semester progress",
      // Q99: unmeasured never renders a number — an em dash, and the delta
      // says WHY in words rather than leaving a blank tile. When per-student
      // progress lands, the % returns and the delta goes back to the
      // academic week.
      value: EMPTY,
      delta: "progress isn't measured yet",
      tone: "txt4",
    },
    // The em dash is the no-source state and nothing else: no list at all, or
    // a list with no papers on it. Once papers exist the tile counts them,
    // including the zero — a source that says nothing is due this week is a
    // different fact from having no source, and the two must not share a face.
    due === null || sittable === null || sittable.length === 0
      ? {
          label: "Due this week",
          value: EMPTY,
          delta: "nothing scheduled yet",
          tone: "txt4",
        }
      : {
          label: "Due this week",
          value: String(due.length),
          delta: `${dueToday(sittable, now)} today`,
          tone: "neg",
        },
    s?.attendance == null
      ? {
          label: "Attendance",
          value: EMPTY,
          delta: "no register taken yet",
          tone: "txt4",
        }
      : {
          label: "Attendance",
          value: `${s.attendance.percent}%`,
          // Q98: no weighting anywhere. There is no attendance component in
          // any grading scheme, so the copy names the mechanism rather than
          // asserting a share of a grade that does not exist.
          delta: "from the register",
          tone: "txt",
        },
    s?.semesterAverage == null
      ? {
          label: "Semester average",
          value: EMPTY,
          delta: "no marks released yet",
          tone: "txt4",
        }
      : {
          label: "Semester average",
          value: `${s.semesterAverage.percent}%`,
          // Bundle 29 took the schema's shape: courses, not components.
          delta: `${s.semesterAverage.graded} of ${s.semesterAverage.of} courses graded`,
          tone: "txt",
        },
    {
      label: "Unread",
      value: s?.unread == null ? EMPTY : String(s.unread),
      // Bundle 29 dropped the messages/notices split — notifications carry a
      // channel and a template, not a type, so there was nothing to split on.
      delta: "unread",
      tone: s?.unread == null ? "txt4" : "series2",
    },
  ]
}

// The bell reads the notifications table. The fixture that used to sit here
// listed three invented events, one of which named a lecturer who had not
// written to anybody.

/**
 * The heading above each section, and the line under it.
 *
 * The subtitle is where the rule lives — that a lesson only counts once every
 * page is read, that a timer auto-submits at 00:00. Somebody arriving at the
 * section is the person who needs telling.
 */
const SECTION: Partial<Record<LearnView, { title: string; sub: string }>> = {
  lessons: {
    title: "Courses",
    sub: "Module by module — every page of a lesson must be read before it counts complete",
  },
  live: {
    title: "Live classes",
    sub: "Every scheduled and past class · your attendance is recorded from the room itself",
  },
  disc: {
    title: "Discussions",
    sub: "Open and closed threads — graded ones carry their mark on the thread once your lecturer releases it",
  },
  assess: {
    title: "Quizzes & exams",
    sub: "Every quiz and exam · timers are hard — attempts auto-submit at 00:00",
  },
}

// Live classes come from the server now — sessions this student is enrolled
// to attend. The fixture that used to sit here listed four classes that
// existed for nobody, including one "you attended · 52 min in the room" that
// no register had ever produced.

// The assessments list reads the server now. The fixture that stood here
// built two rows out of nothing — a quiz with attempts, a mark and a grading
// badge, none of which any endpoint carries.

/* The canvas cycles four prompts across twelve questions. */

/** The breadcrumb per view, from the canvas's own map. */
const CRUMB: Record<LearnView, string> = {
  home: "Home",
  // The canvas names the course in its own crumb rather than saying "Course",
  // so the course view's crumb is built from the selected course below. This
  // is the fallback for the moment before one is known.
  course: "Course",
  lessons: "Courses",
  live: "Live classes",
  disc: "Discussions",
  assess: "Quizzes & exams",
  medialib: "Media library",
  grades: "Grades",
  // The two flag-gated views (B76, B75). Their crumbs are the rail's own
  // labels, like every other entry here — the crumb still names the module
  // over the isn't-enabled card.
  payments: "Payments",
  acc: "Accommodation",
  announce: "Announcements",
  msgs: "Messages",
}

export default function LearnPage() {
  /*
   * S10.9 gave one lecture its own address, so the list needs a way to reach
   * it — B125 §1's "tapping a lecture navigates to the route, and Back
   * returns to the list". The page itself stays view-state driven; this is
   * the one place it hands off to a route.
   */
  const router = useRouter()
  const [view, setView] = useState<LearnView>("home")
  /**
   * The thread the reader asked for, when they arrived by naming one.
   *
   * The canvas carries it beside the view (`discOpen`, SA:1295/1546) — the
   * today card's "Open thread" names a thread, and the discussions screen has
   * to open that one. Null when the screen was reached any other way.
   */
  const [discOpen, setDiscOpen] = useState<string | null>(null)
  /**
   * The session, in three states rather than two.
   *
   * "checking" is the moment before we know: a bearer may have survived the
   * page in localStorage, and asking about it takes a request. It used to be
   * absent, so the answer defaulted to "signed out" and every refresh threw
   * the student back to the sign-in screen while the API would have answered
   * them perfectly well. Null is the settled no; the object is the settled
   * yes.
   */
  const [session, setSession] = useState<LearnSession | null | "checking">(
    "checking"
  )
  // Null until a session exists. Nothing about a student — not their name,
  // not their marks — renders before they have signed in.
  const student = session === "checking" ? null : session
  // Signed out, which card is up: sign-in (null) or forgot-password. In-page
  // state, as the canvas's lgView is — not a route.
  const [lgView, setLgView] = useState<null | "fpw">(null)
  // The matric number the sign-in card had when the forgot card opened, so it
  // comes back with it.
  const [signInMatric, setSignInMatric] = useState("")

  /**
   * `/learn?view=forgot` opens the forgot card with an empty address — where a
   * bad or expired reset link sends a student to ask for a fresh one.
   *
   * Read once, from the address bar rather than useSearchParams, then removed
   * so a reload or a later sign-out lands on the sign-in card. A student whose
   * session is restored never sees it: the card only renders signed out, and
   * signing out puts the sign-in card back.
   */
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") !== "forgot") {
      return
    }

    window.history.replaceState(null, "", window.location.pathname)
    // After mount, not in a lazy initialiser: the server render has no address
    // bar, and a first client render that differed from it would not hydrate.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot read of the URL on mount
    setLgView("fpw")
  }, [])

  const [courseCode, setCourseCode] = useState<string | null>(null)

  // The three shelves a student reads. Every query waits on a session: nothing
  // about a student renders before they have signed in, and an unauthenticated
  // request would 401 rather than merely return nothing.
  const institutionName = useInstitutionName("Your institution")
  // The institution's own chrome for the sign-in card and the rail header,
  // from the tenant record. Called with the other hooks, above the early
  // returns below.
  const chrome = useTenantChrome()
  const signedIn = student !== null
  /**
   * Which of this institution's modules are switched on (START_HERE §5 step 1,
   * GET /tenant/features). The rail is filtered by it, the two flag-gated
   * views are opened or refused by it, and the restored-screen gate below
   * consults it too.
   */
  const { flags } = useTenantFeatures(signedIn)
  const studentId = student?.profile?.id ?? null

  /**
   * Rebuild the session from a bearer that outlived the page.
   *
   * Once, on mount. No token means signed out without spending a request —
   * the ordinary first visit. A token means asking who it belongs to, and the
   * answer re-applies the same STUDENT gate the sign-in form applies: the two
   * apps share an origin and a token store, so the bearer sitting here may
   * belong to a lecturer who signed into the staff portal in another tab.
   *
   * Any failure settles on null: an expired token, a revoked one, a 500. The
   * interceptor has already had its go at refreshing by the time this rejects.
   */
  useEffect(() => {
    let cancelled = false

    const resolve = async (): Promise<LearnSession | null> => {
      if (!hasStoredAccessToken()) return null

      const me = await fetchCurrentUser<BackendMe>()

      // Re-read the token rather than trusting the one we started with:
      // AuthSessionBridge clears it on an unauthenticated NextAuth status, and
      // it can do so while this request is in flight. Committing a session on
      // a token that has since been cleared would sign the student into an app
      // whose very next request is a 401.
      return hasStoredAccessToken() ? toLearnSession(me) : null
    }

    // One settle, in a callback rather than in the effect body: every branch
    // ends at the same setState, so there is no cascading render and no path
    // that leaves the session on "checking".
    void resolve()
      .catch(() => null)
      .then((next) => {
        if (!cancelled) setSession(next)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const gradesQuery = useQuery({
    ...studentGradesQueryOptions.mine(studentId ?? 0),
    enabled: studentId !== null,
  })

  const noticesQuery = useQuery({
    ...announcementsQueryOptions.notices(),
    enabled: signedIn,
  })

  const ourAnnouncementsQuery = useQuery({
    ...announcementsQueryOptions.ours({ limit: 50 }),
    enabled: signedIn,
  })

  const shelfQuery = useQuery({
    ...institutionMediaQueryOptions.list(),
    enabled: signedIn,
  })

  // The bell. Self-scoped server-side — there is no `userId` parameter and an
  // admin cannot read anybody else's through it.
  const notificationsQuery = useQuery({
    ...notificationsQueryOptions.mine(20),
    enabled: signedIn,
    // THE CROSS-SCREEN SIGNAL. A message now raises a notice, and without a
    // poll here that notice was invisible until the page remounted — so a
    // student reading a lesson would never learn their lecturer had replied.
    // Same cadence as the inbox and as the platform bell; this read is the
    // cheap one (20 rows, capped server-side), which is why it is the one
    // that runs from every screen.
    refetchInterval: MESSAGES_POLL_MS,
    refetchIntervalInBackground: false,
  })

  /**
   * Clear the badge on the server.
   *
   * The drawn "Mark all read" used to flip a component-local boolean, so the
   * dot went out in this tab and came back on the next load — `unreadCount`
   * could only ever grow. This is the endpoint that was already there and
   * called from nowhere.
   */
  const readAllNotices = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => void notificationsQuery.refetch(),
  })

  // The classes this student can attend or is holding. Scoped server-side to
  // their own enrolments — a class is addressed to a roster.
  const liveQuery = useQuery({
    ...liveQueryOptions.mine(),
    enabled: signedIn,
  })

  /**
   * The clock the live rows are read against.
   *
   * Q105 opens the join fifteen minutes before a class starts, and that is
   * exactly the stretch a student spends sitting on this screen waiting for
   * it. A label computed only when something else happens to re-render is a
   * door that stays shut while they watch it: the query holds its answer for
   * two minutes and does not refetch on focus (Providers.tsx:17-19), it sets
   * no interval of its own, and nothing else on this page ticks. So the page
   * keeps its own coarse clock and hands it to the mapper — half a minute of
   * granularity on a fifteen-minute window, which is fine, and far better
   * than a window that never opens.
   */
  const [liveNow, setLiveNow] = useState(() => new Date())

  useEffect(() => {
    const id = setInterval(() => setLiveNow(new Date()), 30_000)

    return () => clearInterval(id)
  }, [])

  // The papers this student may sit. Authored in QHub, so they carry questions
  // — the Moodle mirror is a different table and never has one.
  const sittableQuery = useQuery({
    ...sittableQueryOptions.mine(),
    enabled: signedIn,
  })

  // The attempt in progress. The ENGINE's record of it, not a local copy that
  // could disagree with the clock the server is keeping.
  const [attempt, setAttempt] = useState<WireAttempt | null>(null)
  // Q119/Q120/Q121: what the runner tells the student about their own answers.
  const [resumedAttempt, setResumedAttempt] = useState(false)
  const [savingAnswer, setSavingAnswer] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)

  /**
   * Starting is also resuming.
   *
   * One call for both, because a student whose power went does not press a
   * different button. If an attempt is already open the engine hands that one
   * back — clock still running, answers intact.
   */
  /**
   * Back into an attempt already under way.
   *
   * The attempt lived only in React state, so a reload during a one-attempt
   * paper locked the student out of an exam they were sitting — `open` goes
   * false the moment an attempt exists. `examApi.resume` existed with no
   * caller.
   */
  const resumeAttempt = useMutation({
    mutationFn: (attemptId: number) => examApi.resume(attemptId),
    onSuccess: (open) => {
      // Resumed by definition here, so the Q119 chip's copy stays true.
      setResumedAttempt(true)
      setSaveFailed(false)
      setAttempt(open)
      setQuizOpen(true)
    },
    onError: (e: unknown) =>
      setLocalNotices((all) => [
        {
          text: errorMessage(
            e,
            "That attempt could not be reopened just now — try again."
          ),
          when: "Just now",
        },
        ...all,
      ]),
  })

  const openAttempt = useMutation({
    mutationFn: (assessmentId: number) => examApi.start(assessmentId),
    onSuccess: (started) => {
      // Resumed rather than started: the engine hands back an open attempt if
      // one exists, and the only way to tell from here is that it already has
      // something in it.
      setResumedAttempt(
        Object.keys(started.answers).length > 0 || started.flagged.length > 0
      )
      setSaveFailed(false)
      setAttempt(started)
      setQuizOpen(true)
    },
    onError: (e: unknown) =>
      setLocalNotices((all) => [
        {
          // The engine's own words. It says WHY — the window is shut, the
          // attempts are used up, you are not enrolled on that course — and
          // "could not start" would throw away the only useful part.
          text: errorMessage(
            e,
            "That could not be opened just now — try again."
          ),
          when: "Just now",
        },
        ...all,
      ]),
  })

  const submitAttempt = useMutation({
    mutationFn: (attemptId: number) => examApi.submit(attemptId),
    onSuccess: (result) => {
      setAttempt(null)
      setQuizOpen(false)
      setQuizDone(true)
      setQuizSubmitted(true)
      void sittableQuery.refetch()
      setLocalNotices((all) => [
        { text: submissionReceipt(result), when: "Just now" },
        ...all,
      ])
    },
  })

  // Q106: the "This week" card's source. The endpoint existed and nothing
  // called it — which is why the calendar's empty copy had nowhere to live.
  const eventsQuery = useQuery({
    ...studentScheduleQueryOptions.events(),
    enabled: signedIn,
  })

  // The term the institution is in, which the enrolments below are scoped to.
  const activeSemesterQuery = useQuery({
    ...enrollmentsQueryOptions.activeSemester(),
    enabled: signedIn,
  })

  const activeSemesterId = activeSemesterQuery.data?.id ?? null

  /**
   * What this student is registered for THIS TERM.
   *
   * The rail used to be a hardcoded list of four course codes, which meant
   * every student at every institution was shown the same four.
   *
   * Scoped to the active semester (Bundle 51). Unscoped, the server returns
   * every semester the student has ever been enrolled for, so a returning
   * student's rail — and now their course hub — would carry last year's
   * courses beside this year's with nothing to tell them apart. It does not
   * show on a single-semester institution and would have been found in year
   * two, by a student.
   *
   * Waits for the term rather than asking unscoped and narrowing after: a
   * first paint of the wrong list is still the wrong list, and it is the
   * one somebody clicks.
   */
  const enrollmentsQuery = useQuery({
    ...enrollmentsQueryOptions.forStudent(
      studentId ?? 0,
      activeSemesterId ?? undefined
    ),
    enabled: studentId !== null && activeSemesterId !== null,
  })

  /**
   * Every enrolled course's ring, in one call rather than one per row.
   *
   * Scoped to the same term as the enrolments above, so the rings and the
   * courses they sit on are counting the same semester.
   */
  const progressQuery = useQuery({
    ...coursewareQueryOptions.progress(activeSemesterId ?? undefined),
    enabled: signedIn && activeSemesterId !== null,
  })

  const progress = progressQuery.data ?? {}

  /**
   * Released marks only, for the term the student is in.
   *
   * The endpoint refuses to hand a student anything else, so this list is what
   * the registry has actually let out — and it now speaks for one semester
   * rather than the whole record, so the heading above it and the counts
   * beside it are measuring the same thing.
   */
  const gradeMarks = gradesQuery.data?.rows ?? []
  const gradeRows = gradeMarks.map(toGradeRow)

  /**
   * The four tiles, from what the server actually knows.
   *
   * homeStats is computed on the backend and already scoped to the active
   * semester. Its parts are nullable on purpose: null means the figure could
   * not be computed at all, which is a different fact from a zero, and bundle
   * 29 makes the em dash the answer to it rather than a placeholder number.
   *
   * "Awaiting release" is the difference between the courses a student is
   * graded on and the marks they can actually see — the ones still moving
   * through approval, which they should not be shown. Both sides count the
   * active semester now: the rows used to be every published mark the student
   * had ever been given, so the subtraction crossed terms and a returning
   * student's tile could sit at zero with a whole semester unreleased.
   */
  const homeStats = student?.profile?.homeStats ?? null
  const average = homeStats?.semesterAverage ?? null
  const attendance = homeStats?.attendance ?? null

  // The two tiles do NOT share one sentence. README:1569-1570 confirms
  // "nothing graded yet" for the Courses-graded delta, which corrects D-19 —
  // that decision put the home strip's own line on both tiles on the reading
  // that the two phrasings said the same thing. They do not: "no marks
  // released yet" is about the registry's release, and it stays on Semester
  // average and on the home strip; "nothing graded yet" is about the
  // courses, and belongs to the tile that counts them. "no released marks
  // yet" was never a ruled string and is still struck.
  const NO_MARKS = "no marks released yet"

  const gradeStats: GradeStat[] = [
    {
      label: "Semester average",
      value: average === null ? EMPTY : `${average.percent}%`,
      delta: average === null ? NO_MARKS : "so far",
      tone: "txt",
    },
    {
      label: "Courses graded",
      value: average === null ? EMPTY : String(average.graded),
      delta: average === null ? "nothing graded yet" : `of ${average.of}`,
      tone: "txt",
    },
    {
      label: "Attendance overall",
      value: attendance === null ? EMPTY : `${attendance.percent}%`,
      delta:
        attendance === null
          ? "no register taken yet"
          : "live classes this term",
      tone: "txt",
    },
    {
      label: "Awaiting release",
      value:
        average === null
          ? EMPTY
          : String(Math.max(0, average.of - gradeRows.length)),
      delta: "published each semester",
      tone: "warn",
    },
  ]

  // Qverse first, then the institution's own, which is the order both the
  // portal feed and the canvas use.
  // The rail: the courses this student is registered for, in code order. Only
  // ENROLLED — a dropped course is not one of your courses.
  //
  // `percent` has no source. There is no per-student progress in either
  // database, and Design queued it behind the upload pipeline in Q62, so the
  // ring reads zero rather than a number invented to fill it. The rail used to
  // be four hardcoded codes, so every student everywhere saw the same four.
  const rail: LearnCourse[] = (enrollmentsQuery.data ?? [])
    .filter((e) => e.status === "ENROLLED")
    .map((e) => ({
      code: e.offering.course.code,
      // Measured at last. Q99's rule stands where it always did — a course
      // with no lessons published has still measured nothing, and the server
      // sends null rather than a zero for it, so the dashed ring is still
      // what that course draws.
      percent: progress[String(e.offeringId)]?.percent ?? null,
      dot: "var(--accent)",
    }))

  // "9 of 11 classes · the register feeds this figure" — Q98's mechanism
  // wording, from the same homeStats the tiles read.
  const attendanceNote =
    attendance === null
      ? // Q99: the reason in words, in the wording the home tile already
        // uses for exactly this fact.
        "no register taken yet"
      : `${attendance.attended} of ${attendance.of} classes · the register feeds this figure`

  const announcementFeed = [
    // A notice this reader has dismissed is gone from their feed. Filtered
    // here rather than withheld by the server, which marks them and keeps
    // sending them on purpose — the institution portal's own Announcements
    // list still shows a registrar what they waved away, and only its banner
    // filters on the flag. A student's feed IS the list, so for them the ✕
    // has to take the row with it.
    ...(noticesQuery.data ?? [])
      .filter((n) => !n.dismissed)
      .map(toStudentNotice),
    ...(ourAnnouncementsQuery.data?.data ?? []).map((a) =>
      toStudentAnnouncement(a, institutionName)
    ),
  ]

  /**
   * The item being viewed, and the link the server minted for it.
   *
   * The url is asked for per item at the moment it is opened rather than
   * carried in the listing: the listing is every row the student can see, and
   * a signed link is a bearer credential that cannot be recalled once it
   * leaves. Null until it arrives — and, with no object storage provisioned,
   * it never does: the server refuses the open outright, typed, rather than
   * minting a link it has nowhere to sign. Null stays null, which is the state
   * the viewer is built around.
   */
  const [viewing, setViewing] = useState<MediaItem | null>(null)
  const [viewingUrl, setViewingUrl] = useState<string | null>(null)

  const openMedia = useMutation({
    mutationFn: (id: number) => institutionMediaApi.open(id),
    onSuccess: (link) => setViewingUrl(link.url),
    // A refusal the viewer already draws — 409 "nothing behind this row yet",
    // or the estate having no object storage at all — gets no notice. Anything
    // else is the server's own words, on the bell like every other refusal
    // here.
    onError: (e: unknown) => {
      // Saying it twice, once as a card and once as a notice, reads as two
      // problems. Which refusals the card covers, and why they are recognised
      // by their code and status rather than by their words, is written down
      // once beside the endpoint: openRefusalIsDrawn.
      if (openRefusalIsDrawn(e)) return

      setLocalNotices((all) => [
        {
          // The server's own words. It says WHY — not yours, not your level,
          // nothing behind it — and a generic line throws that away.
          text: errorMessage(e, "That item could not be opened just now."),
          when: "Just now",
        },
        ...all,
      ])
    },
  })

  /** Opening an item IS the logged act the shelf's own caption promises. */
  const openFromShelf = (item: MediaItem) => {
    setViewingUrl(null)
    setViewing(item)
    void openMedia.mutate(item.id)
    setLocalNotices((all) => [
      {
        text: `Opened ${item.type.toLowerCase()} — ${item.title} · the open is logged`,
        when: "Just now",
      },
      ...all,
    ])
  }

  // Only what is watchable. A recording still transcoding or one that failed
  // is the institution's problem to see, not a row a student can open.
  // The read now carries WHY the shelf is empty beside the rows (B160 §6), so
  // the envelope is destructured once and both halves are used below.
  const shelfRead = shelfQuery.data ?? { items: [], reason: null }
  const shelf = shelfRead.items.filter(isWatchable).map(toStudentMedia)
  const shelfCourses = [
    ...new Set(shelf.map((m) => m.course).filter((c) => c !== "")),
  ].sort()
  const [quizOpen, setQuizOpen] = useState(false)
  const [quizDone, setQuizDone] = useState(false)
  // Survives the confirmation being dismissed — the assessments row is the
  // lasting record that the attempt is in.
  // Only the setter is read: the assessments row that used to display this is
  // gone with its fixture, and the quiz runner still records the submission
  // for the confirmation screen.
  const [, setQuizSubmitted] = useState(false)
  // The lesson being read, by id. It was the TITLE, which was enough while
  // the pages came from a fixture keyed on one — a real lesson is fetched.
  const [lesson, setLesson] = useState<number | null>(null)
  const [moduleTitle, setModuleTitle] = useState<string | null>(null)
  // Which tab the course view is showing. Lessons, as the canvas opens on.
  const [courseTab, setCourseTab] = useState<CourseTab>("lessons")
  // Lessons finished in this session. The canvas ticks the item AND posts a
  // notice on finish — a completion nobody is told about is one the student
  // will re-check the list for.
  // Notices posted by this session's own actions — finishing a lesson, opening
  // a recording — in front of what the server has sent. The local ones are the
  // canvas's acknowledgement of something the student just did; the server's
  // are what happened while they were away.
  const [localNotices, setLocalNotices] = useState<
    { text: string; when: string }[]
  >([])

  const serverNotices = (notificationsQuery.data?.data ?? []).map(toNotice)
  const notices = [...localNotices, ...serverNotices]
  /**
   * The home's "Recent activity" card, from the bell's own list.
   *
   * Ruling 43 (README:1567-1568): "Recent activity = the student's in-app
   * notifications, newest 5, no new feed." The second clause is why this is a
   * slice of `notificationsQuery` rather than a query of its own — the card
   * and the bell read one request, so they can never disagree.
   *
   * The server's list only, not `notices`: a local notice is this session's
   * acknowledgement of something the student just did, and the card is the
   * record of what the server has sent them.
   */
  const recentActivity = toActivityRows(notificationsQuery.data?.data ?? [])
  const unreadCount =
    notificationsQuery.data?.meta.unreadCount ??
    (notificationsQuery.data?.data ?? []).filter(isUnread).length
  const unreadAnnouncements =
    notificationsQuery.data?.meta.unreadAnnouncements ??
    (notificationsQuery.data?.data ?? []).filter(
      (n) => isUnread(n) && n.topic === "ANNOUNCEMENT"
    ).length

  /**
   * The student's own courses, from their own enrolments.
   *
   * This was the COURSES fixture. The rail has listed real codes since Q62,
   * but clicking one fell through to `COURSES[0]`, so every student in the
   * estate opened the same seeded "CSC 201" — a course nobody is enrolled on,
   * with three modules nobody authored, under a Grades tab that could never
   * find a matching row.
   *
   * Their modules come from the courseware call below rather than from here,
   * because they belong to the SELECTED course and this list is every course.
   */
  const courses = useMemo(
    () => toCourses(enrollmentsQuery.data ?? []),
    [enrollmentsQuery.data]
  )

  /**
   * Open a row from the accordion.
   *
   * On what it POINTS AT, not on its kind. A row that opens a paper starts
   * that paper; anything else opens as a lesson. Keying on the kind was what
   * made a quiz row open the runner with whatever attempt happened to be in
   * state — it flipped the overlay and started nothing, so a student could be
   * shown a different paper than the one they clicked, or none at all.
   *
   * A QUIZ-kind row with no paper behind it is a real thing — a check-in made
   * of pages — and it opens as the lesson it is.
   */
  const openItem = (item: ModuleItem) => {
    if (item.assessmentId != null) void openAttempt.mutate(item.assessmentId)
    else setLesson(item.id)
  }

  /**
   * Leave the lesson, having finished it.
   *
   * The completion itself is the server's now — this is what the screen does
   * about it. There was a session-long `done` map here as well, kept while
   * nothing recorded that a student had opened anything; a row records it,
   * so the map went with the fixture that needed it.
   */
  const finishLesson = (title: string) => {
    setLocalNotices((n) => [
      { text: `Lesson complete — “${title}” · progress recorded`, when: "Now" },
      ...n,
    ])
    setLesson(null)
    // The canvas returns to the course hub on finish, not to the module page
    // — a finished lesson is a good moment to see the course move.
    setModuleTitle(null)
  }

  // A course is always selected in the hub; the rail's null just means the
  // sidebar is not highlighting one.
  // From the derived list, not the seed — otherwise a lesson finished in this
  // session ticks nowhere, because the hub renders this object.
  const overlay = quizOpen ? "quiz" : quizDone ? "done" : null

  /**
   * The course being looked at, or null while there is none.
   *
   * This was `?? courses[0]!`, which was safe only because the list was a
   * fixture that could never be empty. Against real enrolments it is
   * undefined twice over: on the first render, before the query resolves,
   * and for good for a student the registry has enrolled on nothing. The
   * assertion would have crashed the whole learn page on every load.
   */
  // `.at(0)`, not `[0]`. Without noUncheckedIndexedAccess the index signature
  // is typed `Course` rather than `Course | undefined`, so TypeScript reads
  // the `?? null` as unreachable, narrows this const straight back to
  // `Course`, and waves through every `selected.code` below — green, and
  // throwing the moment the array is empty. An annotation does not help: a
  // const is narrowed by its initialiser. `.at()` is the one that returns
  // `Course | undefined`, which is what the runtime actually has.
  const selected: Course | null =
    courses.find((c) => c.code === courseCode) ?? courses.at(0) ?? null

  /*
   * B213 Part 4 item 1 — the handouts on the open course.
   *
   * SCOPED TO THE OPEN COURSE and fetched only while one is open, which is
   * what `enabled` carries. The sibling Media shelf above reads the whole
   * institution's library and narrows client-side; that shape cannot be copied
   * here, because which handouts a student may see is the server's decision
   * (ON SALE for the registered, plus whatever they already own) and is not
   * reproducible from a list of everything.
   */
  const CHECKED_JUST_NOW_MS = 30_000

  /*
   * HOW LONG "Checked just now" STAYS ON THE BUTTON.
   *
   * MIRRORS the server's own limit (B214 §2: one press every 30 seconds per
   * attempt) and is COSMETIC ONLY — the server is the authority and answers
   * 429 either way. If the two ever disagree the worst case is the button
   * re-enabling a moment early and the next press being refused, which is
   * already handled; it is not a second copy of a rule, because nothing here
   * decides anything.
   */
  const handoutsQuery = useQuery({
    ...handoutQueryOptions.forCourse(selected?.courseId ?? 0),
    enabled: signedIn && view === "course" && selected !== null,
  })

  /*
   * THE PAY SHEET'S STATE, and the two things around it.
   *
   * `payFor` is the handout whose sheet is open — null when it is shut. The
   * sheet is a confirmation, so it holds no copy of the handout: it is handed
   * the row and reads the price off it, which means a shelf that refetches
   * while the sheet is open cannot leave the sheet quoting a stale amount.
   *
   * `checking` is the set of references whose "Check now" has been pressed.
   * B214 §2 rate-limits that button to one press every 30 seconds per attempt
   * SERVER-SIDE; this is only the button's own reading of that, so a student
   * who presses twice sees "Checked just now" instead of an error they did
   * nothing to deserve.
   */
  const [payFor, setPayFor] = useState<WireCourseHandout | null>(null)

  /*
   * THE OPEN READER, HELD AS A SALE REFERENCE rather than a handout.
   *
   * That is what the reader is addressed by — `GET /handouts/sales/{ref}` —
   * and holding the row instead would mean a shelf refetch could swap the
   * object under an open reader. A reference cannot go stale: it names one
   * sale for good.
   */
  const [readingRef, setReadingRef] = useState<string | null>(null)

  /** The open receipt, held by sale reference for the same reason. B214 §9. */
  const [receiptRef, setReceiptRef] = useState<string | null>(null)
  const [payError, setPayError] = useState<string | null>(null)
  const [checking, setChecking] = useState<ReadonlySet<string>>(new Set())

  const openCheckout = useMutation({
    mutationFn: (handout: WireCourseHandout) =>
      handoutsApi.openCheckout(handout.id, window.location.href),
    onSuccess: (opened) => {
      /*
       * A FULL NAVIGATION, not a router push. The gateway is another origin,
       * so Next's router cannot take the student there — and this is the one
       * place in the flow where leaving the app is the correct outcome.
       */
      window.location.href = opened.authorizationUrl
    },
    onError: (error: unknown) => {
      /*
       * THE SERVER'S SENTENCE, SHOWN AS IT IS. A 422 here is one of the
       * checkout's own refusals — not registered on the course, already
       * bought, or a payment already open — and the last of those carries the
       * reference the student needs. Rewording it would drop that.
       */
      setPayError(
        errorMessage(error, "That did not go through. Please try again.")
      )
    },
  })

  const checkAttempt = useMutation({
    mutationFn: (ref: string) => handoutsApi.check(ref),
    onSettled: (_data, _error, ref) => {
      /*
       * REFETCHED EITHER WAY, success or 429. The server may have settled the
       * attempt in the request, and the row has to stop saying "confirming" —
       * and on a 429 the sweep has asked anyway, so the shelf may still have
       * moved on.
       */
      void handoutsQuery.refetch()
      window.setTimeout(
        () =>
          setChecking((prev) => {
            const next = new Set(prev)
            next.delete(ref)
            return next
          }),
        CHECKED_JUST_NOW_MS
      )
    },
  })

  /**
   * This course's content. Fetched per selected offering rather than for all
   * of them: the accordion draws one course at a time, and the rail's rings
   * come from the progress call below, which is one request for the lot.
   */
  /*
   * ACCOMMODATION — the resident surface (B75), its four reads and its six
   * acts.
   *
   * ENABLED ON THE VIEW, not on `signedIn` like the rest of this page. Every
   * path in this tree sits behind `feature:accommodation`, so at a school
   * without the module each of these answers 403 with the B81 #5 envelope —
   * four refusals per student per page load, on every other screen, for a
   * module they are not looking at. The other reads here feed the home strip
   * and are wanted immediately; these feed one view and are asked for when it
   * opens.
   */
  const accOn = signedIn && view === "acc"

  const accApplicationQuery = useQuery({
    ...myAccommodationQueryOptions.application(),
    enabled: accOn,
  })

  /*
   * THE APPLICANT CYCLE AND THE APPLICANT CATALOGUE — the two reads the three
   * no-application states are drawn from.
   *
   * SEPARATE FROM `application()` BECAUSE THE DECIDING CASE HAS NO APPLICATION:
   * `/me/application` answers null for a student who has not applied and
   * carries no cycle block at all, and that student is the one the intro, the
   * closed notice and the form are all for. Both sit behind `accOn` with the
   * other four, for the reason the comment above gives.
   *
   * NOT THE SAME CYCLE AS `application.cycle`, and nothing drawn beside an
   * application reads this one: `Cycle::applicantCycle()` ranks `draft` above
   * `session`, so for a resident between sessions these answer different rows
   * (MyAccommodationController:734-766).
   */
  const accCycleQuery = useQuery({
    ...myAccommodationQueryOptions.cycle(),
    enabled: accOn,
  })

  const accHallsQuery = useQuery({
    ...myAccommodationQueryOptions.halls(),
    enabled: accOn,
  })

  const accResidencyQuery = useQuery({
    ...myAccommodationQueryOptions.residency(),
    enabled: accOn,
  })

  const accRepairsQuery = useQuery({
    ...myAccommodationQueryOptions.repairs(),
    enabled: accOn,
  })

  const accRequestsQuery = useQuery({
    ...myAccommodationQueryOptions.requests(),
    enabled: accOn,
  })

  /** Which accommodation dialog is open, if any. One at a time, as drawn. */
  const [accDialog, setAccDialog] = useState<
    | "repair"
    | "roomChange"
    | "checkOut"
    | "decline"
    | "withdraw"
    | "giveUp"
    | "pay"
    | null
  >(null)

  /**
   * THE APPLICATION FORM'S DRAFT, WHICH IS LOCAL STATE AND IS DRAWN THAT WAY.
   *
   * `S.form` / `S.f` / `S.step` (accommodation.js:664-667). Three facts, held
   * separately for the reason the canvas holds them separately: Cancel clears
   * the flag and the step and NOT the draft (js:713), so a student who backs
   * out and taps Start again gets their half-filled form back. The flag is only
   * half of `formOn` — `accommodationScreen` ANDs it with the cycle being open,
   * so if the registry closes applications under an open draft the form goes
   * away with the draft still in hand.
   *
   * It survives a refetch and not a reload, which is what the canvas's own
   * store does and is therefore the drawn behaviour.
   */
  const [accFormOpen, setAccFormOpen] = useState(false)
  const [accFormStep, setAccFormStep] = useState<FormStep>(0)
  const [accFormDraft, setAccFormDraft] = useState<FormDraft>(EMPTY_DRAFT)

  /**
   * The server's own words when it refused the open dialog's act.
   *
   * Kept beside the dialog rather than only on the bell: all three carry a
   * reason the student has typed, and closing on a refusal would throw it
   * away. The box is the drawn one; the sentence is always the API's.
   */
  const [accRefusal, setAccRefusal] = useState<string | null>(null)

  /** Which condition items the resident has marked, before they confirm. */
  const [accMarked, setAccMarked] = useState<Record<string, boolean>>({})

  const accNotice = (text: string) =>
    setLocalNotices((all) => [{ text, when: "Just now" }, ...all])

  /**
   * A refusal on one of the three dialogs, IN THE SERVER'S OWN WORDS.
   *
   * No fallback sentence. This used to take one and five were authored here,
   * one per act; the accommodation canvas draws no failure state for any of
   * them (the canvas cannot fail — its store is localStorage), so those
   * sentences were this lift's invention. A refusal that carries no words now
   * leaves the dialog open with nothing added, and the missing generic failure
   * state is reported as a design gap rather than written here.
   */
  const accRefused = (e: unknown) => {
    const said = serverWords(e)

    if (said === null) return

    setAccRefusal(said)
    accNotice(said)
  }

  /** The same, for the acts with no dialog open to put the sentence in. */
  const accRefusedQuietly = (e: unknown) => {
    const said = serverWords(e)

    if (said !== null) accNotice(said)
  }

  /**
   * Confirm the room's condition, or report what is wrong with it.
   *
   * ONE CALL FOR BOTH — an empty list confirms and a non-empty one disputes,
   * which is why the drawn button has two labels and not two buttons. The
   * receipt differs with it, as drawn.
   */
  const accRecordCondition = useMutation({
    mutationFn: (items: string[]) => myAccommodationApi.recordCondition(items),
    onSuccess: (_outcome, items) => {
      accNotice(
        items.length === 0
          ? ACC_NOTICES.conditionConfirmed
          : ACC_NOTICES.conditionDisputed
      )
      setAccMarked({})
      void accResidencyQuery.refetch()
      // A dispute RAISES a repair, so the list that draws it has to be re-read.
      void accRepairsQuery.refetch()
    },
    onError: (e: unknown) => accRefusedQuietly(e),
  })

  const accReportRepair = useMutation({
    mutationFn: (body: ReportRepairBody) =>
      myAccommodationApi.reportRepair(body),
    onSuccess: () => {
      accNotice(ACC_NOTICES.repairReported)
      setAccDialog(null)
      setAccRefusal(null)
      void accRepairsQuery.refetch()
    },
    onError: (e: unknown) => accRefused(e),
  })

  const accConfirmRepair = useMutation({
    mutationFn: (id: number) => myAccommodationApi.confirmRepair(id),
    onSuccess: (repair) => {
      accNotice(ACC_NOTICES.repairClosed(repair.reference))
      void accRepairsQuery.refetch()
    },
    onError: (e: unknown) => accRefusedQuietly(e),
  })

  const accReopenRepair = useMutation({
    mutationFn: (id: number) => myAccommodationApi.reopenRepair(id),
    onSuccess: (repair) => {
      accNotice(ACC_NOTICES.repairReopened(repair.reference))
      void accRepairsQuery.refetch()
    },
    onError: (e: unknown) => accRefusedQuietly(e),
  })

  const accRequestRoomChange = useMutation({
    mutationFn: (body: RoomChangeBody) =>
      myAccommodationApi.requestRoomChange(body),
    onSuccess: () => {
      accNotice(ACC_NOTICES.roomChangeRequested)
      setAccDialog(null)
      setAccRefusal(null)
      void accRequestsQuery.refetch()
    },
    onError: (e: unknown) => accRefused(e),
  })

  const accRequestCheckOut = useMutation({
    mutationFn: (body: CheckOutBody) =>
      myAccommodationApi.requestCheckOut(body),
    onSuccess: () => {
      accNotice(ACC_NOTICES.checkOutRequested)
      setAccDialog(null)
      setAccRefusal(null)
      void accRequestsQuery.refetch()
    },
    onError: (e: unknown) => accRefused(e),
  })

  /**
   * A notice the API did not give the pieces for is NOT SENT.
   *
   * `submittedNotice` and `savedNotice` both quote a cycle date and both answer
   * null when it is absent (js:729). The bell takes a sentence, so a null is
   * dropped rather than rendered — "Application submitted — allocation runs "
   * is the hole this lift refuses, and it is a hole the bell would keep.
   */
  const accNoticeIfDrawn = (text: string | null) => {
    if (text !== null) accNotice(text)
  }

  /** Closes the form and resets the step, leaving the draft (js:713). */
  const accCloseForm = () => {
    setAccFormOpen(false)
    setAccFormStep(0)
  }

  /**
   * SUBMIT OR SAVE — one footer, two verbs, and the same five-step draft.
   *
   * Which one runs is `nextLabel`'s own condition (js:709): a SUBMITTED
   * application is being edited and takes the PUT, anything else takes the
   * POST. The two bodies are identical (`editBody` is `submitBody`) and the two
   * notices are not, which is why this is one mutation per verb rather than one
   * with a flag.
   */
  const accSubmitApplication = useMutation({
    mutationFn: () => myAccommodationApi.submit(submitBody(accFormDraft)),
    onSuccess: () => {
      accNoticeIfDrawn(
        submittedNotice(accCycleQuery.data?.cycle?.allocDate ?? null)
      )
      // THE DRAFT IS NOT CLEARED HERE, because the canvas's submit does not
      // clear it either (js:727 writes `{ form: false, step: 0 }` and leaves
      // `f` alone). Clearing it is unobservable — every later entry to the form
      // either seeds from the application or resets for a withdrawal — so it
      // would be a decision with no drawn consequence, which is one more than
      // this lift gets to make.
      accCloseForm()
      void accApplicationQuery.refetch()
    },
    onError: (e: unknown) => accRefusedQuietly(e),
  })

  const accEditApplication = useMutation({
    mutationFn: () => myAccommodationApi.edit(editBody(accFormDraft)),
    onSuccess: () => {
      accNoticeIfDrawn(
        savedNotice(accCycleQuery.data?.cycle?.appCloseAt ?? null)
      )
      accCloseForm()
      void accApplicationQuery.refetch()
    },
    onError: (e: unknown) => accRefusedQuietly(e),
  })

  const accWithdrawApplication = useMutation({
    mutationFn: () => myAccommodationApi.withdraw(),
    onSuccess: () => {
      accNotice(TRACKER_NOTICES.applicationWithdrawn)
      setAccDialog(null)
      setAccRefusal(null)
      void accApplicationQuery.refetch()
    },
    onError: (e: unknown) => accRefused(e),
  })

  const accRejoinWaitlist = useMutation({
    mutationFn: () => myAccommodationApi.rejoinWaitlist(),
    onSuccess: () => {
      accNotice(TRACKER_NOTICES.rejoinedWaitlist)
      void accApplicationQuery.refetch()
    },
    onError: (e: unknown) => accRefusedQuietly(e),
  })

  const accDeclineOffer = useMutation({
    mutationFn: () => myAccommodationApi.declineOffer(),
    onSuccess: () => {
      accNotice(TRACKER_NOTICES.offerDeclined)
      setAccDialog(null)
      setAccRefusal(null)
      void accApplicationQuery.refetch()
    },
    onError: (e: unknown) => accRefused(e),
  })

  /**
   * Give up the paid bed.
   *
   * THE FIGURE IN THE BELL IS THE ONE THE SERVER RECORDED, not the one the
   * dialog quoted. The dialog's comes from the cycle's `refundPercent` and the
   * paid amount, and the response carries the refund charge the act actually
   * raised (`refundMinor`), so this reads that — the student is told what they
   * are getting, not what they were offered. A charge with no refund figure on
   * it leaves the notice unsent rather than quoting a blank.
   */
  const accGiveUpBed = useMutation({
    mutationFn: () => myAccommodationApi.giveUpBed(),
    onSuccess: ({ refund }) => {
      accNoticeIfDrawn(
        refund.refundMinor === null
          ? null
          : TRACKER_NOTICES.bedGivenUp(nairaFromMinor(refund.refundMinor))
      )
      setAccDialog(null)
      setAccRefusal(null)
      void accApplicationQuery.refetch()
      void accResidencyQuery.refetch()
    },
    onError: (e: unknown) => accRefused(e),
  })

  /**
   * Accept the offer by paying for it.
   *
   * THE DIALOG CANNOT REACH ITS `done` PHASE, AND THAT IS REPORTED RATHER THAN
   * FAKED. `POST /me/offer/accept` opens a gateway checkout; it does NOT move
   * the application to PAID. The bed is confirmed by the Fee module's
   * acceptance hook, which no client calls and no client can observe
   * (`AccommodationUsableOverHttpTest:424-432` says so in as many words). So
   * the drawn "Payment received" and its receipt line have no moment to be
   * true in, and the dialog's resting state after a 200 is the drawn `busy`
   * — "Waiting for your bank…" — which is exactly what is happening.
   *
   * A CHECKOUT URL IS FOLLOWED, which is the repo's settled reading of the
   * field (`fee-management/components/student/payment-modal.tsx:99-102`: a full
   * navigation to the gateway-hosted page). A method that opens no hosted page
   * serves null and leaves the student on `busy`.
   */
  const accAcceptOffer = useMutation({
    mutationFn: (method: AcceptOfferMethod) =>
      myAccommodationApi.acceptOffer(method),
    onSuccess: ({ checkout }) => {
      if (checkout.checkoutUrl === null) return

      window.location.href = checkout.checkoutUrl
    },
    onError: (e: unknown) => accRefused(e),
  })

  /**
   * Which of the pay dialog's phases is drawn.
   *
   * IN FLIGHT FIRST, because that is the only one of the four that is about
   * this request rather than about its answer. Then the two refusals, which are
   * one drawn box each and are told apart by the server's own code — B80 #2
   * keys the paused box on GATEWAY_NOT_CONFIGURED and every other refusal is
   * the declined-payment box. Then a 200, which rests on `busy` for the reason
   * above. `choose` is the state before anything has been sent.
   */
  const accPayPhase: PayPhase = accAcceptOffer.isPending
    ? "busy"
    : accAcceptOffer.isError
      ? errorCode(accAcceptOffer.error) === GATEWAY_NOT_CONFIGURED
        ? "paused"
        : "failed"
      : accAcceptOffer.isSuccess
        ? "busy"
        : "choose"

  const coursewareQuery = useQuery({
    ...coursewareQueryOptions.forOffering(selected?.offeringId ?? 0),
    enabled: signedIn && selected !== null,
  })

  const lessonQuery = useQuery({
    ...coursewareQueryOptions.lesson(lesson ?? 0),
    enabled: signedIn && lesson !== null,
  })

  /** Every published thread on the courses this student is enrolled on. */
  const discussionsQuery = useQuery({
    ...discussionsQueryOptions.mine(),
    enabled: signedIn,
  })

  const [postingIn, setPostingIn] = useState<string | null>(null)

  const postToDiscussion = useMutation({
    mutationFn: (v: { id: number; body: string }) =>
      discussionsApi.post(v.id, v.body),
    onSuccess: (_data, v) => {
      const thread = discussionsQuery.data?.find((d) => d.id === v.id)

      if (thread === undefined) return

      setLocalNotices((all) => [
        { text: postReceipt(thread.isGraded), when: "Just now" },
        ...all,
      ])
    },
    onSettled: () => {
      setPostingIn(null)
      void discussionsQuery.refetch()
    },
    onError: (e: unknown) =>
      setLocalNotices((all) => [
        {
          // The server's own words — it says WHY, and a closed thread saying
          // so is the whole point of the refusal.
          text: errorMessage(e, "That post could not be sent — try again."),
          when: "Just now",
        },
        ...all,
      ]),
  })

  /**
   * This student's conversations, and how many messages are waiting.
   *
   * GATED ON THE MODULE, not on the view. `learnViewOpens("msgs", flags)` —
   * the literal view key, not the one being shown — answers "does this school
   * have Messaging", so the badge still reads from any screen while a school
   * without the add-on fires no request the API would 403.
   *
   * POLLED ONLY WHILE THE INBOX IS ON SCREEN, which is the same condition the
   * render branch below uses (`overlay === null && view === "msgs"`): a lesson
   * overlay hides the card while `view` is still "msgs", and polling behind it
   * would be a read nobody can see. See MESSAGES_POLL_MS for why this is not
   * polled from everywhere — the notice and the bell cover that now.
   */
  const inboxPolls = view === "msgs" && overlay === null
  const messagesQuery = useQuery({
    ...messagesQueryOptions.inbox(),
    enabled: signedIn && learnViewOpens("msgs", flags),
    refetchInterval: inboxPolls ? MESSAGES_POLL_MS : false,
    // The bell's own setting. A student's phone in a pocket should not be
    // re-reading their whole correspondence.
    refetchIntervalInBackground: false,
  })

  // Not polled: who you MAY write to changes when a registration does, not
  // while you are typing.
  const recipientsQuery = useQuery({
    ...messagesQueryOptions.recipients(),
    enabled: signedIn && learnViewOpens("msgs", flags),
  })

  const sendMessage = useMutation({
    mutationFn: (v: { to: number; offeringId: number; body: string }) =>
      messagesApi.send(v.offeringId, v.to, v.body),
    onSettled: () => void messagesQuery.refetch(),
    onError: (e: unknown) =>
      setLocalNotices((all) => [
        {
          text: errorMessage(e, "That message could not be sent — try again."),
          when: "Just now",
        },
        ...all,
      ]),
  })

  const readThread = useMutation({
    mutationFn: (threadId: number) => messagesApi.markRead(threadId),
    onSuccess: () => void messagesQuery.refetch(),
  })

  /**
   * Opening an announcement IS reading it (README ruling E).
   *
   * Nothing here is pressed: the feed posts this the moment a row is opened,
   * once per announcement (`readOnOpen`). What it changes is the badge, so
   * the badge is what is asked again — the count travels with the bell's own
   * list, so one refetch moves both and they cannot disagree.
   *
   * A failure is silent on purpose. The reader did open it; a receipt that
   * did not land is not something they can act on, and the badge simply
   * stays lit until the next open or the next load.
   */
  const readAnnouncement = useMutation({
    mutationFn: (id: number) => announcementsApi.read(id),
    onSuccess: () => void notificationsQuery.refetch(),
  })

  /**
   * The ✕ on a platform notice — quiet, and no confirm (ruling E).
   *
   * The row stands until the server has confirmed it is gone, rather than
   * being hidden here first: a local list of dismissed ids would suppress a
   * notice for the rest of the session on a request that never landed, and a
   * CRITICAL notice is exactly the one ruling E pins so it cannot be missed.
   * The failure is said out loud in the bell, because a ✕ that silently did
   * nothing is the one outcome the reader would read as success.
   */
  const dismissNotice = useMutation({
    mutationFn: (id: number) => announcementsApi.dismissNotice(id),
    onError: (e) =>
      setLocalNotices((all) => [
        {
          text: errorMessage(e, "That notice could not be dismissed."),
          when: "Just now",
        },
        ...all,
      ]),
    onSettled: () => void noticesQuery.refetch(),
  })

  const completeLesson = useMutation({
    mutationFn: (v: { lessonId: number; pagesRead: number }) =>
      coursewareApi.complete(v.lessonId, v.pagesRead),
    onSuccess: () => {
      // Both the tree and the rings move when a lesson is finished. Refetched
      // rather than invalidated: this page holds no query client, and these
      // are the two that changed.
      void coursewareQuery.refetch()
      void progressQuery.refetch()
    },
  })

  /**
   * The selected course with its real content hung on it.
   *
   * The modules belong to the offering, so they arrive on their own call and
   * are joined here rather than being carried by every course in the list —
   * the hub draws one course's accordion at a time.
   */
  const selectedWithContent: Course | null =
    selected === null
      ? null
      : {
          ...selected,
          percent: progress[String(selected.offeringId)]?.percent ?? null,
          modules:
            coursewareQuery.data === undefined
              ? []
              : toCourseModules(coursewareQuery.data),
        }

  /**
   * The Courses section's subtitle, which depends on what is under it.
   *
   * Bundle 51 made it conditional: the module-by-module sentence describes
   * populated content, and over an empty course it was a rule about reading
   * lessons that are not there. Nothing publishes content yet, so today this
   * is the line every course carries.
   */
  const lessonsSub =
    selectedWithContent === null || selectedWithContent.modules.length === 0
      ? "Lessons appear here when your lecturers publish them"
      : "Module by module — every page of a lesson must be read before it counts complete"

  // Read back off the derived course, so a lesson finished from inside the
  // module page ticks there too.
  const openModule =
    selectedWithContent?.modules.find((m) => m.title === moduleTitle) ?? null

  /**
   * Everything this session put on the tab, gone — whether the student signed
   * out or the session ended on its own.
   *
   * One function for both, because they are the same act: the ruling attaches a
   * banner to one of them and not the other, and nothing else differs. A second,
   * shorter copy for the expiry is how a `?view=forgot` read or the last matric
   * number typed here survives into somebody else's sign-in.
   *
   * The bearer has to go with it. Clearing only the React state left the token
   * in localStorage, which the rehydrate above would then use to sign the student
   * straight back in on the next refresh — sign-out that does not survive a
   * reload is not sign-out.
   *
   * `reason` is what the engine passes: null for a deliberate sign-out — this
   * tab's own, or another tab's arriving over the channel — and the reason it
   * ended otherwise. It is only used to decide whether a banner is owed, since
   * the teardown itself is the same either way.
   *
   * Stable by construction: every call in it is a `useState` setter or a module
   * function, so the effect below can depend on it without re-registering on
   * every keystroke.
   */
  const endStudentSession = useCallback(
    (reason: SessionEndReason | null = null) => {
      void logoutFromBackend().finally(() => {
        // The logout request itself can 401, try to refresh, and be refused —
        // and a refused refresh writes down that the session ended
        // (`noteRefusedRefresh`), which would greet somebody who pressed Sign
        // out with a banner explaining that their session ended. After a
        // deliberate sign-out there is nothing to explain, so it goes. An
        // expiry's record is left alone: the engine wrote it a moment ago and it
        // is the whole point of the banner.
        //
        // §73's third key is NOT cleared here, deliberately. Every path that
        // reaches this branch has already had the engine clear it synchronously
        // — `signOutEverywhere`, which the Sign out button calls immediately
        // before this, and the channel's own deliberate-sign-out branch — and
        // `noteRefusedRefresh` writes `{KEY}` alone, so the 401 the logout
        // request may itself meet leaves nothing in `{KEY}-drafts` for a second
        // clear to find. A copy here would be a line nothing can make fire.
        if (reason === null) {
          clearSessionEnd("student")
        }
      })
      setSession(null)
      setView("home")
      // A ?view=forgot read on a load whose session was then restored must
      // not surface now: sign-out lands on an empty sign-in card.
      setLgView(null)
      setSignInMatric("")
    },
    []
  )

  /**
   * Which app's session the bearers in this tab belong to.
   *
   * /portal and /learn share this module and its two localStorage keys — one
   * institution host serves both — so when the server refuses to rotate a
   * refresh token, the refusal has to be written under the right app's key:
   * `qv-sx-student` here, which is what puts the STUDENT wording on the banner
   * rather than the portal's. Only one of the two route groups is ever mounted
   * in a tab, so registering on mount and letting go on unmount tells them
   * apart.
   */
  useEffect(() => {
    setTabSessionApp("student")

    return () => setTabSessionApp(null)
  }, [])

  /**
   * The student app's session, per the ruling (bundle 46 README §"Bundle 71",
   * bundle 47 README §"Bundle 73"): a 30-day refresh window, NO idle timeout
   * and NO absolute cap.
   *
   * THE ABSENCE OF AN IDLE TIMER HERE IS THE RULING, NOT AN OMISSION. "STUDENT
   * APP: 30-day refresh, NO idle timeout (phones; friction > risk). Sign out
   * stays one tap away." So this app binds no activity listeners and never
   * opens the "Still there?" warning — `sessionPolicy("student")` is `0 / 0` on
   * idleness and the cap, and `sessionWatchesActivity` is false for it. Do not
   * add an idle timeout here to match the console and the portal; their numbers
   * exist because a staff account can erase an institution and because a
   * registry PC is shared, and neither is true of a student's phone.
   *
   * What it DOES run is a ticker, for the one number it has: `refreshDays: 30`,
   * measured from sign-in and persisted, so no amount of reloading extends it.
   * The server remains the authority — it issues the refresh token with that
   * lifetime and refuses to rotate it afterwards — and the client rule is the
   * courtesy that gets there first, which is what lets the banner say "Your
   * session ended — please sign in again" instead of leaving a phone to meet the
   * refusal as a failed request. An earlier version of this comment said the 30
   * days was the server's alone and "no number for it appears on this side at
   * all"; that is no longer true, and the change was deliberate.
   *
   * The engine is mounted for the other two halves of the ruling as well:
   *  - the expired banner, for the session that ends anyway — the 30 days
   *    elapsing, or the session being revoked — and the screen to come back to.
   *  - "a sign-out in one tab signs out every tab", which this app had in no
   *    form before: its session is React state plus a localStorage bearer, so a
   *    second tab knew nothing of the first. The channel is what tells it.
   */
  const sx = useSessionTimeout({
    app: "student",
    authed: signedIn,
    // The screen AND, on a course, which course: "your course" cannot be
    // reopened without it, and `selected` would otherwise fall back to the first
    // course in the rail — a real screen under a course nobody asked for.
    view: learnScreenKey(view, courseCode),
    where: learnScreenLabel(view),
    // Whose session this is, so the words it kept are only handed back to the
    // student who typed them. A phone has one owner; a lab machine does not.
    account: studentId === null ? null : String(studentId),
    onEnd: endStudentSession,
    onRestore: (record) => {
      // "After sign-in the app RETURNS to that screen, with any open draft
      // restored" (README §"Bundle 71"). The screen first, so the card that owns
      // a kept draft is the one that mounts; the drafts wait in the registry
      // until that card asks for them.
      const kept = parseLearnScreen(record.view)
      // And not a screen this INSTITUTION is known not to have. A module
      // switched off between the sign-out and the sign-in would otherwise be
      // reopened by the back door, past a rail that no longer draws a door to
      // it.
      //
      // KNOWN not to have: this runs in the same render that first enables the
      // flags read, so `flags` is undefined here every time and a gate
      // demanding a definite "on" would refuse every gated screen always —
      // including at a school that owns the module, after a banner that
      // promised "you'll land back on {screen}". `learnRestoreOpens` refuses
      // on a definite off and on a module with no screens in this build, and
      // otherwise restores the screen and lets the view's own gate draw the
      // isn't-available card when the answer arrives.
      if (kept !== null && learnRestoreOpens(kept.view, flags)) {
        setView(kept.view)
        if (kept.courseCode !== null) setCourseCode(kept.courseCode)
      }

      // But only this student's own drafts: a reply to a lecturer and a post in
      // a graded discussion are somebody's unsaved words, and a record that
      // names nobody fails closed — unknown is not a match.
      if (studentId !== null && record.account === String(studentId)) {
        seedSessionDrafts("student", record.drafts)
      }
    },
  })

  /**
   * The server refusing to rotate: the one way a student's session ends
   * unexpectedly, and until now the one the app said nothing about.
   *
   * `refreshWithBackend` writes down WHY it was refused before it drops the
   * bearers (backendAuth's `noteRefusedRefresh`), which is what puts the banner
   * on the sign-in card. Two things it cannot do from there: it has no idea
   * which screen this tab is on — a request failing in the background has no
   * view — and it cannot see the drafts open in this one. So this fills both in,
   * and then ends the session rather than leaving a signed-in shell whose every
   * request answers 401 until the student happens to reload.
   *
   * Guarded on the record's existence, which is the only honest signal that the
   * refusal actually happened: a 401 on a request that never tried to refresh —
   * a wrong password at sign-in, most often — leaves none, and must not sign
   * anybody out.
   */
  useEffect(() => {
    if (!signedIn) return

    apiClient.setHooks({
      onUnauthorized: () => {
        const refused = readSessionEnd("student")
        if (refused === null) return

        writeSessionEnd("student", {
          ...refused,
          view: learnScreenKey(view, courseCode),
          where: learnScreenLabel(view),
          // The registry holds what is open in THIS tab, which is the half of
          // "with any open draft restored" the refusal path could not see.
          drafts: { ...refused.drafts, ...readSessionDrafts("student") },
          ...(studentId === null ? {} : { account: String(studentId) }),
        })

        // The words have MOVED into `{KEY}` — that is the line above — so the key
        // that was holding them a second at a time goes, exactly as the engine's
        // own `expire` does it. This is the ONE ending that does not pass through
        // the engine, so nothing else will: left behind, both keys would hold the
        // same drafts and §73's "a session that ENDED leaves one key or the
        // other" would be false on the student app's only expiry path.
        clearSessionLiveDrafts("student")

        // The reason goes WITH the teardown. `endStudentSession`'s default is
        // null, which it reads as "a deliberate sign-out" and answers by
        // clearing the record — the one written two statements above, which is
        // this app's only expiry artefact. Dropped, the banner has nothing to
        // say, `takeSessionEnd` finds no screen to return to and no drafts to
        // restore, and a second learn tab whose own request then 401s reads
        // nothing and returns early, leaving a signed-in shell that can no
        // longer fetch anything.
        //
        // `refused.reason` is what the server's refusal was named
        // (`sessionEndReasonFromCode`, ./store); the fallback is the only
        // reason this path can mean, and any non-null value takes the same
        // branch.
        endStudentSession(refused.reason ?? "refresh")
      },
    })

    return () => apiClient.setHooks({ onUnauthorized: undefined })
  }, [courseCode, endStudentSession, signedIn, studentId, view])

  // Nothing is drawn while we do not yet know. Rendering the sign-in screen
  // here would flash it at a student who is already signed in, and rendering
  // anything else would be inventing a screen nobody drew.
  if (session === "checking") return null

  if (student === null && lgView === "fpw") {
    return (
      <StudentForgotPassword
        onBack={() => {
          // The forgot card's address goes with it (SA37:1428); the sign-in
          // card comes back with the matric number it had.
          setLgView(null)
        }}
      />
    )
  }

  if (student === null) {
    return (
      <StudentSignIn
        chrome={chrome}
        initialMatric={signInMatric}
        onForgot={(matric) => {
          setSignInMatric(matric)
          setLgView("fpw")
        }}
        onSignIn={async (matric, password) => {
          try {
            const user = await loginWithBackend({
              identifier: matric,
              password,
            })
            // Nulls dropped rather than stringified. `String(null)` is
            // "NULL", which is merely not "STUDENT" by luck; a role that could
            // not be established must be absent from the list, not a value in
            // it. This gate stays ABOVE storeAuthTokens below, so a refused
            // sign-in persists no bearer.
            const roles = [user.role, ...user.roles].filter((r) => r !== null)

            if (!roles.includes(UserRole.STUDENT)) {
              // The sign-in copy already says where staff go; this is the
              // same sentence at the moment it becomes relevant.
              return "That account is not a student account. Staff sign in on the institution portal."
            }

            // Without this the bearer never reaches apiClient and every
            // authenticated request that follows answers 401 — silently, as an
            // empty list rather than an error.
            storeAuthTokens({
              accessToken: user.accessToken,
              refreshToken: user.refreshToken,
            })

            setSession({
              name: user.name.trim() !== "" ? user.name : matric,
              matric,
              profile: user.student,
            })
            return null
          } catch (e) {
            // The same message for a wrong password as for a matric number
            // with no account behind it. A deactivated account is named,
            // which the API only reveals after the password is right; so are
            // the limiter's 429 and a host with no school behind it.
            return studentSignInRefusal(e)
          }
        }}
      />
    )
  }

  const greeting = greetingFor()

  // The header chip and the home banner both name the signed-in student, so
  // they derive their initials from one place rather than two.
  const initials = student.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  return (
    <LearnShell
      view={view}
      onNavigate={(next) => {
        setView(next)
        setCourseCode(null)
        setModuleTitle(null)
        setLesson(null)
        setQuizDone(false)
      }}
      // The course view names the course, as the canvas does — the real one
      // now, rather than the seeded "CSC 201 — Data structures and
      // algorithms" every student in the estate used to see above whichever
      // course they had actually opened.
      crumb={
        view === "course" && selected !== null
          ? `${selected.code} — ${selected.title}`
          : CRUMB[view]
      }
      identity={{
        // SA37:150-153: "{shortName} Learning", the link host and the
        // accent-square lettermark (bundle 60 STUDENT HEADER).
        school:
          chrome === null
            ? null
            : {
                title: chrome.learningTitle,
                host: chrome.host,
                lettermark: chrome.lettermark,
              },
        name: student.name,
        initials,
        matric: student.matric,
        // Bundle 28 settles the vocabulary: the chip reads "200L", and
        // "Year N" is gone from the canvas entirely.
        year: levelLabel(student.profile?.level) ?? "",
      }}
      courses={rail}
      courseCode={courseCode}
      onCourse={(code) => {
        setCourseCode(code)
        setCourseTab("lessons")
        setView("course")
        // The lessons surface is shared, so a lesson or module left open on
        // the course you are leaving would otherwise be drawn under the new
        // course's banner — the old content named as the new course's.
        setLesson(null)
        setModuleTitle(null)
      }}
      notices={notices}
      unread={unreadCount}
      // Assessments is the one left without a source: it is Moodle-backed and
      // nothing is synced. Announcements is real — it is the feed this student
      // can actually see — and Messages now carries the server's own count. A
      // count with no source reads as zero rather than as an invented three.
      // Q102: the bell counts notifications, the Announcements badge counts
      // announcements. They were one number until the fan-out started saying
      // what it was about — the two agreed only because announcements were
      // the only producer, and the first other one would have broken it
      // silently. Messages is a producer of its own again: its badge counts
      // the threads waiting on this student, which is not what the bell counts.
      //
      // Assessments now has a LIST source and still no completion source: the
      // canvas turns this badge on for a quiz that is not done, and nothing
      // records that a student did one. Counting every quiz would badge the
      // work rather than the outstanding work, which is a different number
      // wearing the same red.
      //
      // Q102: the bell counts notifications, this counts announcements.
      // Hidden at zero, literal to nine, "9+" past it.
      badges={{
        assess: 0,
        // The server's number, not the page's: meta.unread on GET /messages,
        // the same read the inbox itself is drawn from. Pending or failed, the
        // badge is hidden rather than guessed — LearnShell hides it at zero.
        msgs: messagesQuery.data?.unread ?? 0,
        announce: unreadAnnouncements,
      }}
      flags={flags}
      onMarkAllRead={() => readAllNotices.mutate()}
      onSignOut={() => {
        // The ruling: "a sign-out in one tab signs out every tab" — new to this
        // app, whose session was React state and a bearer nothing announced. The
        // engine tells the other student tabs and keeps nothing; the teardown is
        // this tab's own, and it is the same one an expiry runs. A deliberate
        // sign-out leaves no banner and no draft behind.
        sx.signOutEverywhere()
        endStudentSession()
      }}
    >
      {/*
        THE FLAG-GATED MODULES (START_HERE §5 step 1).

        A module this institution does not have answers with the drawn
        isn't-enabled card, not a 404 and not a blank frame — Payments at
        SA:1102-1104, Accommodation at SA:1221-1226. Behind `overlay === null`
        like every other view here, so a lesson or a quiz still covers it.

        There is no branch for the module being ON because neither module's
        screens exist in this build yet. `STUDENT_SURFACE_BUILT` — this app's
        half of the surface gate, which is per-app since the console's
        accommodation tabs are drawn and this app's are not — keeps the rail
        from drawing a door to an empty room until they do, and the slice that
        lifts them flips that entry and adds the branch here.
      */}
      {overlay === null &&
        learnShowsNotEnabled(view, flags) &&
        (() => {
          const notice = learnModuleNotice(
            view,
            chrome?.school ?? "",
            chrome?.short ?? ""
          )

          // Null on a host whose school did not resolve: both bodies are
          // sentences about THIS institution, and the app's rule is to draw no
          // identity rather than one that is not this one (chromeFor).
          return notice === null ? null : <ModuleNotEnabled notice={notice} />
        })()}

      {overlay === null && view === "home" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <HomeBanner
            greeting={greeting}
            name={student.name}
            initials={initials}
            matric={student.matric}
            // Level, programme and academic week are the canvas's own values
            // until the backend supplies them per student; the date is real.
            standing={standingLine({
              level: levelLabel(student.profile?.level),
              programme: student.profile?.programme?.name,
              week: weekLabel(student.profile?.academicWeek),
            })}
            // Null, not an empty array, while the papers are still being
            // fetched or the fetch failed: an empty list is the claim that
            // nothing is scheduled, and a request in flight has not made it.
            stats={stats(
              student.profile,
              sittableQuery.isLoading || sittableQuery.isError
                ? null
                : (sittableQuery.data ?? null)
            )}
          />

          {/* G31's one long "today" card (SA:270-298). Three lanes, three
              live sources, and each one drops when its own source is empty —
              so the card says what today asks of this student and nothing
              about students in general. All three empty and the card is
              still drawn, carrying its one ruled sentence
              (README:1568-1569, correcting D-21) — but only once all three
              sources have actually answered. The three queries are
              `enabled: signedIn`, so the first paint after sign-in has all
              three in flight, and the rule the home strip states just above
              for the same source holds here too: an empty list is the claim
              that nothing is scheduled, and a request in flight has not
              made it. Unanswered, the card withholds; it does not tell a
              student with a paper due tonight that their day is clear. */}
          <TodayCard
            due={dueSegment(sittableQuery.data ?? [])}
            live={liveSegment(liveQuery.data ?? [])}
            closes={closesSegment(discussionsQuery.data ?? [])}
            sourcesAnswered={
              !sittableQuery.isLoading &&
              !sittableQuery.isError &&
              !liveQuery.isLoading &&
              !liveQuery.isError &&
              !discussionsQuery.isLoading &&
              !discussionsQuery.isError
            }
            // The same two calls the Quizzes & exams row makes, acting on the
            // lane's own ids rather than on a paper found by title.
            onStart={(paper) => {
              if (paper.resumeAttemptId !== undefined) {
                void resumeAttempt.mutate(paper.resumeAttemptId)

                return
              }

              if (paper.paperId !== undefined) {
                void openAttempt.mutate(paper.paperId)
              }
            }}
            // The canvas opens the thread itself — `goDisc` sets
            // `{ view: "disc", discOpen: "d1" }` (SA:1546) — so the lane that
            // named a thread lands on THAT thread, not on whichever one the
            // list happens to hold first.
            onOpenThread={(threadId) => {
              setDiscOpen(threadId)
              setView("disc")
            }}
          />

          {/* Q106's three-column row, two of three. "My standing" waits for
              its quiz source — half-input standing is a 67%-shaped invention. */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.5fr 1fr",
              gap: 16,
              alignItems: "start",
            }}
          >
            <ThisWeek
              rows={(eventsQuery.data ?? [])
                .filter((e) => e.isVisible && inWeek(e))
                .map((e) => toWeekRow(e))}
              loading={eventsQuery.isLoading}
              failed={eventsQuery.isError}
              onRetry={() => void eventsQuery.refetch()}
            />

            {/* The canvas's third column is one flex column of two cards, 16
                apart (SA:362-388) — Latest marks, then Recent activity under
                it. Not a second grid cell: they stack. */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <LatestMarks
                marks={toLatestMarks(gradeMarks)}
                onAllGrades={() => setView("grades")}
                loading={gradesQuery.isLoading}
                failed={gradesQuery.isError}
                onRetry={() => void gradesQuery.refetch()}
              />

              {/* Ruling 43 (README:1567-1568), drawn at SA:375-387. The
                  student's own notifications, newest five — the same request
                  the bell above is already reading, sliced. */}
              <RecentActivity
                rows={recentActivity}
                loading={notificationsQuery.isLoading}
                failed={notificationsQuery.isError}
                onRetry={() => void notificationsQuery.refetch()}
              />
            </div>
          </div>
        </div>
      )}

      {overlay === null &&
        view === "course" &&
        selectedWithContent !== null && (
          <CourseHeader
            course={selectedWithContent}
            tab={courseTab}
            onTab={setCourseTab}
            onMessageLecturer={() => setView("msgs")}
          />
        )}

      {overlay === null && view !== "course" && SECTION[view] !== undefined && (
        <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          <div
            style={{
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: "-0.015em",
            }}
          >
            {SECTION[view]?.title}
          </div>
          <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            {view === "lessons" ? lessonsSub : SECTION[view]?.sub}
          </div>
        </div>
      )}

      {/* Q126: THIS course's own grade, not the whole semester's table. The
          tab rendered every course the student takes, which is what the
          Grades screen in the rail is for — and it carried a four-component
          weights card for components no grading scheme records.

          It will read as three em dashes until the course hub is wired.
          `courses` is still the COURSES fixture, so `selected` is a seeded
          course ("CSC 201") whatever the rail was clicked on, and no real
          grade carries that code. Matching on the rail's own code instead
          would find a real row — and hang one course's marks under another
          course's name, which is the failure this screen must not have.
          Empty is the correct answer while the surface below it is seeded. */}
      {overlay === null &&
        view === "course" &&
        courseTab === "grades" &&
        selected !== null && (
          <CourseGrade
            cards={courseGradeCards(
              gradeMarks.find((g) => g.courseCode === selected.code) ?? null
            )}
          />
        )}

      {overlay === null &&
        view === "course" &&
        courseTab === "media" &&
        selected !== null && (
          <MediaLibrary
            onOpen={openFromShelf}
            // This course's media, not the institution's. It rendered the
            // standalone shelf verbatim, so every course showed every other
            // course's material — the sibling Grades tab already narrows.
            items={forCourse(shelfRead.items, selected.courseId)
              .filter(isWatchable)
              .map(toStudentMedia)}
            courses={[]}
          />
        )}

      {/* Not until the lesson is here. The viewer indexes `pages[page]`, and
          an empty array during the fetch is an undefined page — which is a
          crash, not a blank. It never had to handle one while the pages came
          from a fixture that was always already there. */}
      {overlay === null &&
        onLessonsSurface(view, courseTab) &&
        lesson !== null &&
        selected !== null &&
        lessonQuery.data !== undefined && (
          <LessonViewer
            // Remounted per lesson: the viewer keeps which page you are on
            // and which you have read, and opening a second lesson must not
            // inherit the first one's place in it.
            key={lesson}
            // The lesson's own title, from the lesson. It was the state — the
            // title WAS the identity, which is how a fixture keyed on one
            // works and a real lesson does not.
            title={lessonQuery.data?.title ?? ""}
            context={`${selected.code} · ${
              openModule?.title.split(" — ")[0] ?? "Module"
            }`}
            pages={
              lessonQuery.data === undefined
                ? []
                : toLessonPages(lessonQuery.data)
            }
            onBack={() => setLesson(null)}
            onComplete={(pagesRead) => {
              completeLesson.mutate({ lessonId: lesson, pagesRead })
              finishLesson(lessonQuery.data?.title ?? "")
            }}
            onDownloadPdf={() =>
              setLocalNotices((all) => [
                {
                  text: "PDF download started — Worked examples, AVL rotations · logged",
                  when: "Just now",
                },
                ...all,
              ])
            }
          />
        )}

      {overlay === null &&
        onLessonsSurface(view, courseTab) &&
        lesson === null &&
        openModule !== null &&
        selected !== null && (
          <ModuleOverview
            module={openModule}
            courseCode={selected.code}
            onBack={() => setModuleTitle(null)}
            onOpenItem={openItem}
          />
        )}

      {/* Both surfaces, as the canvas serves them — see onLessonsSurface.
          The course page's own Lessons tab had no branch at all here, so it
          rendered its banner and then nothing — a blank tab, and the one
          Bundle 51's empty state is written for. */}
      {/*
       * B213 Part 4 item 1 — the handouts section of the course page.
       *
       * AT THE TOP OF THE LESSONS TAB, ABOVE WEEK 1 — B214 §6, which confirmed
       * the guess this shipped on and then placed it precisely. Not Media
       * (that tab is video), and not a tab of its own. It is rendered BEFORE
       * CourseHub for that reason: the hub draws the weeks, so anything that
       * sits above Week 1 has to precede it in the tree.
       *
       * NOT GATED ON THE SECTION BEING NON-EMPTY. The drawn surface has its
       * own empty state ("No handouts are on sale for this course."), so
       * hiding the card when the list is empty would
       * discard a sentence Design drew. It IS gated on the fetch having
       * answered: rendering the empty state while the request is in flight
       * tells a student there is nothing when nobody has looked yet.
       */}
      {overlay === null &&
        onLessonsSurface(view, courseTab) &&
        lesson === null &&
        openModule === null &&
        selected !== null &&
        handoutsQuery.data !== undefined && (
          <CourseHandouts
            courseCode={selected.code}
            handouts={handoutsQuery.data}
            onBuy={(handout) => {
              setPayError(null)
              setPayFor(handout)
            }}
            onRead={(handout) => {
              /*
               * `saleRef` IS NON-NULL WHENEVER `bought` IS, which is the
               * server's own pairing — but the type is nullable and a Read
               * button that silently did nothing would be worse than one that
               * is simply not there.
               */
              if (handout.saleRef !== null) setReadingRef(handout.saleRef)
            }}
            onCheck={(attempt) => {
              setChecking((prev) => new Set(prev).add(attempt.ref))
              checkAttempt.mutate(attempt.ref)
            }}
            onReceipt={(handout) => {
              if (handout.saleRef !== null) setReceiptRef(handout.saleRef)
            }}
            checking={checking}
          />
        )}

      {/*
       * THE PAY SHEET — B214 §2.
       *
       * MOUNTED OUTSIDE THE SURFACE GUARDS ABOVE, on `payFor` alone. It is a
       * fixed overlay, so nesting it under the lessons-surface predicates
       * would mean a student who somehow changed tab mid-decision got no
       * sheet and no cancel — the handout is already chosen by the time this
       * renders, and shutting it is the only way out either way.
       */}
      {/*
       * THE READER — B211 / B214 §1. Full-bleed, so like the pay sheet it is
       * mounted on its own state and not under the lessons-surface guards:
       * it covers the shell rather than sitting inside it.
       */}
      {readingRef !== null && selected !== null && (
        <HandoutReader
          saleRef={readingRef}
          courseCode={selected.code}
          onClose={() => setReadingRef(null)}
        />
      )}

      {/*
       * THE RECEIPT — B214 §9. z-index 62 in the canvas, above the reader's
       * 60, because a student can open it from a row behind an open reader.
       */}
      {receiptRef !== null && (
        <HandoutReceipt
          saleRef={receiptRef}
          onClose={() => setReceiptRef(null)}
        />
      )}

      {payFor !== null && (
        <HandoutPaySheet
          handout={payFor}
          busy={openCheckout.isPending}
          error={payError}
          onCancel={() => {
            setPayFor(null)
            setPayError(null)
          }}
          onPay={() => openCheckout.mutate(payFor)}
        />
      )}

      {overlay === null &&
        onLessonsSurface(view, courseTab) &&
        lesson === null &&
        openModule === null &&
        selectedWithContent !== null && (
          <CourseHub
            courses={courses.map((c) => ({
              ...c,
              percent: progress[String(c.offeringId)]?.percent ?? null,
            }))}
            selected={selectedWithContent}
            onSelect={setCourseCode}
            onOpenModule={(m) => setModuleTitle(m.title)}
            onOpenItem={openItem}
          />
        )}

      {overlay === null && view === "live" && (
        <LiveClasses
          classes={(liveQuery.data ?? []).map((sn) => toLiveClass(sn, liveNow))}
          loading={liveQuery.isLoading}
          failed={liveQuery.isError}
          onRetry={() => void liveQuery.refetch()}
          // The real figure, from the same homeStats the tiles read. It was
          // hardcoded to 82 three hundred lines below where the page already
          // had it.
          //
          // Q99: null, not zero. A student whose institution has taken no
          // register has not attended none of their classes — the strip draws
          // the em dash and says so, exactly as the home tile above it does.
          attendancePercent={attendance?.percent ?? null}
          // Q98: the second clause named a grade component that does not
          // exist. The copy names the mechanism instead.
          attendanceNote={attendanceNote}
          matric={student?.matric ?? ""}
          onRoomUnavailable={(reason) =>
            setLocalNotices((all) => [
              { text: reason, when: "Just now" },
              ...all,
            ])
          }
          onLeft={(receipt) =>
            setLocalNotices((all) => [
              { text: receipt, when: "Just now" },
              ...all,
            ])
          }
          onOpenLecture={(sessionId) => router.push(`/learn/live/${sessionId}`)}
          onWatchRecording={(title) => {
            // The canvas sends the student to the media library and logs the
            // open — the recording lives there, not behind its own player.
            setView("medialib")
            setLocalNotices((all) => [
              {
                text: `Opened the recording — ${title} · the open is logged`,
                when: "Just now",
              },
              ...all,
            ])
          }}
        />
      )}

      {overlay === null && view === "disc" && (
        <Discussions
          threads={(discussionsQuery.data ?? []).map((d) => toDiscussion(d))}
          posting={postingIn}
          openThreadId={discOpen}
          loading={discussionsQuery.isLoading}
          failed={discussionsQuery.isError}
          onRetry={() => void discussionsQuery.refetch()}
          onPost={(threadId, body) => {
            setPostingIn(threadId)
            postToDiscussion.mutate({ id: Number(threadId), body })
          }}
        />
      )}

      {overlay === null && view === "announce" && (
        <Announcements
          items={announcementFeed}
          // Two sources feed one list, so the card is still loading while
          // EITHER is, and it failed if EITHER did: half a feed rendered as
          // the whole of it is the same false claim as an empty one.
          loading={noticesQuery.isLoading || ourAnnouncementsQuery.isLoading}
          failed={noticesQuery.isError || ourAnnouncementsQuery.isError}
          onRetry={() => {
            void noticesQuery.refetch()
            void ourAnnouncementsQuery.refetch()
          }}
          onOpen={(readId) => readAnnouncement.mutate(readId)}
          onDismiss={(dismissId) => dismissNotice.mutate(dismissId)}
        />
      )}

      {overlay === null && view === "msgs" && learnViewOpens(view, flags) && (
        <Messages
          threads={(messagesQuery.data?.threads ?? []).map((t) => toThread(t))}
          recipients={(recipientsQuery.data ?? []).map(toRecipient)}
          sending={sendMessage.isPending}
          loading={messagesQuery.isLoading}
          failed={messagesQuery.isError}
          onRetry={() => void messagesQuery.refetch()}
          onOpen={(threadId) => readThread.mutate(Number(threadId))}
          onSend={(recipientId, body) => {
            const parts = recipientParts(recipientId)

            if (parts === null) return

            sendMessage.mutate({ ...parts, body })
          }}
        />
      )}

      {overlay === null && view === "grades" && (
        <Grades
          stats={gradeStats}
          rows={gradeRows}
          // The server's own term, not a literal. "Grades — 2026/2027 · 1st
          // semester" was hard-coded, so every institution in every session
          // read the same heading over marks from whichever term they were
          // actually in.
          term={gradesTitle(gradesQuery.data?.term ?? null)}
          // Q100: three distinct states. A failed request must not render as
          // "you have no grades", which is what this screen said for every
          // failure until now.
          loading={gradesQuery.isLoading}
          failed={gradesQuery.isError}
          onRetry={() => void gradesQuery.refetch()}
        />
      )}

      {overlay === null && view === "medialib" && (
        <MediaLibrary
          items={shelf}
          courses={shelfCourses}
          onOpen={openFromShelf}
          // B160 §6: WHY the shelf is empty, on the standalone shelf only.
          // The per-course view above passes neither — its emptiness is about
          // that course, not about this student's rung.
          reason={shelfRead.reason}
          rung={student.profile?.level?.name ?? null}
        />
      )}

      {overlay === null && view === "assess" && (
        <Assessments
          // Q104 unblocked this. The row wanted a kind, a mark and an attempt
          // count that the wire does not carry, and the ruling answered all
          // three by removal: no EXAM pill, an em dash for the mark, no
          // attempts line at all. The kind became answerable at the same time
          // — the sync had hardcoded every row as an assignment and now pulls
          // Moodle's quiz module too, so "is this a quiz" is a real question
          // with a real answer instead of a constant.
          // One source: papers authored in QHub, which carry questions and
          // can be SAT. The Moodle mirror that used to be merged in behind
          // them is gone — it never had a row to contribute.
          rows={(sittableQuery.data ?? []).map(toSittableRow)}
          onStart={(row) => {
            // Act on the row that was clicked. It used to find the paper by
            // matching its TITLE, which starts the wrong one of two papers
            // sharing a name; the row carries its own id now.
            if (row.resumeAttemptId !== undefined) {
              void resumeAttempt.mutate(row.resumeAttemptId)

              return
            }

            if (row.paperId !== undefined) void openAttempt.mutate(row.paperId)
          }}
          loading={sittableQuery.isLoading}
          failed={sittableQuery.isError}
          onRetry={() => {
            void sittableQuery.refetch()
          }}
        />
      )}

      {/*
        ACCOMMODATION (SA, the ACCOMMODATION block; B75).

        Behind `learnViewOpens` — a DEFINITE "on" and the built surface — so
        this and the gate branch above can never both draw AND NEITHER DRAWS
        WHILE THE FLAGS READ IS IN FLIGHT. `!learnShowsNotEnabled` was the
        condition here and it is false on an unknown flag, so this drew the
        module before anyone knew whether the school had it. The two branches
        answer different questions: that one a flag that is a definite OFF,
        this one the API refusing a module the flag said was on. Both are real
        — the flag read is three minutes stale by design, and
        FEATURE_NOT_RELEASED is answered on a flag that is on (B82 #1).

        THE REFUSAL'S OWN SENTENCE IS THE HEADING, per B81 #5: the server sends
        `message` and the client renders it verbatim, never composing one. Which
        of the four reads refused does not matter — all four are gated on the
        same flag by the same middleware — so the first refusal that carries the
        envelope is the one that speaks.
      */}
      {overlay === null &&
        view === "acc" &&
        learnViewOpens(view, flags) &&
        (() => {
          const refusal = [
            accApplicationQuery.error,
            accCycleQuery.error,
            accHallsQuery.error,
            accResidencyQuery.error,
            accRepairsQuery.error,
            accRequestsQuery.error,
          ].find((e) => e !== null && e !== undefined)

          const gate = accommodationGateNotice(refusal, chrome?.school ?? "")

          if (gate !== null) return <ModuleNotEnabled notice={gate} />

          const requests = accRequestsQuery.data
          const application = accApplicationQuery.data ?? null
          const cycleRead = accCycleQuery.data ?? null

          /*
           * WHICH OF THE SEVEN IS ON. One predicate for one screen — see
           * `accommodationScreen`, which is named and tested rather than
           * inlined here.
           */
          const screen = accommodationScreen({
            application,
            cycle: cycleRead?.cycle ?? null,
            draftOpen: accFormOpen,
          })

          /*
           * THE COUNTDOWN'S INSTANT IS WHEN THE OFFER WAS READ, NOT NOW.
           *
           * "OFFER · 7h 41m left" is `expiresAt` minus an instant, and the
           * canvas takes that instant from `Date.now()` inside the view it
           * returns (js:44) — re-read on every render, driven by no timer,
           * because `tick()` runs on state changes only. React forbids the
           * literal lift: `Date.now()` during render is `react-hooks/purity`,
           * and the rule is right that a value which changes without a render
           * cause is unstable.
           *
           * So the instant is `dataUpdatedAt` — when this very read, carrying
           * this very `expiresAt`, came back. It is pure, it moves on every
           * refetch, and it is the honest reading of the pair: the time left as
           * of the data on screen.
           *
           * THE CONSEQUENCE IS REPORTED AND NOT PAPERED OVER: between refetches
           * the pill does not tick down. Closing it needs either a drawn
           * refresh interval for this card or a served "time left", and a
           * one-minute timer added here would be motion nobody drew.
           */
          const now = accApplicationQuery.dataUpdatedAt

          return (
            <>
              <AccommodationView
                screen={screen}
                cycleRead={cycleRead}
                halls={accHallsQuery.data ?? []}
                now={now}
                formStep={accFormStep}
                formDraft={accFormDraft}
                onStartApplication={() => {
                  /*
                   * A WITHDRAWN APPLICATION STARTS FROM A BLANK DRAFT (js:683):
                   * the canvas passes `f: null` for one, which its own
                   * `F` default then reads as the empty draft. Every other
                   * entry keeps whatever draft is in hand, which is how a
                   * cancelled half-filled form comes back.
                   */
                  if (application?.status === "WITHDRAWN") {
                    setAccFormDraft(EMPTY_DRAFT)
                  }

                  setAccFormStep(0)
                  setAccFormOpen(true)
                }}
                onEditApplication={() => {
                  /*
                   * "Change my choices" (js:758) — the draft is seeded from the
                   * application it is about to overwrite.
                   *
                   * THE CONTROL AND THE FORM ARE GATED ON DIFFERENT CYCLES, AND
                   * THEY STILL CANNOT DISAGREE. `isEditable` is served against
                   * the APPLICATION's cycle (controller:578, 675) and `formOn`
                   * reads the APPLICANT cycle, so this looked like a tap that
                   * opens nothing. It cannot be: `isEditable` requires that
                   * cycle's phase to be `open`, `open` is in
                   * `Cycle::APPLICANT_LIVE_PHASES`, that tier ranks first in
                   * `applicantCycle()` and holds AT MOST ONE ROW — so an
                   * editable application's cycle IS the applicant cycle.
                   * Checked rather than assumed, because the alternative was
                   * either a disabled control with no drawn copy or a form
                   * opened against the wrong cycle's catalogue.
                   */
                  if (application === null) return

                  setAccFormDraft(seedFromApplication(application))
                  setAccFormStep(0)
                  setAccFormOpen(true)
                }}
                onFormStep={setAccFormStep}
                onFormDraftChange={setAccFormDraft}
                onCancelForm={accCloseForm}
                onSubmitForm={() => {
                  // The PUT for a SUBMITTED application, the POST otherwise —
                  // `nextLabel`'s own condition (js:709).
                  if (
                    application !== null &&
                    application.status === "SUBMITTED"
                  ) {
                    void accEditApplication.mutate()

                    return
                  }

                  void accSubmitApplication.mutate()
                }}
                onWithdraw={() => {
                  setAccRefusal(null)
                  setAccDialog("withdraw")
                }}
                onRejoinWaitlist={() => void accRejoinWaitlist.mutate()}
                onPayDamages={() => {
                  /*
                   * DRAWN AND REFUSED, so there is nothing to do here. No route
                   * pays a damages charge — `POST /me/offer/accept` bills the
                   * hostel fee and nothing else — and wiring this to it would
                   * charge the student for the wrong thing. `TrackerCard`
                   * disables the control; the handler is kept so the day the
                   * endpoint lands this is one call, not a prop change.
                   */
                }}
                onAcceptOffer={() => {
                  setAccRefusal(null)
                  accAcceptOffer.reset()
                  setAccDialog("pay")
                }}
                onDeclineOffer={() => {
                  setAccRefusal(null)
                  setAccDialog("decline")
                }}
                onGiveUpBed={() => {
                  setAccRefusal(null)
                  setAccDialog("giveUp")
                }}
                application={application}
                residency={accResidencyQuery.data ?? null}
                repairs={repairRows(accRepairsQuery.data ?? [])}
                requests={requestRows(requests?.rows ?? [])}
                requestsBlocked={requests?.hasPendingRequest ?? false}
                requestBlockLine={requestBlockLine(
                  requests?.hasPendingRequest ?? false
                )}
                marked={accMarked}
                savingCondition={accRecordCondition.isPending}
                onToggleItem={(item) =>
                  setAccMarked((all) => ({
                    ...all,
                    [item]: all[item] !== true,
                  }))
                }
                onSubmitCondition={() => {
                  const residency = accResidencyQuery.data

                  if (residency === null || residency === undefined) return

                  void accRecordCondition.mutate(
                    faultyItems(residency.condition.itemsOffered, accMarked)
                  )
                }}
                onReportRepair={() => {
                  setAccRefusal(null)
                  setAccDialog("repair")
                }}
                onConfirmRepair={(id) => void accConfirmRepair.mutate(id)}
                onReopenRepair={(id) => void accReopenRepair.mutate(id)}
                onRoomChange={() => {
                  setAccRefusal(null)
                  setAccDialog("roomChange")
                }}
                onCheckOut={() => {
                  setAccRefusal(null)
                  setAccDialog("checkOut")
                }}
              />

              {accDialog === "repair" && (
                <ReportRepairDialog
                  // The office reads the bed, so the dialog names it. The
                  // residency's own label, composed server-side.
                  bedLabel={accResidencyQuery.data?.place?.label ?? ""}
                  refusal={accRefusal}
                  sending={accReportRepair.isPending}
                  onSend={(body) => void accReportRepair.mutate(body)}
                  onClose={() => setAccDialog(null)}
                />
              )}

              {accDialog === "roomChange" && (
                <RoomChangeDialog
                  refusal={accRefusal}
                  sending={accRequestRoomChange.isPending}
                  onSend={(body) => void accRequestRoomChange.mutate(body)}
                  onClose={() => setAccDialog(null)}
                />
              )}

              {accDialog === "checkOut" && (
                <CheckOutEarlyDialog
                  refusal={accRefusal}
                  sending={accRequestCheckOut.isPending}
                  onSend={(body) => void accRequestCheckOut.mutate(body)}
                  onClose={() => setAccDialog(null)}
                />
              )}

              {accDialog === "decline" && (
                <DeclineOfferDialog
                  refusal={accRefusal}
                  sending={accDeclineOffer.isPending}
                  onDecline={() => void accDeclineOffer.mutate()}
                  onClose={() => setAccDialog(null)}
                />
              )}

              {accDialog === "withdraw" && (
                <WithdrawApplicationDialog
                  // The sub branches on the APPLICATION's own cycle phase
                  // (js:847), which is the phase the application belongs to and
                  // not the applicant cycle's — but where its phase is `open`
                  // the two are the same row (at most one cycle can be
                  // applicant-live), which is what lets the open reading quote
                  // the close instant from the cycle read. Same argument as
                  // `savedNotice` below, which already quotes it.
                  sub={withdrawDialogSub(
                    application?.status ?? "",
                    application?.cycle?.phase ?? null,
                    accCycleQuery.data?.cycle?.appCloseAt ?? null
                  )}
                  refusal={accRefusal}
                  sending={accWithdrawApplication.isPending}
                  onWithdraw={() => void accWithdrawApplication.mutate()}
                  onClose={() => setAccDialog(null)}
                />
              )}

              {accDialog === "giveUp" && application !== null && (
                <GiveUpBedDialog
                  copy={giveUpBedCopy(application)}
                  refusal={accRefusal}
                  sending={accGiveUpBed.isPending}
                  onGiveUp={() => void accGiveUpBed.mutate()}
                  onClose={() => setAccDialog(null)}
                />
              )}

              {accDialog === "pay" &&
                application !== null &&
                (() => {
                  const card = offerCard(application, now)

                  /*
                   * NO FIGURE, NO DIALOG. The amount is the offer's PINNED
                   * price and the API serves null rather than ₦0 for an
                   * unpinned one; a pay dialog titled "Pay " is the hole this
                   * lift refuses, and the card's own primary is already not
                   * drawn in that case, so this is the same withholding twice
                   * rather than a second decision.
                   */
                  if (card.fee === null || card.paySub === null) return null

                  return (
                    <PayDialog
                      variant="accommodation"
                      phase={accPayPhase}
                      amount={card.fee}
                      what={card.paySub}
                      // The receipt the `done` phase would print. That phase
                      // is unreachable — see `accAcceptOffer` — so nothing
                      // reads this, and an invented reference is not supplied
                      // for it.
                      reference=""
                      refusal={accRefusal}
                      onPay={(method) => void accAcceptOffer.mutate(method)}
                      onClose={() => setAccDialog(null)}
                    />
                  )
                })()}
            </>
          )
        })()}

      {viewing !== null && (
        <MediaViewer
          item={viewing}
          url={viewingUrl}
          onClose={() => {
            setViewing(null)
            setViewingUrl(null)
          }}
          // Absent when there is nothing to open — the canvas hides the
          // control rather than drawing a button that cannot do its job.
          onOpenPdf={
            viewingUrl === null
              ? undefined
              : () => {
                  // `noopener` is load-bearing: without it the opened tab gets
                  // window.opener and can navigate the student's session away.
                  window.open(viewingUrl, "_blank", "noopener")
                  setLocalNotices((all) => [
                    {
                      // The canvas's own sentence (SA:1792).
                      text: `Opened PDF — ${viewing.title} · logged`,
                      when: "Just now",
                    },
                    ...all,
                  ])
                }
          }
        />
      )}

      {attempt !== null && (
        <QuizRunner
          title={attempt.title}
          courseMeta={runnerMeta(attempt)}
          questions={toRunnerQuestions(attempt)}
          // The SERVER's remaining time, not the browser's idea of it: the
          // difference between the deadline it set and the clock it sent with
          // it. A device an hour fast must not shorten the paper.
          seconds={secondsLeft(attempt) ?? 0}
          // Q124. Keyed off the LIMIT, not the deadline: an untimed take-home
          // that closes in nine days has an expiresAt like any other paper,
          // and reading that alone counted it down like an exam and promised
          // the timer would submit for them.
          untimed={attempt.timeLimitSeconds === null}
          // Absent where no deadline was recorded. The chip drops the clause
          // with its separator; it does not invent a sentence to fill it.
          closesAt={
            attempt.timeLimitSeconds === null
              ? closingLabel(attempt)
              : undefined
          }
          initialAnswers={toRunnerAnswers(attempt)}
          initialFlags={toRunnerFlags(attempt)}
          resumed={resumedAttempt}
          saving={savingAnswer}
          offline={saveFailed}
          // Every change is appended as it happens. The engine's log is
          // append-only, so this is the autosave — there is nothing to
          // reconcile and nothing to lose to a closed tab.
          onAnswer={(questionIndex, answer) => {
            const step = toAnswerStep(attempt, questionIndex, answer)

            if (step === null) return

            setSavingAnswer(true)
            void examApi
              .save(attempt.id, [
                {
                  questionId: step.questionId,
                  verb: "ANSWER",
                  payload: step.payload,
                },
              ])
              .then(() => setSaveFailed(false))
              // Q121. The answer is kept locally and the banner says the
              // connection went — it does not say the answer was lost, because
              // it was not, and it does not stop the student working.
              .catch(() => setSaveFailed(true))
              .finally(() => setSavingAnswer(false))
          }}
          onFlag={(questionIndex, on) => {
            const questionId = questionIdAt(attempt, questionIndex)

            if (questionId !== null) {
              void examApi
                .save(attempt.id, [
                  { questionId, verb: on ? "FLAG" : "UNFLAG" },
                ])
                .catch(() => undefined)
            }
          }}
          onSubmit={() => void submitAttempt.mutate(attempt.id)}
          // The back arrow. Nothing is submitted and nothing is cancelled —
          // the attempt stays open on the engine with its clock running, and
          // this only puts the screen back on the list. The refetch is what
          // makes the row tell the truth about it: the paper that said Start
          // now says "Resume attempt", beside the IN PROGRESS pill.
          onLeave={() => {
            setAttempt(null)
            setQuizOpen(false)
            setView("assess")
            void sittableQuery.refetch()
          }}
        />
      )}
      {quizDone && selected !== null && (
        <QuizSubmitted
          courseCode={selected.code}
          // The assessments list, as drawn — `goCourseBack` is `view: "assess"`
          // in the canvas, not the course's lessons. Q128 made the difference
          // matter: the mark now lands on the paper's own row there, so the
          // lessons tab is the one screen it will never appear on.
          onBackToCourse={() => {
            setQuizDone(false)
            setView("assess")
          }}
          // Bundle 50: the paper's own row, not the registry's Grades tab —
          // the screen the sentence above the button already names.
          onViewPaperRow={() => {
            setQuizDone(false)
            setView("assess")
          }}
        />
      )}
    </LearnShell>
  )
}

/**
 * The runner's subtitle: "CSC 201 · 12 questions · 24 pts · one attempt".
 *
 * Built from the attempt the engine handed back rather than from the row that
 * opened it, so it describes the paper actually being sat.
 */
function runnerMeta(attempt: WireAttempt): string {
  return [
    `${attempt.questions.length} ${attempt.questions.length === 1 ? "question" : "questions"}`,
    `${attempt.totalPoints} pts`,
    attempt.attemptNo === 1 ? "" : `attempt ${attempt.attemptNo}`,
  ]
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * What the bell says about a submitted paper.
 *
 * Design fixed when a student sees a mark: immediately for a choice-only
 * assessment, and AWAITING GRADING until released for a mixed one. The receipt
 * says which of those happened rather than quoting a score that is only half
 * the paper.
 */
function submissionReceipt(result: WireResult): string {
  if (result.fullyMarked && result.autoScore !== null) {
    return `Attempt submitted — ${result.autoScore} of ${result.totalPoints}.`
  }

  return "Attempt submitted — the written answers are with your lecturer."
}
