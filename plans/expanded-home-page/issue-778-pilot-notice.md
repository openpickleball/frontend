# Plan: Match the home page and signup to the pilot notice (issue #778, Part 1)

Risk tier: Medium. This is copy only, with no logic, API or auth change. But it rewrites live public statements, `site/` has no automated tests, and one line is on the signup screen.

Domain skills: humanizer, invoke on the new copy. impeccable, not applicable because no layout, token or pattern changes. chrome-devtools-mcp, invoke for the live drive. frontend-design, not applicable because nothing is redesigned. Authentication, API, data, payments and email skills, not applicable because only one sentence on the signup screen changes.

Part 2 of #778 (Privacy Policy, Terms and the backend version constants) is a separate pull request. This one says `Refs #778`, never `Closes #778`.

Source: `PILOT.md` on `openpickleball/.github` main, merged December 19, 2026 (openpickleball/.github#69).

## Acceptance criteria

1. The home page says that accounts and matches will both be erased before the pilot opens, in Nothing to give up and in Where we are. "may be reset before launch" is gone.
2. For organizers and apps, and the first ask in Be part of it, say organizers and apps can get in touch now, and should wait for the pilot to open before they set anything up or send results.
3. No other line on the home page says that organizers or apps send results today. This covers How it works, step 1, and the last Next item, which the issue doesn't list.
4. The home page links `https://github.com/openpickleball/.github/blob/main/PILOT.md` in Nothing to give up and in For organizers and apps, in a new tab, with the hidden "(opens in a new tab)".
5. The app's signup screen 1 says that accounts and matches will be erased before the pilot opens.
6. `site/AGENTS.md`, `site/DESIGN.md`, `site/.impeccable/design.json` and `plans/expanded-home-page/plan.md` describe the new copy, and `site/AGENTS.md` says which lines to change when the pilot opens.
7. No em dash, no emoji, no competing system named, nothing called an OPEN rating in the present.

## Copy

`site/public/index.html`:

- How it works, step 1: "You record the match in the app and both teams confirm the score. Once our pilot opens, organizers and approved apps will be able to send results too, and you'll be told about each match."
- Nothing to give up, last paragraph: "Ready to start? [Sign up in the app] and record your matches. We'll erase all accounts and matches before OPEN's pilot opens, so you'll need to sign up again then. [Read the pilot notice]"
- For organizers and apps, paragraph: "OPEN asks organizers and apps for match results, never money. We'll start with a small pilot of a few leagues and apps. Get in touch now, but wait until the pilot opens to create an organizer, register an app or ask players to sign up. Anything set up earlier will be erased. [Read the pilot notice]" Then a second paragraph, which adds "once the pilot opens": "Already reporting somewhere else? Keep doing it, and send results to OPEN too once the pilot opens. No fees, no exclusivity and no contracts that lock you in."
- Where we are, Done: "App open to players. Ratings in it are demonstrations, and all accounts and matches will be erased before the pilot opens"
- Where we are, Next, last item: "Open the pilot, with the first leagues and apps sending real results"
- Be part of it, first ask: "**Run events or an app?** Get in touch now about sending match results once our pilot opens."

The Done items "Organizer tools to run events, upload results and settle disputes" and "APIs for approved apps..." stay: they say what is built, as `ROADMAP.md` does. The screenshots' captions stay for the same reason.

Two more lines stay, by the user's decision after review. The tagline "Send your matches. Pay nothing." is a slogan that the next paragraph qualifies. "Your matches stay, shown as "Private player"" in Your data is yours describes how account deletion works, and the page already says everything is erased before the pilot. Part 2 covers the policies.

`app/src/lib/features/auth/components/signup-account-step.svelte`, a second `CardDescription` under the first: "We'll erase all accounts and matches before OPEN's pilot opens, so you'll need to sign up again then."

## Files that change

- `site/public/index.html`, `site/AGENTS.md`, `site/DESIGN.md`, `site/.impeccable/design.json` (the list of text links)
- `app/src/lib/features/auth/components/signup-account-step.svelte` and `signup-form.svelte.test.ts`
- `plans/expanded-home-page/plan.md`: its copy blocks, Decision 4 and a new decision
- this file

## Order of work

1. App: add a failing test to `describe('SignupForm, screen 1')` for the sentence, then the sentence. Commit.
2. Site: the copy, using the existing link classes. Commit.
3. Docs: the four records. Commit.
4. Full gate, then the live drive.

## Risks

- The riskiest part is a false public promise, so each line is checked against `PILOT.md` by hand. `PILOT.md` can change during the comment period.
- Merging publishes nothing on its own. `open-sites` must be deployed for openpb.org, and the app needs a `v*` tag. Both are maintainer steps, needed before the announcement. GitHub Pages does publish on merge.
- PR #779 edits a nearby list in For organizers and apps and the same docs. Expect a small conflict for whichever merges second.
- #639 still owns the present-tense copy once an approved app sends its first match.
- Not done: no notice for players who already have an account (openpickleball/backend#711 emails them), no change to status.openpb.org, no change to the Tally form.

## Proof

- Criterion 5: the new component test, seen failing first.
- Criteria 1 to 4: `pnpm build` in `site/`, then read the served page's text: the old phrases are gone, and both links answer 200 and open in a new tab.
- Live drive: the changed site sections at 320, 768 and 1440 wide, in black and ivory, plus reduced motion, and signup screen 1 at 320 and 1440 in both themes. `scrollWidth` never exceeds the window.
- Criterion 7: search the added lines.
- Gate with Node 26, in `app/`: api:gen with no diff, format:check, lint, check, test:coverage, build, check:build, e2e, e2e:pwa. In `site/`: build.

Measured on `origin/main` at 68834f70: `git grep -nE "before launch|upload results in the app|Send us your match" -- site/public` finds the four lines the issue names (754, 766, 977, 1047), and `git grep -ni erase -- app/src/lib/features/auth/components/signup*` finds nothing.
