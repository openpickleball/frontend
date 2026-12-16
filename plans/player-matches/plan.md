# Player matches

**Status:** active

## Goal

A player's match list lives under the player, the same shape as Insights, so the headers agree across the app.

The rule: an avatar profile header means "you are on a player's page". A plain page title means "you are looking at a thing" (a match, Notifications, Settings).

Today `/matches` shows the compact `ProfileHeader` with the name only, while Insights shows it with the place and gender line. A match page has a plain title. That mix is the inconsistency this plan removes.

## Routes

- `/players/[code]/matches` is new. It is `PlayerProfile` with `detail` and `pageOwner`, like the Insights pages. Same compact header (avatar, name as the h1, place and gender line).
- Trail: your own page is Home › Matches. Another player's is Players › {name} › Matches.
- Your own view (`yours`): everything `/matches` has today. The Filter popover with Format and Status (including Needs you), the Demonstration badge rules, and rows that link to match pages.
- Another player's view, and your own with `?preview=1`: their matches from `GET players/{code}/matches`, which follows their match history setting. Format filter only, no status pills, rows are not links. Until step 2, these addresses replace themselves with that player's profile (`/players/{code}`, keeping `?preview=1`).
- `/matches` redirects to `/players/{me}/matches`, keeping `?show=` and `?format=`. The bell and the Needs you row link to the new address directly. Old links still work through the redirect.
- `/matches/[code]` stays, with a plain title. Its trail becomes Home › Matches › {match}, with Matches linking to the new address.
- `isCurrent`: Home on your own matches list, Players on another player's and in the preview.

## Steps

- [x] PR 1 (frontend#734), your own view: the route, the `/matches` redirect, trails, `isCurrent`, the Needs you links, "All matches" on Home, the match page trail. Write the rule into `app/AGENTS.md` (Layout), and update the Matches paragraphs there. Update tests and e2e (`e2e/breadcrumbs.spec.ts`).
- [ ] PR 2, another player's view and the preview: their list with a Format filter. The backend needs a `format` filter on `GET players/{code}/matches` first, so open that issue in the backend before this step. Rows are not links.
- [ ] PR 3, optional: an "All matches" link on public profiles (`PlayerMatches` with `cap` and `allHref`).

## Decisions

- 2026-12-16 (maintainer, from discussion): the rule above, and moving the list under the player.
- 2026-12-16 (maintainer, from discussion): ship your own view first. Mock both views.
- 2026-12-16 (recommended, to confirm): "All matches" on other players' profiles waits for PR 3. Until then the list has no link from a public profile.
- 2026-12-16 (recommended, to confirm): the redirect is client side (the app is static), once the player's code is known. A signed-in player with no player yet stays on the page that asks for one.
- 2026-12-16 (maintainer, from discussion): step 1 builds only your own list. Another player's list and your own preview go to the profile until step 2. Your own view reads only `GET me/matches`, as `/matches` did.
- 2026-12-16 (maintainer, from discussion): step 2 waits for the backend `format` filter on `GET players/{code}/matches`, so the filter narrows before paging. No browser-side filter.
- 2026-12-16 (maintainer, from discussion): step 2 drops the "N matches" count beside the Filter button at 320px, where it crowds the header. The range line at the foot of the list gives the count.
- 2026-12-16: the redirect from `/matches` is client side (the app is static) and replaces the history entry, so Back does not loop. A player with no player profile yet stays on `/matches`.

## Open questions

- Step 2: how should `PlayerProfile` pick its sections by owner, so your own view never reads the public feed?
