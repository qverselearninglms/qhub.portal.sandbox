"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Bell, KeyRound, UserCircle2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { errorMessage } from "@/lib/api-error"
import {
  myAccountApi,
  myAccountKeys,
  myAccountQueries,
} from "@/services/myAccountApi"

/**
 * ONE ACCOUNT SETTINGS FOR EVERY ROLE — B219 §31.
 *
 * ===================================================================
 * WHY ONE SCREEN AND NOT ELEVEN
 * ===================================================================
 * §31: "One shared account Settings for every role: profile, password and
 * sign-in, notifications." The three things it names are the three things a
 * bearer can ask about ITSELF, and none of the four routes behind them carries
 * an identifier — the account is resolved from the token. So there is no
 * per-role request to make and nothing for a role-specific screen to do
 * differently.
 *
 * A BURSARY'S SETTINGS IS THIS SCREEN, which §31 also says: "Finance settings
 * live in Fees & contract, not Settings." Nothing here can address a fee path;
 * `myAccountApi` contains none.
 *
 * WHAT THIS REPLACES: FIVE DEAD LINKS. `/tutor/settings`, `/manager/settings`,
 * `/admin/account/settings`, `/admin/settings` and `/guest/settings` all sat in
 * `ACKNOWLEDGED_MISSING` with no route behind them — a reader who tapped
 * Settings got the 404 that, until B219 §31's other half, was Next's unstyled
 * default.
 *
 * ===================================================================
 * THE NOTIFICATION BLOCK IS DRAWN BY THE SERVER
 * ===================================================================
 * Every label, description, group title and quiet-hours option comes down with
 * the read. This component holds no catalogue: the controller's own note is
 * that duplicating the label table for one role was "one place too many for
 * drawn copy", and a copy here would be the third. It also means a category
 * added server-side appears here without a client release.
 *
 * ===================================================================
 * EACH SWITCH SENDS ONLY ITSELF
 * ===================================================================
 * The PATCH is sparse by design and the client must not defeat that. Sending
 * the whole set on every flip is how two screens open on two devices overwrite
 * each other's switches — the controller documents exactly this. So a flip
 * sends one key, and the read is invalidated rather than patched locally,
 * because the server owns the resulting state.
 *
 * ===================================================================
 * THE PROFILE BLOCK READS AND DOES NOT WRITE
 * ===================================================================
 * Deliberate, and the gap is the API's rather than a decision here: `/me` is
 * the read, and the only profile WRITE in the estate is student-only
 * (`/me/profile`). Drawing an editable name for a bursary officer would offer
 * a save that answers 403. So the fields show what the account is, the two
 * things every role CAN change are the password and the switches, and §31's
 * "profile" is honoured as the section it names without inventing a write that
 * does not exist.
 */
