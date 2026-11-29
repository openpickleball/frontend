# Plan: Add help links to Settings (issue #278)

**Status:** done

Risk tier: Low. Up to three static links added to an existing list on the Profile (settings) page, in the existing row pattern. No API, data or state changes, and nothing new is loaded: the organizer row reads the memberships the session already has. Server-render tests cover the markup, and one e2e spec covers keyboard use and the 320px width.

Domain skills:

- superpowers:test-driven-development: invoke. Write the tests first and see them fail on main.
- chrome-devtools-mcp:a11y-debugging: not applicable because the e2e spec checks link names, focus and axe in Chromium.
- frontend-design, impeccable: not applicable because the rows reuse the existing `Item` row and Lucide icons, with no new visual direction.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is not touched.

One pull request, so this plan only records the run. Part of #270.

## Goal

A player, organizer or partner can get help from Settings > Help and about. Each audience has its own email link to `info@openpb.org` with its own subject, so OPEN can sort the messages. There are no help pages on openpb.org yet, so the links are email, as the maintainer decided on the issue.

## Acceptance criteria

1. Help and about on `/profile` has the help rows right after Send feedback and before Terms of Service: "Help for players" and "Help for partners" for everyone, and "Help for organizers" between them only when `session.isOrganizer`. While the memberships are loading, or after a failed read, the account is a non-member and sees two rows. Each row's description is "Email info@openpb.org". Hiding the row is display only, not a security check.
2. Each row is a link to `mailto:info@openpb.org` with its own subject: `Player help`, `Organizer help` and `Partner help`, URL-encoded (`?subject=Player%20help`).
2a. A non-member's `/profile` has no organizer wording at all, including the `Organizer%20help` address (criterion 6 of `plans/two-factor/plan.md`). `organizer-wording.test.ts` and `e2e/two-factor.spec.ts` pass unchanged.
3. The email links have no `target`, like the existing `mailto:` links in `own-code-gate.svelte` and `delete-account-dialog.svelte`: they open the mail app, not a tab. Each row ends with the Lucide `Mail` icon, hidden from screen readers.
4. There is no "Become an organizer" row, because there is no organizer application yet (only say what is true today).
5. At 320px wide the page does not scroll sideways, and each help link is fully visible.
6. With the keyboard alone, Tab reaches each help link in order after Send feedback (players then partners for a non-member, players, organizers then partners for a member), then Terms of Service, and each shows a focus ring (the `Item` row's existing focus style).
7. The existing rows (Send feedback, Terms of Service, Privacy Policy, App version) and section order are unchanged. Axe finds no WCAG 2.1 AA violation on `/profile`.
8. No file PR #377 changes is edited. #377 merged before this PR, and the branch is rebased onto it.

## Files that change

- `app/src/lib/ui/help.ts` (new): `HELP_EMAIL` (`info@openpb.org`) and `HELP_LINKS`, a list of `{ title, subject, href, organizersOnly }` for the three audiences (only the organizers row has `organizersOnly`), with `href` built by a `helpHref(subject)` helper using `encodeURIComponent`. Lives in `ui` next to `legal.ts`, so routes and features may import it.
- `app/src/lib/ui/help.test.ts` (new): unit tests for the hrefs (criterion 2).
- `app/src/routes/profile/+page.svelte`: a `helpRow` snippet (an `Item` whose child is an `<a href>` with `ItemContent`, `ItemTitle`, `ItemDescription` and `ItemActions` holding `MailIcon aria-hidden="true"`), rendered for each of `HELP_LINKS` between Send feedback and Terms of Service, leaving out `organizersOnly` rows unless `session.isOrganizer`. The eslint comment `svelte/no-navigation-without-resolve` is disabled on the anchor with a reason, as `externalRow` does.
- `app/src/routes/profile/profile-page.test.ts`: server-render tests for criteria 1 to 4 and 7: a non-member (`session.organizers = []`) and a still-loading session get the player and partner rows and no `Organizer%20help`, and a member (one made-up membership) gets all three in order.
- `app/e2e/help-links.spec.ts` (new): criteria 2a, 5, 6 and 7 in Chromium, for `player@example.com` (non-member) and the mock `organizer@example.com` (member). A new file, so the help-link checks stay in one spec. It imports `test` and `expect` from `./fixtures` and signs in with `signIn` from `./helpers`, as `e2e/feedback.spec.ts` does.
- `plans/help-links/plan.md`: this plan.

## Order of work

- [x] 1. Red: write `help.test.ts` and the new `profile-page.test.ts` cases. Run `pnpm test` and see them fail.
- [x] 2. Green: add `help.ts` and the rows in `+page.svelte`.
- [x] 3. Write `e2e/help-links.spec.ts`: at a 320px viewport, sign in, open `/profile`, check `document.documentElement.scrollWidth <= clientWidth`, and each help link is in the viewport when scrolled to (`toBeInViewport` after `scrollIntoViewIfNeeded`) with the right `href` and no `target`. Then focus the Send feedback button and press Tab, checking each help link is focused in order, then Terms of Service. Do it for the non-member (players, partners, and no organizer wording in `main`) and the organizer member (players, organizers, partners). Run axe with the same tags as `feedback.spec.ts` for both.
- [x] 3a. After the first gate run: show the organizers row to members only (see Decisions), with red tests first for both cases.
- [x] 4. Run the gate in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build`, `pnpm e2e`.

## Risks

- The existing test "shows no rows for settings that do not exist yet, and no numbers" fails on any text matching `rating|stats|matches`. The new copy avoids those words.
- A long title could wrap at 320px. The titles are short and `Item` wraps text, so the row grows taller instead of overflowing. The e2e test checks it.
- Clicking a `mailto:` link in Playwright could try to open a mail app. The e2e test checks `href` and focus only, and never clicks.

## Proof

- Criteria 1 to 4: `profile-page.test.ts` (rows in order for a non-member, a loading session and a member, hrefs, no `target`, icon `aria-hidden`, no "Become an organizer" text) and `help.test.ts`.
- Criteria 5 and 6: `e2e/help-links.spec.ts`.
- Criterion 2a: `organizer-wording.test.ts` and `e2e/two-factor.spec.ts`, unchanged, plus the non-member cases in `profile-page.test.ts` and `e2e/help-links.spec.ts`.
- Criterion 7: the existing `profile-page.test.ts` and `e2e/profile.spec.ts`, plus axe in the new spec.
- Criterion 8: before #377 merged, `gh pr diff 377 --name-only` shared no path with this branch's diff. #377 then merged, and the branch is rebased onto `main` after it.
- Live drive: the e2e spec drives the changed path in a real browser at 320px and by keyboard, so it covers the drive.
- Measured on main for "phrase absent": `grep -rn "Become an organizer" app/src` finds nothing, so the absence test guards against adding it, not against existing text.

## Decisions

- Email links, one per audience, each with its own subject. The maintainer chose the issue's fallback, because there are no help pages on openpb.org yet.
- No "Become an organizer" row: there is no organizer application to link to. The maintainer left the row out, and the issue's "Done when" (each row goes somewhere real, and none promise something that doesn't exist) is met without it, so the PR says `Closes #278`. A row can come back in a new issue once an application exists.
- Rows titled "Help for players" and so on, rather than a "Get help" label over "For players", so each link's name makes sense on its own to a screen reader.
- Organizer help for organizer members only (maintainer, 2026-11-29). The first gate run failed `organizer-wording.test.ts` and `e2e/two-factor.spec.ts`, which hold the two-factor plan's rule that a non-member sees no organizer wording on `/profile` (`plans/two-factor/plan.md`, criterion 6). The maintainer kept that rule: the row shows only when `session.isOrganizer`, from the memberships the backend already returns (`GET /api/v1/organizer/organizers`). Everyone else, including while memberships load or after a failed read, sees the player and partner rows. One list in `help.ts` with an `organizersOnly` flag, filtered in the page, so the row markup is not repeated.
- No `target="_blank"` on the email links. A `mailto:` link opens the mail app, and in Chrome a blank tab would be left behind. The existing `mailto:` links in the app have no target either.
