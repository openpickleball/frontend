# Plan: Take the cancelled reset out of the site and the app (issue #778)

**Status:** active. The maintainer approved the words on December 28, 2026, and chose to leave the "Pilot rating" explanation as it is.

Risk tier: Medium. Words only, with no logic, but it changes text that is live, on two surfaces that go live separately, and touches more than a few files.

Domain skills: `superpowers:test-driven-development`, invoke (the app's text has tests). `humanizer`, invoke on the new lines. `chrome-devtools-mcp:chrome-devtools`, invoke for the live drive. `frontend-design`, `impeccable`, accessibility: not applicable, because no layout, component or color changes. Django, API, data, email, payment and authentication skills: not applicable, because sign-up's behavior does not change.

## What was decided

By the maintainer, 2026-12-28: accounts and matches will not be erased before the pilot (backend#711), and the wording should "keep the January date and only drop the reset". `PILOT.md` says so since openpickleball/.github#93. The Privacy Policy and the Terms follow in #986.

## Acceptance criteria

1. No text in `site/public/` (the two policy pages aside, #986) or in the app says that accounts or matches will be erased before the pilot, or that players have to sign up again because of it.
2. No text tells organizers or apps to wait before they create an organizer, register an app or ask players to sign up. They are still told to wait for the pilot to send match results.
3. The January 2027 announcement, the last Next item and every "once our pilot opens" line are unchanged. Nothing says that the pilot is open.
4. A new player reads that matches are permanent before they make an account: on sign-up's first screen, on the screen that finishes a sign-up with a provider, and on the welcome at a player's link. The home page says it beside its link to sign up.
5. The new lines agree with `PILOT.md` and #986, and none calls a rating official or an OPEN rating.
6. `site/AGENTS.md` and `app/AGENTS.md` describe the new lines and give no instruction that waits for the reset. The flyer page's note no longer says to keep it off `main`.

## The words

| # | Place | Old | New |
| --- | --- | --- | --- |
| 1 | Home page, Nothing to give up | Ready to start? Sign up in the app and record your matches. We'll erase all accounts and matches before OPEN's pilot opens, so you'll need to sign up again then. Read the pilot notice | Ready to start? Sign up in the app and record your matches. Matches are permanent, even if you delete your account. Read the pilot notice |
| 2 | Home page, For organizers and apps | Get in touch now, but wait until the pilot opens to create an organizer, register an app or ask players to sign up. Anything set up earlier will be erased. | Get in touch now, but wait until the pilot opens to send match results. |
| 3 | Home page, Where we are, Done | App open to players. Ratings in it are pilot ratings, and all accounts and matches will be erased before the pilot opens | App open to players. Ratings in it are pilot ratings |
| 4 | App, sign-up screen 1, Finish creating your account, and the end of the welcome at a player's link | We'll erase all accounts and matches before OPEN's pilot opens, so you'll need to sign up again then. | Matches are permanent, even if you delete your account. |
| 5 | App, invite for a friend, the last two sentences | Today every rating is a pilot rating, and it can change. All accounts and matches will be erased before OPEN's pilot opens, so you'll need to sign up again then. | Today every rating is a pilot rating, and it can change. |

"Matches are permanent, even if you delete your account." is the sentence the flyer page has and #986 puts in the Privacy Policy's short version. The invite doesn't repeat it, because its link opens the welcome or sign-up, and both say it. The record form never mentioned the reset, so it has no gap and doesn't change.

### A separate choice: the "Pilot rating" explanation

`app/AGENTS.md` says that the explanation can add this sentence after the reset. `PILOT.md` supports it: "When the board approves official ratings, OPEN will calculate them from the whole record, so your confirmed matches will count."

- **A. Leave the explanation as it is (chosen by the maintainer: "leave it out").** The decision was to drop only the reset, and this would add a promise. It can come with the change that opens the pilot.
- **B. Add one sentence at the end of both explanations:** "Confirmed matches will count when official ratings launch." It would show on every "Pilot rating" label, and it adds a little to Home's first download, which is 0.4 KB under its limit.

The comment in `text.ts` that forbids the sentence until the reset changes, because there is no reset.

## Files that change

- `site/public/index.html`: rows 1 to 3.
- `app/src/lib/features/auth/forms.ts`: row 4. `PILOT_NOTICE` no longer speaks about the pilot, so it becomes `MATCHES_ARE_PERMANENT`, in `signup-account-step.svelte`, `finish-signup.svelte` and `profile-welcome.svelte` too.
- `app/src/lib/features/find-players/invite.svelte.ts`: row 5, and its comment.
- `app/src/lib/ui/demonstration-badge/text.ts`: the comment. The explanations stay.
- Tests whose expected words change with the copy: `signup-form.svelte.test.ts`, `provider-callback.svelte.test.ts`, `profile-welcome.svelte.test.ts`, `find-players/testing/invite-cases.ts`, `e2e/invite-friend.spec.ts`.
- `app/AGENTS.md`: only the sentences about the reset, kept small because #1009 changes this file too.
- `site/AGENTS.md`: the sentences about the reset, and the flyer page's note (it was merged on the maintainer's word, before the pilot).
- Plans: `expanded-home-page/plan.md` (the copy, Decisions 4, 23 and 24, and a new Decision 25), and short notes in `pilot-rating`, `invite-a-friend`, `partners-section`, `club-page` and `event-tv-flyer`, where they count on the reset or the hold. Old decisions stay as the record.

Not touched: the policy pages, `PILOT.md`, the backend and other repositories, and the flyer's copy.

## Order of work

1. Change the expected words in the five test files, and see them fail.
2. Change the app's words and the constant's name, and see them pass.
3. Change the home page.
4. Change the guides and the plans.
5. Run the full gate, then the live drive.

## Risks

- **A merge before #986** would leave the site saying "permanent" while the live policy announces the reset. Hold: Saturday, January 2, 2027, with the backend release and #986.
- **The site and the app go live separately.** Both should go out the same day.
- **#1009** also changes `app/AGENTS.md`. Whichever merges second may need a small rebase.
- **Missed lines.** The search under Proof runs again on the finished branch, without looking only at known files.

## Proof

- Criteria 1 and 2: `git grep -niE "will be erased|erase all|sign up again|earlier will be|register an app" -- site/public app/src app/e2e ':!site/public/privacy' ':!site/public/terms'`. Measured on `origin/main` (738df1b4): it finds the lines in the table and their tests, plus lines about deleting an account ("sign up again"), which stay. Afterwards only those are left.
- Criterion 3: the diff of `site/public/index.html` holds only rows 1 to 3.
- Criterion 4: the tests of sign-up, the provider's return and the welcome expect the whole new sentence.
- Criterion 5: read each new line next to `PILOT.md` and #986.
- Gate in `app/`: `pnpm api:gen` with no diff, `format:check`, `lint`, `check`, `test:coverage`, `build` with the mocks off, `check:build`, `check:size` with no limit raised, `e2e` and `e2e:pwa`. In `site/`: `pnpm build`.
- Live drive: the home page's three places at 320, 390, 768 and 1280 wide, in both themes and with reduced motion, with no sideways scroll. The app's sign-up, Finish creating your account, the welcome and the invite's text, at 320 and 1280 wide in both themes.
