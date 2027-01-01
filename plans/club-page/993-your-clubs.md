# Plan: Your clubs on Home (issue #993, PR 10)

Risk tier: Medium. It adds a section to two stateful pages (Home and Simple Home), with a read, a retry and focus to get right. It changes no API contract, no permission and no data.

Domain skills: none apply. Svelte, the shared parts and the copy rules are covered by `app/AGENTS.md` and `app/src/lib/features/clubs/AGENTS.md`.

Plan approval: approved ahead for this run by the maintainer, as long as it stays within `plans/club-page/plan.md` (decision 5a and Simple view).

## Acceptance criteria

1. Standard Home ends with a "Your clubs" section, after Recent matches, when the player is in at least one club. Each club is one row in the order sent (the home club first), with its name, its place when it has one, "Home club" on the home club only, and a link to `/clubs/{code}`.
2. With no club, Home and Simple Home show nothing about clubs: no title, no line, no empty text.
3. It shows on the player's own Home only: never on `/players/{code}` (also not in the preview of your own), and nothing asks for `GET me/clubs` there.
4. Simple Home has one large link per club right after Find a player and before Get help. It has the club's name, and "Your home club" or "Your club" under it. Exactly one button on the page stays filled.
5. Nothing jumps. On both pages the clubs load with the rest of the page, and the page shows once both are in. Back to either page still returns to the kept position.
6. A failed read hides nothing else and never reads as "no clubs". Both pages say that the clubs couldn't be loaded, with Try again. During Try again the message stays and the button is busy. Afterwards focus is on the clubs, or on the page's title when there are none, or stays on the button when it failed again. Leaving the page meanwhile moves no focus.
7. `GET me/clubs` goes out once as Home or Simple Home opens, and again on each visit, so a join or a leave shows on the next visit.
8. At 320px with 200% text neither page scrolls sideways, also with a long one-word club name, in both themes.
9. An admin who isn't a member of a club doesn't see it here, because the list is the memberships, not `session.clubs`.

## Files that change

- `app/src/lib/features/clubs/my-clubs.svelte.ts` (new): `MyClubs`. `status` (`idle`, `loading`, `ready`, `error`), `clubs: MyClub[]`, `errorKind`, `load(code: string | null)`, `retry()`, `cancel()`. It fits `ProfileSection`. A late answer is dropped (a run counter, as `OwnInsightView` does). `load` clears what it had and never rejects. `retry` keeps `error` until the answer, so the message stays. `retry` resolves false when its answer was dropped. Its read is `myMemberships`, and a test can give its own. `OwnInsightView` isn't used because its retry goes back to `loading`.
- `app/src/lib/features/clubs/components/club-row.svelte` (new): the linked row that `clubs-section.svelte` draws today (name, place, chevron), with an `href` and an optional quiet note after the name. `clubs-section.svelte` uses it, with no change to what it shows.
- `app/src/lib/features/clubs/components/your-clubs.svelte` (new): `YourClubs`, the `Section`. Takes the `MyClubs`. Renders nothing for `idle`, `loading` or an empty list. `ListUnread` from `features/organizer` for a failure, with `loadFailedText(kind, 'your clubs')`, and the updated terms' message when they held it.
- `app/src/lib/features/clubs/index.ts`: export `YourClubs`, `MyClubs`, and the words Simple Home needs.
- `app/src/routes/+page.svelte`: a `MyClubs` in `combineSections(feed, clubs)`, and `<YourClubs>` after `PlayerMatches`, inside the element that sets `rendered`.
- `app/src/lib/features/simple-view/simple-home.svelte`: a `clubs` prop (a `MyClubs` unless a test gives its own). It loads with the ratings in an effect keyed on the code. The ratings' loading state stays until both are in, and `ready` waits for both. The buttons under it wait too. They showed before the ratings until now, and the ratings pushed them down (a layout shift of 0.12 to 0.53, when 0.1 is the most a page may have). The links are `SimpleButton`s with an icon and two lines of label. A failure is `SimpleError` and a Try again `SimpleButton`, where the links would be.
- `app/src/lib/features/clubs/memberships.ts` and `your-clubs-copy.ts` (new): `myMemberships` and the words of a row, out of `services.ts` and `copy.ts`, which re-export `myMemberships` and `placeOf`. The words of this section are here, not in `copy.ts`. Home would otherwise download the strings and calls of every club page. For the same reason `list-unread.svelte` has its own "Try again".
- `app/src/lib/features/simple-view/index.ts`: `loadSimpleHome` in place of `SimpleHome`. Home loads it with `Late`, only in Simple view, with a loading state. When it can't load, `SimpleHomeProblem` (`simple-home-problem.svelte`, new) shows in its place. It looks like Simple Home's own error: the message, a filled Try again and Use the standard view. It comes with the page, so it needs nothing more from the network. The message stays and the button is busy during Try again. `+page.svelte` has no reload or unmount guard of its own, because `Late` has it.
- `app/src/lib/ui/late/late.svelte.ts`: `retry()` still reloads the page after a second failure with a connection, but only while the address is the one where the player pressed and no navigation is under way. It holds for every part that loads with `Late`, not only Home.
- `app/src/lib/ui/simple/simple-button.svelte`: `busy`, which puts the spinner in the icon's place at the icon's size. Both Try again buttons (the clubs' and `SimpleHomeProblem`'s) have the `rotate-cw` icon all the time, so neither grows while busy, also at 320px with 200% text.
- `app/vite.config.ts`: the parts of a list row (`src/lib/ui/item/`) in one file, for the first download.
- `app/src/lib/features/matches/components/player-matches.svelte`: `followed`, so the matches have no line under them when Your clubs comes after.
- Tests, and the docs: the two `AGENTS.md` files and `plans/club-page/plan.md` (Phase 8, by the coordinator).

