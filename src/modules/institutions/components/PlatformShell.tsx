"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  Fragment,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react"
import { signOut, useSession } from "next-auth/react"
import { useTheme } from "next-themes"
import {
  Activity,
  BookOpen,
  Building2,
  CreditCard,
  FileBarChart,
  Globe,
  GraduationCap,
  ListChecks,
  Megaphone,
  Moon,
  PlaySquare,
  ScrollText,
  Search,
  Sun,
  Ticket,
  Users,
  Wallet,
} from "lucide-react"

import { errorCode } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import { SessionWarningDialog } from "@/lib/session/SessionWarningDialog"
import { seedSessionDrafts } from "@/lib/session/drafts"
import {
  clearSessionLiveDrafts,
  clearSessionStart,
  sessionDraftsAreMine,
} from "@/lib/session/store"
import { useSessionTimeout } from "@/lib/session/useSessionTimeout"
import { NotificationBell } from "@/modules/platform-notifications/components/NotificationBell"
import { ConsoleRail } from "@/modules/platform-rail/ConsoleRail"
import { ConfirmProvider } from "@/modules/platform-shared/ConfirmProvider"
import {
  useNavCounts,
  type NavCounts,
} from "@/modules/platform-nav/use-nav-counts"
import { useAuditLiveDotColor } from "@/modules/platform-team/store/audit-live"
import "@/modules/institutions/components/platform-tokens.css"

const SIGNIN_PATH = "/platform/signin"

/**
 * Routes that must render without a session.
 *
 * Somebody following an invitation or reset link has no account to sign in
 * with yet — that is the whole point of the link — so bouncing them to the
 * sign-in screen would make the link impossible to use.
 */
const UNAUTHENTICATED_PATHS = [SIGNIN_PATH, "/platform/set-password"]

/**
 * Shown in the sidebar footer.
 *
 * Read from the build rather than typed in, so it cannot drift into claiming
 * a version that is not deployed.
 *
 * `||` rather than `??`: the value arrives through a compose build arg, and
 * compose resolves an unset `${VAR:-}` to an empty string rather than to
 * nothing at all. `??` would take that empty string and leave the footer
 * blank on every deploy that has not set a release label.
 */
const CONSOLE_VERSION =
  process.env.NEXT_PUBLIC_CONSOLE_VERSION || "estate console"

/**
 * The captions the canvas draws over the foot of the nav (MI:271, :276).
 *
 * ACADEMICS ships one item, "Programmes & lecturers".
 *
 * IT IS GATED ON `programmes.read`, NOT ON THE CANVAS'S `prog.read`. An
 * earlier note here said this group could not ship because `prog.read` is
 * minted by nothing — which is still true of that spelling, and was the right
 * conclusion while the real grant did not exist either. It does now:
 * `PlatformRbacSeeder` mints `programmes.read` and `programmes.manage` under
 * the `academics` module, held by ONBOARDING (both), SUPPORT and READ_ONLY
 * (read only).
 *
 * So this is the same `.view` → `.read` normalisation the FINANCE block below
 * records twice for `contracts` and `regforms` — the canvas draws a grant
 * string the seeder spells differently, and the mapping happens at the lift.
 * The seeder's own comments name that convention
 * (PlatformRbacSeeder.php:48, :85).
 *
 * The reason it matters is unchanged: an item whose permission string matches
 * no row is hidden from every account including the owner, because `can` is a
 * literal `includes` with no wildcard
 * (src/lib/auth/platform-permissions.ts:17-22). Lifting `prog.read` verbatim
 * would have drawn a nav item nobody could ever see.
 */
type NavGroupKey = "ACADEMICS" | "FINANCE"

type NavItem = {
  href: string
  label: string
  Icon: typeof Building2
  /** Null means every signed-in staff member sees it. */
  permission: string | null
  /**
   * The captioned group this item sits under, if any. Items with no group
   * are the ungrouped head of the nav, which is every item through Audit log.
   *
   * Grouped items must be CONTIGUOUS in `NAV` — `consoleNavGroups` builds
   * runs rather than buckets, so a group interrupted by an ungrouped item
   * would draw its caption twice. There is a test on that.
   */
  group?: NavGroupKey
  exact?: boolean
  /** Which nav count feeds this item's badge, if any. */
  badge?: keyof NavCounts
  /**
   * What the number means. Red for something wrong, amber for something
   * waiting, accent for something merely scheduled — the tone is the first
   * thing read and it should not have to be decoded.
   */
  tone?: "neg" | "warn" | "accent"
  /**
   * Whether this item carries the audit feed's live dot (MI:247).
   *
   * One item does. The audit log is the only section of the console that is
   * either arriving or not while you are standing somewhere else, so it is
   * the only one with a state worth drawing in the nav. A badge and a dot
   * both take `margin-left:auto`, so nothing here carries both.
   */
  liveDot?: boolean
}

/**
 * The sidebar, as the console canvas draws it (MI:188-256).
 *
 * It ends at Audit log. Notifications and Settings are not sidebar
 * destinations: the bell's "View all notifications →" reaches one and the
 * avatar menu reaches the other, and duplicating them in the nav gave the
 * estate two doors to the same room.
 */
