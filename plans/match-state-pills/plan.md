# Match state pills

**Status:** active

## Goal

On Matches, a player can list only the matches in the states they care about: waiting for the other team, disputed, on hold, confirmed or voided. The backend decides which matches are in each state (`GET /api/v1/me/matches`, openpickleball/backend#407), so the app never works out match state itself. This is Part 1 of frontend#335. Part 2, one tag per match, waits for a backend decision on an exclusive `viewer_state` field, so the issue stays open.

## Steps

- [x] Mock the page with the state options and get it approved (two rounds: single-select pills, then multi-select chips).
- [x] Add shadcn-svelte's toggle-group with the CLI and restyle it to our tokens (`src/lib/ui/toggle`, `src/lib/ui/toggle-group`).
- [x] `listMyMatches(states, offset)`, with `show` once per state, and a mock handler and store method with made-up data.
- [x] Show switch (All matches, Needs you) above the status chips, with Clear. Keep the chips in the address and when paging.
- [x] Component tests and e2e, keyboard included. Check 320, 375 and 1280 in both themes.
- [x] Open a follow-up to move Needs you, the nav badge and Home to the backend's `show=needs-you` together (frontend#387).
- [ ] Part 2: one tag per match, once the backend has `viewer_state` (frontend#335).

## Decisions

- **Multi-select chips.** The states are toggle chips under All matches: Waiting, Disputed, On hold, Confirmed and Voided, in that order. Any number can be on, and a match in any of them is listed, as the backend's repeatable `show` param does. No chip on lists every match. A Clear link shows when a chip is on, and moves focus to the first chip once it goes. Each chip is a button with `aria-pressed`, from Bits UI's ToggleGroup (shadcn-svelte's toggle-group). The arrow keys move between chips, and Space or Enter presses one. A chip that is on is filled and shows a check, so the state never rests on color alone. The chips are 44px tall and wrap at 320px and 375px.
- **Option A for Needs you.** A two-option Segmented control, "All matches" and "Needs you N", sits above the chips. The chips show only under All matches. The alternative was a "N matches need you" link row above the chips, with no switch. It was turned down because Needs you would disappear at 0 and going back to all matches is less obvious.
- **Needs you is the app's own list.** It keeps reading `needsYou` (awaiting confirmation plus holds the player's side has not vouched for), so the option, the nav badge and Home always show the same count. The backend's `show=needs-you` differs for holds a team already vouched for at another level and for an organizer member's holds on matches they did not play in. frontend#387 switches all three to the backend together.
- **The backend's `on-hold`.** The On hold chip lists every held match that is not voided, whoever may vouch for it, as the backend defines it. So a held match can be under On hold and not under Needs you.
- **Old links turn on one chip.** `?show=disputed` and `?show=on-hold` turn on that one chip. The address holds every chip that is on as a repeated `show`, in chip order (`?show=disputed&show=on-hold`). Unknown values are ignored. `?show=needs-you` opens Needs you, with no chips.
- **All matches with no chip on** still reads the player's history (`GET players/{code}/matches`), as before, so nothing changes for the plain page.
- **Labels.** "Waiting" is the short chip label, which wraps well at 320px. The page title and the list name join the chips with "or", such as "Matches, Disputed or On hold". With no match in the chosen states the page says "No matches are disputed or on hold" and offers "See all matches".
- **Counts.** Only Needs you shows a count. A count per chip would cost one request per state.
- **CLI changes left out.** The shadcn-svelte CLI downgraded `tailwind-variants` and added `@internationalized/date`. Both were reverted: toggle-group needs neither. Its spacing variant, sizes and `style` attribute were dropped, because the chips use one size, wrap with `gap-2`, and the content security policy allows no `style` attributes.
