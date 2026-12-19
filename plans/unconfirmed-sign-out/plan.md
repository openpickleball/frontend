# Unconfirmed sign out

**Status:** done

Issue: frontend#652. Risk tier: High. It changes how a sign out ends, on shared devices.

## Goal

When the backend does not confirm a sign out (no connection, a 5xx, any answer that is not a signed-out session), the app never looks signed out. It says so and offers to try again, wherever a player signs out. A reload does not bring the last player's account back on screen by itself. A sign out clears what this device keeps before the app shows the player as signed out.

The app can clear its own state. It can't clear the session cookie, which is HttpOnly, so only the backend's answer says that a player is signed out.

## Acceptance criteria

1. Account menu, Account tab, Settings and the updated terms notice: after a sign out the backend did not confirm, the player sees "We couldn't confirm that you're signed out." with "Try signing out again". They do not see Sign in.
2. In the same tab, no other way (the back button, a Sign in link, a typed-in client navigation) reaches Sign in or a page that looks signed out until a try is confirmed. That holds after a reload with no answer too. The consent page with no request keeps its own notice.
3. A sign out on an organizer's invite or on `/link/continue` that was not confirmed ends on the same page. A reload of that page asks the backend again. Still signed in: the page says "You're still signed in." and offers Sign out, and shows nothing of the account. A page that a hover loaded then, or that is still opening, does not open after a lost try. No answer: it still says that the sign out isn't confirmed, and so does the ended consent page. Signed out: it goes to Sign in.
4. A later try that works goes to Sign in, and a reload after it stays signed out.
5. Signing out from the terms notice on an organizer's invite keeps the invite for the next sign in, confirmed or not. On a link request it drops the request. Neither address stays behind in the history. Leaving the sign-out page before a try works (the wordmark, the back button) doesn't lose the invite or the authorize address.
6. `logout()` waits for the `onSignOut` clean-up (unsent matches, the kept record form, the push subscription) before the session says signed out, for at most 3 seconds, whether the call worked or not. A clean-up that fails or hangs never keeps a player signed in on screen.
7. After a confirmed sign out and a reload, the app is on Sign in, and this device holds no unsent match and no kept record form of that player.
8. Until a sign out ends, no other call ends the session or starts over for the player: a 401 changes nothing, a session read that was already out is dropped, and the record form keeps no draft.
9. One sign out runs at a time. Its press decides where it ends, and it ends there wherever the player is by then: no page rests on "Loading…", and the invite or authorize address is kept. Its result never reaches another account.
10. No new cookie, local storage, session storage or database name.
11. Deleting the account and signing out hold each other, on every page, and the held button looks held. If both are out all the same, an unclear deletion never ends the session or hides that a sign out is not confirmed. A deletion that worked wins, and neither result reaches a later account.
12. When a lost try turned push off on this device, "Stay signed in" comes with a sentence that says so, as long as push is off.

## Files that change