export const NAV: NavItem[] = [
  {
    href: "/platform/overview",
    label: "Systems Overview",
    Icon: Activity,
    permission: "metrics.read",
    badge: "operations",
    tone: "neg",
  },
  {
    href: "/platform",
    label: "Institutions",
    Icon: Building2,
    permission: null,
    exact: true,
    badge: "institutions",
    tone: "neg",
  },
  {
    href: "/platform/tickets",
    label: "Tickets",
    Icon: Ticket,
    permission: "tickets.read",
    badge: "tickets",
    tone: "warn",
  },
  {
    href: "/platform/announcements",
    label: "Announcements",
    Icon: Megaphone,
    permission: "announcements.manage",
    badge: "announcements",
    tone: "warn",
  },
  {
    href: "/platform/billing",
    label: "Billing",
    Icon: Wallet,
    permission: "billing.read",
    badge: "billing",
    tone: "neg",
  },
  {
    href: "/platform/tasks",
    label: "My Tasks",
    Icon: ListChecks,
    permission: "tasks.read",
    badge: "tasks",
    tone: "warn",
  },
  {
    href: "/platform/reports",
    label: "Reports",
    Icon: FileBarChart,
    permission: "reports.read",
    badge: "reports",
    tone: "accent",
  },
  {
    href: "/platform/team",
    label: "Roles & Permissions",
    Icon: Users,
    permission: "team.read",
    badge: "team",
    tone: "neg",
  },
  {
    href: "/platform/media",
    label: "Media library",
    Icon: PlaySquare,
    permission: "media.read",
    badge: "media",
  },
  {
    href: "/platform/audit",
    label: "Audit log",
    Icon: ScrollText,
    permission: "audit.read",
    liveDot: true,
  },

  /*
   * --- ACADEMICS (MI:271-275) ---------------------------------------------
   *
   * TWO ITEMS, AND THEY MUST STAY CONTIGUOUS. `consoleNavGroups` builds runs
   * rather than buckets, so an ungrouped item slipped in between these two, or
   * below them, would draw the ACADEMICS caption twice.
   *
   * Websites joined Programmes here when its console route landed. B114 puts
   * it "under Academics", and the canvas's view map (MI:8468) points the entry
   * at `Website Builder.dc.html` — so the nav item IS the builder, and
   * `/platform/websites` mounts it.
   *
   * NO `badge`. `NavCounts` has no programmes key and `badge` is typed
   * `keyof NavCounts`, so there is nothing to point it at — and the canvas
   * gives the item `n: ""` anyway.
   */
  {
    href: "/platform/programmes",
    label: "Programmes & lecturers",
    Icon: GraduationCap,
    permission: "programmes.read",
    group: "ACADEMICS",
  },

  /*
   * `sites.view` AND NOT `sites.manage`, which is the read/write split the
   * seeder already mints: ONBOARDING holds all three site grants and SUPPORT
   * holds `sites.view` alone (PlatformRbacSeeder.php:270, :291). So support
   * staff reach the builder and change nothing — B114's `?ro=1`, expressed as
   * a permission. Unlike the two FINANCE items below, this string is real and
   * was checked against the seeder rather than taken from the canvas.
   */
  {
    href: "/platform/websites",
    label: "Websites",
    Icon: Globe,
    permission: "sites.view",
    group: "ACADEMICS",
  },

  // --- FINANCE (MI:276-288) ------------------------------------------------
  // The canvas draws three items here. One ships.
  //
  // "Registration forms" is gated on `regforms.view` (MI:8325) and "Fees &
  // contracts" on `contracts.view`. Neither string exists: the seeder mints
  // `contracts.read|manage|publish` and nothing at all under `regforms`, and
  // it records the `.view` → `.read` normalisation twice in its own comments
  // (PlatformRbacSeeder.php:48, :85). So Fees & contracts is a mapping away
  // and waits only on a pane to open (S7.9); Registration forms waits on a
  // grant that has to be minted and assigned to a role first (S7.2).
  {
    href: "/platform/settlements",
    label: "Settlements & revenue",
    Icon: CreditCard,
    permission: "settlements.read",
    group: "FINANCE",
  },
  /*
   * B210 §4's pay-day console. Gated on `handouts.read`, which — unlike the
   * two unshipped FINANCE items noted above — is a string the seeder really
   * mints (PlatformRbacSeeder.php, alongside `handouts.manage`), so this item
   * needed no grant invented and no `.view` -> `.read` mapping.
   *
   * It stays LAST, keeping the FINANCE run contiguous: `consoleNavGroups`
   * builds runs rather than buckets, so an ungrouped item after this one would
   * draw the FINANCE caption twice. There is a test on that.
   */
  {
    href: "/platform/handout-sales",
    label: "Handout sales",
    Icon: BookOpen,
    permission: "handouts.read",
    group: "FINANCE",
  },
]

/**
 * The nav this account sees.
 *
 * One gate: what the account may do — the API enforces every one of these
 * independently, so hiding a section is a courtesy and never the control.
 *
 * The estate's object storage is NOT a second gate. D-42 dropped the Media
 * item when the API said storage was off, which made the library unreachable
 * and so unable to say anything; bundle 67 ruling 27 (README:1515-1518)
 * overturns that — the item stays and the library itself carries the Tier-3
 * placard ("no object storage provisioned").
 */
export function consoleNavItems(
  can: (permission: string) => boolean
): NavItem[] {
  return NAV.filter((item) => item.permission === null || can(item.permission))
}

/** A run of nav items under one caption. `caption` is null for the head. */
export type ConsoleNavGroup = {
  caption: NavGroupKey | null
  items: NavItem[]
}

/**
 * The nav this account sees, as the canvas draws it: an ungrouped head, then
 * captioned groups (MI:270-288).
 *
 * ONE GATE, NOT TWO. This groups what `consoleNavItems` already filtered,
 * rather than filtering again — two filters over one list is how the sidebar
 * and the banner drift apart.
 *
 * A GROUP WHOSE ITEMS ARE ALL FILTERED OUT NEVER EXISTS. It is not hidden; it
 * is never built, because a run with no members is a run that was never
 * started. That is RULINGS_B105 §B1 ("Hide. A nav group the role can't read
 * is hidden") and it is the canvas's own `show_finGrp: has(fin) ||
 * has(regf) || has(feec)` (MI:8336) read the other way round — the caption
 * shows iff ANY item under it survives, which is exactly "the run is
 * non-empty".
 *
 * The same construction is `filterNavGroupsByFeatureFlags`
 * (src/lib/feature-flags/featureAccess.ts:157-167) for the tenant portal,
 * which drops a group whose items all went. The console's groups are runs
 * over a flat array rather than a nested shape, so the drop is implicit
 * rather than a `.filter` — but it is the same rule, and the tenant portal
 * is the precedent for it being the right one.
 */
