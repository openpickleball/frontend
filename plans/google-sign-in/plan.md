# Plan: Let players sign in with Google (issue #766)

**Status:** active. Brad approved this plan on 2026-12-24, with the live test at Google and the comment on #778.

Risk tier: High. Auth is a forced High: this turns on a new way to sign in and to create an account.

Domain skills:

- superpowers:test-driven-development: invoke.
- django-allauth: invoke, for the headless `browser` client's behavior (read only, the backend does not change).
- chrome-devtools-mcp:a11y-debugging: not applicable because e2e checks axe, large text and keyboard use.
- frontend-design, impeccable, dataviz: not applicable because Google's branding rules decide how the button looks.
- django, django-ninja-api, django-celery: not applicable because no backend code changes.

## Background

The shared parts are built and off (`plans/provider-sign-in/`, #765 and #849). The backend has Google since openpickleball/backend#177 (its PR 831, on `main` at 23d22638, not released), off until `GOOGLE_LOGIN_ENABLED` is on with both credentials. Its rules are in backend ADR 0151, and the setup is in its `docs/social-login.md`.

So merging this changes nothing a player sees. The button shows only once the backend's config lists Google too. From this change on, Sign in, Create account, Password and security and the reset page read that config in production. A backend with no `socialaccount` key gives none, which is tested already.

## Acceptance criteria

1. "Continue with Google" shows on Sign in and Create account, and Google in Sign-in accounts on Password and security, only when the backend's config lists `google` with a redirect flow. With Google off, or when the config can't be read, nothing new shows.
2. The built app's policy has `form-action 'self' https://accounts.google.com`, and nothing else in it changes.
3. The button follows Google's branding rules: Google's own standard color G, served by the app, never stretched or recolored, on Google's light or dark button colors, with the text "Continue with Google". It is at least 44px high, wraps at 200% text at 320px, and passes axe in both themes.
4. `error=rate_limited` has its own words, for a sign-in, a connect and a player who is signed in. They say to wait a minute. The value is never shown.
5. A doubled return, such as a reload, gets `error=unknown` while the other one may have signed the player in. The backend sends that address with no `next`. It has no `error_process` when the session was replaced (`_overtaken` in its `apps/accounts/social_urls.py`), and `error_process=login` when only the login's state was used up (allauth). The app treats both the same. So the page the player was going to is lost: they land on Home, or on plain Sign in. Carrying it would need a backend change. A signed-in player is told first that they are signed in, never that it failed. A player who looks signed out is checked again when they press "Go to sign in", and goes on if they are signed in by then: to `next` when the address has one, as after other failures, and Home otherwise. If a sign-up waits for its details by then, this page shows Finish creating your account instead, with `next` kept, the `error` gone from the address and the history entry replaced, because Sign in has no way to that sign-up. A code or an email that waits, with no sign-up beside it, opens Sign in as before.
6. No page tells a player with no password that they sign in with their email address, or that a password signs them in: Profile details, the email change (its form, the wait for the link and the cancel), the page after an email change, Your data, and the two questions that turn two-factor off (the app and the last passkey). An account with a password reads the words of today.
7. The delete account dialog's list of what goes has the connected sign-in accounts.
8. No text says that an email address is taken, or that Google signs in to an existing account by its address. Finish creating your account already says to sign in first and then connect. That stays.
9. The Privacy Policy wording is a comment on #778. The policy page is not edited here (`site/AGENTS.md`), though the issue's text asks for it.

Not possible before Google is on, so the issue stays open for it (`Refs #766`):

- A real sign-up, sign-in and connect, in a browser and in the installed app on a real iPhone and a real Android phone.
- A sign-in that waits too long or is sent twice, with the real Google.

## Files that change

Under `app/`:

- `src/lib/features/auth/providers.ts`: the entry `{ id: 'google', origins: ['https://accounts.google.com'] }`. `src/csp.ts` reads it and needs no change.
- `static/img/google-g.png` (new): the G from Google's official bundle (`signin-assets.zip`, "Android + Web", PNG @4x, no text), 80 x 80 on a transparent background. Only the button behind the G is left out. See Decisions for how it was made.
- `src/routes/layout.css`: three tokens with Google's published colors, light and dark: fill `#ffffff` and `#131314`, edge `#747775` and `#8e918f`, text `#1f1f1f` and `#e3e3e3`.
- `src/lib/features/auth/components/provider-buttons.svelte`: the logo and the colors for Google. Any other provider keeps the outline button. The spinner takes the logo's place while the page leaves.
- `src/lib/features/auth/provider-errors.ts`: the words below.
- `src/lib/features/auth/components/provider-callback.svelte`: "Go to sign in" reads the session again first when the code is `unknown`, and shows a sign-up that waits.
- `src/lib/features/players/profile-details.svelte`, `src/lib/features/auth/components/verify-email.svelte`, `src/lib/features/auth/components/delete-account-dialog.svelte`, `src/lib/features/players/email-change.svelte.ts`, `email-change-form.svelte` and `email-change-pending.svelte` beside it, `src/lib/features/players/your-data.svelte`, `src/lib/features/auth/components/passkey-settings.svelte`, `two-factor-settings.svelte` beside it: the words below.
- Tests beside each, `src/csp.test.ts`, `src/lib/features/auth/providers.test.ts`, `provider-sign-in.test.ts` (`knownProviderIds`), `e2e/provider-sign-in.spec.ts`, and `e2e/helpers.ts` (a Google screen, so `a11y.test.ts` and `large-text.spec.ts` cover it).
- `README.md` (how to see the button with the mocks, and with a local backend) and `AGENTS.md` (the bullet on sign-in with a provider: Google is in the list, `rate_limited`, the logo).

Also `README.md` at the root, in License: the Google logo is Google's. `plans/provider-sign-in/plan.md`: a pointer here.

## Words

| Where | Words |
| --- | --- |
| `rate_limited`, sign-in | "Too many sign-ins right now." "Wait a minute, then try again. You can also sign in another way." |
| `rate_limited`, connect | "Nothing was connected." "There were too many tries. Wait a minute, then start again from Password and security." |
| `rate_limited`, signed in | "Too many tries right now." "You're still signed in to OPEN. Wait a minute, then try again." |
| `unknown`, signed in | "You're signed in to OPEN." "Something went wrong on the way back, or it took too long. If you were connecting an account, check in Password and security whether it worked." |
| Profile details, no password | "We send emails about your account to this address." |
| Email changed, no password | "We now send emails about your account to this address." |
| Email change, the same address, no password | "That's your account's address now. Enter a different one." |
| Email change form, no password | "We'll send a link to the new address. Your account keeps its current address until you open it. When you do, we email your current address to say it changed, and your other devices stay signed in. We may ask you to confirm it's you first." |
| Email change that waits, no password | "... Until then your account's address is still {address}." |
| Email change cancelled, no password | "Change cancelled. Your account's address is the same." |
| Remove the last passkey, no password | "... You can still sign in with an account you connected. ..." |
| Turn off two-factor, no password | "Signing in won't ask for a code any more, and your recovery codes stop working. ..." |
| Your data, no password | "... We email a download link to your account's address. ..." |
| Delete account, what goes | "..., sign-in sessions, any accounts you connected to sign in with, two-factor methods, ..." |

## Order of work

1. [x] The errors and the callback page (criteria 4 and 5).
2. [x] The words for a player with no password, and the delete dialog (6 and 7).
3. [x] The logo, the tokens and the button (3).
4. [x] The entry in `PROVIDERS`, last, with the tests that pin the list and the policy (1 and 2).
5. [x] e2e, docs.
6. [x] The gate, then the live drive.

## Decisions

- **No environment switch in the app.** The backend's flag is the switch.
- **Our own button, not Google's script.** The issue rules out the SDK, and the policy allows no outside script.
- **A PNG, not the SVG.** Google's current G is a gradient drawn with `foreignObject` and inline styles, which our policy blocks inside the page and Safari may not draw in an image. It is a file in `static/`, because Vite can turn a small import into a `data:` address, which the policy blocks too.
- **Our own font.** Google's page names Google Sans for the button and doesn't say whether another font is allowed. Adding a font for one button would cost every player who opens Sign in a download. The colors, the logo and the text follow the rules exactly.
- **The logo comes from Google's PNGs.** The first file was drawn from the SVG, and red showed through at the top of the blue bar (up to 12 of 255 levels off Google's PNG). Google's rules forbid another color. So the file is worked out from the middle 80 x 80 pixels of two of its PNGs, the square buttons without text in Light and Dark at @4x. They hold the same G on #ffffff and on #131314, so the difference between them gives each pixel's transparency, and then its color. On each fill, every pixel is within 1 level of Google's PNG, the edge included.
- **More places in criterion 6.** The plan first named two pages. A search while building found two more texts, and was not complete: the review found five others, in the email change and where two-factor is turned off. Every one of these has words for a player with no password now. Brad approved all of them on 2026-12-24. One more text is known, unchanged and left for a follow-up: `passkey-offer.svelte:92`, "Next time, sign in with it instead of your password.", which a player with no password can see after the code step.
- **The policy and the merge don't wait for each other.** The published policy must name Google before Google is turned on, which is a step on the backend.

