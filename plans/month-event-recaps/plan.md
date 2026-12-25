# Plan: Month and event recaps (issue #915)

**Status:** done

Risk tier: High. Low, raised for pages, a dialog and drawn pictures that a unit test cannot fully exercise, and again for more than a few files. No auth, stored data or request that changes anything.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive.
- humanizer: invoke on every new player-facing string.
- context7: invoke only for a library API the repo does not already use.
- dataviz: not applicable. Recaps are plain figures, with no chart.
- frontend-design, impeccable: not applicable. The pages reuse the season recap's tiles, sections and share card.
- Django, allauth, Celery, ninja, Expo, email and FastAPI skills: not applicable. Nothing outside `app/` and `plans/` changes.

Approval: this was an autonomous backlog run. Nobody was there to approve the plan, and Brad has not reviewed it. The wording and the choices under Decisions are open to Brad's review on the pull request. What Brad did decide, on openpickleball/backend#782 on 2026-12-24, is under Background.

Merge hold: the backend release. `get_my_month_recap` and `get_my_event_recap` are on the backend's `main` (openpickleball/backend#832) but in no release. Don't merge until a release with both is live in production. The merge freeze in the release order of frontend#954 holds it too.

## Background

- Read `plans/season-recap/plan.md` first. Every rule there holds here unless this plan says otherwise.
- `GET /api/v1/me/insights/recap/month?year=2026&month=9`: the season recap's fields plus `month`. `empty`, `sparse` (under 3 matches) or `ready`. `ratings` as in the season recap, empty unless `ready`. A format is missing more often than in a season, sometimes for good.
- `GET /api/v1/me/insights/recap/events/{code}`: the counts and `event` (`code`, `name`), with no `ratings`. `sparse` (1 match) or `ready` (from 2), never `empty`. The same 404 for an event that doesn't exist, a code that isn't one, and an event where the player has no match that counts.
- Brad's decision: 3 matches for a month, 2 for an event, ratings before and after a month once it is ready, and no ratings for an event.
- An event's name can show where a player was, and with a small event people could guess the partner. So it is off a shared picture until the player adds it.

## Decisions

- **Addresses.** `/players/[code]/insights/recap/month?month=2026-09` (`ROUTES.playerInsightsRecapMonth`) and `/players/[code]/insights/recap/events/[event]` (`ROUTES.playerInsightsRecapEvent`). Both are yours only, built as `insights/recap/+page.svelte` is: another player's page and your own preview replace the address with that player's Insights, keeping `?format=`, and ask for no recap. Page names "Month recap" and "Event recap". Trails: Home > Insights > Month recap, and Home > Insights > Event recap. Home is current in the nav on both.
- **Month picker.** A `NativeSelect` with the visible label "Month", because there are more than three choices. It lists every month from this one back to January of last year, newest first ("December 2026"), by the device's calendar: the same two years the season recap offers. The pick is kept in `?month=` with no new history entry. Anything not in the list shows this month.
- **Way in to the month recap.** A "Month recap" section on your own Insights, right after Season recap, only when this month's recap is `ready`, or else last month's: two reads at most, nothing while they are out or after a failure. Text "Your December 2026 so far, in numbers." or "Your November 2026, in numbers.", link "See your month" (so no two links on the page have the same words and different targets).
- **From a year to its months.** A ready season recap has a "Month recaps" link in its section header. Without it, a month before last month could only be reached by editing the address. For this year it opens this month, and for last year `?month=` is that December. It keeps `?format=`.
- **Way in to the event recap.** Players have no Event page, so the link is on the player's match in it: the match page's last section, "Event recap", with "Your matches at {event name}, in numbers." and the link "See your event recap". It shows only when the viewer played in the match (`viewerSide`), the match is confirmed and has an Event, and the backend says the recap is `ready`. One read, none otherwise, and nothing while it is out or after a failure. Last on the page, so it moves nothing. The section is `EventRecapLink` in `features/players`, which `features/matches` may import. Match rows stay one link to the match. The organizer's Event pages get nothing: nobody there is "you". The Simple page for checking a score gets nothing either, because its match isn't confirmed.
- **One set of words.** `season-recap.ts` keeps the season's own functions, and the tiles, cards, ratings and unlock text move to one place that takes a span: its title, its words in a sentence, its kicker and its file name part. The season's words, file names and pictures do not change.

  | | Season | Month | Event |
  | --- | --- | --- | --- |
  | Section title | Your 2026 so far | Your December 2026 so far, or Your November 2026 | the event's name ("Event recap" until it is known) |
  | Kicker | 2026 so far | December 2026 so far | One event, or the event's name when it is on |
  | Best run kicker | Best run · 2026 so far | Best run · December 2026 so far | Best run · One event, or Best run · {name} |
  | In share text | in 2026 so far | in December 2026 so far | at one event |
  | File | open-2026-... | open-2026-12-... | open-event-... |