export function consoleNavGroups(
  can: (permission: string) => boolean
): ConsoleNavGroup[] {
  const groups: ConsoleNavGroup[] = []

  for (const item of consoleNavItems(can)) {
    const caption = item.group ?? null
    const open = groups[groups.length - 1]

    if (open && open.caption === caption) open.items.push(item)
    else groups.push({ caption, items: [item] })
  }

  return groups
}

/**
 * The console's screens, by the label each one is actually drawn with.
 *
 * Not the canvas's own `names` map (MI:4968). That map is keyed by canvas view
 * keys, and where it overlaps production it disagrees — it says "Media" where
 * the nav says "Media library" — so reading it here would print a label nobody
 * sees anywhere else in the console. The nav array above IS the drawn list of
 * screen names, and taking them from there means the banner and the sidebar
 * can never drift apart.
 *
 * Settings is the one addition: it is a real destination reached from the
 * avatar menu rather than the nav, and "Settings" is the string that menu
 * itself draws. Everything else the console can be standing on — an
 * institution profile, notifications, operations — has no drawn name, so it
 * falls through to the ruled fallback, "the screen you were on".
 */
const EXTRA_SCREEN_LABELS: ReadonlyArray<readonly [string, string]> = [
  ["/platform/settings", "Settings"],
]

export function consoleScreenLabel(pathname: string): string | null {
  const extra = EXTRA_SCREEN_LABELS.find(([href]) => pathname.startsWith(href))
  if (extra) return extra[1]

  // Longest href first, so a nested route is named by the section it is in
  // rather than by a shorter prefix that happens to match as well.
  const match = NAV.filter((item) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href)
  ).sort((a, b) => b.href.length - a.href.length)[0]

  return match?.label ?? null
}

/**
 * Whether a remembered screen is safe to return to after signing back in.
 *
 * The path comes out of this browser's own storage, so reaching it takes an
 * XSS in the first place — but "the value was already ours" is how an open
 * redirect gets shipped, and the check costs one line. Only console routes,
 * never a protocol-relative `//host` that a bare `startsWith("/")` would wave
 * through as a local path.
 */
export function isConsoleReturnPath(
  view: string | null | undefined
): view is string {
  return (
    typeof view === "string" &&
    view.startsWith("/platform") &&
    !view.startsWith("//")
  )
}

/**
 * What the console does with a refusal that means the session cannot continue.
 *
 * `MFA_ENROLMENT_REQUIRED` is every authenticated console route's answer once
 * PLATFORM_MFA_ENROLMENT_REQUIRED is on and this account has no authenticator
 * (RequirePlatformMfaEnrolled). Nothing on this screen can fix that, so the
 * session ends and the sign-in card takes it from there — its password step
 * walks straight into enrolment. The server's sentence is never shown: it is
 * addressed to the console, not to the person reading it.
 */
export function platformForbiddenHandler(endSession: () => void) {
  return (error: unknown): void => {
    if (errorCode(error) !== "MFA_ENROLMENT_REQUIRED") return

    endSession()
  }
}

/**
 * The line under the name in the avatar menu (canvas MI:317).
 *
 * A platform account's role reaches the session as `platformRole` — the API
 * returns it, and it is carried separately from `roles` because UserRole is
 * the tenant enum and cannot hold "owner". The shell passes that field and
 * nothing else: `roles` on a console session is the inert tenant-side [GUEST]
 * placeholder, and on a tenant session it would be an institution role, which
 * is not what this line means. The GUEST guard below stays as belt and braces
 * — printing "guest" under a platform owner's email would be worse than
 * printing nothing.
 */
export function accountSubLine(
  email: string | null | undefined,
  roles: readonly string[] | null | undefined
): string {
  const role = (roles?.[0] ?? "").trim().toLowerCase()

  return [email ?? "", role === "guest" ? "" : role].filter(Boolean).join(" · ")
}

/**
 * Where the top-bar search sends a query.
 *
 * The institutions list is the only searchable index the API exposes, so that
 * is where every search lands, as `?q=` — the list reads it back from there.
 * An empty query goes to the unfiltered list rather than to `?q=`, which would
 * be a filter that matches everything and says it is filtering.
 */
export function consoleSearchHref(value: string): string {
  const q = value.trim()

  return q ? `/platform?q=${encodeURIComponent(q)}` : "/platform"
}

type ShortcutEvent = Pick<
  KeyboardEvent,
  | "key"
  | "metaKey"
  | "ctrlKey"
  | "altKey"
  | "shiftKey"
  | "defaultPrevented"
  | "preventDefault"
>

/** Whether ⌘ is this machine's modifier, so Ctrl can be left to the system. */
export function isMacPlatform(platform: string): boolean {
  return /Mac|iPhone|iPad/.test(platform)
}

/**
 * ⌘K on a Mac, Ctrl+K elsewhere — the shortcut the search pill advertises.
 *
 * Only ⌘ counts on a Mac. Ctrl+K there is the system delete-to-end-of-line
 * binding that every text field has, so taking it would swallow an edit
 * somebody is halfway through in a ticket note or a dialog.
 *
 * An event something else has already handled is left alone, the way the
 * theme hotkey leaves one (theme-provider.tsx): whoever called
 * preventDefault has decided what the key means in their context.
 *
 * `key` is compared rather than lowercased: Chrome's autofill dispatches
 * keydown events with no `key` at all, and a keydown listener on the document
 * that throws on those breaks every form in the console.
 */
