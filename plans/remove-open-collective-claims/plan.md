# Remove Open Collective claims (issue #493)

**Status:** done

Risk tier: Low. Static copy in three HTML pages and one JSON manifest, with no logic. Every criterion is checked by grep, schema validation and a look at the pages.

Domain skills: none apply. There is no framework, API, auth, payments or email code. humanizer: not applicable, because the new copy is a few short sentences the issue already words.

## Goal

openpb.org stops saying that Open Source Collective holds OPEN's funds or that every dollar is public on Open Collective. Open Source Collective declined to host OPEN, so nobody can donate today. Hard rule 3: only say what is true today.

## Acceptance criteria

1. No file under `site/public/` links to Open Collective (`opencollective.com`) or says OPEN's funds are held or published there (no "Open Collective", "Open Source Collective" or "fiscal host holds").
2. `site/public/funding.json` is true today and still validates against the funding.json v1.1.0 schema.
3. Any money wording left on the site or in `funding.json` is a promise worded with "will", not a claim about today.
4. `pnpm build` in `site/` passes, and the changed pages (home About pillars, home footer, Privacy footer, Terms footer) look right in black and ivory.

## Files that change

- `site/public/index.html`:
  - Community-driven pillar (the `<p>` under `<h3>Community-driven</h3>`): delete the whole `<a href="https://opencollective.com/open-pickleball" ...>Every dollar in and out is public.<span class="sr-only"> (opens in a new tab)</span></a>` element. In its place, as plain text (no link) right after "are always yours to download.", put: `When OPEN can take donations, every dollar in and out will be public.`
  - Footer legal bar: delete the line `<a class="hover:text-secondary" href="https://opencollective.com/open-pickleball" ...>See every dollar in and out<span class="sr-only"> (opens in a new tab)</span></a>`.
- `site/public/privacy/index.html` and `site/public/terms/index.html`: delete the same footer line.
- `site/public/funding.json`:
  - `entity.description`: replace the end "and every dollar in and out is published on Open Collective." with "and every dollar in and out will be public. OPEN can't take donations yet: it is setting up a fiscal host." Leave the rest of the text unchanged.
  - `funding.channels`: `[]` (remove the `open-collective` channel).
  - `funding.plans[0]` (`first-year`): `status` `"inactive"`, `channels` `[]`. Append to its `description`: " OPEN can't take donations for this plan until it has a fiscal host." Keep name, amount, currency and frequency.
  - `projects[3]` (`open-frontend`) `description`: replace "The app is in development and not deployed yet." with "The app is live at app.openpb.org and still in early development." Change nothing else in it, and add no OPEN rating claim.
  - Keep the file's 2-space formatting and the arrays inline style used elsewhere.