- **An event never says "so far"**, because the app doesn't know whether the event is over.
- **The event's name on a picture.** The share dialog gets a second switch, "Show the event's name", for a card that has one. It is off at every opening, and the picture is drawn again before Share works, as for the player's name. With it: "It can show where you were." under the label, tied to the switch with `aria-describedby`. The name goes only on the picture and in the picture's description. The share text and the file name never have it, on or off. A long name is cut with an ellipsis to fit the picture.
- **Month ratings.** As in the season recap: each stored value with its own reliability level, one `DemonstrationBadge` for the section, and never a difference. Section title "Your ratings in September 2026". Labels "Before September", "First in September" and "Latest in September", because the longer form doesn't fit half the picture. So the card's kicker has the year: "Doubles · September 2026". Its description starts "Doubles rating, September 2026". Card title "Share your Doubles rating in September 2026". A missing format is left out with no word about it.
- **Which cards.** The season's rules: each figure and format has its own Share button, from 18, best run from 3 wins, close games from 5. Nothing is picked for the player.
- **Note under the figures:** the season's `RECAP_NOTE`, unchanged, on all three.
- **Not ready.**
  - Month: the season's sentences with the month's words. "You have no matches that count in December 2026 yet." "Your recap shows here after 3 matches." "OPEN has 2 matches for your December 2026 recap so far." "Play 1 more to see it." with Record a match for this month. For an earlier month, "A recap needs 3 matches." and no button.
  - Event, sparse: "OPEN has 1 match for your recap of this event." "A recap needs 2 matches." No button and no "play more", because the event may be over.
  - Event, 404: "There's no recap for this event." "A recap counts your matches in the event. Pending, disputed, voided and on hold matches are left out." It never says that the event doesn't exist, and has no Try again.
- **Copy rules from the season recap hold:** never call a recap's matches "matches that count", never name the partner, no praise, no nudges.
- **Simple view:** the pages open inside the Simple layout, as the season recap does.
- **Another account in another tab, left as it is.** A recap shows the figures of whoever the cookie signs in. If another account signs in through another tab, this tab doesn't notice until its next session read, so a recap, or its card, could hold that account's figures. The parts of your own Insights that read `me/insights/*` work this way today, the season recap and its cards included. A fix belongs to all of them at once.
- **No cookie or storage name is added.** The Privacy Policy's text on sharing pictures covers a recap of a year only, and says nothing about an event's name on a picture. The words it needs go on frontend#778, and this PR doesn't edit the policy.

## Acceptance criteria

1. Your own month page shows the figures and ratings as sent for the month in the address, and the picker changes both the page and the address with no new history entry.
2. Your own event page shows the figures as sent and the event's name, and no rating.
3. The match page links to its event's recap only under the conditions above. The Insights page links to a month only when one is ready. A ready season recap links to the months.
4. The player chooses which cards to share: each card has its own Share button and nothing is shared by itself.
5. No card, share text, file name or page text names another player.
6. The event's name is not on a picture, in its description, in the share text or in the file name unless the player turns the switch on, and then only on the picture and in its description. The switch is off again at the next opening.
7. Loading, empty (month), sparse, full, error and, for an event, not found each have a test. The error has Try again, says offline apart from a fault on our side, and puts focus on the section after a retry. An answer for another month, event or account, or one that lands after leaving, is dropped.
8. No Share button before 18 or when the birth is not known.
9. Both pages work in both themes at 320, 375 and 1280px, with no sideways scroll, nor at 200% text at 320 and 390px, by keyboard and with a screen reader (axe finds nothing).
10. The mocks answer by the backend's rules: 401, 422 for a missing or out-of-range year or month, 404, the counted matches, the states, `no-store`.
11. `pnpm api:gen` leaves no diff. The season recap's words, file names and pictures do not change.
12. `app/AGENTS.md` describes the pages. The full gate passes.

## Files that change

