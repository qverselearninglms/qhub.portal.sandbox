# Open asks

Questions the portal could not answer from a canvas, a handoff or the server.
Each one names what was shipped in the meantime, so nothing is blocked waiting
for an answer and nothing silently invents one.

The convention is `qverse_app/DESIGN_ASKS.md`'s. That register is scoped to the
Qverse **app** lift ("Raised against `qhub_handoff/b191/Qverse App.dc.html`"),
so portal questions open here instead of being filed under it.

---

## 1 · A payment step the school does not charge has no drawn state

**For:** Claude Design

An application fee and an acceptance fee are **not compulsory**. polynek — the
first live school — charges neither, and nothing in the product can create
those rows: the platform console serves `fee-types` read-only and
`ContractFeeProvisioner` materialises only the three contract families
(`reg`, `acc`, `tui`). A school with no application fee is configured, not
half-configured.

Until now the hub could not tell that apart from a debt. `*_payment_status` is
derived from the payer's invoices, no fee means no invoice, and
`paymentStatus(null)` returns `'unpaid'` — byte-identical to "charged and
owed". An applicant at polynek was parked on step 0 behind a Pay button whose
amount rendered `—`, and the application form behind it never opened. That is
the defect this ask comes out of, reported from outside the team.

### What shipped in the meantime

`GET /admission/student` now carries `application_fee_charged`,
`acceptance_fee_charged` and `tuition_fee_charged` (backend `07b61084`), each
answered by the resolution the till bills against. `deriveStep` treats a
not-charged stage as **already satisfied** and the stepper walks past it
(`5995949`).

**No new visual was invented.** `enabledStepKeys` is untouched, so the step
indicator still draws the stage and it renders in whatever done state it
already has. The two alternatives were both design decisions, so neither was
taken:

- _Dropping the chip_ — the indicator would have a different number of steps
  at one school than another. That is a layout change.
- _New copy on the chip_ — "Not required", "Included", "Waived", "Not
  charged". Each of those says something slightly different to an applicant
  and none of them is drawn anywhere.

### The questions

1. **Should a not-charged step read differently from a paid one?** Today both
   draw as done. "Done" is defensible — there is nothing for the applicant to
   do either way — but it does tell them they completed a payment they never
   made.

2. **If it should differ, is it a label, a tone, or an icon?** The chip has a
   done state already; this would be a fourth state beside pending / current /
   done, and it applies to three of the six steps.

3. **Does the applicant need any explanation at all?** A school that charges
   no application fee has applicants who never expected one, so the honest
   answer may be "say nothing, show the form". That is close to what shipped.

4. **Does the same treatment apply to a stage this build's step config
   disables?** `deriveStep` has treated those as satisfied since before this
   change, with the same silent-done result, so a ruling here probably
   covers both — worth saying explicitly either way.

---

## 2 · The "This week" card has no data source left

**For:** Claude Design

The student home card headed **This week** read
`GET /calendar/events/my/upcoming`. That route no longer exists:
`3b4a9a0a refactor: remove the Moodle integration` deleted
`routes/api/calendar.php`, because the service behind it was a read-only view
over `MoodleSyncCalendarEvent` — and the mirror never produced a row, so the
family had been answering `{"data":[]}` for its whole life before it began to 404. There is no `calendar` prefix in `routes/api.php` now.

So the card has never shown a real event, and since the withdrawal it has been
showing an error.

### What shipped in the meantime

`studentScheduleApi.upcomingEvents()` answers an empty array without calling
anything, so the card draws its **drawn empty state** instead of a failed
state with a Retry that fires another 404 on every press. That is strictly
better than what was live, and it is deliberately not a repoint.

The same withdrawal silenced six calls in `timetable.service.ts`, behind
`/student/timetable`, `/student/timetable/calendar`,
`/student/timetable/upcoming`, `/admin/calendar` and the event-visibility
toggle. All are `KEEP` in `lib/legacy/routeMap.ts` with the reason "the
student/institution timetable has no drawn view", so they are reachable pages
with nothing to show.

### The questions

1. **Does the "This week" card stay?** It has shown nothing for its whole
   existence. Withdrawing it is a layout change to the student home, which is
   why it was not done here.

2. **If it stays, what feeds it?** Two live candidates exist and they mean
   different things: `academic-calendar/events` is institution-wide dates
   (term starts, holidays), and `timetable/my` is the student's own weekly
   teaching schedule. Picking one decides what the card _is_, which is a
   design decision rather than a repair — so neither was taken.

3. **The card is headed "This week" but the old endpoint answered a
   fortnight.** `modules/learn/data/week.ts` still carries that note. Whatever
   feeds it, is the window a week or two?