`features/simple-view` may import `features/clubs`: no feature that clubs uses imports simple-view.

## Order of work

1. `MyClubs` with its unit tests.
2. `club-row.svelte`, taken out of `clubs-section.svelte`, whose tests stay as they are.
3. `YourClubs` with component tests, then Home.
4. Simple Home with component tests. Its existing tests render it with no backend, so they get a `MyClubs` that answers with no clubs.
5. e2e, then the gate and the live drive.

## Risks

- **First download.** Home has a budget of 228 KB (`scripts/check-size.mjs`), and it now imports from `features/clubs`. Only what it uses may come in. Look at `pnpm check:size` before and after, on a `PUBLIC_API_MOCK=off` build. Don't raise the limit without returning `BLOCKED`. As built: 226.8 KB before, and 245.1 KB with the plain imports. The two small files brought it to 231.2 KB, still over, so Simple Home, which only a player in Simple view needs, now loads when it is needed. That gave 226.9 KB, and 228.2 KB with `SimpleHomeProblem`. The parts of a list row were a tiny file each, so they are now one file, which makes no page larger and takes 1 KB off Home: 227.2 KB. The icon, and the guard in `Late`, bring it to 227.4 KB.
- **Focus after Try again.** `ListUnread` calls `onretried` when it is gone, also when the player left the page. Then nothing may take focus.
- **Home waits for one more read.** It goes out at the same time as the others. In exchange, nothing moves.
- **Another account.** `GET me/clubs` answers for whoever the cookie signs in, as `GET me/matches` on the same page does. The app drops both when its own account changes.

Chosen not to do: no count, no "See all", no Join or Create a club here, no pictures (the Clubs rows on Organize have none either), nothing stored, and no clubs on another player's profile (decision 6a).

## Proof

| Criterion          | Test                                                                                                                                                                                                             |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1, 2, 6            | `your-clubs.svelte.test.ts`: order, place, Home club once, links, empty, each failure, Try again to clubs, to none, to failure, and after an unmount                                                             |
| 2, 4, 5, 6         | `simple-home-clubs.svelte.test.ts`: the same for the links, their place, one filled button, the loading state until both are in, `ready`                                                                         |
| 5, 6, late answers | `my-clubs.test.ts`                                                                                                                                                                                               |
| 1, 2, 3, 7, 9      | `e2e/your-clubs.spec.ts`: join a club, see it on Home and open it, leave it and it is gone. Simple Home too. None in the preview, with no request. An admin who isn't a member has none. Back keeps the position |
| 5                  | `e2e/steady-loading.spec.ts`: Home and Simple Home, with no club and with three, the clubs last and the ratings last                                                                                             |
| 7                  | `e2e/read-once.spec.ts`: Home, if the file's helper allows it                                                                                                                                                    |
| 8                  | `e2e/large-text.spec.ts`: both pages at 320px with the long club name                                                                                                                                            |
| 6, leaving         | `late.test.ts`, `e2e/simple-view-load-failed.spec.ts` and `e2e/simple-view-load-leaving.spec.ts`: a second failure reloads only the page the player is still on                                                  |
| 6, busy button     | `home-simple-view-busy.svelte.test.ts` and `home-simple-view-busy-large-text.svelte.test.ts`: the same height idle and busy                                                                                      |
| accessibility      | `e2e/a11y.test.ts`: both pages with clubs, in both themes                                                                                                                                                        |

The live drive shows both pages with no club, one club and several with a home club, at 390px and 1280px, in both themes, and a failed read with Try again.

Measured on the default branch: the full unit suite passes at 94f82821 (1235 files, 13029 tests). Tamsin Vale, the e2e player, is in no club in the mocks (`CLUB_MEMBERS` in `fixtures.ts`), so today's Home tests see no clubs. `GET /api/v1/me/clubs` is in the app's schema copy with `club`, `name`, `city`, `region`, `picture` and `home_club`.
