# Simple view

**Status:** done (#764 releases Simple view to players)

Epic: frontend#757. Pieces: #758 (switch, layout and large parts), then #759 to #763 (Home, Check a score, Record a match, Find a player, Get help) in any order, then #764 (accessibility check, and turning it on for players).

## Goal

Some players find the app hard to read, or find too many choices on each screen. Simple view is an option for them: bigger text, bigger buttons and fewer choices. It is free, off by default, kept on the device, and can be turned off at any time without losing anything.

In Simple view a player can see their rating, check a score, record a match (singles or doubles, with every rule the standard form has), find a player and get help, without the standard view. Insights, charts, organizer tools and account settings stay in the standard view, one button away.

## The design

The prototype is `design/simple-view.html` (open it through the `design` entry in `.claude/launch.json`, at `/design/simple-view.html`). It has three options. **Option A, "Big buttons", was chosen** (the maintainer, 2026-12-19). Options B ("One step at a time") and C ("Same app, larger") are in the prototype for the record only and are not being built.

Option A: Home shows the player's rating, then every task as one labeled button. A score waiting to be checked comes first. Every other page starts with "Back to Home". The prototype's own text is a starting point, not the final copy: the issues list where it falls short (the reliability wording, `canCorrect`, offline, private players, and more).

## Steps

- [x] #758: the prototype in `design/`, this plan, the release flag, the stored choice, the Display section in Settings, the "Simple view is on" page, the Simple layout and the shared large parts.
- [x] #759: Simple Home.
- [x] #760: Check a score.
- [x] #761: Record a match.
- [x] #762: Find a player.
- [x] #763: Get help.
- [x] #764: accessibility check, end-to-end tests of every task, then set `SIMPLE_VIEW_RELEASED` to `true`, add the Account menu item and the note on Home, all in one pull request (`plans/simple-view/764-accessibility.md`). Players get it with the next frontend release, which waits for the backend release that serves `separate_from`.
- [x] #988: remove the Account menu item (`plans/simple-view/988-account-menu-item.md`).

## How the pieces fit (for #759 to #764)

All of this lands in #758. Read `plans/simple-view/758-switch-and-layout.md` for the detail.

- **The release flag** is one constant, `SIMPLE_VIEW_RELEASED` in `app/src/lib/features/simple-view/flag.ts`. #764 set it to `true`, and a test pins it. Code never reads it directly: it reads `simpleViewOffered` from the same file, which is `true` when the flag is on, and also in a build with the API mocks on (`pnpm dev` with `PUBLIC_API_MOCK=all` or `missing`, and `pnpm e2e`). An `off` build, which is every build players get, offers it only once the flag is on. So players see nothing before #764, while every piece can be driven and tested end to end with the mocks.
- **Whether Simple view is showing** is `simpleView.active` (`app/src/lib/features/simple-view/simple-view.svelte.ts`): offered and turned on on this device. Every Simple page checks this one value, never the flag or the storage.
- **A page that has a Simple version** renders it from its own route when `simpleView.active` is true, at the same address, so a link from an email or a push opens the Simple page:

  ```svelte
  {#if simpleView.active}<SimpleX />{:else}<StandardX />{/if}
  ```

  Home (#759) was the first exception: it reads `simpleView.active` once, when it mounts, and never swaps. `turnOff()` clears the choice before the app leaves the page, so a branch that follows it live would mount the standard page for the length of the navigation. Home can do this because its view can't change while it is open: turning Simple view off from Home goes to Settings, and turning it on opens another page. The rule is general: a route with a Simple and a standard version whose Simple page renders `UseStandardView` reads the view once when it mounts, as Home and the Simple player page (`/players/[code]`, #762) do; only a page without it may branch live, such as the match page and Find a player (`/players`). `plans/simple-view/759-home.md` (Departures) has the detail, including how Home keeps a scroll position for each view.

  A page with no Simple version needs nothing: it opens as the standard page, inside the Simple layout, under the large "Back to Home" button.
- **The Simple layout** (`AppShell` with `simple`, in `app/src/lib/ui/app-shell/`) is turned on by the root layout. The layout changes only the chrome, so it never mounts the page again on the switch. The Simple layout has the OPEN mark at the top, one column, no tab bar, side nav or bell, and a "Back to Home" button at the top of every page except Home. The site footer stays, for the source code link the license asks for. The account pages, the link pages and the invite pages keep their bare standard layout. A page with a Simple version of its own (the match page, #760) swaps its content on the switch, so that page is mounted again.
- **The large parts** are in `app/src/lib/ui/simple/`: the page wrapper with its 1.375rem body text, the large button, the choice, the text field, the error, the notice and the "done" page. Build Simple pages from them.
- **Turning it off** from a Simple page is the shared `UseStandardView` part in `app/src/lib/features/simple-view/` (a large "Use the standard view" button, on the "Simple view is on" page, on Home (#759) and on the Simple player page (#762)). It calls `simpleView.turnOff()`, which goes to Settings with "Simple view is off. You can turn it on again here."
- **Tests** turn Simple view on in two ways. Component and unit tests get it offered by default now that the flag is on (older tests still mock the flag module with `simpleViewOffered: true`, which does the same; a test of the not-offered case mocks `simpleViewOffered: false`), then set the choice with `simpleView.turnOn()` or by writing the storage name before the module loads. End-to-end tests run a mock build, where it is offered already: turn it on with the switch in Settings, or put `simple-view` = `on` in `localStorage` with `page.addInitScript` before the page loads.

## Decisions

- **Option A** (2026-12-19, the maintainer). B is slow for a short task and needs the most new code. C still has many choices, and every new page would need checking at two sizes.
- **Kept on the device, like the theme** (2026-12-19). No backend work. A player turns it on once per device. The choice is `localStorage` `simple-view` = `on`, and turning it off removes the name. It survives a sign out, as the theme does.
- **A link to a page Simple view does not have** opens the standard page with a large "Back to Home" button, which goes to the Simple Home. Simple view stays on. A link to a page Simple view has opens the Simple one (2026-12-19).
- **Players find Simple view in two places**: Settings and a note on Home they can dismiss (2026-12-27, #988). From #764 until then there was a third, the Account menu.
- **Simple view records every kind of match** the standard form does, behind "Other rules" (2026-12-19, #761).
- **Policy wording is batched** (2026-12-20, the maintainer): feature pull requests don't edit the Privacy Policy or the Terms. A new storage name is posted as a comment on frontend#778, and the weekly policy pull request adds it.
- **Mock builds offer Simple view before the release** (#758). See the flag above. A build players get never does until the flag is on.
- **A held match opens the standard match page** in the Simple layout (2026-12-20, #760), not a Simple vouch page: the standard page already explains the hold and that a vouch can't be undone. So does every match the Simple page does not check.
- **The Simple match page names no submitter** (2026-12-20, #760): `MatchOut` has none. Its source line names the event, the club or the app that sent the match, and the status sentence says who confirmed it.
- **Recent players come from the player's own matches** (2026-12-21, #761): the first page of `GET me/matches` with every state, newest first, each player once, at most 6. A player with no code (private, deleted or inactive) can't be sent, so is left out. No new read or storage.
- **The rules line sits at the top of the Simple record form** (2026-12-21, #761), above "When did you play?", with "Other rules" right under it, so a player sees what is chosen before filling anything in.
- **The Simple record form starts with three games** (2026-12-21, #761), as the prototype did, and drops empty ones at the end on "Check the match". A form with only empty games is not a draft, so Simple Home does not offer to finish it.
- **Standard pages keep their own sizes** in the Simple layout (#758). Only Simple pages, through the large parts' page wrapper, set the 1.375rem body text, so a standard page opened from a link looks as it always does, under the large "Back to Home".
- **Find a player searches on a button** (#762): Search (or Enter) sends the text, never typing, and shows no rankings, format or area picks. The text is kept in the address as `?q=`, so Back from a player's page shows the same search. A short text, nobody found and every failure show at the field, with focus there.
- **A Simple result shows only the Doubles rating** (#762), where the backend sent one. A player found by whole OPEN code has no rating in the result, because the lookup reads the profile only; their page shows it one tap later, rather than a second request per search.
- **Your own code in Find a player is the preview** (#762), as on the standard player page: the route's `pageOwner` decides, and the Simple page says "This is your profile as other players see it." with no compare sentence.
- **The Simple code message says what to try next** (#762): "No player has that OPEN code. Check the code, or search by name." The standard page keeps its shorter sentence.
- **Get help is a Simple page only** (#763): `/help` opens while Simple view is showing and sends the standard view to Settings, which has Help and about. It has no standard version, so it needs no branch on the view.
- **The copy result stays until a later press settles** (#763): "Email address copied" on the button when it works, and "We couldn't copy the address. Write it down instead." under the buttons when the browser refuses or has no clipboard, with the label kept so a second press tries again. Only the latest press's result shows, and each result is new content in the one status region that is always in the page, so a repeated result is read out again. Nothing times out.
- **Get help's answers take the app's own words** (#763): the Demonstration answer ends with `DEMONSTRATION_TEXT`, and the reliability answer uses `LEVEL_LABELS` and `LEVEL_MEANINGS` (#576), not the prototype's wording, with an intro a test keeps in step with `RATING_TERMS`.
- **#764 was first planned as two pull requests** (2026-12-21, the maintainer), then one: later the same day the maintainer chose to turn Simple view on in it ("turn them on now"), so the plan below for a second pull request is replaced. The first plan was: Simple view is turned on only once #758 to #763 have all merged. #761 merged while part one was open, and part one merged it in. Part one checks every Simple page (keyboard, focus, live regions, 7:1 text, 3:1 parts, 200% text at 320, 390 and 1280px), fixes what it found, and adds the end-to-end tests of every task, Record a match included; `e2e/simple-record-match.spec.ts` checks the Simple record form. Simple view stays off in it. The turn-on pull request sets `SIMPLE_VIEW_RELEASED`, shows the Settings switch to everyone, and adds the Account menu item and the Home note (its storage name goes to frontend#778), once the backend release that serves `separate_from` is in production.
- **Simple chrome and the ring are stronger than the standard ones** (#764). The Simple layout's footer text is `text-muted` (7:1) and its links and the OPEN mark are 44px high, and a Simple page's reliability ring draws its empty parts in `faint` (3:1) through `ReliabilityMeter`'s `strong`. The standard footer, top bar and ring do not change.
- **Simple Home's waiting notice is a live region** (#764): an always-present `role="status"` region wraps it, so it is read out when the Needs you list arrives after the h1 took focus. Focus stays on the h1.
- **Standard pages on a Simple task's path reflow at 200% text** (#764): Settings' switch rows wrap the switch under the label, and a match's tag wraps inside the column. Other standard pages that scroll sideways at 200% text (Insights' format picker, Notifications, Profile details) go to frontend#829.
- **The Account menu has no "Simple view" item** (2026-12-27, #988). #764 added one right after Settings, in the phone's sheet and the side nav's menu, and #988 removed it. Both menus read Settings, Send feedback, the separator, Sign out.
- **The Home note shows once per device** (2026-12-21, #764): "Want bigger text and buttons?", with "Turn on Simple view" and "No thanks", above the profile on the player's own Home only. No thanks, or turning Simple view on anywhere, stores `simple-view-note` = `dismissed`, so it never comes back on that device, even after Simple view is turned off. The storage name's Privacy Policy wording goes to frontend#778.