4. **What happens to the four reachable-but-empty timetable pages?** Same
   question one level up: withdraw them behind a redirect (the
   `my-assessments` precedent returns `null` with a `routeMap` entry), or draw
   a view for them.

---

## 3 · The admission application form and the student dashboard look like two products

**For:** Claude Design

Reported from outside the team, verbatim:

> "This takes me to the student application admission flow and the controls on
> the page are more complete now. I noticed this UI is different from the
> student dashboard i tested out earlier."

This is a real difference, not a misreading. The admission application form
lives in `app/(admission)/`, which is its own route group with its own step
components, and the student surfaces live in `app/(learn)/` against the
designed `learn` modules. They were drawn at different times and the applicant
walks straight from one into the other, so the seam is on the path every new
student takes.

### What shipped in the meantime

Nothing visual. Two defects in that flow were repaired without touching its
look: submission now names the answer that is wrong and navigates to it, and
an applicant who had their exam result can now reach the step that collects
it — previously that applicant could not submit at all. Both are behaviour,
and neither narrows or widens the seam.

No restyling was attempted, because "make the admission form match the student
dashboard" is a design decision about which of the two is the target, and the
answer changes how much work it is.

### The questions

1. **Which surface is the reference?** If the `learn` surfaces are the target,
   the admission form is reskinned onto those primitives. If the admission
   form is, the seam moves rather than closes.

2. **Is this one ask or a sequence?** The form is eight steps plus a review,
   each with its own drawn controls. A full reskin is a bundle; a narrower
   pass (type, spacing, buttons and inputs only, leaving layout alone) may
   close most of the visible gap for much less.

3. **Does the applicant-facing shell change too?** The seam the reporter hit
   is partly the surrounding chrome, not just the controls inside the form.

4. **Is there a drawn target for the admission flow already?** If a canvas for
   it exists in `qhub_handoff/`, this is a lift rather than a new treatment —
   worth saying so, since nothing in the repo points at one.

---

## 4 · B203 §3 assumes the admission form is public; it is behind sign-in

**For:** Claude Design · follows the B203 ruling on ask 3

B203 is being lifted and passes 1 and 2 turn out to be reuse rather than a
canvas port — `Registration Form.dc.html` was already lifted (B87) and lives
at `src/modules/registration-form/public/`, with `StudentFormShell`,
`StudentForm`'s field treatments and `registration-form-tokens.css` (scoped
`.qhub-register`, with a guard test). That is better than the ruling assumed.
Two of its statements do not hold against the code, though, and both are about
the SHELL rather than the controls.

### What the ruling says

- §3: "There's no portal navigation, because an applicant isn't a student yet."
- §1: "Before sign-in, a public form takes the school's brand colour... After
  sign-in, the portal accent takes over."

### What is actually there

`app/(admission)/layout.tsx` wraps the whole route group in
`RoleGuard role={ADMISSION_AREA_ROLES}`, plus `InfoBar` and `NavBar`. An
applicant filling in the admission form **is signed in** and **does have
portal navigation** today.

The drawn registration form is a different surface. `/register` is public by
explicit argument — its own route group with no layout, because "it draws the
SCHOOL's header, it is read by people with no account, and a portal nav
offering them a dashboard would be an invitation to a door they cannot open".
That argument is what gives its shell no nav. It does not transfer to a
surface whose occupant has an account and is already inside.

So "before sign-in" never describes the admission form, and removing its nav
would take away the only sign-out and notifications an applicant has.

### What is shipping in the meantime

**Pass 1 only, and no shell change.** The field treatments and the token
family can be adopted inside the existing page without touching the layout,
the nav or the guard, so the controls stop looking foreign while these two
questions are open. Nothing about the chrome is being invented.

### The questions

1. **Does the admission form keep the portal chrome?** It is a signed-in
   surface. If it keeps `InfoBar`/`NavBar`, §3's shell is lifted only from the
   card down — brand band, stepper, one-card-per-step, saved line, footer —
   and the footer in particular may be wrong under a portal nav.

2. **Which accent, then?** By §1's own rule ("after sign-in, the portal accent
   takes over") a signed-in applicant gets the portal accent, and the brand
   band of §3 would be the one brand-coloured element on an otherwise
   portal-accented page. Is that the intent, or should this surface be brand-
   accented throughout because it is still a funnel?

3. **Or should the admission form become public?** That is the other way to
   make §1 and §3 true as written, and it is a product decision rather than a
   visual one — it would mean an applicant filling it in before they have an
   account. Worth saying explicitly if that is what was pictured, because it
   is a much larger change than a reskin.

---

## 5 · Two admission controls have no drawn treatment to lift

**For:** Claude Design · follows B203, raised during the pass-1 lift

