/**
 * The canvas's seed data, ported exactly.
 *
 * The student roll is generated rather than typed out — 96 rows from a seeded
 * LCG, the same generator the chart lines use. Porting the algorithm rather
 * than a dump of its output keeps the roll identical to the canvas and keeps
 * it stable between server and client render.
 */

/**
 * The canvas's seeded draw, with two corrections agreed with the user after
 * the student roll came out 95-of-96 at 100L with no suspended or withdrawn
 * students.
 *
 * `h * 1103515245` passes 2^53 on the first iteration, so the product stops
 * being exact in a double and the low bits round to zero. Math.imul keeps the
 * multiply in exact 32-bit range.
 *
 * That alone is not enough — it makes the roll worse. In any
 * power-of-two-modulus LCG, bit i repeats with period 2^(i+1), so the bottom
 * bits cycle far too fast to read as a small remainder: `h % 4` off the raw
 * state pins every student to one level however exact the multiply is. Reading
 * from bit 16 up takes the long-period half, which is what makes it spread.
 *
 * Only small power-of-two moduli hit this. The gradebook's draws (%45, %12,
 * %58, %60) read enough high bits to look fine even uncorrected — they use
 * this anyway, so there is one generator in the codebase rather than two.
 */
export function seededDraw(seed: number): (m: number) => number {
  let h = seed
  return (m: number) => {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0
    return Math.floor(h / 65536) % m
  }
}

export type Student = {
  matric: string
  name: string
  prog: string
  level: string
  status: "ACTIVE" | "SUSPENDED" | "WITHDRAWN"
  last: string
}

export type Lecturer = {
  name: string
  email: string
  dept: string
  codes: string[]
  students: number
  status: "ACTIVE" | "INVITED"
  last: string
}

// Bundle 28 settled the vocabulary: "Year N" is gone from the canvas
// entirely, here and in the roll's filter chips, the media targets and the
// announcement audiences.
export const LEVELS = ["100L", "200L", "300L", "400L"]

const FN = [
  "Adaeze",
  "Chinedu",
  "Folake",
  "Ibrahim",
  "Ngozi",
  "Oluwaseun",
  "Emeka",
  "Zainab",
  "Tunde",
  "Amara",
  "Yusuf",
  "Kemi",
  "Obinna",
  "Halima",
  "Segun",
  "Chioma",
  "Musa",
  "Bisi",
  "Ikenna",
  "Fatima",
]

const LN = [
  "Okafor",
  "Adeyemi",
  "Bello",
  "Eze",
  "Lawal",
  "Okonkwo",
  "Abubakar",
  "Ogunleye",
  "Nwachukwu",
  "Suleiman",
  "Adebayo",
  "Ibrahim",
  "Chukwu",
  "Ojo",
  "Danladi",
  "Umar",
  "Balogun",
  "Obi",
  "Yakubu",
  "Afolabi",
]

const PROGS = [
  "Computer Science",
  "Medicine & Surgery",
  "Law",
  "Electrical Engineering",
  "Accounting",
  "Economics",
  "Mass Communication",
  "Biochemistry",
  "Political Science",
  "Civil Engineering",
]

/** Department to faculty. A lecturer's row shows both. */
export const FACULTY: Record<string, string> = {
  "Computer Science": "Faculty of Physical Sciences",
  "Medicine & Surgery": "Faculty of Medicine",
  Law: "Faculty of Law",
  "Electrical Engineering": "Faculty of Engineering",
  "Civil Engineering": "Faculty of Engineering",
  Accounting: "Faculty of Management Sciences",
  Economics: "Faculty of Social Sciences",
  "Mass Communication": "Faculty of Arts",
  Biochemistry: "Faculty of Life Sciences",
  "Political Science": "Faculty of Social Sciences",
}

export const STUDENTS: Student[] = (() => {
  const out: Student[] = []
  const rnd = seededDraw(991)

  for (let i = 0; i < 96; i++) {
    // Six ACTIVE to one SUSPENDED to one WITHDRAWN, drawn rather than
    // computed, so the roll carries a realistic share of each.
    const status = (
      [
        "ACTIVE",
        "ACTIVE",
        "ACTIVE",
        "ACTIVE",
        "ACTIVE",
        "ACTIVE",
        "SUSPENDED",
        "WITHDRAWN",
      ] as const
    )[rnd(8)]!

    out.push({
      matric: `UNILAG/20${21 + rnd(4)}/${10000 + rnd(89999)}`,
      name: `${FN[rnd(20)]} ${LN[rnd(20)]}`,
      prog: PROGS[rnd(10)]!,
      level: LEVELS[rnd(4)]!,
      status,
      // A withdrawn student has no last-active date to show, and an em-dash
      // is the honest answer rather than a stale one.
      last:
        status === "ACTIVE"
          ? ["Today", "Yesterday", "2d ago", "This week"][rnd(4)]!
          : "—",
    })
  }

  return out
})()

