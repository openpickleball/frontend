# Plan: Add a page for viewing another player's profile (issue #346)

**Status:** done

Risk tier: Medium. A new page with stateful loading, error and not-found states (behavior a unit test cannot fully exercise), a change to the shared `RatingsCard`, and more than a few files. It adds behavior and calls only endpoints that exist (`get_player`, `get_player_ratings`), with no auth, permission or schema change.

Domain skills:

- superpowers:test-driven-development: invoke.
- chrome-devtools-mcp:a11y-debugging: invoke for the live drive (keyboard and 320px checks).
- frontend-design, impeccable: not applicable because the page reuses existing components and tokens, with no new visual direction.
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is only read.

Part of epic #348. Search (#347) will link here.

## Goal

A signed-in player can open `/players/{code}` and see another player's display name, OPEN Code, initials, city and region and current ratings, showing only what the backend sends.

## Acceptance criteria

1. `ROUTES` in `app/src/lib/domain/routes.ts` has `player: '/players/[code]'`, and the comment above `ROUTES` says how a parameterized entry is used (`resolve(ROUTES.player, { code })`). A new guarded route `app/src/routes/players/[code]/` (its `+page.ts` calls `requireSession(url)`, as `matches/[code]` does) renders the page. A signed-out visit goes to sign in, as for any guarded page.
2. The page reads `GET /api/v1/players/{code}` through a new service `fetchPlayerProfile(code, { api })` in `features/players/services.ts`, typed by the generated `PlayerProfileOut`. It returns `PlayerProfile | null` (`null` on a 404) and throws an `AppError` for anything else. The code in the address is sent as typed: the backend accepts any case and form and decides. The code shown is the one the backend sent.
3. The page shows, from the response only: the display name as the `h1` (`page-title`), the OPEN Code, and the city and region. When both are present: "City, Region". When one is null, only the other. When both are null, nothing: no line, no "Hidden", no placeholder.
4. The player's initials sit where the picture will go once #273 lands, in shadcn-svelte's `Avatar` (`AvatarFallback`), added with the CLI into `src/lib/ui/avatar/` and restyled to our tokens. Initials are the first letter of the first two words of the display name the backend built ("Oren Quill" gives "OQ", "Tamsin V." gives "TV", one word gives one letter), upper case. The avatar is `aria-hidden`, because the name is right next to it.
5. Ratings come from `GET /api/v1/players/{code}/ratings` (the existing `fetchRatings`), shown with `RatingsCard` titled "Current ratings", `prominent`, so every rating shows its reliability lines and the Demonstration badge, as on the Ratings tab. A 404 on ratings (hidden, or unknown) shows the profile with no ratings section at all. A 200 with no ratings says the player has no rating yet. A ratings failure other than 404 shows RatingsCard's failed state, and the profile above it still shows.
6. `RatingsCard` gets one optional prop, `name` (the player's display name). Without it, every string is unchanged (Home and the Ratings tab do not change). With it, the loading, failed and empty texts speak about that player, not "your" ratings: "Loading ratings…", "We can't load these ratings right now. Check your connection and try again.", and "{name} doesn't have a rating yet. Ratings come from confirmed matches." No copy anywhere calls these OPEN ratings.
7. Loading: until both the profile and the ratings have settled, the page shows `LoadingState` ("Loading this player…"). A 404 or failure on the profile ends it early. So the ratings section shows only once its outcome is known, and a hidden player's never flashes. Load error (anything but a 404 on the profile): a destructive `Alert` "This player didn't load." with a short cause-neutral line and a "Try again" button that loads both again. Late answers for an earlier code are dropped (a `PlayerProfileView` class in `features/players/player-profile.svelte.ts`, modeled on `MyRatings`).
8. Unknown, malformed or inactive player (a 404 on the profile): the page shows the same not-found page as any unknown address. The not-found body of `routes/+error.svelte` moves into a shared component (`src/lib/ui/not-found/`, `NotFound`, with its `<svelte:head>` title), and both `+error.svelte` and the profile page use it, so the two cannot drift.
9. Opening your own code shows the same page. Decision: the backend already answers the owner with their own city and ratings, so the page needs no client-side special case, a link from search (#347) always lands on a profile, and `/ratings` has no name, code or city, so a redirect would drop the profile.
10. The page title is "{display name} · OPEN Pickleball" once loaded, "Player · OPEN Pickleball" before. `routes.test.ts` lists the page.
11. Usable at 320px (no horizontal scroll, long names wrap) and by keyboard (Try again and the reliability info button are reachable and work). Both themes use tokens only.
12. Mock fixtures match the backend's rules. Every fixture player stays an adult, so none keeps ratings private (the backend allows that only for a player who joined at 13 to 17). At least one made-up player keeps city and region private (`city_region_visibility` `private`), with ratings shown, so the hidden-place case runs in the mocks and e2e. A ratings 404 with a found profile is covered by the browser tests with injected calls, because the mock service worker answers API calls before an e2e `page.route` could. Change an existing fixture player only if no other test depends on the fields changed; otherwise add a new made-up player and update fixture counts. No real player data.
13. Tests: service (200 mapping, 404 null, other error throws); view class (both loads, ratings 404, late answer dropped, retry); component tests in the browser (name, code, initials, city and region in each of the four null combinations with no "Hidden" text, ratings tiles with reliability and Demonstration badge, ratings 404 hides the section, ratings empty, ratings failure, profile loading, profile error with Try again by keyboard, profile 404 shows "We couldn't find this page", no horizontal overflow at 320px); `RatingsCard` with `name`; an e2e spec on the mocks (open another player, a player with a hidden place, an inactive player's 404, and your own code) with the CSP fixture, plus the page in the axe a11y test if that test lists pages.
14. Docs: the `features/players/index.ts` header documents `fetchPlayerProfile`, `PlayerProfileView`, `PlayerProfile` (the component) and the `name` prop. `app/AGENTS.md` changes only if a line becomes false.

## Files that change

- `app/src/lib/domain/routes.ts`: `player` entry and comment.
- `app/src/routes/players/[code]/+page.ts`, `+page.svelte`: new.
- `app/src/routes/+error.svelte`: uses `NotFound` for the 404 case.
- `app/src/lib/ui/not-found/`: new (`not-found.svelte`, `index.ts`).
- `app/src/lib/ui/avatar/`: new, from `pnpm dlx shadcn-svelte@latest add avatar`, restyled.
- `app/src/lib/features/players/services.ts`, `types.ts`: `fetchPlayerProfile`, `PlayerProfile` type.
- `app/src/lib/features/players/player-profile.svelte.ts`: `PlayerProfileView`.
- `app/src/lib/features/players/player-profile.svelte`: the page body.
- `app/src/lib/features/players/ratings-card.svelte`: `name` prop.
- `app/src/lib/features/players/index.ts`: exports and doc header.
- `app/src/lib/mocks/fixtures.ts` (and any count in tests): a hidden-settings player.
- Tests next to each, `app/src/routes/routes.test.ts`, `app/e2e/players.spec.ts`.

## Order of work

1. [x] Service and type, with tests.
2. [x] `PlayerProfileView`, with tests.
3. [x] `NotFound` extracted from `+error.svelte` (existing error tests stay green).
4. [x] Avatar from the CLI, restyled.
5. [x] `RatingsCard` `name` prop, with tests.
6. [x] `PlayerProfile` component, with browser tests.
7. [x] Route, `ROUTES` entry, `routes.test.ts`.
8. [x] Mock fixture, e2e spec, a11y list.
9. [x] Docs header.

## Risks

- `RatingsCard` is shared by Home and the Ratings tab: the prop must leave their output unchanged (existing tests prove it).
- `resolve()` with a parameterized `ROUTES` entry: check `pnpm check` types it, and that no test iterates `ROUTES` resolving each entry without params.
- Changing a fixture player's privacy can break tests that read that player's city or ratings.
- shadcn's Avatar ships color classes such as `bg-muted` that collide with our tokens: restyle in the same change.
- Not chosen: a 404 from `+page.ts` with SvelteKit's `error(404)`. It would give no loading state or Try again, which the issue asks for.
- Not chosen: adopting Card (#129) in `ratings-card.svelte`. Our Card is the flat form card with a page or form title. The ratings section uses `Section`, and Card would break the one-section pattern in `app/AGENTS.md` (Layout), as #350 and #356 found for the profile page. Comment on #129.

## Proof

- Criteria 2 and 7: service and view tests.
- Criteria 3 to 6, 8 to 11: component browser tests and `RatingsCard` tests; routes test.
- Criteria 1, 12, 13: e2e spec on the mocks.
- Live drive: `pnpm dev` with mocks, sign in as a made-up player, open another player, a hidden one, an inactive one and your own code; check 320px, keyboard, both themes.
- "Phrase absent" (no "Hidden"): the page is new, so there is nothing to measure on `main`.

## Decisions

- Avatar: only `Avatar`, `AvatarImage` and `AvatarFallback` are kept from the CLI. The badge and group parts are unused. The CLI also added bits-ui's `@internationalized/date` peer to `package.json`, which the Avatar does not need, so that change was not kept.
- The hidden fixture player is Idris, with only `city_region_visibility` `private`. An earlier version also made his ratings private, which the backend allows only for a player who joined at 13 to 17, so the mock did not match the backend. Making him a minor would change his name to "Idris C." (locked `name_format`) in every match that lists him and break the rule that every fixture player is an adult, so he stays an adult with his ratings shown (he has none yet). The ratings 404 for a found profile is tested in the browser with injected calls (`player-profile.svelte.test.ts` and `player-profile-hidden-ratings.svelte.test.ts`). An e2e `page.route` override was tried and never fires, because the mock service worker answers first.
- The code is labelled "OPEN code", as the code strip on Home and Profile labels it.
- The not-found page keeps the title "We couldn't find this page | OPEN Pickleball" from `+error.svelte`, so both uses read the same.
- The place line and RatingsCard's empty line with a name use `wrap-anywhere`, not `break-words`, because a long word inside a grid otherwise widens the column past 320px.
- The page waits for both reads before it shows the profile (criterion 7). Showing the profile first made the "Current ratings" section and its loading line appear, then vanish on a ratings 404, for a hidden player.
- After Try again, focus moves to the h1 that shows once the page settles: the name, the "Player" title of an error, or the not-found title (`NotFound` takes a `headingId` for this). Try again is removed while loading, so focus would otherwise fall to the body.
- The named "Loading ratings…" line in `RatingsCard` (criterion 6) has no visible caller on the profile page now: the page waits for both reads, so `RatingsCard` never gets `loading` there. The prop stays for any later page that shows the ratings while they load.
- Focus moves after Try again only when that retry is still the page's current load. `load` and `retry` resolve `true` then, so a late answer for an earlier player moves no focus.
- `load` resolves when the page settles, not when both reads finish: at once on a profile 404 or failure. So focus after Try again moves as soon as the error or not-found page shows, and a hanging ratings read cannot pull focus back later.
- Gender division and age group (frontend#367, backend#419, ADR 0080): `PlayerProfile` also carries `genderDivision` (`mens` or `womens`) and `ageGroup` (`18+`, `35+`, `50+` or `65+`), each null when the player hides it, when it is not known, and for an age group under 18. The page shows one muted line under the name and place, "Men's division · Age group 35+", joined by a dot and wrapping at 320px. A null field leaves out its part, and two nulls leave no line, so nothing says "Hidden". The labels reuse `genderText`. In the mocks, Bea hides her gender division and Rosa hides both, and the mock store works out the age group from the birth month and year, as the backend does.