- `app/src/lib/domain/routes.ts`: `signOut: '/account/sign-out'`.
- `app/src/lib/features/auth/session.svelte.ts`: `signOutUnconfirmed` (memory only), set by `markSignOutUnconfirmed()`, which applies `signed_out` first. `apply()` and `reset()` clear it. `signingOut` is true for all of `logout()`, and `signOutRevision` counts where sign outs began and ended. `expire()` changes nothing during a sign out or after one that is not confirmed.
- `app/src/lib/features/auth/sign-out.ts`: listeners may return a promise. `runSignOutListeners` returns a promise that settles when all have, or after 3 seconds, and never rejects. It still calls every listener at once, before it returns. `logout()` starts them before the call and awaits both, then applies the answer, or calls `markSignOutUnconfirmed()` and throws. A call while one is out joins it.
- `app/src/lib/features/auth/sign-out-flow.svelte.ts`: new, the owner (below). `signOut(from)` for every button, and `leaveWhenSignedOut(from)` for a page whose session ends by itself.
- `app/src/lib/features/auth/bootstrap.ts`: reads nothing while a sign out is not confirmed. After a reload whose first read failed, the next page would read the session again, and an answer that says signed in would show the account without a try.
- `app/src/lib/features/auth/session-watch.ts` and `same-account.ts`: a 401 during a sign out changes nothing, and `stillSameAccount()` refuses when a sign out began, ended, is under way or is not confirmed.
- `app/src/lib/features/auth/session-read.ts`: `signOutRevision` tells a session read that it is old. `readSession` says `dropped` for an answer that a sign out made worthless. `delete-account.ts`, `sign-in.ts` and `mfa-login.ts` decide from it. `refreshSession` still says `signed_out` then, for callers that don't decide from the answer or check the sign out themselves.
- `app/src/lib/features/auth/delete-account.ts` and `components/delete-account-dialog.svelte`: criterion 11. `session.deleting` holds every Sign out, the account menu's too (`signOutHeld` in `app/src/lib/ui/app-shell/`), and `session.signingOut` holds Delete.
- `app/src/lib/features/players/page-owner.svelte.ts`, `own-code-gate.svelte`, and `continue-linking.svelte` and `consent-request.svelte` in `app/src/lib/features/linking/components/`, the root layout and `app/src/lib/features/record-match/components/record-form.svelte`: no read of the player's code and no kept draft while `signingOut`. The code is not read after a sign out that is not confirmed either (`session.signOutPending`). A page that waited reads it once the player turns out to be signed in.
- `app/src/lib/features/organizer/components/accept-invite.svelte` and `app/src/lib/features/linking/components/continue-linking.svelte`: they tell their button the page it belongs to (`from`), and the owner does the rest. Their own notice is gone, because a reload there named the account. The invite's Accept is held for the card's own sign out (`signingOutFrom`). For another one, such as the terms notice's, it is not: `stillSameAccount()` refuses it then, so nothing is sent.
- `app/src/lib/features/organizer/members-copy.ts`: the words of the invite's own notice are gone.
- `app/src/routes/organizer/invites/[key]/+page.svelte`: it no longer keeps the last account's card after a sign out, because the page has no notice of its own.
- `app/src/lib/features/auth/guard.ts`: `afterSignOut(url)`, `signOutNext(url)`, `saysUnconfirmed(url)` and the new rules in `redirectFor` (below).
- `app/src/lib/features/auth/index.ts`: `enforceGuard` passes the session's state. When the session could not be read on a page that says a sign out is not confirmed, it marks it so. The header comment says what changed.
- `app/src/lib/features/auth/components/sign-out-button.svelte` and `signed-in-as.svelte`: they call the owner and render `session.signingOut`. The `onsignedout` callbacks and the `busy` binding are gone.
- `app/src/lib/features/auth/components/sign-out-unsure.svelte`: says "You're still signed in." when the session is signed in. It takes focus when it appears and after each lost try.
- `app/src/lib/features/linking/components/link-consent.svelte`: the ended consent page reads `signOutUnconfirmed`, and "You're signed out." takes focus after a sign out in this tab.
- `app/src/routes/account/sign-out/+page.svelte`: new. One card with `SignOutUnsure`. After the back button SvelteKit shows this page under the address of the page before, so the page puts its own address back. Otherwise a reload there would show the account. It goes to Sign in by itself when the session ends.
- `app/src/routes/+layout.svelte`: the sign-out listener returns its promises. No terms notice on the sign-out page, which has one job.
- `app/src/routes/+layout.ts`: loads the code of the sign-out page once a player is signed in. With no connection at all the page could not open, and the player saw "Something went wrong".
- Tests next to each, and nine e2e specs: `app/e2e/sign-out-unconfirmed.spec.ts` has the bug itself, from each place a player signs out, `app/e2e/sign-out-unconfirmed-after.spec.ts` has what comes after it, `app/e2e/sign-out-offline.spec.ts` has a sign out with no connection at all, `app/e2e/sign-out-left.spec.ts` has the ways round it that a review found, `app/e2e/sign-out-retry.spec.ts` has what happens between two tries, `app/e2e/sign-out-leaving.spec.ts` has leaving while a try that is then lost is under way, `app/e2e/sign-out-owner.spec.ts` has the same for a try that works, `app/e2e/sign-out-deletion.spec.ts` has a deletion and a sign out that hold each other, and `app/e2e/sign-out-push.spec.ts` has the sentence about notifications. The helper that loses the call moved from `link-sign-out.spec.ts` to `app/e2e/helpers.ts`.
- `app/AGENTS.md`: the rule, in a bullet of its own. The bullets on the app shell, an organizer's invite, and Log in with OPEN say what changed there.

## Guard rules

`redirectFor(url, signedIn, signOut)`, where the third argument defaults to today's behavior and says whether a sign out is unconfirmed and whether the session was read.