export function isSearchShortcut(e: ShortcutEvent, isMac: boolean): boolean {
  if (e.defaultPrevented) return false

  return (
    (isMac ? e.metaKey : e.ctrlKey) &&
    !e.altKey &&
    !e.shiftKey &&
    (e.key === "k" || e.key === "K")
  )
}

/**
 * The document-level keydown listener behind the ⌘K hint.
 *
 * With no search box to hand (the sign-in page shares this shell, and a modal
 * covers the top bar) the key is left alone, so the browser's own Ctrl+K
 * still works there.
 */
export function searchShortcutHandler(
  getInput: () => Pick<HTMLInputElement, "focus"> | null,
  isMac: boolean
) {
  return (e: ShortcutEvent) => {
    if (!isSearchShortcut(e, isMac)) return

    const input = getInput()
    if (!input) return

    e.preventDefault()
    input.focus()
  }
}

/** Enter in the search box navigates to the institutions list with `?q=`. */
export function searchSubmitHandler(push: (href: string) => void) {
  return (e: { key: string; currentTarget: { value: string } }) => {
    if (e.key !== "Enter") return

    push(consoleSearchHref(e.currentTarget.value))
  }
}

/**
 * The estate console shell.
 *
 * Sticky 246px sidebar and a fluid main column, per the design. The nav is
 * filtered by permission rather than hidden behind disabled links — a control
 * you can see but not use teaches nothing except that the tool is lying.
 *
 * `isPlatform` is what admits somebody here, not a role: institution roles are
 * per-institution concepts and say nothing about platform access.
 */
