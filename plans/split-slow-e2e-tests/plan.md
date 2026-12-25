# Split slow e2e tests (issue #962)

**Status:** active

Risk tier: Low. Only e2e test files change, with no app code, helper or config, and the tests themselves show whether it works.

Domain skills: none apply. Django, React, Expo, Brevo, design and API skills cover code this change doesn't touch. The change uses only Playwright calls already in these files, so no library docs are needed.

## Goal

Four e2e tests do so much in one go that a busy machine can take them past the 30 second limit with nothing wrong. Each becomes several shorter tests that check the same things.

Issue #962 names the first two. Its comment names the third, in light and dark. The fourth has the same cause as the first and sits in the same file.

| Test | Why it is slow |
| --- | --- |
| `breadcrumbs.spec.ts`, "your Insights, Rating history, Partners, Check your chance and the recaps start at Home" | Six walks up, each with a full 2 second wait at Home, which has no trail |
| `matches.spec.ts`, "has no WCAG 2.1 AA violations with no pill, each pill and two pills, in either theme" | 16 pages, each with an accessibility check |
| `void-disputes.spec.ts`, "fits 320px with no WCAG 2.1 AA violations (dark)" and "(light)" | Two sign-ins and six checks: a player's half, then an organizer's |
| `breadcrumbs.spec.ts`, "Settings pages go to Settings" | Five walks up, each with the 2 second wait at Settings |

## Acceptance criteria

1. Each of these is split into tests that finish well inside 30 seconds on a busy machine: under 15 seconds each at a load of 25 to 45 on 24 cores with 2 workers.
2. Nothing they check is dropped: every page opened, every `expect`, every walk and every accessibility and sideways scroll check of the old tests is in the new ones, in the same theme, at the same size and for the same player.
3. No timeout is raised, no retry is added, no check is loosened, and `walkUp` keeps its 2 second wait.
4. No app code, helper, config or other test changes.

## Files that change

- `app/e2e/breadcrumbs.spec.ts`
- `app/e2e/matches.spec.ts`
- `app/e2e/void-disputes.spec.ts`
- This plan

## Steps

- [x] `breadcrumbs.spec.ts`, inside the same `describe`: one test, "your Insights start at Home", opens Insights and expects the steps Home and Insights. Then one test for each of the six pages under it, made in a loop at `describe` level over the same list of `[sub, name]` pairs, titled for example "your Rating history goes to your Insights, then Home". Each opens its page, expects the three steps, and expects the same walk up. Nothing in them needed Insights opened first, because each page was opened by address.
- [x] `breadcrumbs.spec.ts`: "Settings pages go to Settings" becomes one test for each of the five `[path, title]` pairs, titled for example "Profile details goes to Settings".
- [x] `matches.spec.ts`: one test for each of the eight addresses (no pill, six pills, two pills), each in dark, then in light, in the same page as now. The titles name the pill and keep "has no WCAG 2.1 AA violations" and "in either theme". Keep the `range` check before each accessibility check.
- [x] `void-disputes.spec.ts`: in the loop over the two themes, one test for the player (three checks: the dispute dialog, after the dispute, the Disputed list) and one for the organizer (three checks: Organize, the refused restore and the settle page). The organizer's test starts signed out in a new context, so it drops the code that cleared the cookies and the session. `seedVoid` sets every field that the player's half had changed. The shared `check`, theme and 320 x 640 size apply to both.
- [ ] Measure before and after side by side (see Proof), and write the times here.

## Risks

- A check lost in the move. The finder and the verifier compare the old and new tests line by line.
- Each new test signs in again, so the total work grows a little. The tests run in parallel, so the longest test matters more. The measurement gives both.
- Two tests with one title fail the run at load, so each title in a loop holds its own page.

## Decisions

- `walkUp` keeps its wait at a page with no trail. Ending early at a known tab would be faster, but it would stop checking that the tab shows no trail.
- The theme stays inside the test on Matches. Eight tests with two pages each are short enough, and 16 would sign in 16 times.
- Not fixed here, because neither is a time limit from a long test and neither cause is known: "Something went wrong" on Home once in `matches.spec.ts:104`, and the Email field in WebKit. Both are in the comment on #962.

## Proof

Before, `main` at 1ff25df0, 3 repeats, 2 workers, load 28 to 38 on 24 cores:

| Test | Times |
| --- | --- |
| breadcrumbs, Insights | 24.2s, 23.3s, 17.1s |
| matches, accessibility | 21.5s, 14.4s, 11.1s |
| void-disputes, dark | 13.0s, 6.8s, 6.4s |
| void-disputes, light | 12.7s, 6.7s, 6.2s |
| breadcrumbs, Settings | 16.9s, 16.2s, 12.6s |

The load moves the times a lot, so the comparison that counts runs both at once: copy the three files from `origin/main` to untracked `app/e2e/old-*.spec.ts`, run old and new tests in one command, then delete the copies.