export const LECTURERS: Lecturer[] = [
  {
    name: "Dr. Funmilayo Adeyemi",
    email: "f.adeyemi@unilag.edu.ng",
    dept: "Computer Science",
    codes: ["CSC 201", "CSC 305"],
    students: 2140,
    status: "ACTIVE",
    last: "Today",
  },
  {
    name: "Prof. Chukwuma Okonkwo",
    email: "c.okonkwo@unilag.edu.ng",
    dept: "Mass Communication",
    codes: ["GST 103"],
    students: 8320,
    status: "ACTIVE",
    last: "3h ago",
  },
  {
    name: "Dr. Bashir Lawal",
    email: "b.lawal@unilag.edu.ng",
    dept: "Economics",
    codes: ["MTH 110", "ECO 101"],
    students: 3160,
    status: "ACTIVE",
    last: "Yesterday",
  },
  {
    name: "Engr. Sani Danladi",
    email: "s.danladi@unilag.edu.ng",
    dept: "Electrical Engineering",
    codes: ["EEE 305"],
    students: 940,
    status: "ACTIVE",
    last: "2d ago",
  },
  {
    name: "Prof. Hauwa Yusuf",
    email: "h.yusuf@unilag.edu.ng",
    dept: "Law",
    codes: ["LAW 401"],
    students: 1210,
    status: "ACTIVE",
    last: "This week",
  },
  {
    name: "Dr. Ebele Nwachukwu",
    email: "e.nwachukwu@unilag.edu.ng",
    dept: "Biochemistry",
    codes: ["BIO 102"],
    students: 2870,
    status: "ACTIVE",
    last: "Today",
  },
]