- `plans/site-content-v2/plan.md`: in the Decisions wording bullet (frontend#309), the sentence `Community-driven ends with "Every dollar in and out is public.", linked to Open Collective; the footer link stays.` is no longer true. Replace it with `Community-driven ended with "Every dollar in and out is public.", linked to Open Collective, until frontend#493 (see plans/remove-open-collective-claims/).` Do not edit `plans/open-story/plan.md`: it is a done plan recording what was built then.
- This plan: tick the steps and record decisions.

Nothing else: `404.html`, `about/index.html` and `app/` have no Open Collective link (checked with grep on `origin/main`).

## Order of work

1. Red check first: run the check script (below) on the unchanged tree and record that it fails.
2. Edit the three HTML pages.
3. Edit `funding.json`, then validate it.
4. Update the site-content-v2 decision.
5. Run the check script (green), `pnpm build` in `site/`, and the live look.

Check script, run inline from the worktree root:

```
! grep -rniE 'opencollective|open collective|open source collective' site/public \
  && uvx check-jsonschema --schemafile https://fundingjson.org/schema/v1.1.0.json site/public/funding.json \
  && grep -q 'When OPEN can take donations, every dollar in and out will be public.' site/public/index.html \
  && ! grep -rniE 'every dollar in and out (is|are) ' site/public \
  && python3 -I -c "import json;f=json.load(open('site/public/funding.json'))['funding'];assert f['channels']==[] and f['plans'][0]['status']=='inactive' and f['plans'][0]['channels']==[]" \
  && ! grep -q 'not deployed yet' site/public/funding.json
```

## Risks

- Removing a footer link changes the wrap of the legal bar. It is a `flex-wrap` row, so it only gets shorter. Check at 320 and 1440 wide.
- The pillar text loses its only link and underline. The paragraph must still read as one paragraph, no stray whitespace or leftover `>` from the split closing tag.
- `funding.json` must still parse and validate; an empty channels list is valid (measured below).
- Out of scope, left alone: the funding section planned in #492, `GOVERNANCE.md` in the `.github` repo, and the `.well-known/funding-manifest-urls` files.

## Proof

- Criteria 1 and 3: the check script's grep lines, red before the edit, green after.
- Criterion 2: `check-jsonschema` against the v1.1.0 schema, plus the python assert.
- Criterion 4: `pnpm build` output; live drive with the `site` server (`site/public/` on port 4173): screenshots of the About pillars and the footer on `/`, and the footers on `/privacy/` and `/terms/`, in black and ivory, at 375 and 1440 wide.

Measured on `origin/main` (2026-12-06):
- `grep -rli 'opencollective\|open collective' site/public | wc -l` gives 4 files (`index.html`, `privacy/index.html`, `terms/index.html`, `funding.json`).
- Current `funding.json` validates (`check-jsonschema ... ok -- validation done`).
- A copy with `funding.channels = []`, the plan `inactive` and plan `channels = []` also validates (`ok -- validation done`). The schema sets no `minItems` on either list.

Red, on the unchanged branch (2026-12-06): the check script exits 1 at its first line. The grep finds 6 matches in 4 files: the pillar link (`index.html:280`), the footer link on `/`, `/privacy/` and `/terms/`, and `funding.json` lines 10, 83 and 84.

Green, after the edits:
- Check script exits 0 (`check-jsonschema`: `ok -- validation done`).
- Review follow-up: with the `not deployed yet` line added, the script exited 1 on the first commit's tree (only that grep failed), then 0 after the `open-frontend` fix. `pnpm build` passed again. No live look, because no rendered page changed.
- `pnpm build` in `site/`: `tailwindcss v4.3.5`, done with no errors.
- Live look, `site/public/` served on port 4179 (4173 was left free for the `site` entry), reduced motion, `prefers-color-scheme` black and ivory, 375 and 1440 wide: on `/`, `/privacy/` and `/terms/`, `document.querySelectorAll('a[href*="opencollective"]').length` is 0. The Community-driven pillar has no link and reads "No company, sponsor, or individual will ever own OPEN or sway ratings. Your ratings and match history are always yours to download. When OPEN can take donations, every dollar in and out will be public." The legal bar is "© 2026 OPEN contributors, (Home,) Site source (AGPL-3.0), Licensing and trademark, Terms, Privacy, Cookies", one row at 1440 and wrapped cleanly at 375, with no horizontal scroll.

## Steps

- [x] Red check recorded
- [x] HTML pages edited
- [x] `funding.json` edited and valid
- [x] site-content-v2 decision updated
- [x] Check script green, build green, live look done

## Decisions

- Keep a promise in the Community-driven pillar instead of dropping it: the charter fixes the rule that every dollar will be public (`funding.json` cites it), so a "will" sentence is true today. It is plain text because there is no page to link to yet.
- `funding.json` keeps the `first-year` plan, inactive, with no channels, rather than deleting it: the costs are still real and the schema allows an empty channel list.
- The open-frontend description said the app was not deployed; it is live, so criterion 2 needs it fixed. Found in review.
