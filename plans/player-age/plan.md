# Player age (issue #560)

**Status:** done

Risk tier: Medium. The code change is small, but it shows an exact age and changes what the Privacy Policy promises.

Domain skills: superpowers:test-driven-development (invoke), humanizer rules for the policy text (apply by hand), frontend-design and impeccable (not applicable: one line of text changes, no new pattern), claude-api (not applicable).

## Goal

A player's profile shows their age instead of an age group, as the backend sends it. The Privacy Policy says so before the backend starts sending it (backend ADR 0132).

## What is true today

- Backend `v0.1.3` and older send `age_group` (`18+`, `35+`, `50+`, `65+`) and no `age`. Backend `main` sends `age` in whole years and `age_group` as `50+` or null. Both fields follow `age_group_visibility`, and both are null under 18 for every viewer, the player included.
- `get_player` is the only read in the app that carries either field. Search, rankings and lists carry neither, and must not (ADR 0132).
- The policy says other players "never see" your "exact age", and that partner apps will never see your gender division. Backend `main` changes both: a platform may read the age and gender division of a player who links their account and allows it (`eligibility:read`).
- The app has no page for linking an account to a platform (#520), and OPEN has no partner apps.

## Acceptance criteria

1. A profile shows "Man · Age 42" (or "Age 42" alone, or the gender alone) from the `age` the backend sends. With no age it leaves no gap and no placeholder.
2. No age group shows anywhere in the app, "50+" included. The app uses it for nothing.
3. Against a backend that sends no `age`, the profile loads and shows no age. It never falls back to a band.
4. The app never works out an age. No list, search result or ranking shows one.
5. Profile visibility calls the setting "Age". Its note says what others see, and for a player aged 13 to 17 that other players can't see their age until they turn 18.
6. The Privacy Policy is version 17. It says who sees an age and from when, that the setting hides it, that someone who checks often could learn the birth month and year, and that no one sees the age of a player under 18 on a profile.
7. The policy's partner section says a platform will see a player's age and gender division only when the player links their account and allows it, whatever the OPEN privacy settings say, players aged 13 to 17 included. It no longer says partners never see the gender division.
8. Nothing else in the policy contradicts 6 and 7: "How we use it", "Your choices", and the section on players aged 13 to 17 agree.

## Design

**App copy**

| Where | Text |
| --- | --- |
| Under a player's name | `Man · Age 42` |
| Setting | `Age` |
| Note, adult | `Your age in years, never your birth month or year.` |
| Note, aged 13 to 17 | `Other players can't see your age until you turn 18. This choice applies from then.` (changed with #520) |

**Files**

- `app/src/lib/api/schema/open.json` and `generated/`: a snapshot of backend `main`, at a commit named in the commit message. #606 also moved the snapshot, so this one was taken again after #606 merged.
- `features/players/types.ts`, `services.ts`, `profile-copy.ts`, `player-profile.svelte`, `profile-header.svelte` (comment), `index.ts` (comment), `settings.ts`: `ageGroup: string | null` becomes `age: number | null`, read as `dto.age ?? null`.
- `mocks/player-rules.ts` and `store.ts`: the mock sends `age` and the `50+` group as the backend works them out.
- `site/public/privacy/index.html`: version 17.

**Policy text** (the facts that must be in it, in plain words)

- *Birth month and year:* you, and staff with access to personal data. OPEN never shows them to other players. What you give us says they are used for the age on your profile and, once there are partner apps, for the age an app you allow uses to check which events you can enter. The gender division line says the same about events.
- *Age:* other signed-in players see your age in years on your profile while your age setting allows it. Nobody sees it there before you turn 18. It changes at the end of your birth month (the last day, or March 1 in a common year for a player born in February of a leap year), so someone who checks your profile often could learn your birth month and year.
- *Partner apps:* an app will see your age and gender division only if you link your OPEN account to it and allow that, so it can check which events you can enter. Your OPEN privacy settings don't change this. It includes players aged 13 to 17. Removing the app stops it from reading them again, but it keeps what it has already read. OPEN never sends an app the birth month and year, but one that checks the age often could work them out, so they are not listed under what apps will never see (both from ADR 0132).

## Order of work

1. Snapshot from backend `main`, in one commit with the mocks and the test data its new fields need, so the app passes its checks before the age work starts. Taken again after #606 merged.
2. Failing tests, then the app change.
3. The policy, read whole for contradictions.

## Existing tests that change

Tests that pin the old band text or the "Age group" name: `profile-copy.test.ts`, `settings.test.ts`, `services.test.ts`, `player-profile.test.ts`, `player-profile.svelte.test.ts`, `profile-header.svelte.test.ts`, `privacy-gender-age.svelte.test.ts`, `privacy-locks.svelte.test.ts`, `privacy-search.svelte.test.ts`, `mocks/age-group.test.ts`, `mocks/fixtures.test.ts`, `mocks/integration.test.ts`, `e2e/players.spec.ts`, `e2e/profile.spec.ts`, and the `player-profile-*` fixtures that set `ageGroup`. Each changes only the field, the name or the band text. What it proves stays.

The snapshot also makes fields required that the app does not use (`sent_by_app`, `void_dispute`). Test data that spells out a whole match gains them, and no assertion changes: `domain/mappers.test.ts` and `domain/win-by-cap.test.ts`.

## Risks

- **Release order.** The policy goes live when this merges. The backend release must come after it, and must also move `PRIVACY_POLICY_VERSION` to 17. The app release comes after the backend. Between the merge and the two releases, the policy says players see an age while production still shows a band. ADR 0132 accepts that by putting the policy first.
- **The policy's own promise.** It says OPEN emails players before a change that matters to them takes effect. Nothing in the code sends that email, so a person has to.
- The snapshot brings API that this change does not use, such as disputing an organizer's void. Its new notification kind, `match_void_disputed`, reads as "Something changed. Open it to see what." until it gets its own words, as `match_voided` does since #606.

## Not in this change

- The page where a player allows a platform to read their age (#520). Done there on 2026-12-13: the app's note no longer says "Nobody sees your age until you turn 18", because a player aged 13 to 17 can let a partner app read their age. It now says "Other players can't see your age until you turn 18."
- Disputing an organizer's void.
- Any use of the `50+` group.

## Decisions

- 2026-12-12: the project owner approved this plan, the partner wording in the same policy version included, and showing no age group, `50+` included.
- 2026-12-12: the project owner chose that version 17 takes effect the day it merges. The date in the policy is the merge date, so check it again before merging. Players have to be emailed before that, which the project owner does by hand.

## Proof

Run on 2026-12-12. The gate ran on top of `main` with #606 merged and the API snapshot from backend `23439392`. The red run and the drive came before that, with the snapshot from `f9dcb991`, and the rebase changed nothing this work shows.

- The new and changed tests failed first (33 unit and component tests, 8 in `e2e/profile.spec.ts`, and `e2e/players.spec.ts`, which could not load without the mock's `shownAge`), then passed with no edit to them.
- `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test` (5185), `pnpm build`, `PUBLIC_API_MOCK=off pnpm build && pnpm check:build` and `pnpm e2e` (478) pass.
- The mock build was driven in Chromium at Pixel 7, 320px and 1280x720, in both themes. A profile shows "Man · Age 47", "Age 31" alone, "Woman" alone, or no line. The Insights, Rating history and Partners headers show the same line. Turning Age off hides it from another player and not from the owner, and turning it on brings it back. A player aged 13 to 17 sees no age on their own profile, with the setting off or on. An answer with an old `35+` group and no `age` shows the gender alone. Search, rankings and partner rows show no age. Nothing scrolled sideways on the pages measured.
- `pnpm build` in `site/`, then the policy at phone and desktop widths in both themes.
