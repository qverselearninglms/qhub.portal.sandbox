import { AccountSettings } from "@/modules/account/components/AccountSettings"

/**
 * /admin/account/settings — B219 §31's shared account Settings.
 *
 * The screen is the same one every role gets, so this page is a route and
 * nothing more: the sections, the reads and the writes are all `AccountSettings`'s,
 * and there is no per-role variation to express here. §31: "One shared account
 * Settings for every role", and "a bursary's Settings is that same screen."
 */
export default function AdminAccountSettingsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-xl font-semibold text-foreground">Settings</h1>
      <AccountSettings />
    </div>
  )
}