## Risks

- **Merge time.** PR #954's plan allows no other merge to `main` from its step 2 until the app is tagged on Saturday, December 26, 2026. This one waits until then.
- **First download.** Sign in has a budget of 203 KB. The logo is not a script, so only a few lines are added. `pnpm check:size` decides.
- **Another Google address.** If Google sends the form on to another origin, Chrome blocks it. The live drive checks the first hop only, with a made-up client.
- **Google turned off again.** Sign-in accounts hides when no provider is offered, so a player with a connected Google account doesn't see it then, though the backend still lists it and lets them disconnect it. Players still sign in with a password or set one. Not fixed here.

## Proof

- 1: component tests of the buttons and Sign-in accounts, `provider-sign-in.test.ts`, and e2e with Google on and off in the mocks.
- 2: `csp.test.ts` and `providers.test.ts`, then `pnpm check:build` and the policy read from `build/index.html`.
- 3: a component test (the image, its empty `alt`, the name "Continue with Google"), `a11y.test.ts`, `large-text.spec.ts`, and screenshots in both themes.
- 4, 5: `provider-errors.test.ts` and `provider-callback*.svelte.test.ts`, the late sign-in included.
- 6, 7: the test beside each component, for an account with and without a password.
- 9: the comment's address in the pull request.

The live drive, against a local backend from its `main` with a throwaway database and a made-up Google client: the config lists `google`, the button shows, and the real form reaches `accounts.google.com` from the built app with no policy error in the console, in Chromium, and in Firefox and WebKit where Playwright has them. Google answers with its own error page, because the client is made up. Then with Google off: nothing shows. The rest of the flow runs with the mocks and allauth's `dummy` provider.