export function PlatformShell({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession()
  const router = useRouter()
  const pathname = usePathname()
  const { can } = usePlatformPermissions()
  const searchRef = useRef<HTMLInputElement>(null)

  const isUnauthenticatedRoute = UNAUTHENTICATED_PATHS.includes(pathname)
  const isPlatformUser = session?.user?.isPlatform === true

  // Only once there is a session to count against — otherwise the request
  // fires on the sign-in screen and 401s on every render.
  const { data: counts } = useNavCounts(
    isPlatformUser && !isUnauthenticatedRoute
  )

  useEffect(() => {
    if (status === "loading" || isUnauthenticatedRoute) return

    if (!isPlatformUser) {
      router.replace(SIGNIN_PATH)
    }
  }, [status, isPlatformUser, isUnauthenticatedRoute, router])

  // Bound once for the life of the shell; the ref is read at keypress, so it
  // finds the search box whenever one is rendered and does nothing otherwise.
  //
  // Not while a dialog is open. The drawer, the confirm and the rest declare
  // aria-modal and cover the top bar, so the shortcut would move focus into a
  // box nobody can see — and Enter would then navigate out from under a
  // dialog that is still on screen. The check is a getter rather than a
  // branch in the handler so the handler stays pure.
  useEffect(() => {
    const isMac = isMacPlatform(navigator.platform)
    const onKeyDown = searchShortcutHandler(
      () =>
        document.querySelector('[aria-modal="true"]')
          ? null
          : searchRef.current,
      isMac
    )

    document.addEventListener("keydown", onKeyDown)

    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])

  // A console request refused for want of an authenticator ends the session,
  // wherever in the console it was made from. Once: every query on screen is
  // refused by the same guard, and one sign-out is enough.
  useEffect(() => {
    let ended = false

    apiClient.setHooks({
      onForbidden: platformForbiddenHandler(() => {
        if (ended) return
        ended = true

        // This ends the session without passing through either sign-out, so
        // the absolute cap's start is forgotten here too. Left behind, the
        // next sign-in in this browser would inherit the last session's eight
        // hours and could be cut short within minutes of arriving.
        clearSessionStart("console")
        // TEARDOWN 3 of 3, for the same reason and by the same argument: §73's
        // "any sign-out that isn't an expiry removes `{KEY}`, `{KEY}-at` and
        // `{KEY}-drafts`". Nothing else will — this path reaches neither
        // sign-out — and a console left holding the ticket reply typed by
        // whoever was refused here would offer it back on the next sign-in by
        // the same account, after a refusal that ended their session.
        clearSessionLiveDrafts("console")
        void signOut({ callbackUrl: SIGNIN_PATH })
      }),
    })

    return () => apiClient.setHooks({ onForbidden: undefined })
  }, [])

  /**
   * The console's session, per the ruling (bundle 46 README §"Bundle 71"):
   * 8 hours from sign-in, 30 minutes idle, the warning at 28. The tightest of
   * the three, because a staff account here can erase an institution.
   *
   * Mounted on the shell rather than on any one page: the console is
   * route-based, and a session is not a property of the screen you happen to
   * be standing on. This is also the only place that survives every navigation
   * inside it, so there is exactly one ticker and one channel per tab.
   *
   * `authed` is false on the sign-in and set-password routes even when a
   * session exists, so nothing ticks on the way in or out — and the sign-in
   * transition the hook watches for is the arrival at a console screen, which
   * is where a restored screen can actually be restored to.
   *
   * No `drafts` option, and none is wanted: the console's composers hold theirs
   * inside dialogs mounted several levels below this, so each one registers its
   * own instead (`useSessionDraft`, lib/session/drafts) and the engine reads the
   * registry at the instant it expires. That is what makes the warning's
   * "open drafts are kept on this device" true here. Passing them up through
   * the shell would re-render the whole console — sidebar, nav counts, top bar —
   * on every keystroke in a ticket reply.
   *
   * It DOES name its account, which is what buys the console §73's live-draft
   * autosave (`{KEY}-drafts`, the composer keys §73 lists by name: tDraft,
   * nkTitle, nkBody). The key is account-scoped and fails closed on both sides,
   * so a shell that named nobody could neither write it nor read it back — and
   * the rule is that drafts be SCOPED, not that this console name nobody. The id
   * is the server's own, off the NextAuth session, the same value the record's
   * `account` is matched against below.
   */
  const sx = useSessionTimeout({
    app: "console",
    authed: isPlatformUser && !isUnauthenticatedRoute,
    view: pathname,
    where: consoleScreenLabel(pathname),
    account: session?.user?.id ?? null,
    onEnd: () => {
      // The same path the console's other session-ending refusal takes: the
      // sign-in card, which reads the record this hook has already written and
      // says why. NextAuth's own sign-out is what clears the session cookie.
      void signOut({ callbackUrl: SIGNIN_PATH })
    },
    onRestore: (record) => {
      // "With any open draft restored" — and only this account's own, on the
      // strict match the portal and /learn make: a record that names somebody
      // else, or names nobody, hands nothing back. A console account can erase
      // an institution, and a ticket reply half-written to a named school is as
      // much somebody's unsaved words as a fee amount is. The composers claim
      // theirs from the registry when their dialog opens, which is why this can
      // run before the screen is even settled.
      //
      // FIRST, because the screen gate below returns early: a kept draft on a
      // screen this console will not return to is still that account's to have
      // back when they reopen the dialog.
      if (sessionDraftsAreMine(record.account, session?.user?.id ?? null)) {
        seedSessionDrafts("console", record.drafts)
      }

      // "After sign-in the app RETURNS to that screen" (README §"Bundle 71").
      if (!isConsoleReturnPath(record.view) || record.view === pathname) return

      router.replace(record.view)
    },
  })

  if (isUnauthenticatedRoute) {
    /*
     * Zoomed like the rest of the console.
     *
     * These pages were exempted on the reasoning that a centred 400px card
     * gains nothing from scaling. The client's ruling is the other way: 80% is
     * the production render throughout, and at 100% the login card reads too
     * large beside every other surface. One scale, no exceptions.
     *
     * Exactly the viewport, not a minimum: the login is a full-bleed image
     * with a centred card and must never scroll the page. dvh rather than vh
     * so a mobile browser's collapsing chrome cannot make it overflow — and
     * divided by the zoom, because viewport units resolve BEFORE it and are
     * then scaled, so a bare 100dvh would paint only four fifths of the screen
     * and leave a band of nothing under the image.
     */
    return (
      <main
        className="qhub-console qhub-zoomed"
        style={{ height: "calc(100dvh / var(--zoom))", overflow: "hidden" }}
      >
        {children}
      </main>
    )
  }

  if (status === "loading" || !isPlatformUser) {
    return (
      <div
        className="qhub-console qhub-zoomed"
        style={{ minHeight: "calc(100dvh / var(--zoom))", padding: 22 }}
      >
        <div
          style={{
            height: 44,
            width: 240,
            background: "var(--img-ph)",
            borderRadius: 12,
          }}
        />
      </div>
    )
  }

  const navGroups = consoleNavGroups(can)

  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href)

  return (
    <ConfirmProvider>
      <div
        className="qhub-console qhub-zoomed"
        style={{
          // Viewport units resolve before the 80% zoom, so a bare 100vh comes
          // out a quarter too tall and earns a scrollbar it should not have.
          minHeight: "calc(100vh / var(--zoom))",
          display: "flex",
          gap: 20,
          alignItems: "flex-start",
          padding: 22,
        }}
      >
        <aside
          style={{
            position: "sticky",
            zIndex: 1,
            top: 22,
            width: 246,
            flex: "0 0 246px",
            // The draft says calc(100vh - 44px). Viewport units resolve BEFORE
            // the 80% zoom, so a bare 100vh leaves the sidebar a fifth short of
            // the screen — and margin-top:auto then parks the theme toggle
            // above the fold instead of at the bottom, which is where the
            // handoff puts it.
            height: "calc(100vh / var(--zoom) - 44px)",
            display: "flex",
            flexDirection: "column",
            gap: 26,
            padding: "6px 4px",
          }}
        >
          <Link
            href="/platform"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 11,
              padding: "6px 10px",
              color: "inherit",
              textDecoration: "none",
            }}
          >
            {/*
              The Qverse lockup, supplied as artwork. Both files are rendered
              and CSS picks by theme — see platform-tokens.css for why this is
              not driven off resolvedTheme.
            */}
            {/* eslint-disable-next-line @next/next/no-img-element -- supplied GIF artwork, used verbatim */}
            <img
              src="/brand/qverse-lockup-color-dark.gif"
              alt="Qverse Technologies"
              height={38}
              className="qhub-lockup-light"
              // No inline `display`: it would beat the class rule that swaps
              // these by theme, and both lockups would render side by side.
              style={{ height: 38, width: "auto" }}
            />
            {/* eslint-disable-next-line @next/next/no-img-element -- supplied GIF artwork, used verbatim */}
            <img
              src="/brand/qverse-lockup-color-white.gif"
              alt="Qverse Technologies"
              height={38}
              className="qhub-lockup-dark"
              style={{ height: 38, width: "auto" }}
            />
          </Link>

          <ConsoleNav groups={navGroups} isActive={isActive} counts={counts} />

          <div
            style={{
              marginTop: "auto",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 8px",
            }}
          >
            <ThemeToggle />
            <span
              style={{
                fontSize: 11.5,
                color: "var(--icon2)",
                whiteSpace: "nowrap",
              }}
            >
              {CONSOLE_VERSION}
            </span>
          </div>
        </aside>

        <main
          style={{
            position: "relative",
            zIndex: 1,
            flex: "1 1 auto",
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                flex: "1 1 auto",
                display: "flex",
                alignItems: "center",
                gap: 12,
                background: "var(--card)",
                borderRadius: 999,
                padding: "9px 10px",
                boxShadow: "var(--shadow-sm)",
              }}
            >
              <span
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 999,
                  background: "var(--panel)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flex: "0 0 auto",
                }}
              >
                <Search
                  size={16}
                  style={{ color: "var(--icon)" }}
                  aria-hidden="true"
                />
              </span>
              {/*
              Reads ?q, so the box and the list below it never disagree.
              Suspended because useSearchParams is a client-only read: with
              the box itself inside the boundary the layout around it still
              prerenders, and the fallback is nothing because the pill is
              already drawn.
            */}
              <Suspense fallback={null}>
                <ConsoleSearchBox
                  searchRef={searchRef}
                  onKeyDown={searchSubmitHandler((href) => router.push(href))}
                />
              </Suspense>
              <kbd
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 7,
                  padding: "3px 7px",
                  marginRight: 6,
                  fontFamily: "inherit",
                  flex: "0 0 auto",
                }}
              >
                ⌘K
              </kbd>
            </div>

            <NotificationBell />

            <AccountMenu
              username={session?.user?.username ?? "Platform"}
              subLine={accountSubLine(
                session?.user?.email,
                session?.user?.platformRole ? [session.user.platformRole] : []
              )}
              onSignOut={sx.signOutEverywhere}
            />
          </div>

          {children}
        </main>

        {/* Outside the view, as the draft places it: the rail is on every
          screen, not part of any one module. */}
        <ConsoleRail enabled={isPlatformUser} />
      </div>

      {/*
        Over everything, as the ruling means it (§71: a centred modal, never a
        toast, and the last word before a session goes).

        OUTSIDE the zoomed root, beside ConfirmProvider's own overlay, so that
        nothing but the z-index decides what covers what. Inside the shell the
        answer would depend on whether `.qhub-zoomed`'s `zoom` makes this a
        stacking context the confirm's sibling z-400 sits above: measured in
        Chrome 152 it does not, and the warning would win there too — but `zoom`
        did create one before it was standardised, and being invisible to
        somebody mid-confirm at minute 28 is the whole of what §71 exists to
        prevent. Here it cannot depend on that.

        It carries the token and zoom classes for the same reason
        ConfirmProvider's overlay does: outside the shell it would inherit
        neither, and come out unpainted at the wrong scale.
      */}
      <SessionWarningDialog {...sx} className="qhub-console qhub-zoomed" />
    </ConfirmProvider>
  )
}

