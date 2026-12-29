import {
  AppWindowIcon,
  Banknote,
  BarChart,
  CalendarCheck2,
  ChartNetwork,
  ColumnsSettingsIcon,
  ListChecks,
  ListChevronsUpDown,
  NetworkIcon,
  SchoolIcon,
  Settings2,
  type LucideIcon,
} from "lucide-react"
import {
  LayoutDashboard,
  BookOpen,
  CalendarDays,
  ClipboardList,
  FileText,
  GraduationCap,
  MessageSquare,
  Bell,
  Settings,
  Users,
  BarChart3,
  Building2,
  ShieldCheck,
  Database,
  Layers,
  CreditCard,
  FolderOpen,
  UserCog,
  Globe,
  UserCheck,
  CalendarCheck,
} from "lucide-react"

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export enum UserRole {
  APPLICANT = "APPLICANT",
  GUEST = "GUEST",
  STUDENT = "STUDENT",
  TUTOR = "TUTOR",
  STAFF = "STAFF",
  HOD = "HOD",
  DEAN = "DEAN",
  BURSARY = "BURSARY",
  DIRECTOR = "DIRECTOR",
  ADMIN = "ADMIN",
  SUPER_ADMIN = "SUPER_ADMIN",
}
export interface NavItem {
  title: string
  href?: string
  icon: LucideIcon
  badge?: string | number
  badgeVariant?: string
  matchExactOnly?: boolean
  children?: NavItem[]
}

export interface NavGroup {
  label?: string
  items: NavItem[]
}

/* ------------------------------------------------------------------ */
/*  Student navigation                                                 */
/* ------------------------------------------------------------------ */

const studentNav: NavGroup[] = [
  {
    items: [
      {
        title: "Dashboard",
        href: "/student/dashboard",
        matchExactOnly: true,
        icon: LayoutDashboard,
      },
      {
        title: "My Application",
        href: "/student/my-application",
        matchExactOnly: true,
        icon: FileText,
      },
      {
        title: "My Documents",
        href: "/student/documents",
        matchExactOnly: true,
        icon: FolderOpen,
      },
      {
        title: "My Hostel",
        href: "/student/hostel",
        matchExactOnly: true,
        icon: Building2,
      },
      {
        title: "My Clearance",
        href: "/student/clearance",
        matchExactOnly: true,
        icon: ListChecks,
      },
    ],
  },
  {
    label: "Academics",
    items: [
      {
        title: "My Courses",
        href: "/student/courses",
        matchExactOnly: true,
        icon: BookOpen,
      },
      {
        title: "Timetable",
        href: "/student/timetable",
        matchExactOnly: false,
        icon: CalendarDays,
      },
      {
        title: "Assessments",
        href: "/student/assessments/my-assessments",
        matchExactOnly: false,
        icon: ClipboardList,
      },
      {
        title: "Course Registration",
        href: "/student/enrollment",
        matchExactOnly: true,
        icon: UserCheck,
      },
      {
        title: "My Attendance",
        href: "/student/attendance",
        matchExactOnly: true,
        icon: CalendarCheck,
      },
      {
        title: "Results",
        href: "/student/results",
        matchExactOnly: true,
        icon: ClipboardList,
      },
      {
        title: "Grades",
        href: "/student/results/grades",
        matchExactOnly: true,
        icon: CalendarDays,
      },
      {
        title: "Profile",
        href: "/student/profile",
        matchExactOnly: true,
        icon: UserCog,
      },
    ],
  },
  {
    label: "Campus",
    items: [
      {
        title: "Notifications",
        href: "/student/notifications",
        matchExactOnly: true,
        icon: Bell,
        badge: 3,
        badgeVariant: "warning",
      },
      {
        title: "Calendar & Events",
        href: "/student/timetable/calendar",
        matchExactOnly: false,
        icon: CalendarDays,
      },
      {
        // `/student/payments` has never existed. The page that answers this
        // entry is `/student/fees` — "My Fees · View and pay your outstanding
        // fee obligations" — and it has been there the whole time, with its
        // own invoice and payment-callback routes beneath it. A student
        // signing in through /auth/signin lands in this shell and met a dead
        // link where their fees should be.
        //
        // The LABEL is left alone. Renaming it to match the page's own "My
        // Fees" heading is a copy decision, and this is a defect fix.
        title: "Payments",
        href: "/student/fees",
        matchExactOnly: true,
        icon: CreditCard,
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        title: "Settings",
        href: "/student/settings",
        matchExactOnly: true,
        icon: Settings,
      },
    ],
  },
]