Pass 1 shipped for three of the five field primitives — FormInput, FormSelect
and FormTextarea now carry `FieldRender.tsx`'s treatment value for value, with
a test comparing the two so the copy cannot drift. Two primitives could not be
lifted because the registration form does not draw them, and one state has no
drawn form at all.

### 1 · There is no drawn switch

`FormSwitch` is used on four steps (PersonalInfo, NextOfKin, Sponsor,
Qualification) and always with a `description`. Nothing in the registration
form draws a switch: there is no `role="switch"`, no toggle, and
`controlKind()` has no switch branch — its comment says a yes/no question is
drawn as **a radio pair**. The only `role="switch"` in the module is in the
admin builder, outside the designed token family.

Its row is also structurally unlike the other four: `rounded-lg border p-4`, a
bordered card rather than a bare stack, and it is the one primitive that
renders no error line. No control in the registration form is wrapped in a
bordered row.

**The question:** should these four become radio pairs, per the drawn
convention for a yes/no? If so the `description` needs a home — no drawn
boolean control has a description slot. Or should a switch be drawn?

### 2 · The drawn file field is not an upload

`FormFileUpload` is used on six steps. The drawn `file` control is a static
`<span>` reading "Choose file" — no `<input type="file">`, no change handler,
no click target. Absent specifically: the drop area, the upload icon, both
prompt sentences, the chosen-file preview, the file-size line, the remove
button and the multi-file list. `REMOVE_FILE = "Remove"` exists as a constant
that no drawn control consumes.

So the registration form's file field is a placeholder for a form builder's
preview, not a working upload. The admission form's upload actually works and
people have filed documents through it.

**The question:** this one needs drawing rather than lifting. The chip's
geometry can be ported for the trigger, but the drop area, the preview and the
remove affordance have no source. Is a full treatment coming, or should the
existing upload stay as-is until then?

### 3 · There is no drawn invalid state

No control in the registration form carries `aria-invalid`, an error border, an
error background or an error ring — verified across `FieldRender.tsx` and the
token sheet. Pass 1 therefore dropped the red border and now marks a bad
answer with the drawn error line alone. `aria-invalid` stays on the element,
because it is what a screen reader reads rather than a colour.

**The question:** is the line alone intended? It reads as deliberate in the
registration form, but that form also turns its lines on only after Continue
is pressed, whereas this one validates per field as you type.

### Also worth knowing: three siblings a FormFields restyle cannot reach

Not questions, but they will look wrong next to the lifted fields and are
listed so the next pass is not surprised:

- `ProgramSelectionStep.tsx:95-127` hand-rolls a picker duplicating
  FormSelect's envelope and bypassing it, directly above a real FormSelect.
- `ProgramSelectionStep.tsx:97, :138, :148, :149` write their own asterisks and
  their own `<label>` rather than using the primitives.
- `ReviewStep.tsx:388-406` hand-rolls a second Switch-and-Label pair inside a
  card, which a FormSwitch change could never reach.

---

## 6 · The review step's consent is now a Yes/No pair, and its words were written for a checkbox

**For:** Claude Design · follows B204 ask 5, raised while building it

Ask 5 is built. The four questions are the drawn pair with your labels and help
lines, the next of kin defaults to Yes, nothing else preselects, an unanswered
one says "Choose Yes or No.", and the three hand-rolled siblings are folded in.
`FormSwitch` is deleted — it had no call sites left.

One thing needs words rather than code. B204 said "The review step's
hand-rolled switch becomes the same pair", which is done, but the ruling's copy
table covers only the four questions, and this control's existing copy was
written for a checkbox:

- **Its label is a statement.** "I agree to the Terms and Conditions" above a
  Yes / No pair reads as though Yes and No are answers to something unasked.
  The four you reworded are all questions; this one never was.
- **Its help line opened "By checking this box,"** — and there is no box now.
  That is the same staleness you fixed in `awaiting_result`'s "Toggle this
  if...". Rather than write a replacement, I deleted that clause and left every
  other word untouched, so it now begins "I confirm that all information
  provided is accurate and complete." It reads correctly, but it is an edit by
  deletion, not a treatment.
- **Nothing names the stakes of No.** On the other four, No is just an answer.
  Here it is the one selection that blocks submission, and the interface does
  not say so until the applicant presses Continue.

**The question:** a label and help line for this one, in the shape of the other
four. If it should stay a statement rather than become a question, say so and I
will leave it; it is the only control on the form where the pair is answering
something that is not phrased as a question.

Worth knowing for whatever you draw: the drawn family does have a dedicated
consent treatment — a checkbox with the tick glyph, `FieldRender.tsx:300-345` —
which is what the registration form uses for exactly this. I did not switch to
it, because B204 named the pair. If the pair was chosen deliberately over that,
no change is needed beyond the copy.

