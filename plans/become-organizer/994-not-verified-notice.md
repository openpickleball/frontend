# Plan: Move the "isn't verified yet" notice into the organizer's row (issue #994)

**Status:** done. Brad approved the plan on 2026-12-28.

## Decisions

Approved on 2026-12-28, as recommended in the plan comment on the issue (https://github.com/openpickleball/frontend/issues/994#issuecomment-8137638934):

1. The line in Events is the one in criterion 5. It takes the place of the New Event button.
2. The withdraw dialog has the words in criterion 6.
3. The row has the same boxed notice and Apply button that Events had, under its links.

Risk tier: Medium. Low to start with (four small source files, display only, no API or permission change), raised one tier because it changes where a player finds an existing control and changes existing wording.

Domain skills: superpowers:test-driven-development, invoke. django, django-allauth, django-celery, django-ninja-api and python-fastapi are not applicable, because the backend does not change. frontend-design and impeccable are not applicable, because it reuses the `Alert` and `Button` the notice has today. dataviz is not applicable, because there is no chart. claude-api, brevo and expo are not applicable.

## Scope

Only the part of the issue under "Can be done now, in its own PR". The close button is not in this plan. It waited for backend#889, whose pull request (backend#896) merged on 2026-12-28 while this was being built, so it needs a plan of its own. Nothing in this change mentions closing. The PR says `Refs #994`, so the issue stays open.

## Acceptance criteria

1. An organizer that is not verified and has no open request has no notice and no Apply button in Events, for either role.
2. Its row in Your organizers has the notice "{name} isn't verified yet. You can create Events once OPEN verifies it." An admin also gets Apply there, named "Apply for verification for {name}", which opens `/organizer/verification/{code}`. A match manager gets the notice without the button.
3. A verified organizer's row, and the row of one with an open request, have neither.
4. The notice for an open request stays in Events as it is, with See request for an admin.
5. When the player has organizers but none is verified, and none has an open request, Events says, where New Event would be: "You can't create Events yet. OPEN has to verify one of your organizers first. They are listed under Your organizers on this page." With an open request, that request's notice already says it, so the line does not show. With a verified organizer, New Event shows and the line does not.
6. The withdraw dialog says: "Moderators will stop reviewing it. OPEN keeps the closed request. The organizer stays in Your organizers, and nothing else about it changes."
7. The row works with a keyboard and a screen reader. It does not scroll sideways at 320px in either theme, also at 200% text.

## Files that change

- `app/src/lib/features/organizer/components/organizer-events.svelte`: `waiting` keeps only memberships that are not verified and have `verification_requested`. The notice loses its two conditions on that field and its Apply branch, with the imports of `APPLY`, `applyLabel` and `notVerifiedYet`. After `{#if canCreate}`, an `{:else if memberships.length > 0 && waiting.length === 0}` has the new line, as a `p` with `max-w-md text-base text-muted`.
- `app/src/lib/features/organizer/components/your-organizers.svelte`: after the row's links, inside `ItemContent`, `{#if !membership.verified && !membership.verification_requested}` shows the same `Alert` (Clock icon, title, and for an admin the outline `sm` Apply link) in a `@container` with a top margin of `2`. Keep the "Display only: the backend decides who may apply" comment with it.
- `app/src/lib/features/organizer/copy.ts`: `NO_EVENTS_YET_WHY`, the line of criterion 5.
- `app/src/lib/features/organizer/verification-copy.ts`: `WITHDRAW_MEANS`, and the comment at the top, which says where Apply is.
- Tests: `organizer-events.svelte.test.ts`, `your-organizers.svelte.test.ts` and `verification-request.svelte.test.ts` beside the components, and `app/e2e/organizer-verification.spec.ts` and `app/e2e/large-text.spec.ts`.
- Docs: in `app/AGENTS.md`, the items on Withdrawing a verification request and on Platforms (which describes Your organizers). `app/src/lib/features/organizer/index.ts`, the line on `YourOrganizers`. `plans/become-organizer/plan.md`, a dated decision that replaces the two of 2026-12-04 on where Apply is.

No API, mock, storage or Privacy Policy change.

## Order of work

1. Write the component tests below and see them fail for the expected reason.
2. The row, then Events, then the two strings.
3. The e2e tests, then the docs.
4. The gate, then the live drive.

## Risks

- **Apply is harder to find.** Your organizers is the last section for members, below the disputes. The line in Events names it. Creating an organizer still opens its application directly, so only a player who comes back later needs the row.
- **A player with one verified and one unverified organizer sees nothing about the second in Events.** The issue asks for this. New Event is there, and the row has the notice.
- **Two notices for one organizer, or none.** The two conditions are opposites on `verification_requested`, and the tests render both sections from the same memberships.
- **The row at large text.** The `Alert` puts its words under the icon only inside a `@container`, so the row needs one.
- **A name that is one long word.** Found in review: an organizer's name made Organize scroll sideways at 320px, in the new notice, in the two notices that Events already had (an open request and a trial), and in the line of each Event's row with the organizer and the dates. Every element in the two sections that shows an organizer's or an Event's name now wraps it, with `wrap-anywhere` on that element. One class on the whole section was tried and dropped, because at 200% text it breaks our own words ("again" in Try again, "authentication" in the two-factor notice).

Left out on purpose: a link or a jump from Events to the row (the text is enough, and an anchor would need focus handling), and any change to the order of the sections, which the maintainer chose in frontend#870.

## Proof

- Criteria 1, 4 and 5, `organizer-events.svelte.test.ts`: no request open gives no notice, no Apply and the line. An open request gives its notice and See request, and no line. A verified organizer beside an unverified one gives New Event and neither. The strings are written out in the tests.
- Criteria 2 and 3, `your-organizers.svelte.test.ts`: an admin and a match manager of an unverified organizer, one with an open request, and a verified one.
- Criterion 6, `verification-request.svelte.test.ts`: the sentence written out.
- Whole path, `organizer-verification.spec.ts`: after a withdrawal, Organize has no See request, and the organizer's row has Apply, which opens the form by keyboard.
- Criterion 7, `large-text.spec.ts`: Organize for `captain@example.com`, who is the admin of a verified and an unverified organizer, in both themes at 320px and 390px. Also Organize at 320px with a long one-word name, once for each of the three notices and once for an Event's row.
- Live drive, against the mocks: Organize as the captain (Apply in the row), as `steward@example.com` (a match manager with only an unverified organizer: the line, and no button) and as `manager@example.com` (See request in Events, withdraw, then Apply in the row), at 320px in both themes.

Gate, in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build`, `pnpm check:build`, `pnpm check:size`, `pnpm e2e`.

Measured on `origin/main` (f069b15a): `pnpm vitest run` on the three component test files gives 33 passed. The test "gives an admin of an unverified organizer Apply, or See request once one is open" passes there, so Events does show "isn't verified yet" and Apply today, and the new assertion that both are absent will fail before the change.