/**
 * The top bar's search box, seeded from the query it is filtering by.
 *
 * Uncontrolled, and keyed on `q`: an uncontrolled input keeps whatever was
 * last typed into it, so arriving at /platform?q=unilag — from a search, from
 * a link, or by going Back — would otherwise leave the box showing the
 * previous screen's text, or nothing, over a list that is filtered. The key
 * remounts it whenever the query changes, which is what makes the seed take.
 *
 * The drawn placeholder ("Search institutions, admins, incidents…") is
 * withheld: this is wired to the institutions list, the only searchable index
 * the API exposes, and the promise must match the mechanism. D-04 rules this
 * shipped string in — the drawn one, trimmed to what exists.
 */
function ConsoleSearchBox({
  searchRef,
  onKeyDown,
}: {
  searchRef: RefObject<HTMLInputElement | null>
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void
}) {
  const q = useSearchParams().get("q") ?? ""

  return (
    <input
      ref={searchRef}
      key={q}
      defaultValue={q}
      placeholder="Search institutions…"
      aria-label="Search institutions"
      onKeyDown={onKeyDown}
      style={{
        // No `outline: "none"` here any more. It used to sit under
        // `border: "none"`, and between them the box had no focus state of any
        // kind. The ruled ring — "2px accent outline, 2px offset"
        // (README:1418-1419) — is a stylesheet rule in platform-tokens.css,
        // and an inline `outline` beats a stylesheet outright, so the defeat
        // had to go rather than be out-specified. The border stays gone: the
        // box is drawn as part of the bar, not as a field in it.
        border: "none",
        background: "transparent",
        fontFamily: "inherit",
        fontSize: 14.5,
        color: "var(--txt)",
        width: "100%",
      }}
    />
  )
}

/**
 * The dot itself, exactly as the canvas draws it (MI:247):
 * `margin-left:auto; width:7px; height:7px; border-radius:999px;
 * background:{{ gaLiveColor }}`.
 *
 * Separated from the element so the geometry can be read back in a test: this
 * suite runs in node with no React plugin behind it (vitest.config.ts says
 * why), so a rendered dot is not something it can look at.
 */
export function auditLiveDotStyle(color: string): CSSProperties {
  return {
    marginLeft: "auto",
    width: 7,
    height: 7,
    borderRadius: 999,
    background: color,
  }
}

/**
 * The audit feed's live/paused/lost state, drawn in the nav.
 *
 * Its own component rather than a line inside NavLink, so that only this span
 * subscribes to the feed store. A feed dropping and coming back re-renders one
 * dot, not all ten nav items and their badges.
 *
 * `aria-hidden`: the canvas draws the dot bare, with no label of any kind, and
 * the same fact is already carried in words where the feed lives — the
 * LIVE / PAUSED pill (MI:1885) and the designed connection-lost banner
 * (README:352-354). Naming the three states here would be copy nobody drew.
 */
function AuditLiveDot() {
  const color = useAuditLiveDotColor()

  return <span aria-hidden="true" style={auditLiveDotStyle(color)} />
}

/**
 * The console sidebar's nav, grouped as the canvas draws it (MI:188-293).
 *
 * ITS OWN COMPONENT SO THE GROUP CHROME CAN BE MOUNTED. The rule and the
 * caption are drawn FROM a group rather than beside one, which is the whole
 * of RULINGS_B105 §B1 — and the way that rule fails is a hairline left
 * ruling off a group that was hidden. Neither a pure test over
 * `consoleNavGroups` nor a source-string assertion can see a stray rule; a
 * mount can. Everything this takes is a prop, so mounting it costs no
 * session, router or query.
 */