---

## 7 · The upload is lifted and live — three states have no source, and one word has no value

**For:** Claude Design · follows B204's upload ruling

The upload is built on both forms, from the canvas, sharing one component. The
public form's file fields now work at all, which they did not: see the note at
the end, because it changes what "done" meant here.

Lifted as ruled: the dashed tile, the brand-colour **Choose file** over a real
input, the accept line built from the field, the extension badge, the 38×44
image thumbnail, the name, **Replace**, **Remove**, per-file tiles with **Add
another file** for `other_documents`, and the brand-colour border while a file
is dragged over the tile.

Three things in the ruling have nothing to drive them, so they are not drawn:

- **"Checking your file…"** and **"Uploading… n%"** both describe a file in
  flight. Neither form uploads per field — each holds its files and sends them
  with the submission in one request — so there is no window in which either
  could be true. A spinner whose predicate cannot flip is a spinner that never
  stops, so the words are kept as a constant and left undrawn.
- **"✓ {size} · uploaded {when}"** has no _when_, for the same reason: at the
  moment that line is read, nothing has been uploaded. It currently reads
  **"✓ {size}"**.

**The question:** is the ✓ line's **"· uploaded {when}"** worth having, and if
so, where does the "when" come from? Three ways out, and the choice is yours:

1. **Drop it.** "✓ 1.2 MB" is true, and the tile already says who can read the
   file. Cheapest, and no new words.
2. **Change what it reports** — "✓ 1.2 MB · ready to send", or similar. One
   line of copy from you and it is done.
3. **Make it true** by uploading each file as it is chosen. That is the version
   where "Checking your file…" and "Uploading… n%" also come alive, because the
   scan job (`ScanRegistrationUpload`) already exists server-side. It needs a
   per-field upload endpoint for an unauthenticated submitter, which does not
   exist and would need a ruling of its own — B116 §3 deliberately gave the
   public form no route of its own.

I would take 1 or 2 for now and keep 3 as its own slice, but the words are
yours either way.

### Worth knowing: the public form could not be submitted at all

While starting this lift I found that every public registration form, for every
school, refused its own submission. Four file fields are seeded on every form
and a seeded field is required unless it says otherwise; the server reads a
file field's answer as nothing given unless a real file arrives; and the client
could only ever send the file's name — the control was a `<span>` reading
"Choose file" with no input behind it.

So an applicant filled in the form, pressed Submit, and got "Upload this file"
four times with no way to satisfy it. That is fixed and deployed. It is not a
design question — I mention it because "the upload is an incomplete lift" was a
much bigger statement than it looked, and because the drawn sentences for a
wrong file type and an over-large file were also unreachable until now.

## 8 · Two things B204 describes that do not exist in the product

Both verified with controls before being raised.

**"For the first next of kin only."** There is no second. The form collects
exactly one next of kin — a flat set of nine `next_of_kin_*` fields, no
repeating group, no "add another". The qualifier has nothing to distinguish, so
the field simply defaults to Yes as ruled.

**The subject-and-grade rows, with "Add a subject."** No subject or grade field
exists in either form, and nothing in the API carries them. The only matches
for those words in the whole area are prose — "subject to meeting minimum
qualifications", "Grade appeals" — in the terms-and-conditions page. The exam
step collects sittings, not per-subject grades.

### The questions

1. Is a second next of kin wanted? If so it is a build with a schema and an API
   change behind it, not a copy change.
2. Are per-subject grades wanted? Same — and it is the larger of the two,
   because grades imply a repeating row with its own validation.

Neither is folded into a copy pass. Worth sizing separately.

## 9 · There is no account menu, so an applicant cannot see who they are signed in as

Ask 4 asks for "the account menu (sign out)" because an applicant "needs to see
who they're signed in as". Half of that exists.

`NavBar` has a bare log-out icon — no avatar, no name, no email, no dropdown —
so the bar shows how to leave and never shows who is signed in. Verified with a
control: `LogOut` appears 3 times in that file while `DropdownMenu`, `Avatar`
and `UserCircle` are each absent.

### Why it matters more here than on a staff surface

An application is filled in over days, often on a shared or family device, and
there is no other signal on the page naming whose application this is. A wrong
account is not discovered until the submitted application is in the wrong name.

### What shipped in the meantime

The label beside it was wrong and is fixed: an applicant's call-to-action read
**Dashboard** and now reads **Application**, and "Visit Portal" no longer sends
a signed-in applicant back to the sign-in page. The identity itself is NOT
improvised — nothing is drawn for it.

### The questions

1. A line of text naming the signed-in applicant, or the full menu ask 4 names?
2. If a menu, does sign-out move inside it, or stay as its own control?
