# Plan: Let an admin close an organizer (issue #994)

**Status:** approved by the maintainer on 2026-12-28, with all six recommendations in the [plan comment](https://github.com/openpickleball/frontend/issues/994#issuecomment-8164145952)

Risk tier: High. Closing deletes memberships, invites and permissions for good, needs two-factor, and makes the backend email the other admins. The skill forces High for each of these, though the backend makes every decision.

Domain skills: superpowers:test-driven-development, invoke. django, django-allauth, django-celery, django-ninja-api and python-fastapi are not applicable, because the backend does not change. frontend-design and impeccable are not applicable, because it reuses the dialog, buttons and row the app has. dataviz is not applicable, because there is no chart. claude-api, brevo and expo are not applicable.

## Scope

The rest of #994: the close button, and the sideways scroll on the verification request page. The notice in the row and the line in Events shipped in #1004 (`994-not-verified-notice.md`). The PR says `Closes #994`.

The backend part is backend#889, merged in backend#896 (ADR 0054 as amended). It is not in a release yet: the latest is v0.3.0.

## The contract

`POST /api/v1/organizer/organizers/{code}/close`, no body, 204 with no body. Nobody can undo it, staff included. In this order it can answer:

| Answer | Meaning |
| --- | --- |
| 403 `mfa_required` | the account has no two-factor |
| 403 `reauthentication_required` | the two-factor step is older than a few minutes |
| 404 | not an admin, an unknown code, or closed already |
| 409 `already_verified` | OPEN verified it |
| 409 `request_open` | a verification request is open |
| 409 `organizer_has_events` | it has an Event |
| 409 `organizer_owns_application` | it owns a platform, in any state |

A close deletes the members, the open invites, the permissions from clubs and the access of platforms. It replaces the name with "Removed organizer" and blanks the free text of past verification requests. The other admins get one email. The organizer leaves `list_my_organizers` for every member, and no longer counts toward how many a player may create.

**What the app knows before a press:** the role, `verified`, `verification_requested`, and mostly whether the account has two-factor. **What only a 409 says:** that it has an Event or owns a platform, and that the first two changed meanwhile. The app doesn't read Events or platforms first to guess: the backend decides.

## Words

Row and action button: "Close organizer". In the row a screen reader hears "Close organizer, {name}".

The dialog:

> **Close {name}?**
>
> This is permanent. Nobody can open it again, not even OPEN.
>
> It leaves Your organizers for every member, and nobody can act for it any more. Open invites stop working. Clubs that allowed it and platforms with access are removed from it. Any other admins get an email.
>
> OPEN changes its name to "Removed organizer", and erases the text and links in its past verification requests. OPEN keeps its OPEN Code, the closed requests without that text, and a record of who acted for it and who closed it.
>
> You can create a new organizer later.
>
> [Cancel] [Close organizer]

After it: "{name} is closed." in a toast.

Two-factor missing: "Turn on two-factor sign-in to close an organizer.", with the text and link that Rename has.

Refusals, in the dialog:

| Answer | Words |
| --- | --- |
| `already_verified` | OPEN has verified {name}, so it can't be closed. |
| `request_open` | {name} has an open verification request. Withdraw the request first, then close the organizer. (with a link, "See the request") |
| `organizer_has_events` | {name} has at least one Event, so it can't be closed. |
| `organizer_owns_application` | {name} owns a platform, so it can't be closed. Only OPEN can move the platform to another owner. Write to info@openpb.org. (`HELP_EMAIL`, as a link) |
| 404, or a plain 403, and it is still in the list | You can't close {name} right now. You may not be an admin any more. |
| 404 or no clear answer, and it is not in the list any more | {name} isn't one of your organizers any more. It was closed, or you were removed from it. (a toast, because the row goes) |
| no clear answer, and it is still in the list, or the list can't be read | We can't tell if that worked. (then `failureAdvice`) |
| 429 | Too many requests. Try again {wait}. (the text there is) |
| any other | the error's own message, as Rename and the listing show it |

After a 409 another press can't help, so one button, "OK", takes the place of Cancel and Close organizer. The dismiss button is never called "Close" here. After the others both buttons stay.

After a withdrawal, above the application form: "Don't need {name} any more? You can close it for good." with an outline button "Close organizer".

## Acceptance criteria

1. An admin of an organizer that is not verified and has no open request has "Close organizer" as the last control in its row in Your organizers. A match manager, a verified organizer and one with an open request have none.
2. A press opens the dialog above, with focus on Cancel. Cancel and Escape send nothing, change nothing, and give focus back to the button.
3. An account known to have no two-factor gets the two-factor prompt in the dialog and sends nothing. So does one that the backend answers `mfa_required`.
4. Close organizer asks the backend who is signed in, then sends one POST through `withReauth` (`only: stepUp()`). Canceling "Confirm it's you" leaves the dialog open with no error and nothing closed. While the call is out, the dialog can't be dismissed or sent again.
5. After a 204 the row is gone at once, the toast shows, and the memberships are read again. With another organizer left, focus goes to Your organizers. With only clubs left, Organize stays and focus goes to its h1. With neither, the app goes to Home first and drops the membership after that, so a not found page never shows.
6. Each 409 has its words. `already_verified` and `request_open` also read the membership again, so the row and Events match.
7. A 404 and an answer that isn't clear read the memberships, and the list decides, as the table says. Nothing says "closed" as a fact without a 204.
8. A late answer does nothing for another account, and nothing is sent when another tab changed the account.
9. After a withdrawal, the application page offers the close above the form, only for that visit. A close there goes to Organize, or to Home when nothing is left.
10. The row, the dialog in each state and the offer work with a keyboard and a screen reader, and don't scroll the page sideways at 320px, in both themes, also at 200% text. The dialog scrolls inside.
11. The verification request page, its answer form and the application form don't scroll sideways at 320px and 390px with 200% text, also with a long one-word name.
12. The two limits on verification requests and checks say that they hold for each organizer and each account.

## Files that change

In `app/src/lib/features/organizer/` unless said otherwise:

- `app/src/lib/api/schema/open.json` and `generated/open.d.ts`: the backend's document at 581e797d (the merge of backend#896), written with `git show` to a scratch folder that `BACKEND_DIR` names, then `pnpm api:pull` and `pnpm api:gen`. Compared with today's snapshot it adds this operation and the group standing operation with its five schemas, and otherwise changes descriptions. #1007 takes the group standing part from c1dcfa08, which is older. If #1007 merges first, rebase and run both commands again; don't merge the two files by hand. Don't take a newer backend commit: backend#897 (club reports) is not this change.
- `services.ts`: `closeOrganizer(organizer)`, giving `'closed'` or `'gone'`.
  - In `forThisAccount`, `withReauth` calls `dropMembershipsRead()` and then the POST, as `removeMember` does. A membership read that is out can't bring the row back.
  - A 404 or `isUnclear`: `readMemberships`. Not there: `'gone'`. There: `takeMembership`, then throw the first error. The read failed: throw the first error. A `two_factor_unread` error has the kind `server`, but the call was refused, so it counts as not sent and shows its own message.
  - `already_verified` or `request_open`: `freshMembership`, whose failure is ignored, then throw.
  - It never removes the membership from the session, because the caller has to leave the page first.
- `close-copy.ts` (new): every string above, and `closeProblem(error, name)`, built on `platformsProblem`.
- `components/close-organizer-dialog.svelte` (new): a `Dialog`, as Rename and the listing have, because it needs the two-factor state and the one-button state that `ConfirmDialog` can't show. `stillSameAccount()`, then a look at whether the dialog is still there, before every send, the one after "Confirm it's you" too: `closeOrganizer` takes it as `check` and runs it inside `withReauth`. When it stops or fails, nothing is sent and nothing is read, `destructive-solid` for the action, `max-h-svh overflow-y-auto wrap-anywhere`. Its description stays in place, empty and hidden, after a refusal and without two-factor, because the dialog keeps pointing to it. On the verification page it takes `onseerequest`, so that "See the request" shows the request there: a link to the same address would do nothing. After an outcome it calls `dropClosed`.
- `leave-closed.ts` (new): `dropClosed` leaves the page when it can't stay, and only then drops the membership.
  - It waits until no navigation is under way, because a replace during a Back or Forward would write over the entry the player went to. Then it decides from the page the player is on now, not the one of the press.
  - It leaves the organizer's own pages (its request, Members and Platforms) for Organize, or for Home when nothing opens Organize. It leaves Organize for Home when no membership is left, no club, and the clubs could be read. A player on any other page isn't moved.
  - Leaving is `goto(..., { replaceState: true })`. After it, it looks again, at most 5 times: another navigation can overtake it, and arriving on Organize reads the clubs again.
  - Then it drops the membership (`dropMembershipsRead()` and a filtered `session.organizers`) and calls `loadAccountState()`. When Organize stays only because the clubs could not be read, it reads just the memberships, because a read that finds no clubs would take the page away.
  - When the player is on Organize and nothing holds focus, `focusOrganize` then puts it on Your organizers, as closing the dialog does, or on the page's h1 when no membership is left. So a player who went Back and Forward ends in the same place, also with focus in the row that went.
  - It never throws, because the close is done by then. The toast comes after it.
- `closes-out.svelte.ts` (new): which organizers have a close out, by account, in memory. While one is out, the button in that organizer's row and in the offer is held, so a player who went Back and Forward can't send a second one.
- `components/your-organizers.svelte`: the button and the dialog, inside the `{#key session.email}` there.
- `app/src/routes/organizer/+page.svelte`: the h1 can take focus.
- `components/verification-page.svelte`: the offer after `withdrawn()`, until the request is sent, the code or the account changes, or the page goes. For criterion 11: `wrap-anywhere` on the name, a badge that wraps (`h-auto max-w-full shrink whitespace-normal`), a `@container` around both alerts.
- `components/verification-request.svelte`: a `@container` around the alerts, `flex-wrap` on a check's row, and in "Show you run your website" one shrinking column (`grid-cols-1`) with `wrap-anywhere`.
- `components/verification-form.svelte`: `wrap-anywhere` where the name is in a text, and room to shrink in the Clubs fieldset. Events a month and Matches a month go one under the other when the form is narrower than 16rem, because at 200% text and 320px their errors were 13px too wide. At normal text they stay side by side.
- `verification-copy.ts`: `dailyLimit`: "You can't send another request right now. There is a limit on how many verification requests each organizer and each account can send a day. Try again {wait}." `checksLimit`: "The checks can run only a few times an hour for each organizer and each account. Try again {wait}." The comment at the top.
- `index.ts`: the line on `YourOrganizers`.
- `app/src/lib/mocks/organizers.ts` and `handlers/organizers.ts`: the operation in the backend's order (two-factor, a recent step, 404, then the four 409s), then the memberships and holds of every account, the invites, the club grants and the platform grants of that organizer go.
- `app/AGENTS.md`: a new item on closing, one sentence in the withdrawal item (the offer after it, and the two limits), and the pages in the large text item. `plans/become-organizer/plan.md`: a dated decision. This plan.

No new cookie or storage name, so no change to `#cookies`.

**Copy and docs that say an organizer stays or can't be closed:** searched `app/`, `site/` and `plans/`. Nothing on `main` says that it can't be closed. `WITHDRAW_MEANS` ("The organizer stays in Your organizers, and nothing else about it changes.") stays true and is not changed. `994-not-verified-notice.md` is the record of the first part and stays.

## Order of work

1. The snapshot and types, then the mock, test first.
2. `close-copy.ts` and `closeOrganizer`, test first.
3. The dialog and the row, test first. Then the leaving, in route tests.
4. The offer on the application page.
5. The sideways scroll: add the pages to `large-text.spec.ts`, see them fail, then fix.
6. The two limits, `app/AGENTS.md` and the plans.
7. The gate, then the live drive.

## Risks

- **An organizer closed by mistake.** There is no undo. The dialog names it, opens on Cancel, says first that it is permanent, and the backend wants a recent two-factor step. There is no box to type the name in (decision 3).
- **The riskiest step is what happens after a 204.** Dropping the last membership while Organize or the verification page shows runs their load again, which answers not found. So the app leaves first, and route tests check the order.
- **Saying "closed" when it isn't, or the other way round.** Only a 204 says closed. A request that timed out can still finish later, so "We can't tell if that worked" stays even when the list still has the organizer. Pressing again is safe: a second close gets a 404, and the list decides.
- **A 404 before the backend release.** See the merge hold.
- **Another tab changes the account.** The check before the send covers all but a moment, and the backend answers for whoever the cookie signs in, who would also have to be an admin of the same organizer. It is not a security check.
- **First download.** On `main` (346e3cb0) Sign in is 202.1 of 203 KB and Home is 227.6 of 228 KB. So nothing is added to `features/auth`, which both download: the drop uses `dropMembershipsRead` and `session.organizers`, which are there. If `pnpm check:size` still grows, move the new code, never the limit.
- **Conflicts with open PRs.** #1007 changes `open.json`, `open.d.ts`, `app/AGENTS.md` and `large-text.spec.ts`. Whichever merges second rebases.

Left out on purpose: reading Events and platforms before the press, a close on the Members page, a mention of closing in the "must keep an admin" refusal or in the create limit's text, and a count of the members in the dialog.

## Merge hold

Don't merge, and don't release the app with this, until the backend release with backend#896 is live in production. It doesn't wait for a Privacy Policy version (the maintainer, 2026-12-28).

If it did ship first, nobody could close anything and nothing would break or be lost. Production would answer 404 to the unknown address, the app would read the memberships, find the organizer still there, and say "You can't close {name} right now. You may not be an admin any more.", which would be the wrong reason.

**Privacy Policy version 32 (#986)** was compared with this plan and with the backend at 581e797d. It says who can close and when, the name "Removed organizer", the blanked text and links, the deleted invites, the email to other admins, that it can't be undone, and what OPEN keeps. No mismatch found.

## Proof

- Criteria 1 to 3 and 6: `your-organizers.svelte.test.ts` and a new `close-organizer.svelte.test.ts`, with every sentence written out, each 409, `mfa_required`, 429 and no way to confirm.
- Criterion 4: the same file, for cancel at both prompts, one POST for two presses, and no way out while it is out.
- Criteria 5 and 7: a new `close-services.test.ts` (204; 404 and 503 and no connection, each with the organizer there, gone, and the list unreadable; a membership read that was out), and a new `routes/organizer/close-organizer.svelte.test.ts` (another organizer left, only clubs left, nothing left, clubs unreadable, and where focus goes).
- Criterion 8: an account changed in another tab before the send, and one that changed here while the call was out. Neither gets a toast or loses a membership.
- Criterion 9: `verification-page.svelte.test.ts`: no offer on a first application or after a reload, an offer after a withdrawal.
- The mock: a new `mocks/close-organizer.test.ts`, for the order of refusals and everything a close removes. `schema-drift.test.ts` as it is.
- Whole path: a new `e2e/close-organizer.spec.ts`, by keyboard: withdraw, close, and the organizer is nowhere in Organize; closing the last one lands on Home, and Organize is out of the nav; Cancel changes nothing.
- Criteria 10 and 11: `large-text.spec.ts` gets the request page, the answer form, the application form, and the dialog open on Organize, with a long one-word name, in both themes at 320px and 390px. `a11y.test.ts` gets the open dialog.
- Criterion 12: the 429 tests of the form and the checks, with the new sentences.
- Live drive, against the mocks and then the local backend at 581e797d or later: the success, both cancels, each refusal, the 404 with two tabs, and no connection. At 320px and 1280px, both themes, keyboard only, 200% text. Check on the backend that the other admin's email is queued.

Two frozen tests were wrong and were corrected on 2026-12-28. The maintainer approved exactly these two, as the coordinator of this work reported it. The merge base has no close, so each corrected test ran in a scratch worktree at the parent of its fix (commits by title, because a rebase changes their ids):

- `close-services.test.ts`, "sends nothing more, and reads nothing more, when it stops/fails after the code". It wanted no read of the memberships, but its own setup makes one: entering the code reads the account again. It now wants exactly that one. `pnpm vitest run src/lib/features/organizer/close-services.test.ts` at "Test the check before each send of a close": `5 failed | 24 passed`, both cases with `AssertionError: promise resolved "'closed'" instead of rejecting` (line 280). So the corrected line 282 isn't what goes red there. At "Check the account and the page before each send of a close" with only the `checking` guard taken out, line 282 does, for the "fails" case: `to have a length of 1 but got 2`. The "stops" case can't go red on that line, because a cancel never reads.
- `routes/organizer/close-organizer.svelte.test.ts`, "frees it after a failure". The stand-in for the backend took the membership away with a 503 too, so the close had worked. It now keeps it. `pnpm vitest run src/routes/organizer/close-organizer.svelte.test.ts` at "Test that only one close of an organizer can be out": `4 failed | 11 passed`, this case on `held` (line 362), the button not `aria-disabled="true"`. At "Hold Close organizer while a close is out" without the line that frees the button, it fails on `free` (line 366), which is what the correction is about.

One more correction, in the `afterEach` of `routes/organizer/close-organizer.svelte.test.ts`, approved by the maintainer on 2026-12-28 as the coordinator reported it: it waited for the memberships' read but not for the clubs', so on a busy machine a test could get the clubs of the one before. With the clubs' answer slowed by 60 ms, "stays on Organize for a club admin" fails without the wait (`1 failed | 14 passed`) and passes with it (`15 passed`). No assertion changed.

Gate, in `app/`: `pnpm api:gen` with no diff, `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build` with the mocks off, `pnpm check:build`, `pnpm check:size`, `pnpm e2e`, `pnpm e2e:pwa`.

Measured on `origin/main` (346e3cb0), 2026-12-28:

- `pnpm test`: 12171 passed, 1 failed (`share-stale-picture.svelte.test.ts`) with the machine's load above 25. That file alone passes, 2 of 2. The 163 organizer test files alone: 1398 passed.
- `PUBLIC_API_MOCK=off pnpm build`, `pnpm check:build` and `pnpm check:size` pass, with the sizes above.
- Sideways scroll at 200% text, in a mock build. The request page: 75px at 320px and 5px at 390px. With a 33-letter one-word name, the request page, the answer form and the application form: 195px at 320px and 125px at 390px. All 0 at normal text. Organize: 0 in every case.
- The same styles as planned for the request page, put in by hand in the browser, bring it to 0 at both widths with the long name. The two forms were not tried.
