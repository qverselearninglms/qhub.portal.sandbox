import { ReactNode } from "react"

/**
 * THE TENANT ROOT'S LAYOUT — now a pass-through, and that is the point.
 *
 * It used to wrap this group in the portal's `InfoBar` and `NavBar` inside a
 * `min-h-screen bg-background text-foreground` main. That chrome was drawn for
 * the template university homepage that stood here; this group holds exactly
 * one route, and as of B114/b137 that route renders a SCHOOL'S OWN published
 * website — top bar, header, hero, footer, every pixel of it from
 * `University Site.dc.html`.
 *
 * SO THE CHROME HAD TO GO, for the reason `/register` already gave when it was
 * put in a group of its own rather than this one
 * (`src/app/(registration)/register/page.tsx:26-32`): "`(root)` wraps its
 * pages in the portal's InfoBar and NavBar, which this page must not have: it
 * draws the SCHOOL's header, it is read by people with no account, and a
 * portal nav offering them a dashboard would be an invitation to a door they
 * cannot open."
 *
 * Every word of that applies here, and two more things do. `InfoBar` draws
 * `UNIVERSITY_NAME`, `SUPPORT_EMAIL` and `SUPPORT_PHONE` from
 * `@/config/global.config` — static template values, above a page whose whole
 * contents are one school's own. And stacking a sticky portal bar over the
 * canvas's own header would be composing two designs into a third that nobody
 * drew, which is not a lift.
 *
 * NOTHING ELSE LOSES THEM: both components stay, and the `(admission)` layout
 * still renders both above the application routes — which is what
 * `page.test.ts` pins them as the surface for.
 *
 * Kept as a file rather than deleted so this argument sits where the chrome
 * used to be. Next treats it as it treats `(registration)`'s absent layout:
 * the route gets the root layout, which is the fonts and the tenant provider.
 */
const Layout = ({ children }: { children: ReactNode }) => children

export default Layout