export function ConsoleNav({
  groups,
  isActive,
  counts,
}: {
  groups: ConsoleNavGroup[]
  isActive: (item: NavItem) => boolean
  counts?: NavCounts
}) {
  return (
    <nav
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 3,
        whiteSpace: "nowrap",
        overflowY: "auto",
        // `overflow-y: auto` with a visible `overflow-x` computes BOTH
        // axes to `auto`, so this nav is a scroll container and clips at
        // its padding box. The ruled ring is painted 2px OUTSIDE each
        // link's border box and is 2px wide, so it needs 4px of room on
        // every side or it arrives as two bars with its side strokes cut
        // off — and a NavLink has no other focus paint to fall back on.
        // The padding buys that room and the equal negative margin gives
        // it straight back, so nothing drawn moves: the 4px inline
        // cancels the aside's own `padding: "6px 4px"` exactly.
        padding: 4,
        margin: -4,
      }}
      aria-label="Console sections"
    >
      {groups.map((group) => (
        <Fragment key={group.caption ?? "head"}>
          {group.caption !== null && (
            <>
              {/*
                  The rule above the caption. The canvas draws it
                  unconditionally (MI:270) because its demo always has the
                  group; here it belongs TO the group, so a role with no
                  finance grant is not left with a stroke under Audit log
                  ruling off nothing. One divergence from the drawn markup,
                  and the reason it is the right one is RULINGS_B105 §B1:
                  what is hidden is the group, and the rule is part of it.
                */}
              <div
                style={{
                  height: 1,
                  background: "var(--line)",
                  margin: "8px 14px",
                }}
              />
              {/*
                  MI:271 verbatim. The canvas gives FINANCE a 10px top
                  (MI:276) and ACADEMICS 4px (MI:271) — the difference is
                  that ACADEMICS follows a rule and FINANCE follows an
                  item. Every group here follows its own rule, so every
                  caption takes the after-a-rule figure.
                */}
              <div
                style={{
                  fontSize: 10.5,
                  letterSpacing: ".09em",
                  color: "var(--txt4)",
                  fontWeight: 600,
                  padding: "4px 14px 2px",
                }}
              >
                {group.caption}
              </div>
            </>
          )}
          {group.items.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              active={isActive(item)}
              count={item.badge ? counts?.[item.badge] : undefined}
            />
          ))}
        </Fragment>
      ))}
    </nav>
  )
}

function NavLink({
  item,
  active,
  count,
}: {
  item: NavItem
  active: boolean
  count?: number
}) {
  const { Icon } = item

  // Zero is not shown. A badge reading 0 is a control asking for attention it
  // does not need, and once people learn to ignore those they ignore the ones
  // that matter.
  const showBadge = typeof count === "number" && count > 0

  const badgeTone =
    item.tone === "neg"
      ? { c: "var(--neg)", bg: "var(--neg-bg)" }
      : item.tone === "warn"
        ? { c: "var(--warn)", bg: "var(--warn-bg)" }
        : { c: "var(--accent)", bg: "var(--accent-soft)" }

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 11,
        padding: "12px 14px",
        borderRadius: 14,
        background: active ? "var(--card)" : "transparent",
        boxShadow: active ? "var(--shadow-nav)" : "none",
        fontSize: 14.5,
        fontWeight: active ? 600 : 500,
        color: active ? "var(--txt)" : "var(--txt2)",
        textDecoration: "none",
      }}
    >
      <Icon
        size={17}
        style={{
          color: active ? "var(--accent)" : "var(--icon2)",
          flex: "0 0 auto",
        }}
        aria-hidden="true"
      />
      {item.label}
      {item.liveDot && <AuditLiveDot />}
      {showBadge && (
        <span
          style={{
            marginLeft: "auto",
            fontSize: 11,
            fontWeight: 600,
            color: badgeTone.c,
            background: badgeTone.bg,
            padding: "2px 8px",
            borderRadius: 999,
          }}
        >
          {count}
        </span>
      )}
    </Link>
  )
}

/**
 * Light and dark, persisted.
 *
 * Rendered only once mounted: next-themes cannot know the stored choice on the
 * server, so painting a guess first produces a flash of the wrong state.
 */
function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <div
      style={{
        display: "flex",
        padding: 4,
        background: "var(--card)",
        borderRadius: 999,
        boxShadow: "var(--shadow-sm)",
      }}
    >
      <ThemeButton
        label="Light"
        active={resolvedTheme === "light"}
        onClick={() => setTheme("light")}
      >
        <Sun size={16} aria-hidden="true" />
      </ThemeButton>
      <ThemeButton
        label="Dark"
        active={resolvedTheme === "dark"}
        onClick={() => setTheme("dark")}
      >
        <Moon size={15} aria-hidden="true" />
      </ThemeButton>
    </div>
  )
}

function ThemeButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      style={{
        width: 34,
        height: 34,
        borderRadius: 999,
        background: active ? "var(--accent-soft)" : "transparent",
        color: active ? "var(--accent)" : "var(--icon2)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: "none",
        cursor: "pointer",
      }}
    >
      {children}
    </button>
  )
}