export function AccountSettings() {
  const client = useQueryClient()

  const account = useQuery(myAccountQueries.account())
  const notifications = useQuery(myAccountQueries.notifications())

  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")

  const password = useMutation({
    mutationFn: async () =>
      await myAccountApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      toast.success("Your password has been changed.")
    },
    /*
     * THE SERVER'S SENTENCE, NOT ONE WORDED HERE. Both refusals are copy
     * already: "That isn't your current password." and "That is already
     * your password. Choose a different one." A second wording on this side
     * would be a different sentence for the same state.
     */
    onError: (error: unknown) =>
      toast.error(errorMessage(error, "That change didn't save. Try again.")),
  })

  const category = useMutation({
    mutationFn: async (next: { key: string; enabled: boolean }) =>
      await myAccountApi.setCategory(next.key, next.enabled),
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: myAccountKeys.notifications,
      })
    },
    onError: () => toast.error("That change didn't save. Try again."),
  })

  const quiet = useMutation({
    mutationFn: async (value: string) =>
      await myAccountApi.setQuietHours(value),
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: myAccountKeys.notifications,
      })
    },
    onError: () => toast.error("That change didn't save. Try again."),
  })

  /*
   * THE MISMATCH IS CAUGHT HERE AND THE REST IS THE SERVER'S. A confirm field
   * has no server to check it against — the API takes one new password — so
   * this is the one rule that must live on this side. Length and sameness are
   * the API's (`min:8`, and PASSWORD_UNCHANGED), and re-checking them here
   * would put two sources behind one sentence.
   */
  const mismatch = confirmPassword !== "" && confirmPassword !== newPassword

  const who = account.data

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCircle2 className="h-4 w-4" aria-hidden />
            Profile
          </CardTitle>
          <CardDescription>
            {account.isPending
              ? "Loading your account…"
              : "Your school keeps these. Ask an admin to change them."}
          </CardDescription>
        </CardHeader>

        {who !== undefined ? (
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" value={fullName(who)} />
            <Field label="Email" value={who.email} />
            <Field label="Username" value={who.username} />
            <Field label="Phone" value={who.phoneNumber} />
            <Field
              label="Role"
              value={who.roles.map((r) => r.name).join(", ")}
            />
            <Field label="Last signed in" value={signedIn(who.lastLoginAt)} />
          </CardContent>
        ) : null}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4" aria-hidden />
            Password and sign-in
          </CardTitle>
          <CardDescription>
            Choose something you do not use anywhere else.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-2">
            <Label htmlFor="current-password">Current password</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="confirm-password">Repeat new password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              aria-invalid={mismatch}
            />
            {mismatch ? (
              <p className="text-xs text-destructive">
                Those two do not match.
              </p>
            ) : null}
          </div>

          <Button
            disabled={
              password.isPending ||
              mismatch ||
              currentPassword === "" ||
              newPassword === "" ||
              confirmPassword === ""
            }
            onClick={() => password.mutate()}
          >
            {password.isPending ? "Changing…" : "Change password"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-4 w-4" aria-hidden />
            Notifications
          </CardTitle>
          <CardDescription>
            {notifications.isPending
              ? "Loading your notification settings…"
              : "Turn off anything you would rather not hear about."}
          </CardDescription>
        </CardHeader>

        {notifications.data !== undefined ? (
          <CardContent className="space-y-6">
            {notifications.data.groups.map((group) => (
              <div key={group.label} className="space-y-3">
                <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {group.label}
                </h3>

                {group.items.map((row) => (
                  <div
                    key={row.key}
                    className="flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <Label
                        htmlFor={`notify-${row.key}`}
                        className="text-sm font-medium"
                      >
                        {row.label}
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        {row.description}
                      </p>
                    </div>

                    <Switch
                      id={`notify-${row.key}`}
                      checked={row.enabled}
                      disabled={category.isPending}
                      onCheckedChange={(enabled) =>
                        category.mutate({ key: row.key, enabled })
                      }
                    />
                  </div>
                ))}
              </div>
            ))}

            <div className="grid gap-2 border-t pt-4">
              <Label htmlFor="quiet-hours">Quiet hours</Label>

              <Select
                value={notifications.data.quietHours}
                disabled={quiet.isPending}
                onValueChange={(value) => quiet.mutate(value)}
              >
                <SelectTrigger id="quiet-hours" className="sm:w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {notifications.data.quietOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/*
               * RULING 4.6, SERVED RATHER THAN GUESSED. The zone is the
               * SCHOOL's: a reader on holiday in another country still
               * has their school's quiet hours, so the device's zone is
               * the one thing this line must not use.
               */}
              <p className="text-xs text-muted-foreground">
                Times are your school&apos;s local time.
              </p>
            </div>
          </CardContent>
        ) : null}
      </Card>
    </div>
  )
}

/** A read-only row. Dash rather than blank, so an absent value reads as one. */
function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="grid gap-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <p className="text-sm text-foreground">
        {value === null || value === "" ? "—" : value}
      </p>
    </div>
  )
}

function fullName(who: {
  firstName: string | null
  middleName: string | null
  lastName: string | null
}): string | null {
  const parts = [who.firstName, who.middleName, who.lastName].filter(
    (part): part is string => part !== null && part.trim() !== ""
  )

  return parts.length === 0 ? null : parts.join(" ")
}

/**
 * The stamp as a date, in the READER's zone — which is right here and wrong for
 * quiet hours, because this is when THEY last signed in rather than a time the
 * school keeps.
 */
function signedIn(at: string | null): string | null {
  if (at === null) return null

  const when = new Date(at)

  return Number.isNaN(when.getTime()) ? null : when.toLocaleString()
}
