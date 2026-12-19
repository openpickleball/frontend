# Log in with OPEN: the consent page (issue #520)

**Status:** done

Risk tier: High. It decides which platform may act on a player's identity, and it changes where sign-in sends a player afterwards.

Domain skills: superpowers:test-driven-development (invoke), chrome-devtools-mcp:a11y-debugging (invoke for the live drive). frontend-design and impeccable (not applicable: the page reuses the bare account layout, Button, Alert and LoadingState).

## Goal

A platform sends a player to OPEN to link their account. The player sees who asks and for what, allows it or not, and lands back on the platform.

## What is true today

Read from the backend at `v0.1.3` and `main` (ADR 0115, ADR 0116).

- The platform sends the browser to `/oauth/authorize/?...` on the app's own host, which the backend serves. A signed-in player goes on to `/link/consent?request={handle}`. One who already allowed the same scopes skips the page.
- A player who is signed out, hasn't passed two-factor, or has new agreements to accept goes to `/account/login?next=/oauth/authorize/?...`. The handle doesn't exist yet at that point.
- The app's sign-in would break that in two ways:
  - After signing in, `goAfterSignIn` opens `next` with the app's own router. `/oauth/authorize/` is not a page of the app, so the player gets "not found".
  - A player who is signed in, and only has agreements to accept, is sent Home from the sign-in page, and `next` is lost.
- `GET me/link-requests/{handle}` gives the application's name, its owner (an organizer with its OPEN Code and name, or a platform with neither), the scopes with the backend's descriptions, and when it ends. `POST .../approve` and `.../deny` answer `redirect_to` and work once. A request lives 10 minutes.
- Another account's, an ended, a used and an unknown request are the same 404. Approve can answer 403 `link_not_allowed` with one of two messages: no player yet, or a profile that can't be shared. Deny still works then.
- These calls take only the browser session, with CSRF. The app's API client already works that way.

## Acceptance criteria

1. `/link/consent?request=...` needs a signed-in player, has no nav, like the account pages, and shows: the application's name, who runs it (the organizer's name and OPEN Code, or "It's a partner platform. OPEN doesn't run it."), each scope's description exactly as the backend sends it, and which OPEN player is signed in.
2. "Allow" and "Don't allow" each send once, with a busy state, and then take the browser to `redirect_to`, replacing the page in the history. The app opens it only if it is an `https` address, in every browser the app supports, Safari before 18 included. Anything else shows an error, and never one that invites a second answer. If the browser is still on the page after a few seconds, for example because the link opened another app, the page says "Your answer was sent. Go back to the app you came from.", with no buttons.
3. A 404, a missing `request` and a used request say: "This request has ended. Go back to the app you came from and start again." No button is left that would fail.
4. A 403 `link_not_allowed` shows the backend's message, with "Don't allow" still there and "Allow" gone. For an account with no player, there is also a link to Home, where the profile is created. Nothing about age is written.
5. A lost connection, a 429 and a server error say what to do, keep both buttons and change nothing. If a retry then answers 404, the page says the request may already have been answered.
6. After signing in or signing up with `next` at `/oauth/authorize/`, the browser loads that address from the server. Every other `next` works as today, and `next` still can't leave the site.
7. A signed-in player who is sent to sign in with that `next` gets a page that says "Continue linking your account", with one Continue button, instead of Home. The agreements notice shows above it as on every page. The app never goes on by itself there, so the two sides can't send a player back and forth. The page says: "An app asked to link to your OPEN account. If you allowed it before, you go straight back to it. If not, we ask you first." If the browser is still there a few seconds after Continue, Continue works again.
8. If the account needs two-factor that isn't set up, that page says so and links to set it up.
9. Switching account, or signing out, on the consent page shows nothing of the earlier request.
10. The handle and the authorize address are never logged, stored, cached by the service worker, or sent to the feedback form.
11. Works at 320px with long names, with the keyboard alone, in both themes, with no WCAG 2.1 AA violation.
12. Next to the signed-in player's name on the consent page is "Not you?" with a Sign out control, which still warns about unsent matches. After signing out there, the player reads "You're signed out. Go back to the app you came from and start again." They aren't sent to sign in with the old request in `next`, because a request belongs to the account that opened it, and the handle leaves the address. Signing out sends no answer. A session that expires by itself still goes to sign in with `next`. Sign out waits while an answer is out.
13. `/link/continue` shows the same player line and Sign out. After signing out there, the player goes to sign in with the same authorize address in `next`, because that address belongs to no account. Sign out is held while the browser leaves, and Continue while signing out.
14. If the backend didn't confirm a sign out, both pages say: "We couldn't confirm that you're signed out. Check your connection, then try again before you go back to the app.", with a button that tries again. The app doesn't bring the session back on this device, but after a reload a session the backend still has shows again. Also, `/link/continue` doesn't go on to sign in.