/**
 * Which inline-styled row is lit: the one the pointer is over, or — with the
 * pointer elsewhere — the one the keyboard is on.
 *
 * The ruling is that "buttons are real buttons to a keyboard"
 * (README:1418-1419). The ring half of that arrives from platform-tokens.css,
 * which reaches these rows because their inline styles set no `outline`. The
 * WASH half cannot: the canvas washes each row as the pointer crosses it, and
 * with no stylesheet behind an inline style there is no `:hover` rule to carry
 * it, so the wash is painted out of React state — and state written for the
 * pointer alone leaves a keyboard sitting on a row that stays flat while every
 * mouse user watches it light up.
 *
 * The pointer wins when it is on something, because it is the more specific
 * answer: hovering the second row while the first holds focus should wash the
 * second, and the first still wears its ring.
 *
 * Pure, and exported, because this suite runs in node with no React plugin
 * behind it (vitest.config.ts says why) — a rendered row is not something it
 * can look at, so the rule it follows has to be readable on its own.
 */
export function litRow<K extends string>(
  hovered: K | null,
  focused: K | null
): K | null {
  return hovered ?? focused
}

/**
 * The listeners that keep `litRow`'s two answers up to date, for one row.
 *
 * Both sources are tracked separately rather than folded into a single "lit"
 * state: with one, taking the pointer off a row the keyboard is still on would
 * put the row out, which is the same bug in a different shape.
 */
export function litRowHandlers<K extends string>(
  key: K,
  setHovered: (next: K | null) => void,
  setFocused: (next: K | null) => void
): {
  onMouseEnter: () => void
  onMouseLeave: () => void
  onFocus: () => void
  onBlur: () => void
} {
  return {
    onMouseEnter: () => setHovered(key),
    onMouseLeave: () => setHovered(null),
    onFocus: () => setFocused(key),
    onBlur: () => setFocused(null),
  }
}

/**
 * The avatar, and the menu behind it.
 *
 * Two items, per the design: your own settings, and the way out. Closing on
 * an outside click matters more here than elsewhere — this sits over the
 * content on every screen.
 */
function AccountMenu({
  username,
  subLine,
  onSignOut,
}: {
  username: string
  subLine: string
  /**
   * Runs before NextAuth's own sign-out: it ends this session in every other
   * console tab and forgets the absolute cap's start. The ruling is that "a
   * sign-out in one tab signs out every tab", and a sign-out that skipped it
   * would leave the next session in this browser measuring its eight hours
   * from the last one's sign-in.
   */
  onSignOut: () => void
}) {
  const [open, setOpen] = useState(false)
  // Which row the pointer is over, and which one the keyboard is on. The
  // canvas washes each row on hover and there is no stylesheet behind these
  // inline styles to do it; `litRow` above says why focus is tracked beside it
  // rather than left to the ring alone.
  const [hovered, setHovered] = useState<"settings" | "signout" | null>(null)
  const [focused, setFocused] = useState<"settings" | "signout" | null>(null)
  const lit = litRow(hovered, focused)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }

    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onEsc)

    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onEsc)
    }
  }, [open])

  return (
    <div ref={wrapRef} style={{ position: "relative", flex: "0 0 auto" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Account menu for ${username}`}
        aria-expanded={open}
        style={{
          width: 44,
          height: 44,
          borderRadius: 999,
          background: "var(--card)",
          boxShadow: "var(--shadow-sm)",
          color: "var(--txt)",
          display: "grid",
          placeItems: "center",
          fontSize: 12.5,
          fontWeight: 600,
          border: "none",
          cursor: "pointer",
          fontFamily: "inherit",
        }}
      >
        {initialsOf(username)}
      </button>

      {open && (
        <div
          role="menu"
          style={{
            position: "absolute",
            top: "calc(100% + 10px)",
            right: 0,
            zIndex: 250,
            minWidth: 220,
            background: "var(--surface-solid)",
            border: "1px solid var(--line-strong)",
            borderRadius: 16,
            boxShadow: "var(--shadow-pop)",
            // Drawn with `padding:6px` and NO `overflow:hidden` (canvas
            // MI:314). What shipped had neither, and the clip is what swallowed
            // the ruled ring: it is painted 2px outside each row's border box,
            // the rows are full-width children, and a clip at the padding box
            // cut its side strokes off. The 6px inset is the drawing's own, and
            // more than the 4px the ring needs.
            padding: 6,
          }}
        >
          <div
            style={{
              padding: "12px 16px",
              borderBottom: "1px solid var(--line2)",
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--txt)" }}>
              {username}
            </div>
            {subLine && (
              <div
                style={{
                  fontSize: 11,
                  color: "var(--txt4)",
                  marginTop: 2,
                  wordBreak: "break-all",
                }}
              >
                {subLine}
              </div>
            )}
          </div>

          <Link
            href="/platform/settings"
            role="menuitem"
            onClick={() => setOpen(false)}
            {...litRowHandlers("settings", setHovered, setFocused)}
            style={{
              display: "block",
              padding: "11px 16px",
              // Drawn at 9px (canvas MI:317), which is also what keeps the
              // wash off the menu's own 16px corner now the clip is gone.
              borderRadius: 9,
              fontSize: 13,
              color: "var(--txt2)",
              textDecoration: "none",
              background: lit === "settings" ? "var(--panel)" : "transparent",
            }}
          >
            Settings
          </Link>

          {/*
            Drawn in the negative tone, with the negative wash behind it on
            hover (canvas MI:318): it is the one item here that ends what you
            are doing, and it should not read like the one above it.
          */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onSignOut()
              void signOut({ callbackUrl: SIGNIN_PATH })
            }}
            {...litRowHandlers("signout", setHovered, setFocused)}
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              padding: "11px 16px",
              // 9px, as drawn (canvas MI:318). The rule between the two rows
              // that shipped here is not drawn at all, and a straight rule
              // across a rounded row curls at both ends — it goes with the
              // corner it can no longer span.
              borderRadius: 9,
              fontSize: 13,
              color: "var(--neg)",
              background: lit === "signout" ? "var(--neg-bg)" : "transparent",
              border: "none",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}

function initialsOf(value: string): string {
  const parts = value
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean)

  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()

  return (parts[0][0] + parts[1][0]).toUpperCase()
}
