# Thank players for a match

**Status:** done. The switch below, `PILOT_OPEN`, was removed on 2026-12-25 (see `plans/pilot-rating/`), so the thanks always shows.

Plan for issue #912. Risk tier: Medium. It changes what a player reads after sending a match, in two views and in the offline toast, and #911 builds on the setting it adds. With the setting off nothing changes, and component tests in a real browser cover the setting on.

Domain skills: context7 is not applicable, because no new library API is used. Impeccable and frontend-design are not applicable, because it is one line of text in parts that exist. The accessibility skill is not applicable, because the criteria below name the checks. Copy skills are not applicable, because the issue gives the words.

## Goal

A player who has just sent a match is thanked for helping to build OPEN. This shows once OPEN's pilot opens. Until then one setting keeps it off, and players see exactly what they see today. #911 ("Pilot rating") uses the same setting.

## Acceptance criteria

1. One setting, `PILOT_OPEN` in `app/src/lib/pilot.ts`, is `false`, and a test pins it. The file imports nothing. `ui`, `domain`, `features` and `routes` may all import it, and a test proves that with the real ESLint config.
2. The setting is off in every build, also in dev and in e2e with the API mocks. No environment variable, address or stored value turns it on.
3. Setting off: the standard view's toast is "Match recorded", Simple view's ending has only its title, the line about who will check the score and "See the match", and the offline toast is "Your match was sent" or "2 matches were sent". No existing test or e2e spec changes to pass.
4. Setting on, standard view: after a match is sent the toast is "Match submitted. Thanks for helping build OPEN.", and the app still opens the match's page.
5. Setting on, Simple view: the "Match sent" page also says "Thanks for helping build OPEN.", above the line that says who will be asked to check the score, which stays.
6. Setting on, a match that waited offline: once it is sent the toast is "Your match was sent. Thanks for helping build OPEN.", or "2 matches were sent. Thanks for helping build OPEN.", with View as today.
7. No thanks when nothing was sent, with the setting on: a match saved on the device, a refused match (duplicate or 422), a player who says it is the match already on OPEN, and the question about the same teams before its answer. A match sent after "Yes, we played again" is sent, so it gets the thanks.
8. Corrections, confirmations, settles and an organizer's matches keep their own messages.
9. No text says or suggests that the match counts yet.
10. Setting on, screen reader: the toasts are in Sonner's polite live region. In Simple view focus goes to the h1 as today, and the h1's accessible description is the thanks, so it is read with the title. With the setting off the h1 has no description.
11. Setting on, at 320px with 200% text: each toast, with and without View, keeps its text and button inside its shape and on a 320 x 568 screen, and the Simple page does not scroll sideways.
12. `app/AGENTS.md` says where the setting is, how code and tests use it and how to turn it on. `site/AGENTS.md` and `plans/frontend-v1/proposal.md` section 3 point to it.

## Files that change

- `app/src/lib/pilot.ts` (new): `export const PILOT_OPEN: boolean = false;` with a short comment. The `boolean` type keeps both branches checked.
- `app/src/lib/pilot.test.ts` (new): pins `false`, and says in the failure message what to do when the pilot opens.
- `app/src/boundaries.test.ts`: `ui`, `domain`, a feature and a route may import `#lib/pilot.js`, linted with `real`. No ESLint change is needed: a file in no element is open to all.
- `app/src/lib/features/record-match/thanks.ts` (new), exported from its `index.ts`: `MATCH_THANKS` ("Thanks for helping build OPEN.", or null while the setting is off) and `withThanks(text)`, which gives `text` alone or `text`, a period and the thanks.
- `app/src/routes/record/+page.svelte`: the toast in `recorded`.
- `app/src/routes/+layout.svelte`: both toasts in `announceSent` through `withThanks`.
- `app/src/lib/ui/simple/simple-done.svelte` and `simple-page.svelte`: `SimpleDone` takes an optional `thanks` line, shown first under the title, and gives its id to `SimplePage`, which puts it on the h1 as `aria-describedby`. Neither reads the setting.
- `app/src/lib/features/simple-view/simple-record.svelte`: passes `MATCH_THANKS` to the `sent` ending only.
- Tests, below. Docs: `app/AGENTS.md`, `site/AGENTS.md`, `plans/frontend-v1/proposal.md`.