## Design

- **Routes:** `/link/consent` and `/link/continue`, both bare and guarded. A new feature, `features/linking`, holds the service functions and the two pages.
- **Sign-in:** `goAfterSignIn` loads the page from the server for the exact path `/oauth/authorize/` only. `redirectFor` sends a signed-in player with that `next` to `/link/continue`.
- **Not you? Sign out:** `SignOutButton` takes `onsignedout`, which says where to go instead of Sign in. The consent page goes to its own address without `request`, in place of the old one in the history. The guard lets a signed-out player stay there only when the address has no `request`, and the page then says "You're signed out." So there is no third route, and an expired session, which still has `request`, goes to sign in with `next`.
- **A sign out that may have failed:** `SignOutButton` tells `onsignedout` whether the backend confirmed it. The consent page still drops `request` from its address. Both pages then show `SignOutUnsure` as an error, with focus on it. Everywhere else, Sign out works as before.
- **Leaving:** both pages use `leave`, which loads the address and then waits 5 seconds. The wait stops when the page goes away. On a slow connection the notice can show while the platform is still loading, and the platform then opens as usual. Opening the address is apart from the call that sends the answer, so a fault there can't look like a failed answer.
- **The skip link:** "Skip to content" replaces the history entry instead of adding one (`data-sveltekit-replacestate`), on every page. Otherwise an answer or a sign out would replace only the newest entry, and the request or the authorize address would stay behind it. `main` gets `tabindex="-1"` when the link is pressed, because without it a second use left focus on the link, and loses it as soon as focus moves on. It must not keep it: a click on plain text would then move the Tab order to the top of the content, and in Safari, which does not focus a clicked button, popovers and dialogs could not give focus back. No other link on the two pages points at the same page.
- **No link request in an earlier history entry:** an address holds one when it is `/link/consent` with a `request`, or when its `next` is the authorize address or one of the two link pages (`holdsLinkAddress` in `features/auth/guard.ts`). Leaving such a page inside the app replaces its entry. Sign-in does it in `goAfterSignIn`. The root layout sets `data-sveltekit-replacestate` around the shell for every link, and its toasts and the terms notice's Sign out follow the same rule. The guard's own redirects already replace the entry.
- **The dev server** sends `/oauth/` to the local backend, as it does `/api` and `/_allauth`.
- **Service worker:** it already leaves `/oauth/` alone, and it caches only the build's own files. A test fixes both for the two new addresses.
- **The mock** gets the three operations, with made-up platforms and the backend's sharing rule (`apps/players/sharing.py`: an active account, with a stored birth date of 13 or more), and a stand-in for `/oauth/authorize/` in tests.

## Order of work

1. [x] Sign-in's return to `/oauth/authorize/`, and `/link/continue`.
2. [x] Mock and service functions.
3. [x] The consent page.
4. [x] `e2e/`: allow, don't allow, ended, not allowed, and signed out first. Docs in `app/AGENTS.md`.
5. [x] The findings of five reviews: criteria 13 and 14, and the changes to 1, 2, 7 and 12.

Each step: failing tests, committed red, then the code.

## Risks

- **Sign-in is shared by everyone.** The change is limited to one exact path, and the existing sign-in tests must pass unchanged.
- **An open redirect.** `next` never leaves the site, and `redirect_to` comes only from the backend, which matches it to an address a moderator reviewed.
- **Allowing without meaning to.** Nothing is sent before a press of "Allow", and neither button has focus when the page opens.

## Not in this change

