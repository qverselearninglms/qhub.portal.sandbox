# B204 — what shipped, and three things that need words

All of B204 is built and deployed. This is the report back: what was lifted,
the two places the ruling described something the product cannot currently do,
and the one finding that changed what "the upload is an incomplete lift" turned
out to mean.

Three open asks are at the end. Everything else here is closed.

---

## 1 · Ask 5 — the yes/no questions

Built. The four questions are the drawn radio pair with your labels and help
lines, the next of kin defaults to Yes, nothing else is preselected, and an
unanswered one refuses with **"Choose Yes or No."**

**"No preselection" needed the data model changed**, which is worth knowing
because it is the kind of thing that looks like an implementation detail and
is not. These fields were booleans defaulting to `false`, which draws **No**
already chosen — and records an answer nobody gave, which then travels to the
API as a real "no". They are now three-state: unanswered, Yes, No. The
unanswered state is client-only by necessity; the API types these as required
booleans and rejects a null, so the form's own refusal is what keeps an
unanswered one off the wire.

Folded in, as ask 5 proposed and you confirmed: the program step's duplicated
picker (it sat directly above a real one and bypassed the shared component),
its two hand-written labels, and the review step's switch-in-a-card with its
own error-line variant. The switch primitive is deleted — all five call sites
moved, so nothing used it.

**One thing in ask 5 needs words, and it is ask 6 below.**

## 2 · Ask 4 and pass 2 — the signed-in form

Built, and this section is the one I had to correct after checking it. The
shell was already mounted: the admission area has rendered InfoBar and NavBar
since before this work, and that layout file is byte-identical from before the
commit through now. NavBar already had a sign-out. So most of ask 4 needed no
build.

But two of the three things I first reported as done were not, and the
difference matters:

**The applicant's nav item and the applicant's nav label are two different
things.** I renamed the item in the nav config from **Dashboard** to
**Application** — and that config is rendered by Sidebar, which the admission
area does not mount. The label an applicant actually reads is NavBar's own
call-to-action, and it read `isAuthenticated ? "Dashboard" : "Apply Now"`.
So the rename passed its test and changed nothing anybody sees. It now reads
**Application** for an applicant and stays **Dashboard** for a student, where
that word is right. Derived once, because it is drawn twice — the desktop bar
and the mobile sheet — and two literals is exactly how the sheet keeps the old
word after the bar is changed.

**"Visit Portal" was shown to people already in the portal**, pointing them at
the sign-in page they had just come through. It and its mobile twin are now
hidden once signed in, per the same ruling.

**The account menu does not exist**, and that is ask 9 below rather than
something I built.

The stepper and card are the canvas's. The rail is the canvas's `prog` mapping
exactly: the bar is the brand colour up to and including the current step,
`--line-strong` ahead of it; labels are `--txt` current, `--txt2` done, `--txt4`
ahead; weights 600 and 500; and a step is clickable only once reached.

**Three drawings of the progress became one.** The page had a thin progress bar,
then a right-aligned "Step 3 of 7", then a stepper of 40px circles — each with
its own icon, a spring-animated tick, a connector line that filled, and a ring
that pulsed on the current step indefinitely. None of that is in the canvas, and
at seven steps the row scrolled sideways on a phone. The canvas has one rail and
puts the step's number inside the card, so the bar and the outside line are gone
and the number moved in.

The card takes the canvas's 18px radius, the stylesheet's card shadow, and its
22/22/18 padding. Note on tokens: `--card` is read rather than defined. This is
the one place pass 1's collision helps — `--card` already means "card
background" in this app, which is exactly why the field tokens must not
redefine it, and why the canvas's own `background: var(--card)` is read
correctly here with nothing added.

**Caveat worth stating plainly: pass 2 has not been looked at in a browser.**
The route sits behind sign-in and the application-fee gate, and this codebase's
discipline is that verification surfaces are scripts rather than screens. So the
rail's geometry is asserted against the canvas's mapping in a test, not seen.
It is the one claim in this report resting on tests instead of eyes, and it is
worth a glance on a real applicant account.

## 3 · The upload — lifted, and bigger than it looked

Built on both forms, from the canvas, **sharing one component**. Pass 1 copied
the `CONTROL` style object out of `FieldRender` because it lives in a different
token scope, with a test comparing the two so they cannot drift; a whole
component with four states, a thumbnail and a drop target is not worth keeping
two of, so both forms now draw the same tile.

Lifted as ruled: the dashed tile, the brand-colour **Choose file** over a real
input, the accept line built from the field's own types and limit, the extension
badge, the 38×44 image thumbnail in its place for a picture, the file name,
**Replace**, **Remove**, one tile per file with **Add another file** below them
for the multiple case, and the brand-colour border while a file is dragged over
the tile.

A false sentence turned up a level above the fields and is gone: the documents
step promised "Accepted formats: Images, PDF, DOC/DOCX (Max 5MB each)" across
four fields, one of which — the passport — accepts only JPG, PNG and WEBP. It is
the same hint bug you fixed one level down, surviving one level up. Deleted
rather than reworded, since every field now draws its own accept line and a list
on the step could only ever contradict one of them.

### What "an incomplete lift" turned out to mean

Your correction — that the upload is drawn in the canvas and `FieldRender` is an
incomplete lift of it — was a much larger statement than it reads as. **Any
registration form that kept its seeded file fields could not be submitted by
anybody** — which is every form nobody had hand-edited.

Three facts that only bite together:

