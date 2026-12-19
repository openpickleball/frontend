# Plan: List cookies and browser storage in the Privacy Policy (issue #200)

**Status:** done

Risk tier: Medium. Mostly static HTML, plus one link in the app footer and its test. The page makes legal promises to players, changes live text, and merging deploys to openpb.org. The owner reviews the wording before merging.

Domain skills: humanizer: invoke, for every new or rewritten sentence. chrome-devtools-mcp:a11y-debugging: invoke during the live drive, because the page gains headings, lists and an in-page anchor. frontend-design, impeccable: not applicable because no styles or layout change. Backend and framework skills (django, allauth): not applicable because nothing in the backend changes; the backend facts are read, not changed. Svelte: the footer change is one link copied from the two next to it, so no skill is needed.

## Goal

The Privacy Policy has one section, "Cookies and browser storage" at `/privacy/#cookies`, that lists every cookie and storage item openpb.org and the app set, with what each is for and how long it lasts. The site footers and the app footer link "Cookies" to it.

## Decisions

- Project owner, on #200 (2026-11-29, "go with the recommendation above"): a section of the Privacy Policy, not its own page. Widen the existing "Cookies in the app" section instead of repeating it. Stable anchor `#cookies`. No consent banner.
- Project owner, on #200: check what Tally's `embed.js` sets. If it sets cookies or storage, or tracks visitors, when the page loads, load it only on a click. Checked on 2026-11-29 (see Proof): on page load it sets no cookie, writes no local or session storage, opens no IndexedDB, adds no frame, and makes no request beyond fetching itself. It writes local storage only for the `showOnce` and `doNotShowAfterSubmit` popup options, which the site does not use, and forwards form events to `dataLayer` or `fbq` only if the page defines them, which it does not. So the script keeps loading in the `<head>`, as today. The existing policy sentence that Tally receives the IP address and browser details on every home page visit stays true.
- What opening a Tally form does was checked too (see Proof), and the section says it: the form frame saves random IDs (`FORM_SESSION_<form>`, `RESPONDENT`) in tally.so's local storage, loads fonts from Google, and posts form view and drop-off events to Tally. The "Get involved" form (`Kp50eD`) also loads Google reCAPTCHA, which sets `_GRECAPTCHA` (google.com, HttpOnly, SameSite=None, about 6 months). The app's feedback form (`EqWB5B`) loaded no reCAPTCHA. Whether that Google cookie counts as strictly necessary, or should be turned off in the form's Tally settings, is the owner's call; the PR raises it as an open question.
- A list per item, not a table. The page has no table styles, the rest of the policy uses lists, and a three-column table does not fit 320px.
- Cookie lifetimes, from backend origin/main `0d4b31f`: session cookie follows the session's own expiry (`apps/accounts/sessions.py` `set_expiry`, 30 days or 7 days idle, 7 and 1 for organizer and club members, `config/settings.py:1530-1542`), and a signed-out session lasts `SESSION_COOKIE_AGE`, 14 days. CSRF cookie: `CSRF_COOKIE_AGE` is not set, so Django's default of 31449600 seconds (52 weeks) applies. Device marker: `SIGN_IN_DEVICE_COOKIE_DAYS`, 365 days. Production names: `__Host-sessionid`, `__Host-csrftoken`, `__Host-open_device` (`config/settings.py:1568`, `1885-1886`).
- The app's sessionStorage also holds SvelteKit's own keys (`sveltekit:history-info` for scroll positions, `sveltekit:snapshot`), from `@sveltejs/kit` 3.4.0 `src/runtime/client/client.js`, and `sveltekit:navigation-snapshot`, defined in `src/runtime/client/constants.js` and written in `src/runtime/client/snapshots.js` when a page uses `snapshot()`, as `app/src/lib/features/matches/keep-scroll.svelte.ts` does. They are listed as "Where you scrolled".
- The sign-in alert paragraph stays under "Player accounts", as its own h3 "Sign-in alerts", because it is about email, not storage.
- Version: "Version 5 · Effective November 29, 2026". If the PR merges later, the reviewer updates the date. Backend `PRIVACY_POLICY_VERSION` is still 3 (`config/settings.py:1461`); backend#237 tracks moving it.
- Issue #380 (stats) is separate and timed with the app, so it is not folded in.
- Humanizer pass (2026-11-29) on every new sentence in the page, the footers and both AGENTS.md notes: no change was kept. The text is already plain and literal, and the short fragments ("Keeps you signed in.") match the rest of the policy. The page text is as written in Order of work.
- Review round 1, 2026-11-29: (1) "Matches waiting to send" now lists everything kept (the match as entered, when it was recorded, the form, and OPEN's reasons if it was turned down), adds account deletion, and says the 30-day deletion runs the first time the app opens after 30 days (`purgeExpired` runs on app open, `app/src/routes/+layout.svelte:72`). (2) "A count of deleted matches" no longer repeats the 30 days, and says the app deletes matches that waited too long. (3) "A match you are recording" adds the game and scoring rules (`gameTarget`, `scoringType` in the draft) and clearing the form (`isBlank` clears the draft, `record-form.svelte:149`). (4) "The app's own files" adds the start page and fonts. (5) "Forms from Tally" says Tally saves one ID for the person and one per visit, that the form reports errors to a service Tally uses (Sentry), and that reCAPTCHA may save more in Google's storage. (6) "Clearing what is saved" covers only what OPEN saves, and says Tally's and Google's items are kept under tally.so and google.com.
- The coordinator measured in review round 1 that a top-level load of the reCAPTCHA anchor in a clean Chrome context wrote no local or session storage. So only `_GRECAPTCHA` is confirmed, and the page says reCAPTCHA "may save more" instead of naming items.
- Humanizer pass on the review round 1 sentences: no change was kept. The long list in "Matches waiting to send" stays as one sentence, because splitting it would reword the facts.
- Review round 1 rewraps a few lines in the section so that each phrase the proof script checks sits on one line. The words are unchanged.
- Review round 2, 2026-11-29: (1) "Forms from Tally" says Tally saves a random ID for the person, one for each form opened, and what is typed into the form, and may keep them until browser data is cleared (see the feedback form measurement in Proof). (2) "Clearing what is saved" says browsers file what Tally and Google save in different ways, so clear tally.so and google.com too, because Chrome, Firefox and Safari partition a cross-site frame's storage under the top-level site. (3) "A count of deleted matches" is also deleted with the account (`removeAccount` in `app/src/lib/features/offline/store.ts` deletes the expired row with the matches). (4) "Matches waiting to send" adds the game and scoring rules, and says an unsent match is deleted the next time the app opens or the player signs in after 30 days (`setAccount` also runs `purgeExpired`, `app/src/lib/features/offline/queue.svelte.ts:126`).
- Review round 2 retires three round 1 proof checks as superseded, not edited to pass: present "the first time it opens more than 30 days after you recorded it", "a random ID for you and one for each visit" and "kept under tally.so and google.com". Round 2 showed that wording was wrong (one `FORM_SESSION` key per form, not per visit; browsers partition framed storage under the top-level site), so it replaced the wording on purpose. They are scratchpad proof checks, not repo tests.
- Review round 2 makes the absent "you clear it there" check whitespace-tolerant (`tr -s ' \n' ' '` on the page before `grep`). A plain `grep` passed on 16f1b15 because the phrase wrapped across lines. The flattened check fails on 16f1b15's page and passes now.
- Humanizer pass on the review round 2 sentences: no change was kept.
- 2026-12-19: the "No cookies" line for openpb.org is superseded. Cloudflare, which DigitalOcean uses to deliver the site, sets `__cf_bm` on openpb.org and in the app, and Version 21 lists it (#710, `plans/privacy-policy-v21/plan.md`).

## Acceptance criteria

1. The Privacy Policy has an h2 "Cookies and browser storage" with `id="cookies"`.
2. It lists, each with what it is for and how long it lasts: openpb.org (no cookies, the `theme` key, Tally's script); the app's three cookies by name (`__Host-sessionid`, `__Host-csrftoken`, `__Host-open_device`); the app's `theme` key; the record match draft in session storage; scroll positions in session storage; the `open-offline` database, its matches and its count of deleted matches; the service worker cache; and what the Tally forms save when opened, including Google reCAPTCHA's `_GRECAPTCHA` on the "Get involved" form.
3. It says plainly that OPEN uses no tracking or advertising cookies and adds no analytics of its own.
4. The old "Cookies in the app" h3 is gone, with no fact lost: its cookie list moves into the new section, and the sign-in alert text stays under "Sign-in alerts". The "This website" list points to the new section instead of repeating the theme and cookie items.
5. The footers of `/`, `/terms/` and `/privacy/` link "Cookies" to `/privacy/#cookies`. The app footer links "Cookies" to `https://openpb.org/privacy/#cookies` in a new tab, like Terms and Privacy, and the app shell test checks it.
6. `site/AGENTS.md` and `app/AGENTS.md` say that adding a cookie, a storage key or a third-party script means updating this section.
7. Version line "Version 5 · Effective November 29, 2026". No em dashes, emojis, the word "user", a competing rating system, or a claim that an OPEN rating is live.
8. `pnpm build` in `site/` passes. The app's `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test` and `pnpm build` pass. The page reads clearly in black and ivory, with reduced motion, and at 320px with no horizontal scroll, and `/privacy/#cookies` lands on the heading.

## Files that change

- `site/public/privacy/index.html`: version line; "This website, openpb.org" list (theme and cookies items merged into one pointer); "Player accounts" ("Cookies in the app" h3 becomes "Sign-in alerts"; "The feedback form in the app" gains a pointer); new h2 "Cookies and browser storage" after "Services we use"; footer gains "Cookies".
- `site/public/index.html`, `site/public/terms/index.html`: footer gains "Cookies".
- `app/src/lib/ui/legal.ts`: `COOKIES_URL`.
- `app/src/lib/ui/app-shell/site-footer.svelte`: "Cookies" link.
- `app/src/lib/ui/app-shell/app-shell.test.ts`: the two footer tests include Cookies.
- `site/AGENTS.md`, `app/AGENTS.md`: the note.
- `plans/cookies-and-storage/plan.md`: this plan.

## Order of work

Keep the page's structure, classes and link pattern. Paste the text below as written, wrapping lines at about 120 characters like the rest of the file. Straight quotes, as the page uses.

1. **Proof script, red first.** `<scratch>/proof.sh` runs the Proof checks (`grep -cF` on the built files, and the app test). Run it on the unchanged tree and keep the red output.
2. **Version line:** `Version 5 · Effective November 29, 2026`.
3. **"This website, openpb.org"**: replace the "Theme." item and the "Cookies and analytics." item with one item:
   > `<strong>Cookies and analytics.</strong>` OPEN sets no cookies on this website and adds no analytics of its own. If you pick the black or the ivory theme, your browser saves that choice. See `<a href="#cookies">Cookies and browser storage</a>`.
4. **"The feedback form in the app"**: after "covers how Tally handles it.", add:
   > For what the form saves in your browser, see `<a href="#cookies">Cookies and browser storage</a>`.
5. **"Cookies in the app" h3**: replace the h3, its intro, its list and the "An OPEN app installed on a phone" paragraph with:
   ```html
   <h3>Sign-in alerts</h3>
   <p>
     When you sign in from a browser or app that doesn't have OPEN's device marker (see
     <a href="#cookies">Cookies and browser storage</a>), OPEN emails you a sign-in alert. It says when you signed in,
     whether it was a web browser or the OPEN app, and links to your session list. Your first sign-in sends no alert.
     Clearing your cookies or reinstalling the app counts as a new device.
   </p>
   ```
   (This replaces the existing alert paragraph too, so there is one.)
6. **New h2**, after the "Services we use" section and before "Ages" (as it stands after review round 2):
   ```html
   <h2 id="cookies">Cookies and browser storage</h2>
   <p>
     This is everything openpb.org and the OPEN app save in your browser, what each one is for, and how long it lasts.
     OPEN uses no tracking or advertising cookies, and adds no analytics of its own.
   </p>

   <h3>On openpb.org</h3>
   <p>This part applies today.</p>
   <ul>
     <li><strong>No cookies.</strong> OPEN sets no cookies on this website.</li>
     <li>
       <strong>Theme</strong>, named <code>theme</code>, in local storage. If you pick the black or the ivory theme, your
       browser remembers it. If you never pick one, nothing is saved. It stays on your device until you clear your
       browser's data for the site, and it is never sent to us.
     </li>
     <li>
       <strong>Tally's script.</strong> The home page loads a script from Tally for the "Get involved" form. It sets no
       cookies and saves nothing in your browser until you open the form. See "Forms from Tally" below.
     </li>
   </ul>

   <h3>In the OPEN app</h3>
   <p>This applies once the app opens at app.openpb.org.</p>
   <p>In a web browser, OPEN sets three cookies:</p>
   <ul>
     <li>
       <strong>Sign-in session</strong>, named <code>__Host-sessionid</code>. Keeps you signed in. The app itself can't
       read it. It lasts until your session ends: at most 30 days after you sign in, or 7 days without use. If you act
       for an organizer or are a club admin, those limits are 7 days and 1 day. Before you sign in, for example while you
       sign up, it lasts up to 14 days.
     </li>
     <li>
       <strong>Security cookie</strong>, named <code>__Host-csrftoken</code>. Stops other websites from sending forms to
       OPEN as you (a CSRF cookie). It holds a random code and nothing about you. It lasts about a year.
     </li>
     <li>
       <strong>Device marker</strong>, named <code>__Host-open_device</code>. It tells OPEN whether you signed in on this
       browser before, so OPEN knows when to send a sign-in alert. It holds a signed list of up to 10 scrambled account
       IDs (keyed hashes). It holds no email address, IP address or browser details, and OPEN keeps no copy of it. It
       lasts 365 days after your last sign-in on that browser.
     </li>
   </ul>
   <p>
     An OPEN app installed on a phone sends the same session and device marker as tokens in its requests, instead of
     cookies.
   </p>
   <p>The app also saves these in your browser:</p>
   <ul>
     <li>
       <strong>Theme</strong>, named <code>theme</code>, in local storage. It works as on openpb.org, with its own copy
       for the app.
     </li>
     <li>
       <strong>A match you are recording</strong>, in session storage, under a name that ends in your OPEN Code. If you
       reload while you record a match, the form keeps what you entered: the format, the date,
       the game and scoring rules, the scores, and the OPEN Codes and names of the players you picked. It is deleted
       when the match is recorded or saved to send later, when you clear the form, or when you close the tab.
     </li>
     <li>
       <strong>Where you scrolled</strong>, in session storage, so the back button takes you to the same place on a
       page. It is deleted when you close the tab.
     </li>
     <li>
       <strong>Matches waiting to send</strong>, in a database in your browser named <code>open-offline</code>. If you
       record a match with no connection, the app keeps it there until OPEN has it: the match as you entered it (the
       format, the date, the game and scoring rules, the scores and the players' OPEN Codes, yours included), when you
       recorded it, the form you filled in, which can include players' names, and, if OPEN turned the match down,
       OPEN's reasons. It is filed under a scrambled form of your email address (a SHA-256 hash), and the address
       itself is not saved. A match is deleted when it is sent, when you delete it, when you sign out (the app warns
       you first), or when you delete your account. If it still hasn't been sent 30 days after you recorded it, the
       app deletes it the next time it opens or you sign in. It stays if your session ends by itself.
     </li>
     <li>
       <strong>A count of deleted matches</strong>, in the same database. When the app deletes
       matches that waited too long, it keeps only how many, under the same scrambled email address, so it can tell
       you. It holds no match details. It is deleted when you close the notice, sign out, or delete your account.
     </li>
     <li>
       <strong>The app's own files</strong>, in your browser's cache, so the app opens with no connection. They are the
       app's start page, code, styles, fonts and icons, the same for everyone. Nothing about you or your matches goes
       in this cache. A new version of the app replaces them.
     </li>
   </ul>

   <h3>Forms from Tally</h3>
   <p>
     Tally runs the "Get involved" form on openpb.org and the app's feedback form. Each form loads from tally.so only
     when you open it. Then Tally saves, in its own storage in your browser, a random ID for you,
     one for each form you open, and what you type into the form, so a half-filled form isn't lost. Tally may keep
     these until you clear your browser's data. The form loads fonts from Google and
     reports errors to a service Tally uses, and Tally records that you opened the form and the question you stopped
     at. The "Get involved" form also uses Google's reCAPTCHA to check that you are not a bot. Google then sets a
     cookie named <code>_GRECAPTCHA</code>, which lasts about 6 months, and
     reCAPTCHA may save more in Google's own storage in your browser.
     <a href="https://tally.so/help/privacy-policy" target="_blank" rel="noopener">Tally's privacy policy<span class="sr-only"> (opens in a new tab)</span></a>
     and
     <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google's privacy policy<span class="sr-only"> (opens in a new tab)</span></a>
     cover them.
   </p>

   <h3>Clearing what is saved</h3>
   <p>
     You can delete what OPEN saves in your browser's settings, by clearing the site data for openpb.org or
     app.openpb.org. In the app, that signs you out and deletes any matches still waiting to send. Your next sign-in
     then counts as a new device. Browsers file what Tally and Google save in different ways. To be sure it is gone
     too, also clear the site data for tally.so and google.com.
   </p>
   ```
7. **Footers.** In `site/public/index.html`, `site/public/terms/index.html` and `site/public/privacy/index.html`, add after the Privacy link: `<a class="hover:text-secondary" href="/privacy/#cookies">Cookies</a>`.
8. **App.** In `app/src/lib/ui/legal.ts`, add `COOKIES_URL = 'https://openpb.org/privacy/#cookies'` with a doc comment ("The cookies and browser storage section of the Privacy Policy."). In `site-footer.svelte`, add a third link after Privacy with the same attributes and classes, text "Cookies". In `app-shell.test.ts`, add `['Cookies', 'https://openpb.org/privacy/#cookies']` to the first footer test's list (rename it to "links the Terms, Privacy and Cookies pages ...") and `'Cookies'` to the second test's names. Write these test edits first and see them fail.
9. **Docs.** `site/AGENTS.md`, in the Terms and Privacy bullet, add: "The Privacy Policy's "Cookies and browser storage" section (`/privacy/#cookies`) lists every cookie, storage key and third-party script on the site and in the app, and every footer links "Cookies" to it. Adding or changing one means updating that section." `app/AGENTS.md`, in Layout, add a bullet: "Every cookie, `localStorage`, `sessionStorage`, IndexedDB or Cache Storage name the app sets, and every third-party script or frame it loads, is listed in the Privacy Policy's "Cookies and browser storage" section (`site/public/privacy/index.html`, `#cookies`). Adding or changing one means updating that section in the same PR." Keep the wording general, not a list of keys.
10. Humanizer pass on every new sentence; keep a change only if the fact stays the same, and record wording changes here. Then the proof script (green), the gates and the live drive.

## Risks

- A wrong fact in legal text. Every fact above traces to code or a measurement in Proof; the verifier checks each against the source.
- Losing a fact when "Cookies in the app" is removed. Criterion 4 and the proof script check that each old fact is still present.
- The anchor landing under the sticky header, or the new link wrapping badly at 320px. The live drive checks both.
- Tally changes its embed or form later. The AGENTS.md notes say the section must be kept current; the PR says what was checked and when.

## Proof

- Proof script, red on the unchanged tree and green after. Present in `site/public/privacy/index.html`: `id="cookies"`, "Version 5 · Effective November 29, 2026", "__Host-sessionid", "__Host-csrftoken", "__Host-open_device", "<code>theme</code>", "open-offline", "A count of deleted matches", "The app's own files", "Where you scrolled", "A match you are recording", "_GRECAPTCHA", "Forms from Tally", "Sign-in alerts", "OPEN uses no tracking or advertising cookies", "up to 10 scrambled account", "365 days after your last sign-in", "Your first sign-in sends no alert", "instead of\n cookies" (as "sends the same session and device marker as tokens"), "lasts about a year", "up to 14 days". Absent: "Cookies in the app", "In a web browser, the OPEN app sets three cookies". `href="/privacy/#cookies"` present once in each of the three site pages. Whole page: no U+2014, no whole word "user" or "users". Review round 1 adds, present: "the first time it opens more than 30 days after you recorded it", "OPEN's reasons", "or when you delete your account", "matches that waited too long", "the game and scoring rules", "when you clear the form", "start page, code, styles, fonts and icons", "a random ID for you and one for each visit", "reports errors to a service Tally uses", "may save more in Google's own storage", "You can delete what OPEN saves", "kept under tally.so and google.com"; absent: "or 30 days after you recorded it", "deleted after 30", "random IDs for your visit", "You can delete all of this". Review round 2 retires three of these (see Decisions) and adds, present: "one for each form you open", "what you type into the form", "also clear the site data for tally.so and google.com", "close the notice, sign out, or delete your account", "the game and scoring rules, the scores and the players'", "the next time it opens or you sign in"; absent: "one for each visit", "the first time it opens more than 30 days", and "you clear it there" on the page with whitespace joined.
- App: the two footer tests in `app-shell.test.ts` fail before the footer change and pass after.
- Measured on origin/main `a10bfb5` (2026-11-29): `grep -cF 'id="cookies"' site/public/privacy/index.html` 0; `grep -cF '/privacy/#cookies' site/public/index.html` 0; "Cookies in the app" 1. So the checks fail before the change.
- Tally, measured 2026-11-29 in Chrome 158 with a clean profile against `site/public/` served locally: after load, `document.cookie` empty, local and session storage empty, no IndexedDB, no iframe; network: only `https://tally.so/widgets/embed.js` from Tally, with no `Set-Cookie`. After clicking "Get involved": frame `tally.so/popup/Kp50eD`; requests to tally.so, api.tally.so (`POST /forms/Kp50eD/events` with `FORM_VIEW`, `PAGE_VIEW`, `QUESTION_DROP_OFF`), fonts.googleapis.com, fonts.gstatic.com, Sentry, www.google.com/recaptcha (response `set-cookie: _GRECAPTCHA=...; Expires` 180 days ahead; `Path=/recaptcha; Secure; HttpOnly; SameSite=none`). Opened top-level in a clean context, the popup wrote local storage `FORM_SESSION_Kp50eD` and `RESPONDENT`; the feedback embed wrote `FORM_SESSION_EqWB5B` and loaded no reCAPTCHA. `curl -D -` on `https://www.openpb.org/` and `/privacy/`: no `Set-Cookie`.
- Tally feedback form, measured by the coordinator 2026-11-29 in Chrome with a clean isolated context: `tally.so/embed/EqWB5B` opened top-level, text typed into its textarea. Tally wrote local storage `FORM_DATA_EqWB5B` holding the typed answer, beside `FORM_SESSION_EqWB5B` (a random UUID, one key per form) and `RESPONDENT`. Submitting was not tested, so whether Tally deletes `FORM_DATA` on submit is unknown; the page says Tally "may keep these".
- Live drive: `/privacy/#cookies` in black and ivory, with reduced motion, at 320px (no horizontal scroll, heading visible under the header); the Cookies link in each site footer; the app footer link in a dev build.