/* ------------------------------------------------------------------ */
/*  Tutor navigation                                                */
/* ------------------------------------------------------------------ */

const tutorNav: NavGroup[] = [
  {
    items: [
      {
        title: "Dashboard",
        href: "/tutor",
        matchExactOnly: true,
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: "Teaching",
    items: [
      {
        title: "Course Assignments",
        href: "/tutor/courses",
        matchExactOnly: true,
        icon: CalendarCheck2,
      },
      {
        title: "Attendance",
        href: "/tutor/attendance",
        matchExactOnly: true,
        icon: CalendarCheck,
      },
      {
        title: "Timetable",
        href: "/tutor/timetable",
        matchExactOnly: true,
        icon: CalendarDays,
      },
      {
        title: "Grading",
        icon: ClipboardList,
        children: [
          {
            title: "Submit Results",
            href: "/tutor/grading/submit",
            matchExactOnly: true,
            icon: FileText,
          },
          {
            title: "Grade Book",
            href: "/tutor/grading/book",
            matchExactOnly: true,
            icon: FolderOpen,
          },
        ],
      },
      {
        title: "Resources",
        href: "/tutor/resources",
        matchExactOnly: true,
        icon: Layers,
      },
    ],
  },
  {
    label: "Campus",
    items: [
      {
        title: "Notifications",
        href: "/tutor/notifications",
        matchExactOnly: true,
        icon: Bell,
      },
      {
        title: "Calendar & Events",
        href: "/tutor/timetable/calendar",
        matchExactOnly: false,
        icon: CalendarDays,
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        title: "Settings",
        href: "/tutor/settings",
        matchExactOnly: true,
        icon: Settings,
      },
    ],
  },
]

/* ------------------------------------------------------------------ */
/*  HOD navigation                                                     */
/* ------------------------------------------------------------------ */

const hodNav: NavGroup[] = tutorNav

/* ------------------------------------------------------------------ */
/*  Director navigation                                                   */
/* ------------------------------------------------------------------ */

const directorNav: NavGroup[] = [
  {
    items: [
      {
        title: "Dashboard",
        href: "/director/dashboard",
        matchExactOnly: true,
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: "Scholars",
    items: [
      {
        title: "Student & Lectures",
        href: "/director/scholars",
        matchExactOnly: true,
        icon: GraduationCap,
      },
    ],
  },
  {
    label: "Academic Reports",
    items: [
      {
        title: "Grade Reports",
        href: "/director/grades",
        matchExactOnly: true,
        icon: GraduationCap,
      },
    ],
  },
  {
    label: "Finances",
    items: [
      {
        title: "Financial Reports",
        href: "/director/financial-reports",
        matchExactOnly: true,
        icon: BarChart3,
      },
    ],
  },
]

/* ------------------------------------------------------------------ */
/*  Admin navigation                                                   */
/* ------------------------------------------------------------------ */

const adminNav: NavGroup[] = [
  {
    items: [
      {
        title: "Dashboard",
        href: "/manager/dashboard",
        matchExactOnly: true,
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: "Admission",
    items: [
      {
        title: "Review Applications",
        href: "/manager/review-applications",
        matchExactOnly: true,
        icon: GraduationCap,
      },
    ],
  },
  {
    label: "Academic Sessions",
    items: [
      {
        title: "Sessions",
        href: "/manager/academics/academic-year",
        matchExactOnly: true,
        icon: CalendarDays,
      },
      {
        title: "Admissions",
        href: "/manager/academics/admissions",
        matchExactOnly: true,
        icon: SchoolIcon,
      },
      {
        title: "Course Structure",
        href: "/manager/academics/course-structure",
        matchExactOnly: true,
        icon: GraduationCap,
      },
      {
        title: "Academic Structure",
        href: "/manager/academics/academic-structure",
        matchExactOnly: true,
        icon: NetworkIcon,
      },
      {
        title: "Courses",
        href: "/manager/academics/courses-management",
        matchExactOnly: true,
        icon: BookOpen,
      },
    ],
  },
  {
    label: "User Management",
    items: [
      {
        title: "User Management",
        icon: UserCog,
        children: [
          {
            title: "Summary",
            href: "/manager/users/summary",
            matchExactOnly: true,
            icon: Users,
          },
          {
            title: "Students",
            href: "/manager/users/students",
            matchExactOnly: true,
            icon: GraduationCap,
          },
          {
            title: "Tutors",
            href: "/manager/users/tutors",
            matchExactOnly: true,
            icon: BookOpen,
          },
          {
            title: "Staff",
            href: "/manager/users/staff",
            matchExactOnly: true,
            icon: UserCog,
          },
          {
            title: "Documents",
            href: "/manager/documents",
            matchExactOnly: true,
            icon: FileText,
          },
          {
            title: "Hostels",
            href: "/manager/hostels",
            matchExactOnly: true,
            icon: Building2,
          },
          {
            title: "Clearance",
            href: "/manager/clearance",
            matchExactOnly: true,
            icon: ListChecks,
          },
        ],
      },
    ],
  },
  {
    label: "Finance",
    items: [
      {
        title: "Fee Management",
        href: "/manager/finance/fees",
        matchExactOnly: true,
        icon: Banknote,
      },
    ],
  },
  {
    label: "Grades Management",
    items: [
      {
        title: "Summary Charts",
        href: "/manager/grades/summary",
        matchExactOnly: true,
        icon: BarChart,
      },
      {
        title: "Results",
        href: "/manager/grades/results",
        matchExactOnly: true,
        icon: ListChevronsUpDown,
      },
      {
        title: "Publish Results",
        href: "/manager/grades/publish-results",
        matchExactOnly: true,
        icon: ListChecks,
      },
      {
        title: "Grading Schemes",
        href: "/manager/grades/grading-schemes",
        matchExactOnly: true,
        icon: Settings2,
      },
    ],
  },
  {
    label: "Reports",
    items: [
      {
        title: "Analytics",
        href: "/manager/analytics",
        matchExactOnly: true,
        icon: BarChart3,
      },
      {
        title: "Announcements",
        href: "/manager/announcements",
        matchExactOnly: true,
        icon: Bell,
      },
      {
        title: "Notifications",
        href: "/manager/notification",
        matchExactOnly: true,
        icon: Bell,
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        title: "Settings",
        href: "/manager/settings",
        matchExactOnly: true,
        icon: Settings,
      },
    ],
  },
]

/* ------------------------------------------------------------------ */
/*  Super-admin navigation                                            */
/* ------------------------------------------------------------------ */

const superAdminNav: NavGroup[] = [
  {
    items: [
      {
        title: "Dashboard",
        href: "/admin/dashboard",
        matchExactOnly: true,
        icon: LayoutDashboard,
      },
      {
        title: "Configurations",
        icon: AppWindowIcon,
        children: [
          {
            title: "Application Config",
            href: "/admin/configurations/app-config",
            matchExactOnly: true,
            icon: ColumnsSettingsIcon,
          },
          {
            title: "Roles & Permissions",
            href: "/admin/configurations/roles",
            matchExactOnly: true,
            icon: ShieldCheck,
          },
          {
            title: "Features Registry",
            href: "/admin/configurations/feature-registry",
            matchExactOnly: true,
            icon: Globe,
          },
          {
            title: "Clearance Types",
            href: "/admin/configurations/clearance-types",
            matchExactOnly: true,
            icon: ListChecks,
          },
        ],
      },
    ],
  },
  {
    label: "Academics",
    items: [
      {
        title: "Sessions",
        href: "/admin/academics/academic-year",
        matchExactOnly: true,
        icon: CalendarDays,
      },
      {
        title: "Admissions",
        href: "/admin/academics/admissions",
        matchExactOnly: true,
        icon: SchoolIcon,
      },
      {
        title: "Course Structure",
        href: "/admin/academics/course-structure",
        matchExactOnly: true,
        icon: GraduationCap,
      },
      {
        title: "Academic Structure",
        href: "/admin/academics/academic-structure",
        matchExactOnly: true,
        icon: NetworkIcon,
      },
      {
        title: "Courses",
        href: "/admin/academics/courses-management",
        matchExactOnly: true,
        icon: BookOpen,
      },
      {
        title: "Timetable",
        icon: CalendarDays,
        children: [
          {
            title: "All Schedules",
            href: "/admin/timetable",
            matchExactOnly: true,
            icon: CalendarDays,
          },
          {
            title: "Venue Checker",
            href: "/admin/timetable/venue-check",
            matchExactOnly: true,
            icon: Building2,
          },
        ],
      },
      {
        title: "Enrollment",
        href: "/admin/enrollment",
        matchExactOnly: true,
        icon: UserCheck,
      },
    ],
  },
  {
    label: "Account Operations",
    items: [
      {
        title: "Summary",
        href: "/admin/users/summary",
        matchExactOnly: true,
        icon: Users,
      },
      {
        title: "Account Administration",
        icon: UserCog,
        children: [
          {
            title: "Students",
            href: "/admin/users/students",
            matchExactOnly: true,
            icon: GraduationCap,
          },
          {
            title: "Tutors",
            href: "/admin/users/tutors",
            matchExactOnly: true,
            icon: BookOpen,
          },
          {
            title: "Staff",
            href: "/admin/users/staff",
            matchExactOnly: true,
            icon: UserCog,
          },
        ],
      },
      {
        title: "Documents",
        href: "/admin/documents",
        matchExactOnly: true,
        icon: FileText,
      },
      {
        title: "Hostels",
        href: "/admin/hostels",
        matchExactOnly: true,
        icon: Building2,
      },
      {
        // B219 §23 — the alumni office console. The add-on's own feature flag
        // gates the API; this entry is what makes the screens reachable at all.
        title: "Alumni office",
        href: "/admin/alumni",
        matchExactOnly: true,
        icon: GraduationCap,
      },
    ],
  },
  {
    label: "Finance",
    items: [
      {
        title: "Fee Management",
        href: "/admin/finance/fees",
        matchExactOnly: true,
        icon: Banknote,
      },
    ],
  },
  {
    label: "Grades Management",
    items: [
      {
        title: "Summary Charts",
        href: "/admin/grades/summary",
        matchExactOnly: true,
        icon: BarChart,
      },
      {
        title: "Results",
        href: "/admin/grades/results",
        matchExactOnly: true,
        icon: ListChevronsUpDown,
      },
      {
        title: "Publish Results",
        href: "/admin/grades/publish-results",
        matchExactOnly: true,
        icon: ListChecks,
      },
      {
        title: "Grading Schemes",
        href: "/admin/grades/grading-schemes",
        matchExactOnly: true,
        icon: Settings2,
      },
    ],
  },
  {
    label: "Auditing",
    items: [
      {
        title: "Audit Overview",
        href: "/admin/audit",
        matchExactOnly: true,
        icon: ChartNetwork,
      },
      {
        title: "Audit Logs",
        href: "/admin/audit/logs",
        matchExactOnly: true,
        icon: NetworkIcon,
      },
    ],
  },
  {
    label: "Communications",
    items: [
      {
        title: "Announcements",
        href: "/admin/announcements",
        matchExactOnly: true,
        icon: Bell,
      },
      {
        title: "Notifications",
        href: "/admin/notification",
        matchExactOnly: true,
        icon: Bell,
      },
      {
        title: "Calendar Events",
        href: "/admin/calendar",
        matchExactOnly: true,
        icon: CalendarDays,
      },
    ],
  },
  {
    label: "System",
    items: [
      {
        title: "Analytics",
        href: "/admin/system/analytics",
        matchExactOnly: true,
        icon: BarChart3,
      },
      {
        title: "System Config",
        href: "/admin/system/config",
        matchExactOnly: true,
        icon: Database,
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        title: "Settings",
        href: "/admin/account/settings",
        matchExactOnly: true,
        icon: Settings,
      },
    ],
  },
]

/* ------------------------------------------------------------------ */
/*  Dean navigation                                                    */
/* ------------------------------------------------------------------ */

const deanNav: NavGroup[] = adminNav

/* ------------------------------------------------------------------ */
/*  Bursary navigation                                                 */
/* ------------------------------------------------------------------ */

const bursaryNav: NavGroup[] = [
  {
    items: [
      {
        title: "Dashboard",
        href: "/admin/finance/fees",
        matchExactOnly: true,
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: "Finance",
    items: [
      {
        title: "Fee Management",
        href: "/admin/finance/fees",
        matchExactOnly: true,
        icon: CreditCard,
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        title: "Settings",
        href: "/admin/settings",
        matchExactOnly: true,
        icon: Settings,
      },
    ],
  },
]

const applicantNav: NavGroup[] = [
  {
    items: [
      {
        title: "Dashboard",
        /*
         * `/process-admission`, NOT `/admission/application-form`.
         *
         * That path has never been a route. The admission area's segments are
         * `(admission)/(routes)/process-admission` and
         * `(admission)/(routes)/admission-application-form`, and both groups
         * are parenthesised, so the URLs are `/process-admission` and
         * `/admission-application-form` with no `/admission` prefix between
         * them. The old value 404'd from this nav item and from
         * `roleDashboardPath` below.
         *
         * THE HUB AND NOT THE FORM. `/process-admission` is where sign-in
         * already lands (`safeCallback.ts`'s DEFAULT_CALLBACK_PATH), where
         * `SuccessModal` returns after a submission, and the only surface that
         * draws the whole stepper; the form is one step reached from it
         * (`ApplicationFormSection:70`). Pointing an applicant's Dashboard at
         * the form would skip the application fee that gates it.
         */
        href: "/process-admission",
        matchExactOnly: true,
        icon: LayoutDashboard,
      },
    ],
  },
]

/* ------------------------------------------------------------------ */
/*  Staff navigation                                                   */
/* ------------------------------------------------------------------ */

const staffNav: NavGroup[] = [
  {
    items: [
      {
        title: "Dashboard",
        href: "/manager/dashboard",
        matchExactOnly: true,
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: "Records",
    items: [
      {
        title: "Students",
        href: "/manager/students",
        matchExactOnly: true,
        icon: GraduationCap,
      },
      {
        title: "Departments",
        href: "/manager/departments",
        matchExactOnly: true,
        icon: Building2,
      },
      {
        title: "Clearance",
        href: "/manager/clearance",
        matchExactOnly: true,
        icon: ListChecks,
      },
    ],
  },
  {
    label: "Campus",
    items: [
      {
        title: "Announcements",
        href: "/manager/announcements",
        matchExactOnly: true,
        icon: Bell,
      },
      {
        title: "Messages",
        href: "/manager/messages",
        matchExactOnly: true,
        icon: MessageSquare,
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        title: "Settings",
        href: "/manager/settings",
        matchExactOnly: true,
        icon: Settings,
      },
    ],
  },
]

const guestNav: NavGroup[] = [
  {
    items: [
      {
        title: "Dashboard",
        href: "/guest/dashboard",
        matchExactOnly: true,
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        title: "Settings",
        href: "/guest/settings",
        matchExactOnly: true,
        icon: Settings,
      },
    ],
  },
]

/* ------------------------------------------------------------------ */
/*  Combined config keyed by role                                      */
/* ------------------------------------------------------------------ */

export const navConfig: Record<UserRole, NavGroup[]> = {
  APPLICANT: applicantNav,
  GUEST: guestNav,
  STUDENT: studentNav,
  TUTOR: tutorNav,
  STAFF: staffNav,
  HOD: hodNav,
  DEAN: deanNav,
  BURSARY: bursaryNav,
  DIRECTOR: directorNav,
  ADMIN: adminNav,
  SUPER_ADMIN: superAdminNav,
}

/** Maps each role to its dashboard base path */
/**
 * Who the admission area admits — `(admission)/layout.tsx`'s RoleGuard.
 *
 * APPLICANT FIRST, AND IT IS THE ROLE THE AREA EXISTS FOR. That guard read
 * `UserRole.STUDENT` alone, which denied the whole admission process to the
 * only role that has an admission to process. `RegistrationController:56`
 * gives a self-registered account the `applicant` role, and `RoleGuard`
 * renders `null` when the role does not match and no fallback is passed — so
 * an applicant signing in landed on `/process-admission` (`safeCallback.ts`'s
 * DEFAULT_CALLBACK_PATH) and got a blank page: no nav, no step indicator, no
 * form, and nothing saying why. The redirect it fired went to
 * `roleDashboardPath[APPLICANT]`, which was a path that had never been a
 * route, so there was no second screen to explain it either.
 *
 * STUDENT STAYS. An admitted applicant becomes a student while the
 * acceptance-fee and tuition steps of this same stepper are still ahead of
 * them, so dropping STUDENT would move the blank page from the front of the
 * process into the middle of it.
 *
 * IT LIVES HERE AND NOT IN THE LAYOUT so a test can read it without loading
 * the layout's client components — this module is plain TS.
 */
export const ADMISSION_AREA_ROLES: UserRole[] = [
  UserRole.APPLICANT,
  UserRole.STUDENT,
]

/**
 * WHERE A PUBLIC "APPLY NOW" CONTROL SENDS A READER — B209 §5 stage 5.
 *
 * The hub, never either application form. Three controls take this: NavBar's
 * desktop and mobile CTAs and InfoBar's "Apply now".
 *
 * ===================================================================
 * ⚠ THEY USED TO NAME THE FORM, AND THAT SKIPPED THE FEE GATE
 * ===================================================================
 * All three held `/admission-application-form` literally. `applicantNav`
 * above already refused that target for the applicant's own Dashboard item,
 * in as many words — "pointing an applicant's Dashboard at the form would
 * skip the application fee that gates it" — and the public controls were
 * doing exactly that from the other side of sign-in. The hub is the surface
 * that draws the fee step and only then reveals the form.
 *
 * ===================================================================
 * ⚠ AND IT IS WHAT LETS THE PUBLIC CONTROLS FOLLOW A SWITCH THEY
 *   CANNOT READ
 * ===================================================================
 * Stage 5 moves each school to the built application behind
 * `built_application_form`. These three controls draw for a SIGNED-OUT
 * reader, and the flag is read from `GET /tenant/features`, which is behind
 * `auth:api` — so they cannot read the switch at all, and wiring them to it
 * would be a gate whose predicate can never be true.
 *
 * They do not need to. Both forms sit inside the `(admission)` group, whose
 * layout wraps every page in `RoleGuard`, so a signed-out reader meets
 * sign-in whichever one the link named. The hub is where sign-in already
 * lands (`safeCallback.ts`'s DEFAULT_CALLBACK_PATH), and the hub's own
 * "Open Application Form" button DOES read the switch
 * (`ApplicationFormSection` via `applicationFormPath`), as a signed-in
 * applicant whose read is enabled. So the decision is taken once, on the
 * surface that can take it.
 *
 * The consequence that matters to stage 5: no public link names either form,
 * so deleting the legacy one strands nothing.
 */
export const ADMISSION_HUB_PATH = "/process-admission"

export const roleDashboardPath: Record<UserRole, string> = {
  /* `/admission/application-form` was never a route — see applicantNav. */
  [UserRole.APPLICANT]: "/process-admission",
  [UserRole.STUDENT]: "/student/dashboard",
  [UserRole.GUEST]: "/guest/dashboard",
  /*
   * `/tutor`, NOT `/tutor/dashboard`. The tutor's dashboard is the segment's
   * index page (`(dashboard)/tutor/page.tsx`) and there is no `dashboard`
   * child under it, so the old value 404'd. `tutorNav:219` has always said
   * `/tutor` — the nav worked and only this table was wrong, which is why it
   * went unnoticed: nothing reads this table until a role guard DENIES
   * someone, and then it is the page they are sent to.
   */
  [UserRole.TUTOR]: "/tutor",
  [UserRole.STAFF]: "/manager/dashboard",
  /* `hodNav` IS `tutorNav` (`:306`), so an HOD lands where a tutor does. */
  [UserRole.HOD]: "/tutor",
  [UserRole.DEAN]: "/manager/dashboard",
  [UserRole.BURSARY]: "/admin/finance/fees",
  [UserRole.DIRECTOR]: "/director/dashboard",
  [UserRole.ADMIN]: "/manager/dashboard",
  [UserRole.SUPER_ADMIN]: "/admin/dashboard",
}
