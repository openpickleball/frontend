# Phone nav menu

**Status:** done

## Goal

Below 1024px the tab bar had five tabs, and six for an organizer member, which was tight at 320px. More places are coming (Settings in frontend#390, notifications in frontend#340). The tab bar now keeps the four places players use most and a Menu that holds the rest. From 1024px the side nav stays as it was (frontend#386).

## Steps

- [x] Mocks at 320 and 375, black and ivory, for a player and an organizer member, menu closed and open, approved by the maintainer
- [x] Add shadcn-svelte's Sheet with the CLI and restyle it to our tokens
- [x] Tab bar: Home, Record, Matches, Ratings and Menu, for every player
- [x] Menu sheet with the pages that have no tab and the help links
- [x] Unit, component and e2e tests, and app/AGENTS.md
- [x] #390 Add Settings to the menu and the side nav, after Profile

## Decisions

- **The sheet opens from the bottom.** Menu is at the bottom right, so the sheet opens next to the thumb, and our dialogs are already bottom sheets below 768px. A side sheet from the left, like the Sidebar's own phone drawer, was mocked and not chosen.
- **The Sheet comes from shadcn-svelte**, added with the CLI (`src/lib/ui/sheet/`). The CLI's button changes were reverted, and it adds no dependency. Its slide animations needed tw-animate-css, so the sheet and overlay only fade in with `animate-fade-in`, which reduced motion turns off. The close button is a 44px ghost icon button, like the theme toggle.
- **Menu contents and order.** Title "Menu". Then a nav named "More" with the pages that have no tab, in side nav order: Players, Events for an organizer member, then Profile. Then a "Help" group: Send feedback, Help for players, Help for organizers (organizer members only) and Help for partners. The rows reuse the Sidebar menu parts, so they look like the side nav. `TAB_ITEMS` and `menuItems()` in `nav.ts` split `navItems()`, so a page is in exactly one place on a phone.
- **Players moves from the tab bar into the menu, and Profile from the top bar into the menu.** frontend#347 merged first, with Players as the fifth tab and Profile as an icon link in the top bar. frontend#386 asks for Players and Profile in the menu, and the approved mocks show the top bar with only the wordmark and the theme toggle, so the top bar's Profile link is gone.
- **One Profile row, no Settings row.** Profile is the settings page today. Settings gets its own page and its own row in frontend#390.
- #390, maintainer, approved from mocks: Settings is a row after Profile, in the menu sheet and in the side nav from `lg`, with the Lucide `Settings` icon. The order is Players, Events for an organizer member, Profile, Settings. The tab bar is unchanged. Menu looks current on Settings and on the settings pages that stayed under `/profile/*` and `/account/sessions`, and Profile does not (`isCurrent` in `nav.ts`).
- **Menu looks current** (semibold, no letter spacing, a heavier icon, like a current tab) when the current page is in the menu: Players and player profiles, Profile and its settings pages, including `/account/sessions`, and Events. It is a button, so this is for the eye only. Inside the sheet, the current row has the pill and `aria-current="page"`.
- **Focus.** Opening the sheet moves focus to its first row, and focus stays inside the sheet. Escape, the close button and the overlay close it and give focus back to Menu. Choosing a page closes it. A help email link leaves it open.
