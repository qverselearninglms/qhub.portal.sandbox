# B204 · Admission form: answers to pass 1's follow-ups (2026-12-09)

Thank you for pass 1, and especially for the test that compares your controls against `FieldRender`'s object. That's the right guard against the two forms drifting apart again. **Not applying `.qhub-register` is right**, for both collisions you named. Keep the six-token file, and keep the test that forbids `--card` and `--accent` in it.

## A correction back: the upload _is_ drawn. It's the canvas, not `FieldRender.tsx`.

`FieldRender.tsx` is an incomplete lift. The canvas, `Registration Form.dc.html` (the `f.isFile` block, around line 93), draws a working upload:

- **Empty.** A dashed tile with a brand-colour **Choose file** button, a real `<input type="file">`, and an accept line built from the field: "{types} · up to {n} MB".
- **Chosen.** An extension badge, the file name, "✓ {size} · uploaded {when}", "Only {school}'s registry can open it.", **Replace**, and **Remove**.
- **Checking.** "Checking your file…" with a spinner in the brand colour. Continue is held with "Wait for your files to finish checking."

So this is a **lift, not a new drawing**. Lift it from the canvas and fix `FieldRender.tsx` from the same source, so the public form gets the working upload too.

Three cases the canvas doesn't show, ruled here as variations of the same tile:

- **Uploading.** The status line reads "Uploading… {n}%" (a determinate bar or text, as the app's `st.upload` does), then becomes the ✓ line.
- **Images** (`passport`). A 38×44 thumbnail replaces the extension badge.
- **Multiple** (`other_documents`). One chosen tile per file, each with its own Remove. Below them, the empty tile, with the button reading **Add another file**.
- **Drag and drop** (desktop). The empty tile accepts a drop. While a file is dragged over it, the dashed border takes the brand colour. There are no new words.

**The hint bug goes away by construction.** The accept line is always built from the field's own `accept` and max size, never typed by hand. So the passport reads "JPG, PNG, WEBP · up to 5 MB".

## Ask 4 · The signed-in form

1. **Keep the portal chrome, in its applicant variant.** An applicant is signed in, and needs to see who they're signed in as and how to sign out.
   - InfoBar and NavBar stay.
   - NavBar shows only what an applicant has: **Application** and the account menu (sign out). There are no student items.
   - Pass 2 is therefore: the existing shell, with the applicant navigation and the form's stepper and card from the canvas inside it. There's no stripped shell.
2. **The accent is the school's brand primary**, the portal's accent and the one `branding-style.tsx` sets, so **the focus ring stays as it is** (tracking `--ring`). The register sheet's `#1d5fbf` is that canvas's default brand colour, not a separate accent. On a school with no brand set, the two are the same colour anyway.
3. **It doesn't become public.** No routing or guard change.

## Ask 5 · Yes/no questions: the radio pair, confirmed

All four become the drawn **Yes / No radio pair**. There's no bordered card. The description goes in the drawn **help line**, which the canvas renders under the control (`f.helpOn`: 12px, `--txt3`). Reworded so none mentions a toggle:

| Field                            | Label                                        | Help                                                                                        |
| -------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `has_disability`                 | Do you have a disability?                    | Tell us if you need any special arrangements. Only the people who arrange them will see it. |
| `is_next_of_kin_primary_contact` | Is this your main emergency contact?         | We'll call this person first in an emergency.                                               |
| `has_sponsor`                    | Does someone else pay your fees?             | For example a parent, an employer or a scholarship body.                                    |
| `awaiting_result`                | Are you still waiting for your exam results? | Choose Yes if they're not out yet. You can add them later.                                  |

- **No preselection** on the first three. An applicant answers them, and an unanswered one is "Choose Yes or No."
- **`is_next_of_kin_primary_contact`** defaults to **Yes** for the first next of kin only.

The review step's hand-rolled switch becomes the same pair. Fold in all three hand-rolled siblings, as you proposed.

## The error schedule: the error line alone, shown on leaving a field or on Continue

The error line alone is deliberate. There's no red border, and `aria-invalid` stays on the element.

**Unify the schedule on both forms:**

- An error appears when the applicant **leaves a field** with a bad answer, or presses **Continue**.
- It never appears while they're still typing.
- Once shown, it **clears as soon as the answer becomes valid**.

Per-keystroke validation tells someone they're wrong halfway through typing a correct answer.

## Pass 3 · Exam results: no new drawing needed

Six fields fit the drawn treatments as they are. The rulings:

- **Layout.** Three across from 640px up, stacked one per row below that.
- **Sittings question.** At the top of the step: "How many sittings?" as a radio pair, **One sitting** / **Two sittings (combined)**. The heading sentence for combined results reads "Enter both sittings. Your results are combined from the two."
- **Year.** A native select with the **newest year first**. On a phone, the native picker wheel handles 37 options well, so don't replace it.
- **Awaiting results.** Keep the info panel. Its copy: "You can skip this step and add your exam results once they're out. Your application isn't complete until you do."
- **Second sitting.** Your note about clipping stands: internal spacing only on the animated block. Honour `prefers-reduced-motion` by showing it without the height animation.

## Priority, as you listed it

All five are answered. Pass 2 can start; the uploads are a lift; pass 3 needs nothing more from me.