Not changed: `RecordForm`, the offline queue, the mocks, the e2e specs, openpb.org and the policy pages (no new storage name).

## Order of work

1. The setting, its test and the import rule test.
2. `thanks.ts`, the standard toast and its tests.
3. Simple view and its tests.
4. The offline toast and its tests.
5. Docs.

## Risks

- **It shows too early.** Every reader goes through one constant that a test pins, and the off state is tested with the real constant, not a mock.
- **#911 needs it in `ui` and `domain`.** The file is in no layer, so all of them can read it. It must keep importing nothing.
- **A longer toast at large text.** Measured with View and without at 320 x 568 and 200% text. If it doesn't fit, stop: the words are the issue's.
- **First download.** Home and Sign in are near their size budgets. `pnpm check:size` must pass.

## Decisions

- **The setting is a constant that a test pins**, as `SIMPLE_VIEW_RELEASED` is, and not an environment variable. The words must change in the same release as the other pilot lines, which are in code, so a second place to switch would only let them differ.
- **It is not on in mock builds.** Simple view was, because it was a new part of the app to try. This one changes words that dev and e2e check today, so they must keep testing what players get. Tests of the pilot's words mock `#lib/pilot.js`.
- **A match that waited offline gets the thanks once it is sent.** The player did the same helpful thing, "Match saved on this device" didn't thank them because nothing was sent then, and this toast is the only word they get when it is. The queue announces only what the backend recorded: a refused match, a question and "it is the same match" announce nothing. Several matches sent together get one toast, so one thanks.
- **In Simple view the thanks describes the h1**, and is not a live region. The page moves focus to the h1, and a live region would talk over it.
- **The e2e specs keep "Match recorded" as text**, not through the setting, so they prove that the setting off changes nothing. The change that turns it on updates those lines. A full e2e run with the setting on failed only at the two "Match recorded" lines in `e2e/record.spec.ts`. The offline specs look for "Your match was sent", which the new text still holds.

## Proof

Tests with the setting on are in files of their own, with `vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }))`, because the words are worked out as the module loads. Load heavy modules at the top of the file ("Tests on a busy machine" in `app/AGENTS.md`).

- `pilot.test.ts`, `boundaries.test.ts`: 1, 2.
- `routes/record/page-thanks.svelte.test.ts` (on) and `page-thanks-off.svelte.test.ts` (off): the real page with the form replaced by a stand-in that hands over its callbacks, as `page-simple-fix.svelte.test.ts` does. Sent gives the one toast and opens the match, queued gives only the saved toast, same gives no toast. 3, 4, 7.
- `features/simple-view/simple-record-thanks.svelte.test.ts` (on): sent, sent after Yes, saved offline, duplicate, 422, same match, singles and doubles lines, focus and description of the h1. The off state is in `simple-record-thanks-off.svelte.test.ts`. 3, 5, 7, 10.
- `features/simple-view/simple-record-thanks-narrow.svelte.test.ts` (on): 320px, 200% text. 11.
- `routes/root-layout-sent-thanks.svelte.test.ts` (on) and `root-layout-sent.svelte.test.ts` (off): drive `offlineQueue` with a stand-in send, for one match, two matches, and one that is refused. 3, 6, 7.
- `routes/toaster-thanks.svelte.test.ts`: the toasts are in an `aria-live="polite"` region, and fit at 320 x 568 with 200% text, with and without View. 10, 11.
- Live drive: `pnpm dev` with `PUBLIC_API_MOCK=all`. Setting off: the words of today in both views. Setting on, by an edit that is not committed and is put back: both views, offline then online, saved offline, a refused match and the same match, at 320px with 200% text in both themes.

Measured on `main`: `grep -rin "helping build\|Match submitted" app/src app/e2e app/e2e-pwa site/public` finds nothing, so no old text can be mistaken for the new one.