- Unconfirmed: every page goes to the sign-out page, except the sign-out page itself and the consent page with no request (its own notice is there).
- On the sign-out page with nothing unconfirmed: signed in or not read (`unknown`), stay. Any other state goes to Sign in.
- Not read on the sign-out page or on the consent page with no request: `enforceGuard` sets unconfirmed before it asks `redirectFor`. So the next page goes back to the sign-out page, and `bootstrap()` reads nothing, until a try works.
- The sign-out page and the way from there to Sign in keep `next` only when it is the authorize address or an organizer's invite (`signOutNext`). When the page itself is an invite, the invite is the `next`.
- While a sign out is unconfirmed, `enforceGuard` keeps the last such `next` in `session.signOutNext`, in memory only. A page without one of its own goes to the sign-out page with that one, and so does the sign-out page itself. `apply()` forgets it, so it ends with the state, and another lost try keeps it. `safeNext` checks the length after parsing too, so it never refuses its own answer, and the guard settles.

## Who owns a sign out

`signOut(from)` owns the one sign out of this tab, from the press to the page it ends on. The press decides both ends (`afterSignOut`), before the call. `from` is the page whose own button it is. A button that belongs to no page (the account menu, Settings, the terms notice) reads the address bar then, and takes only an invite along to Sign in, as before. When the try ends, the owner sets the session and then goes there once, wherever the player is.

| State                              | Who owns it                                                         | What the pages show                                                                                       | The player leaves mid-try                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Signed in                          | the backend's answer, in `session`                                  | the page, with Sign out                                                                                   | nothing is under way                                                                                          |
| Signing out (`signingOut`)         | `signOut`, with the ends the press decided                          | the same page. Every Sign out button is busy, and a press joins the try                                   | the page opens, and gives way when the try ends. From an unconfirmed state, the guard opens the sign-out page |
| Unconfirmed (`signOutUnconfirmed`) | `session`, set by the try. The guard keeps every page here          | the sign-out page, or the consent page without its request: "We couldn't confirm that you're signed out." | another try is "signing out" again                                                                            |
| Confirmed (`signed_out`)           | `session`, set by the try                                           | Sign in, with the invite or authorize address. The consent page: "You're signed out."                     | nothing is under way                                                                                          |
| Still alive after a reload         | the backend's answer                                                | the sign-out page: "You're still signed in." Any other page opens as signed in                            | as signed in                                                                                                  |
| No answer after a reload           | `enforceGuard`, which sets unconfirmed on the two pages that say it | as unconfirmed                                                                                            | as unconfirmed                                                                                                |

- Everywhere it goes, it goes with `invalidateAll`. The guard let pages through while the player was signed in, so this stops one that is still opening and drops one that a hover loaded.
- It replaces the history entry when the address there holds an invite or a link request, or when the press was on such a page or on a page that says the sign out is not confirmed, and the player is still on it. Otherwise it adds one.
- A result never reaches another account. In this tab, Sign in opens only once the try has ended, because the guard keeps a signed-in or unconfirmed player off it, and a second press joins the try, so no older one is left over. A session read that was out is dropped (`signOutRevision`).
- Deleting the account is the other way a session ends on purpose. While it is out, `signOut` does nothing and every button is held. A 204 waits until a sign out that is out all the same is over, so Sign in can't open before, and then ends the account.
- Another tab shares the cookie. If it signs another account in while a try is out here, this tab still ends only its own copy of the first account: confirmed, it shows Sign in, and unconfirmed, the notice. Neither names an account, and a reload asks the backend who is signed in. A sign out ends whatever session the cookie holds when it arrives, as it did before this change.

## Order of work

- [x] Session state and `logout()`, with unit tests.
- [x] Guard rules, with unit tests.
- [x] Sign-out button, notice and page, with component tests.
- [x] Layout listener and e2e tests.
- [x] Docs.
- [x] After review: what ended, undid or got round a sign out too early, with tests first.
- [x] After the second review: a page loaded early, the next page of a sign in, and the player's code after a lost try, with tests first.
- [x] After the third review: a page still opening when a try is lost, and a long `next` that the guard could not settle on, with tests first.
- [x] After the fourth review: one owner of a sign out in place of one per button, with tests first.
- [x] After the fifth review: a deletion beside a sign out, the last reads of the player's code, the invite's Accept and push after a lost try, with tests first.
- [x] After the sixth review: a late 401 for a deletion, a second deletion, the notifications sentence when push is on again, and whose player page it is, with tests first.
- [x] After the seventh review: Try again on a player page, with a test first.

## Words