What the live drive showed (2026-12-24, backend `main` at 23d22638, a throwaway database, a made-up client, the built app with the mocks off):

- The config lists `google`. The button and its logo show on Sign in and Create account. A press posts the form, and the browser reaches `accounts.google.com` with `openid email`, PKCE and only the app's origin as Referer. No policy error comes from the app, in Chromium or in an older WebKit build (2388). Google answers "The OAuth client was not found." Firefox is not installed for Playwright, so it was not tried.
- With the flag off, nothing new shows on Sign in, Create account or Password and security.
- The backend's own callback gave `unknown` for a lost state and `rate_limited` after about 30 returns in a minute, and each showed its words, signed out and signed in. It sends `rate_limited` with no `error_process` and no `next`, for a connect too, so the words for a connect are there only in case that changes.
- Go to sign in went on to `next` in Chromium once the session was there. The session was put in by hand, in place of the first return, and so was `next`, which a real doubled return doesn't have. One address it does have, `error=unknown` alone, was driven with the mocks (below).
- The words for a player with no password showed on Profile details and Your data, and the delete dialog names the connected accounts. The page after an email change and the email change form were not driven live (component tests).
- At 200% text on a 320px phone, the whole form is 11px wider than its column, inside the page's own padding, with no sideways scroll. The passkey button does that with or without Google, so it is not changed here.

What the drive with the mocks showed (2026-12-24, Chromium):

- With `error=unknown` alone, Go to sign in goes Home when the player is signed in by then, to plain Sign in when they are not, and shows Finish creating your account when a sign-up waits. No history entry keeps the `error`.
- The words for a player with no password show on Profile details, in the email change (form, same address, wait, cancel) and in the two questions that turn two-factor off, at 390px and at 320px with 200% text. With a password, each has the words of before.
- At 320px with 200% text, Profile details scrolls sideways while an email change waits, with and without a password. The new words don't cause it, and this change leaves it.