- `app/src/lib/api/schema/open.json` and `generated/open.d.ts`: refreshed from the backend's `main` at 1d596ee1. Besides the two operations it only changes four descriptions.
- `app/src/lib/domain/routes.ts`: the two routes. `app/src/lib/ui/app-shell/nav.ts` with `app-shell.test.ts`: Home is current on them.
- `app/src/lib/features/players/`:
  - `types.ts`: a shared base for the counts, `MonthRecap` and `EventRecap`. New `recap-services.ts`, because Home downloads `services.ts` first: `fetchMyMonthRecap`, and `fetchMyEventRecap`, which gives `null` on a 404.
  - New `recap.ts`: the shared words. `season-recap.ts`: the season's span on top of it. New `month-recap.ts` and `event-recap.ts`.
  - New `recap-view.svelte.ts`: `RecapView` and `FirstReady`, which the three recaps' views and offers extend. `season-recap-view.svelte.ts`: the season's, on top of them.
  - New `recap-body.svelte`: the figures, ratings and states, from `season-recap.svelte`, which keeps its switcher. New `month-recap.svelte`, `event-recap.svelte`, `month-recap-link.svelte`, `event-recap-link.svelte`.
  - `share-card.ts`: the optional event name on a card, the kicker cut to fit, and the period on the two-rating card. `share-card-dialog.svelte`: the second switch.
  - `own-page.ts`, `index.ts`, and the testing file for made-up recaps. Tests beside each.
- `app/src/lib/features/matches/components/match-view.svelte`: the event recap section, with a test file of its own.
- New routes `insights/recap/month/` and `insights/recap/events/[event]/` (`+page.svelte`, `+page.ts`, and the failed-read test the season page has). New `insights/recap/own-recap-page.svelte`: the frame of the three recap pages (whose page it is, the trail, loading and errors), taken out of `insights/recap/+page.svelte`, which keeps its year. `insights/+page.svelte`: the way in. `routes.test.ts`.
- `app/src/lib/mocks/handlers/season-recap.ts`: the counting and `yearRatings` take a period, and the two new handlers. Mock tests.
- New `app/e2e/month-event-recaps.spec.ts`. `breadcrumbs.spec.ts`, `large-text.spec.ts` and `a11y.test.ts`: the new pages. `read-once.spec.ts`: the new pages, and the season recap, which it didn't have. The specs that list Insights' sections in order stay as they are: on their clocks no month of the mock's is ready, so the Month recap section isn't there. The new spec checks its place.
- `app/AGENTS.md`: a bullet for the two recaps, and the Season recap, Share card, Insights, Breadcrumbs, Large text and Demonstration bullets where they list pages, sections or cards.
- This plan. `plans/season-recap/plan.md` stays as it is.

## Order of work

1. Schema and generated types. Put the backend's file in a scratch directory (`git show origin/main:openapi/openapi.json`) and run `pnpm api:pull` with `BACKEND_DIR` set to it.
2. Mocks and services, tests first.
3. Pull the shared words, view and body out of the season recap with its tests unchanged and green.
4. The month: words, page, picker, ways in.
5. The event: words, page, not found, the match page's section.
6. The event's name: card, dialog switch, picture. Then the month's rating card, checked in the real fonts for every month name.
7. e2e, `app/AGENTS.md`, the full gate, the live drive.

## Risks

- Riskiest: `share-card.ts` and `share-card-dialog.svelte` draw every live card. Compare the pictures of the existing cards before and after, pixel by pixel. A kicker that fits today must not move.
- A name turned off and then shared from the old picture. The dialog already waits for the new picture, and the event's switch must take the same path.
- "Latest in September" must fit 430px beside another label, in the real fonts.
- Months at a year's edge: in January, last month is December of last year, which is in the list.
- The fixtures' matches are in 2026, so every test that depends on "this month" fixes the clock. The mock has one counted match with an Event, so tests of a full event recap give the answer themselves.
- Insights gets one or two more reads, and the match page one. Specs that count reads may need the new one, and nothing else about them changes.
- Before the backend release both pages fail and the ways in stay hidden. The merge hold covers the pages.
- Not chosen: one page with a year, month and event switcher, because an event isn't a choice in a list the app has. A link in every match row, because a row is one link. A read on Home. Sharing several pictures at once.

## Proof

- 1, 2, 7: component, helper and view tests for each state and for late answers. 3: component tests for each condition, and e2e that records requests.
- 4, 5, 6, 8: card spec tests, dialog tests with the switch on, off, and after a reopen, and an e2e test that shares a picture with the name on and reads what the share sheet got.
- 9: e2e at the three widths in both themes with axe, and large text. 10: handler tests. 11: `api:gen` and a pixel check. 12: the gate.
- Live drive on the mock dev server: every state of both pages, both themes, the three widths, keyboard, the month picker, each new card with the event's name on and off, offline then Try again, another player's page, the preview, a player under 18, Simple view, and the match page of an event match with and without a ready recap.
- Measured on the default branch (90f5d994): `grep -rniE "month recap|event recap|show the event's name" app/src app/e2e` finds nothing, so each "absent" test sits beside a "present" one that differs in one condition. Unit tests: 1115 files, 11076 tests, all passing.
- Found by review and fixed: `read-once.spec.ts` did not have the new pages (nor the season recap), and three sentences in `app/AGENTS.md` no longer matched the code.