- Card title: "Sign out".
- Not confirmed: the words `SignOutUnsure` has, ending "before someone else uses this device." Button "Try signing out again".
- Still signed in: title "You're still signed in.", text "Sign out before someone else uses this device.", button "Sign out", and a "Stay signed in" link to Home.
- Below that link, when the try turned push off here: "Notifications are now off on this device. You can allow them again in Settings."

## Risks

- The organizer's invite page goes to Sign in by itself when the session ends. The guard must send that to the sign-out page too, with the invite kept. Riskiest step.
- A redirect loop between Sign in and the sign-out page. Each state has one page where the guard answers null, and a test walks every state.
- A hung clean-up would hold the sign out. The 3 second limit covers it.
- `runSignOutListeners` also runs for a deleted account, where nothing waits for it. That stays as it is.

## Not doing

- No marker in the browser's storage. A new visit to another address of the app while the cookie is alive shows the account, because the player really is still signed in. The notice says so before they leave.
- No automatic retry. The player presses.
- Push is not turned on again by itself. The sentence about it comes from `?push=off` in the address, as nothing is stored. After a lost try, the wordmark or the back button makes the guard build the address again without it, so a later reload doesn't show the sentence.

## Known limits

- A gap in criterion 2: the state is in memory, so a page loaded anew that gets no answer to its session read knows nothing of the sign out, except the two pages that say it (the sign-out page and the consent page with no request). That is so in the same tab too, while an outage goes on: with a typed address, or with Back when the browser loads the earlier page again (one Back from an invite that was opened by a full load). A page that needs a signed-in player then shows Sign in with "We couldn't check your sign-in.", and a public page opens as for any visitor. Neither says a word of the sign out, and neither shows the account. It stays, because closing it needs a marker in the browser's storage, which criterion 10 rules out.
- If another account signs in before a late 204 for the first account's deletion, the first account's unsent matches stay on this device. The clean-up is skipped then, to protect the new account.
- If the first account's deletion is out, that player signs out, a second account signs in and its own sign out is lost, all before the late 204 (20 seconds at most), the 204 clears the second account's unconfirmed notice.
- `deleteAccount()` leaves a second account alone on a late 401 for the first one, but `watchSessionExpiry` does not: it ends whatever session is on screen on any 401, as it did before this change. It runs first, so in the app the second account is still signed out on screen then, and Sign in says that the account may have been deleted. The deletion then runs the sign-out listeners too, so the second account loses its kept record form (`clearAllDrafts`). It also loses push on this device (`devicePush.forget`), which the expiry alone already does. Its unsent matches stay.

## Proof

- Criterion 1: e2e for the account menu, Settings and the terms notice, each with a lost `DELETE`, and one with a 5xx. Component test for the button.
- Criterion 2: e2e back button, a reload after the back button, and a client navigation to Sign in and to a public player page. Guard unit tests.
- Criterion 3: e2e reload with the session alive, and with no answer. Guard unit test for signed out.
- Criterion 4: e2e try again, then reload.
- Criterion 5: e2e terms notice on an invite, and the wordmark and the back button before a try that works. Guard and button unit tests.
- Criterion 6: unit tests with a slow, a failing and a hanging listener.
- Criterion 7: e2e with a kept record form and an unsent match, sign out, reload, then read `sessionStorage` and IndexedDB.
- Criterion 8: unit tests of `logout()` beside a 401 and a session read, and tests of the root layout with the real sign out.
- Criterion 9: e2e with a slow `DELETE` from the consent page and the sign-out page, and unit tests of two sign outs at once.
- Criterion 10: the diff.
- Criterion 11: unit tests of `deleteAccount()` and `logout()` at once, in each order, and e2e of both held buttons.
- Criterion 12: e2e with a stand-in for the browser's push, and unit tests of the address.
- Live drive: the mock build in a real browser, with the paths above on a phone and at 1024px, failures included.

## Decisions

- The state is in the address (`/account/sign-out`) and in memory, not in storage, so a reload keeps the notice and the Privacy Policy needs no change.
- After review: the invite and `/link/continue` use the sign-out page too. One page asks again after a reload and names no account, so there is no second copy of that rule.
- `refreshSession` keeps saying `signed_out` for a dropped answer, because an existing test expects it. A possible later cleanup: let it return `{ status: 'dropped' }` itself and drop `readSession`. That changes one line of a test, the expected value at `signing-out.test.ts:120`.
- The sign-out page is an account page, so it has no nav and shows nothing of the account.