/** Two letters, dropping any title — "Dr. Bashir Lawal" reads as BL. */
export function initialsOf(name: string): string {
  return name
    .replace(/^(Dr|Prof|Engr|Mr|Mrs)\. /, "")
    .split(" ")
    .map((x) => x[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

export type Course = {
  code: string
  title: string
  dept: string
  level: string
  lect: string
  students: number
  media: number
}

/** The codes the seeded lecturer teaches. */
export const MY_CODES = ["CSC 201", "CSC 305"]

export const COURSES: Course[] = [
  {
    code: "CSC 201",
    title: "Data structures and algorithms",
    dept: "Computer Science",
    level: "200L",
    lect: "Dr. F. Adeyemi",
    students: 1180,
    media: 3,
  },
  {
    code: "CSC 305",
    title: "Operating systems",
    dept: "Computer Science",
    level: "300L",
    lect: "Dr. F. Adeyemi",
    students: 960,
    media: 1,
  },
  {
    code: "GST 103",
    title: "Logic and critical thinking",
    dept: "General Studies",
    level: "100L",
    lect: "Prof. C. Okonkwo",
    students: 8320,
    media: 2,
  },
  {
    code: "MTH 110",
    title: "Calculus I — limits and continuity",
    dept: "Mathematics",
    level: "100L",
    lect: "Dr. B. Lawal",
    students: 2210,
    media: 1,
  },
  {
    code: "ECO 101",
    title: "Principles of economics",
    dept: "Economics",
    level: "100L",
    lect: "Dr. B. Lawal",
    students: 950,
    media: 0,
  },
  {
    code: "EEE 305",
    title: "Control systems engineering",
    dept: "Electrical Engineering",
    level: "300L",
    lect: "Engr. S. Danladi",
    students: 940,
    media: 1,
  },
  {
    code: "LAW 401",
    title: "Law of evidence",
    dept: "Law",
    level: "400L",
    lect: "Prof. H. Yusuf",
    students: 1210,
    media: 1,
  },
  {
    code: "BIO 102",
    title: "Cell biology",
    dept: "Biochemistry",
    level: "100L",
    lect: "Dr. E. Nwachukwu",
    students: 2870,
    media: 2,
  },
]

export type MediaType = "Video" | "Audio" | "PDF"

export type MediaItem = {
  id: string
  type: MediaType
  title: string
  by: string
  course: string
  /** The level it reaches — follows the course's own level. */
  target: string
  sizeLen: string
  when: string
  /** PLATFORM was delivered by Qverse; PORTAL was uploaded here. */
  src: "PLATFORM" | "PORTAL"
  /**
   * Where the transcode got to. A failed upload used to be pixel-identical to
   * a ready one on the shelf, because the mapper dropped this entirely.
   */
  status: "PROCESSING" | "READY" | "FAILED"
  /** Why it failed, verbatim from the transcoder. Null unless FAILED. */
  failedReason: string | null
}

export const TYPE_META: Record<
  MediaType,
  { d: string; tone: string; bg: string }
> = {
  Video: {
    d: "M3 5h18v14H3zM10 9.5l5 2.5-5 2.5z",
    tone: "var(--accent)",
    bg: "var(--accent-soft)",
  },
  Audio: {
    d: "M9 18a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zM9 18V5l11-2v12M20 15a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z",
    tone: "var(--series2)",
    bg: "var(--warn-bg)",
  },
  PDF: {
    d: "M6 2h9l5 5v15H6zM15 2v5h5M9 13h6M9 17h6",
    tone: "var(--neg)",
    bg: "var(--neg-bg)",
  },
}

export const MEDIA: MediaItem[] = [
  {
    id: "m1",
    type: "Video",
    title: "CSC 201 — Data structures: trees and heaps",
    by: "Dr. F. Adeyemi",
    course: "CSC 201",
    target: "200L",
    sizeLen: "1.8 GB · 1h 42m",
    when: "Aug 24",
    src: "PLATFORM",
    status: "READY",
    failedReason: null,
  },
  {
    id: "m2",
    type: "Video",
    title: "GST 103 — Logic and critical thinking, week 4",
    by: "Prof. C. Okonkwo",
    course: "GST 103",
    target: "100L",
    sizeLen: "940 MB · 58m",
    when: "Aug 22",
    src: "PLATFORM",
    status: "READY",
    failedReason: null,
  },
  {
    id: "m3",
    type: "PDF",
    title: "BIO 102 — Cell biology practical briefing",
    by: "Dr. E. Nwachukwu",
    course: "BIO 102",
    target: "100L",
    sizeLen: "8.2 MB · 34 pages",
    when: "Aug 15",
    src: "PLATFORM",
    status: "READY",
    failedReason: null,
  },
  {
    id: "m4",
    type: "Audio",
    title: "LAW 401 — Evidence: burden of proof, recap",
    by: "Prof. H. Yusuf",
    course: "LAW 401",
    target: "400L",
    sizeLen: "88 MB · 1h 02m",
    when: "Aug 12",
    src: "PORTAL",
    status: "READY",
    failedReason: null,
  },
  {
    id: "m5",
    type: "Video",
    title: "CSC 305 — Scheduling algorithms walkthrough",
    by: "Dr. F. Adeyemi",
    course: "CSC 305",
    target: "300L",
    sizeLen: "1.2 GB · 1h 10m",
    when: "Aug 9",
    src: "PORTAL",
    status: "READY",
    failedReason: null,
  },
  {
    id: "m6",
    type: "Video",
    title: "MTH 110 — Limits and continuity",
    by: "Dr. B. Lawal",
    course: "MTH 110",
    target: "100L",
    sizeLen: "1.2 GB · 1h 15m",
    when: "Aug 21",
    src: "PLATFORM",
    status: "READY",
    failedReason: null,
  },
]

export type Announcement = {
  kind: "MAINTENANCE" | "FEATURE" | "INCIDENT" | "GENERAL"
  title: string
  when: string
  body: string
  /** Provenance and reach — "From Qverse · shown to staff only". */
  meta: string
}

// The two announcement fixtures that used to sit here are gone. Both feeds
// are live — Qverse's notices and the institution's own — so a hardcoded row
// beside them could only ever be a second, wrong answer. One of them also
// carried "Sent by R. Osei", a provenance line naming a person, which Q72
// settled: the record names the office, and never the person.

export type TicketMessage = { who: string; when: string; text: string }

/** The backend's four, which bundle 28 adopted in place of P1/P2/P3. */
export type TicketPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT"

export type TicketStatus = "OPEN" | "PENDING" | "RESOLVED" | "CLOSED"

export type Ticket = {
  ref: string
  pri: TicketPriority
  subject: string
  status: TicketStatus
  thread: TicketMessage[]
}

export const TICKETS: Ticket[] = [
  {
    ref: "TKT-5102",
    pri: "HIGH",
    subject: "Result upload validation rejecting a whole faculty",
    status: "OPEN",
    thread: [
      {
        who: "R. Osei (you)",
        when: "Yesterday 14:20",
        text: "Every CSV from the Faculty of Arts fails validation with a level mismatch since the session rolled over.",
      },
      {
        who: "Qverse support",
        when: "Yesterday 16:05",
        text: "We can see the runs. The new session's levels were applied but Arts' sheets still carry last session's headers — we are preparing a mapping fix and will re-run the failed batches. Nothing was lost.",
      },
    ],
  },
  {
    ref: "TKT-5079",
    pri: "NORMAL",
    subject: "Request: extend media storage quota",
    status: "RESOLVED",
    thread: [
      {
        who: "R. Osei (you)",
        when: "Aug 20",
        text: "We are at 62% of the media pool and expect exam-week recordings to push past it.",
      },
      {
        who: "Qverse support",
        when: "Aug 21",
        text: "Quota raised from 10 GB to 15 GB effective immediately. The commercial side lands on next session's invoice as agreed with your bursary.",
      },
    ],
  },
]

export type LiveClass = {
  course: string
  title: string
  when: string
  dur: string
  host: string
  status: "SCHEDULED" | "LIVE" | "ENDED"
  /** Null until the class has happened — never a zero. */
  att: number | null
  present: string
}

export const LIVE_CLASSES: LiveClass[] = [
  {
    course: "CSC 201",
    title: "Trees and heaps — live walkthrough",
    when: "Tomorrow · 10:00",
    dur: "1h",
    host: "Dr. F. Adeyemi",
    status: "SCHEDULED",
    att: null,
    present: "",
  },
  {
    course: "CSC 305",
    title: "Scheduling algorithms Q&A",
    when: "Thu · 14:00",
    dur: "45m",
    host: "Dr. F. Adeyemi",
    status: "SCHEDULED",
    att: null,
    present: "",
  },
  {
    course: "CSC 201",
    title: "Recursion clinic",
    when: "Aug 26 · 10:00",
    dur: "1h",
    host: "Dr. F. Adeyemi",
    status: "ENDED",
    att: 82,
    present: "968 of 1,180",
  },
  {
    course: "CSC 305",
    title: "Deadlock detection lab brief",
    when: "Aug 21 · 14:00",
    dur: "1h",
    host: "Dr. F. Adeyemi",
    status: "ENDED",
    att: 69,
    present: "662 of 960",
  },
  {
    course: "CSC 201",
    title: "Week 5 review",
    when: "Aug 19 · 10:00",
    dur: "45m",
    host: "Dr. F. Adeyemi",
    status: "ENDED",
    att: 74,
    present: "873 of 1,180",
  },
]

export type LessonBlock = { kind: string; label: string }

export type Lesson = {
  course: string
  module: string
  title: string
  layout: string
  blocks: string[]
  /** An em-dash on a draft — nobody has worked through it yet. */
  done: string
  status: "PUBLISHED" | "DRAFT"
}

/** Block-kind colours, shared by the lesson table and the builder. */
export const BLOCK_TONE: Record<string, [string, string]> = {
  VIDEO: ["var(--accent)", "var(--accent-soft)"],
  AUDIO: ["var(--series2)", "var(--warn-bg)"],
  PDF: ["var(--neg)", "var(--neg-bg)"],
  TEXT: ["var(--txt3)", "var(--panel)"],
  QUIZ: ["var(--accent)", "var(--accent-soft)"],
  SLIDES: ["var(--txt3)", "var(--panel)"],
}

export const LESSONS: Lesson[] = [
  {
    course: "CSC 201",
    module: "Module 1",
    title: "Week 1: Why data structures exist",
    layout: "Video lesson",
    blocks: ["VIDEO", "TEXT", "QUIZ"],
    done: "91%",
    status: "PUBLISHED",
  },
  {
    course: "CSC 201",
    module: "Module 2",
    title: "Week 4: Complexity in practice",
    layout: "Reading",
    blocks: ["TEXT", "PDF"],
    done: "74%",
    status: "PUBLISHED",
  },
  {
    course: "CSC 201",
    module: "Module 2",
    title: "Week 6: Trees, worked examples",
    layout: "Mixed media",
    blocks: ["VIDEO", "AUDIO", "TEXT"],
    done: "38%",
    status: "PUBLISHED",
  },
  {
    course: "CSC 305",
    module: "Module 1",
    title: "Week 2: Processes vs threads",
    layout: "Video lesson",
    blocks: ["VIDEO", "TEXT"],
    done: "83%",
    status: "PUBLISHED",
  },
  {
    course: "CSC 305",
    module: "Module 3",
    title: "Week 7: B-trees draft",
    layout: "Reading",
    blocks: ["TEXT"],
    done: "—",
    status: "DRAFT",
  },
]

export type DiscussionPost = {
  /** Who to score, or null on a lecturer's own post — they are not scored. */
  studentId?: number | null
  name: string
  matric: string
  meta: string
  text: string
  /** The mark already given, or null while it is still waiting. */
  score?: number | null
}

export type Discussion = {
  /** The thread's own identity. Its title was the key, which two threads share. */
  id: string
  title: string
  course: string
  graded: boolean
  pts: number
  /** A string, because the seed carries "1,842" already grouped. */
  posts: string
  inv: number
  due: string
  status: "OPEN" | "CLOSED"
  prompt: string
  postList: DiscussionPost[]
  /** Whether the marks have gone out. The server's fact, not a local flag. */
  released?: boolean
}

/** The score buttons offered, by the discussion's points. */
export function scoreSteps(pts: number): number[] {
  if (pts === 5) return [1, 2, 3, 4, 5]
  if (pts === 20) return [4, 8, 12, 16, 20]
  return [2, 4, 6, 8, 10]
}

export type Assessment = {
  id: string
  kind: "QUIZ" | "EXAM"
  title: string
  course: string
  q: number
  pts: number
  window: string
  timer?: string
  status: "SCHEDULED" | "GRADED" | "GRADING" | "DRAFT"
  sub: string
  avg: string
}

export type BuilderQuestion = {
  type: string
  prompt: string
  pts: number
  opts: string[]
  correct: Record<number, boolean>
}

/** What the OCR pass claims to have found, with its confidence. */
export const OCR_FOUND: {
  prompt: string
  type: string
  pts: number
  conf: number
  opts?: string[]
}[] = [
  {
    prompt: "Define a binary search tree and state its ordering invariant.",
    type: "Short answer",
    pts: 5,
    conf: 96,
  },
  {
    prompt: "Which traversal of a BST yields keys in sorted order?",
    type: "Multiple choice",
    pts: 2,
    conf: 94,
    opts: ["Pre-order", "In-order", "Post-order", "Level-order"],
  },
  {
    prompt:
      "A heap is a complete binary tree. True or false — justify in one line.",
    type: "Short answer",
    pts: 3,
    conf: 88,
  },
  {
    prompt:
      "Insert 42 into the AVL tree shown in figure 3 and give the rotations performed.",
    type: "Essay",
    pts: 10,
    conf: 61,
  },
]

/** A choice question with nothing marked correct cannot auto-mark. */
export function missingKey(q: BuilderQuestion): boolean {
  const choice = q.type === "Multiple choice" || q.type === "Multi-select"
  return choice && Object.values(q.correct).filter(Boolean).length === 0
}

export type GradeStatus =
  | "NOT_ENTERED"
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "PUBLISHED"
  | "RETURNED"

export type EnrollmentStatus = "ENROLLED" | "DROPPED" | "WITHDRAWN"

/** How a band is toned: by its position in its own scale, never by its letter. */
export type GradeTone = "top" | "fail" | "plain" | "none"

/**
 * A roster row as bundle 37 draws it.
 *
 * One enrolment, with a grade attached where one exists. NOT_ENTERED is what
 * an absent grade row looks like — a display state, not a stored one — and the
 * first mark typed into a cell is what creates the draft behind it.
 */
export type GradebookRow = {
  /** The row's identity. Never the grade id, which is null when unmarked. */
  enrollmentId: number
  gradeId: number | null
  studentId: number
  courseId: number
  semesterId: number
  name: string
  matric: string
  course: string
  /** The raw marks, so a cell can be typed into and clamped. */
  caScore: number | null
  examScore: number | null
  /** Pre-formatted for the read-only cell: "22/30", or the canvas's em dash. */
  ca: string
  exam: string
  total: string
  grade: string
  tone: GradeTone
  status: GradeStatus
  /** The approver's reason, shown under the student on a returned row. */
  remarks: string | null
  enrollmentStatus: EnrollmentStatus
  /** The caps this row's marks are bounded by, null when it has no scheme. */
  caCap: number | null
  examCap: number | null
  editable: boolean
}

export const GRADE_SCALE =
  "Bands and letters follow each programme's grading scheme"

export type StudentMessage = { who: "them" | "me"; when: string; text: string }

export type MessageThread = {
  id: string
  student: string
  matric: string
  course: string
  when: string
  unread: boolean
  msgs: StudentMessage[]
}