- Every form seeds four file fields, and a seeded field is required unless its
  spec says otherwise. None of these four says otherwise. Three of them carry
  no visibility condition at all, so they refused every submitter; the fourth
  is conditional. A registrar who had turned those fields off, or made them
  optional, had a working form — which is likely why this survived.
- The server reads a file field's answer as nothing given unless an actual file
  arrived, on purpose: a name cannot be measured against a size limit or checked
  against the accepted types.
- The client could only ever send the name. The control was a `<span>` reading
  "Choose file" with no input behind it — a picture of a control.

So an applicant filled in the form, pressed Submit, and was told **"Upload this
file"** four times with no way to satisfy it. That is fixed and deployed.

A second thing was half-dead, stated carefully because my first version of this
overstated it. The check for a wrong file type and an over-large file had been
written and tested, and **nothing ever called it**. The two drawn sentences
themselves were still reachable — they live in a shared table that the server's
own refusal codes also feed — so what was missing was not the words but the
moment: a bad file was accepted by the form and only refused after Submit,
instead of at the tile. It is now checked at the tile.

This is not a design question. It is here because it changes what that line in
your ruling was worth, and because it is the reason the upload work took the
shape it did.

---

## Open asks

### Ask 6 · The review step's consent is a Yes/No pair now, and its words were written for a checkbox

Ask 5 said "the review step's hand-rolled switch becomes the same pair", which
is done. But your copy table covers the four questions, and this control's
existing words were written for a box:

- **Its label is a statement.** "I agree to the Terms and Conditions" above a
  Yes / No pair reads as though Yes and No answer something unasked. The four
  you reworded are all questions; this one never was.
- **Its help line opened "By checking this box,"** — and there is no box. That
  is the same staleness you fixed in "Toggle this if…". Rather than write a
  replacement I deleted that clause and left every other word untouched, so it
  now begins "I confirm that all information provided is accurate and
  complete." It reads correctly, but it is an edit by deletion, not a
  treatment.
- **Nothing names the stakes of No.** On the other four, No is just an answer.
  Here it is the one selection that blocks submission, and the form does not say
  so until Continue is pressed.

**Asked:** a label and help line for this one, in the shape of the other four.
If it should stay a statement rather than become a question, say so and it
stays.

Worth knowing either way: the drawn family _does_ have a dedicated consent
treatment — a checkbox with the tick glyph — which is what the public form uses
for exactly this. I did not switch to it, because ask 5 named the pair. If the
pair was chosen deliberately over it, only the copy needs you.

### Ask 7 · Three upload states have no source, and one word has no value

Not drawn, because nothing can make them true:

- **"Checking your file…"** and **"Uploading… n%"** both describe a file in
  flight. Neither form uploads per field — each holds its files and sends them
  with the submission in one request — so there is no window in which either
  could be true. A spinner whose condition can never become true is a spinner
  that never stops. The words are kept as a constant and left undrawn.
- **"✓ {size} · uploaded {when}"** has no _when_, for the same reason: nothing
  has been uploaded at the moment that line is read. It currently reads
  **"✓ {size}"**.

**Asked:** is "· uploaded {when}" worth having, and if so where does the "when"
come from? Three ways out:

1. **Drop it.** "✓ 1.2 MB" is true, and the tile already says who can read the
   file. No new words.
2. **Change what it reports** — "✓ 1.2 MB · ready to send", or your wording. One
   line and it is done.
3. **Make it true** by uploading each file as it is chosen. This is the version
   where "Checking your file…" and "Uploading… n%" also come alive, because the
   scan job already exists on the server. It needs a per-field upload route for
   a submitter who is not signed in, which does not exist and would need a
   ruling of its own — the existing ruling deliberately gave the public form no
   route of its own.

Recommendation: 1 or 2 now, with 3 as its own slice. The words are yours.

### Ask 9 · There is no account menu, so an applicant cannot see who they are signed in as

Ask 4 asks for "the account menu (sign out)" because an applicant "needs to see
who they're signed in as". Half of that exists. NavBar has a bare log-out icon
— no avatar, no name, no email, no dropdown — so the bar shows how to leave and
never shows who is signed in.

This matters more here than on a staff surface. An application is filled in
over days, often on a shared or family device, and the applicant has no other
signal on the page telling them whose application they are adding to. A wrong
account is not discovered until the submitted application is in the wrong name.

**Asked:** a treatment for the signed-in identity in the applicant bar. The
narrow version is a line of text; the full version is the menu ask 4 names,
with sign-out moving inside it. I have built neither, because an account menu
is a new component and not a copy change.

### Ask 8 · Two things B204 describes that do not exist in the product

Both verified, with controls, before being raised:

- **"For the first next of kin only."** There is no second. The form collects
  exactly one next of kin — a flat set of nine fields, no repeating group, no
  "add another". So the qualifier has nothing to distinguish, and the field
  simply defaults to Yes as ruled. If more than one next of kin is intended,
  that is a new slice and not a copy change.
- **The subject-and-grade rows, with "Add a subject."** No subject or grade
  field exists anywhere in either form, and nothing in the API carries them.
  The only matches for those words in the whole area are prose — "subject to
  meeting minimum qualifications", "Grade appeals" — in the terms-and-conditions
  page. The exam step collects sittings, not per-subject grades.

**Asked:** confirm whether either is wanted. If so each is a build with a
schema and an API change behind it, not a treatment — worth sizing separately
rather than folding into a copy pass.
