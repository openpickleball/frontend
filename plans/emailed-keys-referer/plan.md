# Keep emailed keys out of the Referer (frontend#651)

**Status:** done

Risk tier: High. The change is small, but it protects single-use secrets in the auth feature.

Skills: test-driven development applies (a defect, so its tests come first). Frontend design, React, Expo and backend skills don't apply: no markup, copy or API changes.

## Goal

The pages that open from an emailed link hold a single-use key in their address. No API call from a page load at one of them sends that address in a Referer header.

## Measured on main (959c8ac4)

A throwaway Playwright spec opened each address in the mock build (Pixel 7) and read the Referer of every request. "Signed out" on a guarded page ends on the sign-in page, with the address in `next`.

| Address                                       | API calls with the key in the Referer                               |
| --------------------------------------------- | ------------------------------------------------------------------- |
| `/account/verify-email/{key}`                 | 2 of 4: `config`, `auth/session`                                    |
| `/account/password/reset/key/{key}`           | 2 of 3: `config`, `auth/session`                                    |
| `/account/export/{key}`, signed in            | 4 of 6: `auth/session`, clubs, organizers, `account/authenticators` |
| `/account/export/{key}`, signed out           | 2 of 2: `config`, `auth/session`                                    |
| `/account/login?next=/account/export/{key}`   | 2 of 2: `config`, `auth/session`                                    |
| `/organizer/invites/{key}`, in and out        | 0                                                                   |
| `/clubs/invites/{key}`, in and out            | 0                                                                   |
| `/account/sign-out?next=/clubs/invites/{key}` | 0                                                                   |
| `/link/consent?request={handle}`, in and out  | 0                                                                   |

The backend emails five links with a key, and they are the five in this table. The new sign-in email links to `/account/sessions`, with no key.

## Acceptance criteria

1. No API call (`/api/`, `/_allauth/`) from a page load at `/account/verify-email/{key}`, `/account/password/reset/key/{key}` or `/account/export/{key}` (signed in, and signed out on its way to sign in) has the key in its Referer. The same for a load of the sign-in page with the export link in `next`.
2. A browser test for each of these addresses shows it, and fails without the fix.
3. The organizer invite, the club invite, the sign-out page with an invite in `next`, and the link request stay covered, each with a browser test.
4. Nothing else changes: `holdsLinkAddress` answers the same for every address, so history entries are kept and replaced as before. Addresses without a key get no policy.

## Files that change

- `app/src/lib/domain/routes.ts`: `verifyEmail: '/account/verify-email/[key]'` and `passwordResetKey: '/account/password/reset/key/[key]'`, so the guard does not spell out paths a second time.
- `app/src/lib/features/auth/guard.ts`: `holdsAccountKey(url)`, true when the path is one of the three addresses with something after its base, or when `safeNext` of `next` is. It shares the "base, then a key" check with `isInvitePath`.
- `app/src/lib/features/auth/referrer.ts`: `hideAddress` acts when `holdsLinkAddress(url)` or `holdsAccountKey(url)`. Update its comment.
- `app/src/lib/features/auth/referrer.test.ts`: the three addresses, and sign in with the export link in `next`, are hidden. `/account/export/made-up-key` moves out of the "leaves alone" list: that line recorded the defect. The bases without a key (`/account/export`, `/account/verify-email`, `/account/password/reset`, `/account/password/reset/key`) and `/account/sessions` are left alone.
- `app/src/lib/features/auth/link-address.test.ts`: `holdsLinkAddress` stays false for the three addresses.
- `app/e2e/emailed-keys.spec.ts` (new): one test for each row of the table above. It also checks that the load made at least one API call, so an empty list can't pass.
- `app/e2e/data-export.spec.ts`: its check of the policy on the download page expects two `meta` tags. The page now has two once it renders, as the invite pages do: the one from the app's start and its own. The old check needed exactly one, so it passed only when it ran before the page rendered.
- `app/AGENTS.md`: what `hideAddress` does for these links, and why their check is its own function.
- This plan.

## Order of work

1. Commit the unit and browser tests, failing for the three addresses.
2. Make them pass.
3. Run the full gate, then the live drive.

## Risks

- Widening `holdsLinkAddress` itself would also change which history entries are replaced and what a sign out does. So the new check is its own function.
- The policy stays for the rest of that page load, as it does for an invite. The API calls use `fetch` in `cors` mode, which still sends `Origin` on a POST, and that is what the backend's CSRF check reads. The browser tests for verifying, resetting and downloading cover the calls that follow. The live drive checks `Origin` on a real POST.

## Not done

- The app's own files, requested before any of its code runs, still carry the address to the host that served it. That host already has it. This is the limit recorded for invites (`plans/organizer-members/plan.md`).
- One policy for every page in `app.html` would cover those too, but changes every page's requests. Not needed for this.

## Proof

- Criterion 1 and 2: `emailed-keys.spec.ts` and `referrer.test.ts`, seen failing first.
- Criterion 3: the other rows of `emailed-keys.spec.ts`, which pass before and after.
- Criterion 4: `link-address.test.ts`, the "leaves alone" list, and the existing suites.
- Live drive: a build with the mocks off, served by a small local server that records the Referer and Origin it really receives, at each address, before and after the fix.

## Steps

- [x] Failing tests
- [x] Fix
- [x] Gate and live drive

## Live drive

A real server got the key in the Referer of 2 of 4 calls at the verify link, 2 of 4 at the reset link, 5 of 8 at the data export link signed in and 2 of 2 signed out, before the fix. After it, none did, also with an encoded key, a refused key, and the app's service worker in control. Each POST (verify, reset, sign in, download) still arrived with its `Origin`. `/account/login` still sends its ordinary Referer.
