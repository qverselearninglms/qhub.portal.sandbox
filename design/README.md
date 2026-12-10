# Design sources

The canvases, rulings and reports that the admission and registration lifts
were built from. They are here because they were not here: every lift in those
surfaces was verified against a file in a personal Downloads folder, which
means nobody else could re-check it and the next person to touch these screens
had no way to tell a faithful lift from an improvised one.

That is the drift `CLAUDE.md` exists to prevent, so the sources are now in the
repo with the code they rule.

## canvas/

Claude Design's canvas documents (`.dc.html`). These are the visual source of
truth. Open one in a browser to see the drawn surface; read its `<script>` for
the state mapping behind it.

- **`Registration Form.dc.html`** — the public registration form. Load-bearing
  for more than its own surface:
  - the **step rail** (`prog`), lifted into the admission form's
    `FormStepIndicator`: a 4px bar at radius 999, brand up to and including the
    current step and `var(--line-strong)` ahead, labels `--txt` current,
    `--txt2` done, `--txt4` ahead, weights 600/500, clickable where
    `i <= reached`
  - the **card** it sits in: `var(--card)`, radius 18, `var(--shadow-card)`
  - the **upload tile** (the `isFile` block), lifted into `FileTile` and shared
    by both forms
- **`Registration Form Builder.dc.html`** — the registrar's builder, whose
  preview renders the same `FieldRender` as the live public form.

## rulings/

- **`RULINGS_B204_ADMISSION_PASS1_FOLLOWUPS.md`** — B204's asks and the ruled
  copy for the admission form's Yes/No questions. Worth knowing: this copy has
  **no canvas**. `"Choose Yes or No."` and the four question labels appear in
  no `.dc.html`, so this markdown is their only source.

## reports/

Reports back to Claude Design. Each states what shipped, what the ruling
described that the product cannot do, and the open asks. Paired with
`DESIGN_ASKS.md` at the repo root, which is the live register.

## What is deliberately NOT here

The other ~23 canvases in the handoff bundles (Institution Portal, Marketing
Intelligence, Fee Collection and so on) total about 22MB and rule surfaces
these lifts never touched. Add one when a lift actually depends on it, rather
than copying the bundle in wholesale.