- Seeing and removing connected apps (#277, `plans/connected-apps/`). The consent page doesn't say that a player can remove an app.
- The Privacy Policy. It describes linking "once there are partner apps", but it doesn't yet say that OPEN remembers which app a player allowed, for what and when, and that the page is then skipped. That text has its own issue, #643, and no app may link players before it is published (see Decisions). `plans/privacy-policy-v21/plan.md` adds it, in Version 21.
- A session that ends on `/link/continue` with an address over 2048 characters. Signing in again then leads Home, and the player starts again from the platform.
- Password reset and the links in emails, which lose `next`, as for every page.

## Decisions

- 2026-12-12: the project owner approved this plan, the page with a Continue button included.
- 2026-12-12: the project owner chose to build #277 (seeing and removing linked apps) right after this one.
- 2026-12-12, during the build: `next` at the authorize address may be up to 8190 characters, the longest request line the backend answers. Every other `next` keeps the 2048 limit. The backend takes a `state` of 500 characters, which is up to 6000 once encoded, and over the old limit the player would have landed on Home with no word.
- 2026-12-12, during the build: the links between Sign in, Create account and Check your email carry `next` when it is the authorize address. Without that, criterion 6 fails for a player who signs up. Any other `next` is dropped there, as before. The password reset pages and the links in emails still lose every `next`. Carrying it there would mean storing the address, which criterion 10 rules out.
- 2026-12-12: the project owner approved a change to one committed test file, `app/src/lib/mocks/link-requests.test.ts`: its `signIn` helper signs the last account out first. The mock has one session at a time and refuses a second sign-in, so two tests checked the wrong account. No assertion changed.
- 2026-12-12: the project owner chose "Not you? Sign out" (criterion 12), because a page with no nav gives a player on the wrong account no other way out.
- 2026-12-13: the project owner approved five changes to committed tests.
  - `link-requests.test.ts`, "a profile that cannot be shared", and `e2e/link-consent.spec.ts`, "an account that may not link can only turn it down": a player whose birth date was removed, not one aged 13 to 17, whom the backend lets link.
  - `continue-linking.svelte.test.ts`, "waits for the player, and never goes on by itself": exactly one Continue, not exactly one button, because the page gets Sign out.
  - `link-consent.svelte.test.ts` and `e2e/link-consent.spec.ts`, line 75: "It is run by a platform." became "It's a partner platform. OPEN doesn't run it."
- 2026-12-13: the project owner decided that the Privacy Policy's text on remembered consent comes with #277, and that no app may link players before it is published.
- 2026-12-13: the age note for a player aged 13 to 17 says "Other players can't see your age until you turn 18.", because a partner app they allow can read it (`plans/player-age/plan.md`).
- 2026-12-13: sign-in replaces the history entry only when `next` leads to linking, not for every `next`. Existing sign-in tests fix the plain `goto` for other pages, and those addresses hold nothing to hide.
- 2026-12-13: links that leave a page with a link request replace its entry too, "Create your profile", "Set up two-factor" and the sign-in page's links included. Back then no longer returns to the request, and the player starts again from the platform.
- 2026-12-13: the Privacy Policy's text on remembered consent moved from #277 to its own issue, #643, because a merge under `site/` goes live at once. No app may link players until that text is live.

## Proof

- **The corrected test still catches the defect.** With the production code of `cd3b08af`, before the mock had link requests, 14 of its 14 tests fail: `TypeError: Cannot read properties of undefined (reading 'platform')`, and `Tests  14 failed (14)`. Against the finished mock, each of its two corrected tests also fails when the behavior it checks is taken out: a request open to any account gives `expected 200 to be 404`, and no two-factor check gives the wrong refusal. Restored, `Tests  14 passed (14)`.
- **Tests first.** Step 1: 38 tests and 3 files failed before the code. Step 2: 15 tests and 2 files. Step 3: 3 tests and 2 files. Step 4: 8 of the 11 flows in `e2e/link-consent.spec.ts` failed without the consent page. That file was committed after the page, because the later steps of each flow could not run before it. The service worker tests passed from the start: it already left these addresses alone.
- **Gate, 2026-12-13, based on `3b10ec4d`:** format, lint, check, build, the build without mocks and its check, `e2e:pwa` (6 passed) and `e2e` (516 passed) are green. `pnpm test` has 5658 passed and 1 failed: "says the figures are demonstration ones, and never calls them OPEN rankings" in `rankings-page.svelte.test.ts`. It fails the same way on a clean `origin/main` on this machine, first at `2e2b2ad6`, and passes in CI. The open Filter popover covers the button that the test clicks.
- **Live drive, 2026-12-13,** with the mock build in Chromium at Pixel 7, 320px and 1280x720, in both themes, by touch and by keyboard. It covered every criterion and failure path: ended, used and missing requests, both refusals, a lost connection, a limit and a server error on each call, double presses, an answer lost and then retried, four addresses that aren't `https`, Back, signing out while a call is out, an expired session, a password, a two-factor code and a full sign-up, terms to accept, and nine crafted `next` values. No check found a defect in the pages, and axe found no WCAG 2.1 AA violation.
- **Review round, tests first, 2026-12-13.** The five approved changes: both refusal tests failed against the old mock, which approved a removed birth date, and both wording tests against the old text. The Continue test passes on the old page, and fails when the page goes on by itself (`loadPage` called once) and when it has two Continue buttons. Of the new and changed tests for the fixes, 38 unit and component tests and 4 flows in `e2e/` failed first, each for the fault it describes.
- **Review round, gate, based on `3b10ec4d`:** format, lint, check, both builds, the check for mocks, `e2e:pwa` (6 passed) and `e2e` (519 passed) are green, with no backend running. `pnpm test` has 5698 passed and the same 1 failed (issue 632, accepted as known).
- **Review round, live drive,** in the same sizes and themes: both answers with no `URL.parse`, a platform that answers with no page, a slow one, a sign out lost and then refused on both pages, a second player who goes on with the same address, Continue that never leaves, held buttons, an expired session with an answer out, players aged 15 and with no birth date, and Settings' own Sign out. It found no fault in the pages, and axe found no WCAG 2.1 AA violation.
- **Skip link fix, 2026-12-13, based on `9eef909d`.** All 6 tests in `e2e/link-skip-link.spec.ts` failed first: Back reached the request after Allow, Don't allow and Sign out, and the authorize address after Continue and Sign out, and focus stayed on the link. With only the history change, the focus test still failed. The gate has `e2e:pwa` 6 passed, `e2e` 526 passed, and `pnpm test` 5735 passed with the same 1 failed (issue 632). Everything else is green. The live drive used the skip link by keyboard before each way off both pages, in the same sizes and themes, went back and reloaded: no earlier entry held either address. Focus and scrolling also work on Home, Settings, Matches and Record a match, where a typed score stays. The review round's drive, run again, found nothing new.
- **Focus and leftover addresses, 2026-12-13, based on `6baea8dd`.** 34 tests failed first: 13 in `link-address.test.ts`, 17 of 18 in `e2e/link-history.spec.ts` (the other one checks that other pages keep their entry) and 4 in `e2e/skip-link-focus.spec.ts`. The gate has `e2e:pwa` 6 passed, `e2e` 549 passed, and `pnpm test` 5829 passed with the same 1 failed (issue 632). Everything else is green. The live drive had 186 checks and no failure, in the same sizes and themes. It signed in by password, with two-factor, after an expired session and by way of Create account, signed out, then went back and reloaded: no earlier entry held a request or the authorize address. Safari was not tested. Its case is imitated in Chromium, by moving focus as Safari does before the click.
- **What the app can't clear.** The address stays in the browser's own list of visited pages, in an entry the player leaves by typing another address or opening a bookmark, and ahead of the player (Forward) after they press Back on such a page. A tab left open on such a page keeps it too. The backend still answers a request only for the account that opened it.
- **Seen and left.** Before the page's `no-referrer` tag applies, a few requests to OPEN's own host carry the handle in `Referer`. That host already gets it in the page's own address. The platform gets no `Referer`. Sign-in's own requests to OPEN's host can carry the authorize address in `Referer` in the same way. A page framed by another site is protected only by the session cookie's SameSite setting, because a static site can't send `frame-ancestors`. For an account that must set up two-factor, the layout's toast says the same as `/link/continue`, and at 320px it covers that page's Sign out until it closes. The updated terms notice above both pages has its own Sign out, which works as on every other page: it goes to sign in without the authorize address, and doesn't say when the sign out failed. Criteria 12 to 14 are about "Not you? Sign out".
