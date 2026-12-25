# OPEN app

The SvelteKit frontend for OPEN. See the [root README](../README.md) for the project overview and [AGENTS.md](AGENTS.md) for the available commands and conventions.

This page shows how to run the app on your machine, with or without the real backend.

## Prerequisites

For the app alone:

- Node 26 (see [`.nvmrc`](../.nvmrc)). `engines.node` in `package.json` asks for it too, and with `engineStrict` on, `pnpm install` stops on any other version.
- [pnpm](https://pnpm.io/).

To also run the backend, which lives in the [backend repository](https://github.com/openpickleball/backend):

- [uv](https://docs.astral.sh/uv/getting-started/installation/). It installs Python 3.13 for you.
- [Docker](https://docs.docker.com/get-docker/) with Compose v2. The backend runs Postgres and Valkey from `compose.yaml`. Ports 5432 and 6379 must be free on `127.0.0.1`.
- The backend's own README is the source of truth. If a command below stops working, check it there.

## Run the app

From `app/`:

```sh
pnpm install
pnpm dev
```

The app is at http://localhost:5173. With no `.env`, it talks to the backend (see below). To run it with no backend at all, use a mock mode.

### Settings

Settings go in `app/.env`, which git ignores. There are two. `PUBLIC_API_MOCK` picks the mock mode:

| Value                     | What it does                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `PUBLIC_API_MOCK=off`     | The default. Every API request goes to the real backend.                                                                 |
| `PUBLIC_API_MOCK=missing` | Only the endpoints the backend does not have yet, and City suggestions, are mocked. Today that is only City suggestions. |
| `PUBLIC_API_MOCK=all`     | The whole API is mocked in the browser, with made-up players. No backend needed.                                         |

Anything else counts as `off`. The value is fixed when the dev server starts, so restart `pnpm dev` after you change it. Ratings on the profile page have the app's label in every mode: Demonstration, or Pilot rating once the pilot opens (`PILOT_OPEN` in `src/lib/pilot.ts`). In `all` they are made up.

`PUBLIC_STATUS_URL` is the address of OPEN's status page, which Settings > Help and about links to. Unset, it is `https://status.openpb.org/`. Set it only to point a build somewhere else, such as staging. The value is fixed in the same way, and a value that is not an `http:` or `https:` address counts as unset.

The City field at signup and on Profile details (`/profile/details`) asks Photon (`photon.komoot.io`) for suggestions from the browser. In `off` it calls the real Photon, so it needs a network connection. In `missing` and `all` a mock answers with made-up places.

With `all`, you can sign in as `player@example.com` (see `src/lib/mocks/fixtures.ts` for the password and the other made-up players).

For two-factor, the mocks also have `organizer@example.com` (a member of a made-up verified organizer, no two-factor yet), `twofactor@example.com` (two-factor on) and `moderator@example.com` (must have two-factor and has none, so the API answers `mfa_required`). The mock accepts `MOCK_TOTP_CODE` (`123456`) as the current code from any authenticator app, and each of `MOCK_RECOVERY_CODES` once.

For passkeys, `passkey@example.com` has no two-factor and no passkey, so it is offered one after it signs in. The mock checks each passkey's challenge, origin and type, but not its signature, so a browser's own passkey or a Chromium virtual authenticator works (see `addVirtualAuthenticator` in `e2e/helpers.ts`). Against the real backend, passkeys need `WEBAUTHN_RP_ID=localhost` in the backend `.env`, as in its `.env.example`, and the app's origin allowed: `WEBAUTHN_ALLOWED_ORIGINS` defaults to `FRONTEND_URL`, so set `FRONTEND_URL=http://localhost:5173` or add that origin to `WEBAUTHN_ALLOWED_ORIGINS`. `pnpm dev:stack` notes an `.env` that sets anything else, and never changes it.

For account deletion, `staff@example.com` is a staff account with two-factor on. After the confirm prompt, deleting it from the profile answers 409, because it is staff. In a tab, a deleted mock account stays deleted across reloads until `window.__openMock.reset()` runs. A new tab starts again from the made-up accounts.

For a copy of your data, the mock email always has the key `mock-export-key` (`MOCK_KEYS.dataExport`), and `window.__openMock.mail()` lists the email. After a request on Copy of your data (`/profile/data`), open `/account/export/mock-export-key` while signed in as the same account. The key works once. A new request makes it work again. Any other key is refused. Each account can make 3 requests with a recent confirm, then the mock answers 429 until `window.__openMock.reset()`.

For Connected apps (`/profile/connected-apps`), `organizer@example.com` has two made-up apps, one used and one not. `player@example.com` starts with none. As `player@example.com`, allow a made-up request at `/link/consent?request={handle}` to add its app (`LINK_HANDLES` in `src/lib/mocks/fixtures.ts`, any but `ended`). Each request works once, for 10 minutes after it is first opened, until `window.__openMock.reset()`.

For sign-in with a provider (backend ADR 0151), the mocks offer none until `window.__openMock.edit((state) => { state.providers = [{ id: 'dummy', name: 'Dummy' }]; })`. For the Google button, use `{ id: 'google', name: 'Google' }`, then reload the page. MSW can't answer the page load to a provider, so `window.__openMock.answerProvider({ provider: 'dummy', uid: 'made-up-1', email: 'new.player@example.com', verified: true })` stands in for the round trip. Its `provider` must be one that is on, so use `'google'` there after turning on Google. Then open `/account/provider/callback`. With a local backend, the button shows when the backend's `.env` has `GOOGLE_LOGIN_ENABLED=true`, `GOOGLE_CLIENT_ID` and `GOOGLE_SECRET` (see `docs/social-login.md` there). With made-up values Google answers with its own error page.

For the agreements hold (backend ADR 0082), `agreements@example.com` accepted older versions of both the Terms of Service and the Privacy Policy, and `privacy@example.com` an older Privacy Policy only, so the mock answers 403 `agreements_required` until they accept on the notice. Neither has a player yet. `window.__openMock.moveAgreementVersion('terms_of_service')` or `('privacy_policy')` publishes a new version mid-session, so every account is held until it accepts. `window.__openMock.failNext(method, path, status)` answers the next matching call with that status, once, for testing failures the mock service worker would otherwise hide from Playwright's `page.route`.

For a match its players reported that an organizer or an app then sends too, `window.__openMock.confirmReport('M-7QK2-H9WD-3NFK')` confirms a pending match the same way. It is then confirmed, but it still needs `player@example.com`'s team to confirm it before it is rated (backend#647).

Sign-in pauses after 5 wrong passwords for one address within 5 minutes, or 20 within an hour, as in the backend. The pause lasts across reloads in the tab, and a password reset or `window.__openMock.reset()` clears it.

The mock refuses a few made-up passwords as found in a data breach (`BREACHED_PASSWORDS` in `src/lib/mocks/store.ts`), so sign-up, a password reset and a password change can show that message.

For profile pictures, `player@example.com` has none and may add one on Profile details (`/profile/details`). `kit@example.com` owns Kit Ashdown (`PICTURE_PLAYER` in `src/lib/mocks/fixtures.ts`), the one player who starts with a made-up picture, which other signed-in players can see and report on Kit's profile. `juniper@example.com` owns Juniper A. (`MINOR_PLAYER`), aged 13 to 17, who may not add one. The mock's pictures are generated shapes, never photos: it keeps nothing of an uploaded file and draws its own picture instead.

For Notifications (`/notifications`), `player@example.com` has six made-up notifications, three of them unread, and the other accounts have none (`NOTIFICATIONS` in `src/lib/mocks/fixtures.ts`). A data export request adds one. Marking them read lasts until `window.__openMock.reset()`.

For Signed-in devices (`/account/sessions`, the page the new sign-in email links to), `player@example.com` has two made-up sessions on other devices and `twofactor@example.com` has one (`OTHER_SESSIONS` in `src/lib/mocks/fixtures.ts`). Signing them out lasts until `window.__openMock.reset()`. A password reset ends them all, as in the backend. Changing the password on Password and security (`/profile/security`) ends them too and keeps this one.

The mocks also cover the Organize page (`/organizer`). `organizer@example.com` is an admin of a made-up verified organizer that has made-up Events. `manager@example.com` has two-factor on. It is a match manager of the same organizer and a member of a made-up unverified one. `player@example.com` is not a member at the start, so the page is not found for them until they accept the made-up invite (see Members below). `manager@example.com` can settle the dispute on the made-up Event match (`EVENT_MATCH`), from "Disputes to settle" below the Events or at `/matches/M-W6RT-3MXC-8KHV`. That section lists matches, so a member with no player yet gets a link to Profile details there, which asks for the player details once. `organizer@example.com` has no two-factor, so it sees no disputes and is pointed to two-factor setup. With `all`, two helpers in the browser console change an account: `window.__openMock.turnOnTwoFactor(email)` turns two-factor on, and `window.__openMock.removeMembership(email, organizerCode)` removes a membership, as if an admin had removed it. No made-up match has a disputed void: to reach one, turn two-factor on for `organizer@example.com`, void `M-F7JC-2VWA-9HM8` (`COUNTED_EVENT_MATCH`) from its Event as that admin, dispute the void at `/matches/M-F7JC-2VWA-9HM8` as `player@example.com`, then sign in as the admin again and settle it from "Disputed voids to settle". That match was played before its Event starts, so restoring it as it was is always refused (422): keep the void, or record the right result with a date of the Event.

The mocks also take a CSV results file on an Event page (`/organizer/events/{code}`, from "Upload results" on `/organizer`): first the check, which records nothing, then the recording, and show its report at `/organizer/results-files/{code}`. They check the file only roughly: the header, the date column, the player ID columns (only the mock players' codes are known), the names and the scores (by the upload's own game target, win by and score cap), and a row with the same teams, date and scores as a match an earlier row or upload recorded is a duplicate, unless its own `matchNumber` (an optional last column) says it is another match. A row with the teams and date of a stored match but other scores gets a warning that it would be held, and both are on hold once it is recorded. A file is taken only until 30 days after its Event ends, as in the backend: the league (`E-SEED-0001`) takes one until 13 January 2027, and the other made-up Events answer 409. The report is pending on its first read and done (or failed) from the next, and a read of its Event's Uploads counts as one. The Event page lists the uploads, and each opens at `/organizer/events/{code}/uploads/{file}`. A void of a whole upload handles half of its matches at each read of its state, so it shows running, then finished. With `all`, `window.__openMock.ageSteps()` makes the session's last sign-in and two-factor steps too old for an upload, so the check or the recording asks the organizer to confirm first (with a code, or the password for an account without two-factor).

For Platforms (`/organizer/platforms/{code}`, from "Your organizers" at the end of `/organizer`), the verified organizer (`G-K7MQ-2RD4`) has made-up platforms in every status, and one that it both owns and granted (`PLATFORMS` and `APPLICATION_GRANTS` in `src/lib/mocks/fixtures.ts`). `organizer@example.com` can grant and remove there once `window.__openMock.turnOnTwoFactor` has turned its two-factor on. `madeUpPaddlePlanner` followed by zeros up to 40 characters (`PLATFORM_IDS.planner`) is a client ID it can grant. `manager@example.com` sees that list with no buttons, and is an admin of the unverified organizer (`G-WN3P-8TQX`), where it can only remove. Changes last until `window.__openMock.reset()`.

For Members (`/organizer/members/{code}`, from "Your organizers"), `captain@example.com` has two-factor on and is the admin of two made-up organizers, the unverified `G-M4WF-9NQ2` and the verified `G-BR7K-3MXR`. Only the verified one has "List on openpb.org". The first has members of every kind: `scorer@example.com` (in both), `keeper@example.com` (a long name), `steward@example.com` (no player) and an inactive account with no name to show. The last admin with two-factor can't leave, so use `window.__openMock.turnOnTwoFactor('scorer@example.com')` and make that member an admin first. `window.__openMock.mail()` lists the invites sent, with their keys. One invite is there from the start: sign in as `player@example.com` and open `/organizer/invites/made-up_organizer-invite0000000000000000000` (`MOCK_KEYS.organizerInvite`). It works once. Changes last until `window.__openMock.reset()`.

For clubs (`/clubs/{code}`, from Clubs on `/organizer`), `warden@example.com` has two-factor on and is an admin of two made-up clubs, `C-JNPR-4CRT` and `C-TRNW-5KPD`. The first one's name is in use, so it can't change, and it allows the organizer `G-K7MQ-2RD4`. `secondadmin@example.com` is an admin of the second one, `caretaker@example.com` (no player) of the first one, and neither has two-factor. `bothroles@example.com` has two-factor on and is an admin of the first one and a member of an organizer. The last admin with two-factor can't leave, so to leave `C-TRNW-5KPD` as `warden@example.com`, use `window.__openMock.turnOnTwoFactor('secondadmin@example.com')` first. `window.__openMock.removeClubAdmin(email, clubCode)` removes an admin, as if another one had. One invite is there from the start: sign in as `player@example.com` and open `/clubs/invites/made-up_club-invite000000000000000000000000` (`MOCK_KEYS.clubInvite`). It works once. Any player can create a club at `/clubs/new`. Changes last until `window.__openMock.reset()`.

### The `/api` proxy

`pnpm dev` forwards `/api`, `/_allauth` and `/oauth/` to the backend at `http://127.0.0.1:8000` (see `vite.config.ts`). The browser only ever talks to the backend through `localhost:5173`, so the session cookie and CSRF protection work without CORS settings.

## Run the whole stack

With the backend cloned next to this repo (or `BACKEND_DIR` set to its path), one command starts everything. From `app/`:

```sh
pnpm dev:stack
```

It starts Postgres and Valkey, runs the migrations, then runs the backend on port 8000, a Celery worker (it prints account emails) and the app on port 5173 with `PUBLIC_API_MOCK=off`. On the first run it creates the backend `.env` with `FRONTEND_URL=http://localhost:5173` and a newly generated `FIELD_ENCRYPTION_KEYS`, which two-factor setup needs. The key is never printed. It never changes an existing `.env`. If that file has no key, the script prints the command that generates one, for you to paste in. Add `--seed 20` to add 20 made-up players and verify their accounts (see [Verified accounts and logins](#verified-accounts-and-logins)). Each seed run adds a new set.

Ctrl+C stops everything and keeps your local data. To stop it from another terminal, run `pnpm dev:stack --stop`. Postgres and Valkey stop too, unless they were already running before the stack started. Ports 5432, 6379, 8000 and 5173 must be free. The script checks them first and names the container in the way.

The sections below do the same steps by hand.

## Run the backend

From a clone of the backend, next to this one (`../backend`). First copy the settings and point links in emails at the app:

```sh
cp .env.example .env
```

Then edit `.env` and set the web app's address (the default is for another app), so links in emails open the app you are running:

```sh
FRONTEND_URL=http://localhost:5173
```

Then:

```sh
uv sync
docker compose up -d --wait
uv run python manage.py migrate
uv run python manage.py seed_dev_data --players 20
uv run python manage.py runserver
```

To run the server in a container instead of `runserver`, use `docker compose --profile web up -d --wait` after `migrate`. It also starts the Celery worker (see Email), and it uses the same port, so stop one before starting the other.

The backend then answers on http://127.0.0.1:8000. Check it at http://127.0.0.1:8000/api/v1/health/live.

`seed_dev_data` adds made-up players and confirmed matches. Every name comes from a generator and every email is on `example.com`, `example.org` or `example.net`. Each run adds a new set. To start over, run `docker compose down -v` in the backend, then the steps above again.

To stop: press Ctrl+C in the `runserver` terminal, then run `docker compose down` in the backend.

When the backend changes its API, update your backend checkout, then run `pnpm api:pull` and `pnpm api:gen` to update the typed client. `api:pull` copies `openapi/openapi.json` from `../backend` (set `BACKEND_DIR` for another path) and needs no running server. See `src/lib/api/README.md`.

## Email

The backend never sends mail while it handles a request. It saves each message, and a Celery worker sends it. In local development, with `DJANGO_DEBUG` on and `EMAIL_BACKEND` empty, the worker prints the message to its own console. Nothing leaves your machine. Queued mail prints only while the worker is running.

So to receive a verification email, run a worker in a second terminal, in the backend:

```sh
uv run celery -A config worker -Q ratings,email,webhooks,default -l info
```

Sign up in the app. The worker prints the email, with a link like this:

```text
http://localhost:5173/account/verify-email/OA%3A1xThTA%3A...
```

Open that link in the browser. It lands on the app's `/account/verify-email/[key]` page, which verifies the address, and the backend creates your player from your signup details. Without a worker, you can mark an address verified from the shell instead, but that skips the backend's confirm step: no player is made, your signup details wait, and the app asks you to check them ("Check your details").

## Verified accounts and logins

Sign-in needs a verified email. The seed command creates accounts that are not verified, so you cannot sign in with them yet. Until backend issue [#195](https://github.com/openpickleball/backend/issues/195) (seed logins) ships, run this in the backend. It marks every `example.com`, `example.org` and `example.net` account as verified, and prints each player's login and OPEN Code:

```sh
uv run python manage.py shell -c "
from allauth.account.models import EmailAddress
from apps.players.models import Player
for p in Player.objects.select_related('account').order_by('pk'):
    a = p.account
    if a.email.rsplit('@', 1)[-1] in ('example.com', 'example.org', 'example.net'):
        EmailAddress.objects.update_or_create(user=a, email=a.email, defaults={'verified': True, 'primary': True})
        print(a.email, p.public_code, p.display_name)
"
```

It is safe to run again. Each line is the email, the OPEN Code and the made-up name.

The seeded accounts all use the password `made-up-test-password`, which comes from the backend's test factories. It is for local development only. An account you sign up for yourself keeps the password you chose. To verify it, open its email link, which also creates its player. The snippet above only lists accounts that already have a player. Marking a new account's address verified any other way skips the backend's confirm step, so no player is made and the app asks you to check your signup details.

The command prints no real data. Do not put real player names, emails or matches in your local database if you plan to share screenshots or logs.

### Your own OPEN Code

The app reads your code from `GET /api/v1/me/player` (backend [#124](https://github.com/openpickleball/backend/issues/124)). The backend keeps the details you gave at signup with your account and creates your player when you confirm your email, on any device (backend ADR 0094). The app never creates a player from those details by itself. If your password changed before you confirmed your email, the backend keeps them waiting instead: the app reads them from `GET /api/v1/me/signup-details` and shows them under "Check your details", with "These are my details" (`POST /api/v1/me/player` with `{}`) and "Change details" (the details form, filled in, whose values replace them). If no details wait (an account from before the change, a signup from before the change held only in the browser session, a login address that is not verified, or more than 30 days after signup), the app asks for your first and last name, birth month and year and gender, then creates the player. In the mocks, `waiting@example.com` has details waiting. The app never asks you to type in your own code, and keeps nothing about it in the browser. If `me/player` fails or can't be reached, the screen shows an error with Try again. To look up the code of a player you created some other way, print it with:

```sh
uv run python manage.py shell -c "
from apps.players.models import Player
print(Player.objects.get(account__email='your.email@example.com').public_code)
"
```

## Hosting on App Platform

The app is live at `https://app.openpb.org/`. It is the `app` static site in the backend's App Platform app `open-backend-production`. The backend's `.do/production.yaml` is the source of truth for the spec: the backend repository owns it and checks it with its `config/tests/test_app_spec.py` and `doctl apps spec validate`.

### Releases

A merge to `main` does not reach players. The app builds only when the backend's app deploys. To release:

1. Merge to `main`, and let nothing else merge until the release is live.
2. Tag `main`'s head and push the tag: `git fetch origin && git tag v1.2.3 origin/main && git push origin v1.2.3`.
3. Approve the "deploy to production" job of the Deploy app run (`.github/workflows/deploy-app.yml`). Reviewers of the `production` environment can, and the environment accepts only `v*` tags. The environment lets administrators bypass its rules, so a repository admin can also deploy without the approval.

The tag is not the app version that Settings shows. That is `version` in `app/package.json`, and a release does not change it. The commit Settings shows next to it is the commit the build was made from.

This is not two-person control. While the environment's "Prevent self-review" setting is off, one maintainer can tag and approve their own release.

The settings the maintainer owns:

- The `production` environment on `openpickleball/frontend` has a required reviewer, accepts deployments only from `v*` tags, and holds the variable `DIGITALOCEAN_APP_ID` and the secret `DIGITALOCEAN_ACCESS_TOKEN`.
- The token is its own DigitalOcean token, separate from the backend's. It is custom-scoped to `app:read` and `app:update`, plus `actions:read`, `regions:read` and `sizes:read`, which `app:update` requires. It has no database scopes, because the run only starts a deployment of the existing spec. This is not yet checked against a real run: if a release fails on a missing scope, create a new token that adds `database:read` and `database:update`.
- To rotate the token, generate a new one with the same scopes, run `gh secret set DIGITALOCEAN_ACCESS_TOKEN --env production --repo openpickleball/frontend`, then delete the old token.
- The "Protect release tags" ruleset on `v*` blocks creating, updating and deleting tags, and only repository admins bypass it. A tag push runs the workflow as it is at the tagged commit, which is why the ruleset restricts `v*` tags.

What the run checks:

- Before anyone is asked to approve: the tagged commit is `main`'s head.
- After approval, before it deploys anything:
  - `main`'s head is still the tagged commit.
  - No deployment is in progress or pending, and none created since the active one is still in a phase that is not final. An older deployment stuck in such a phase does not count.
  - The app has an active deployment, with an id. A newer deployment that ended `ERROR`, `CANCELED` or `SUPERSEDED` blocks the release only when it carries a spec change that is not live: its spec differs from the active deployment's. Then the run refuses until that change is rolled back or fixed in the backend. A failed frontend release has the same spec, so it does not block the next tag.
  - The live spec and the active deployment's spec both exist and both have backend components (`services`, `workers`, `jobs`). Each component is in both, and names the same image digest in both.
  - The live spec is the same as the spec the active deployment runs. Any other difference, such as an env value, a route or a size, is a spec change that is not live, so the run refuses until it is rolled back or deployed from the backend. The run never prints the spec.

  This keeps a frontend release from shipping a backend release that failed or was never approved. When a check fails, nothing deploys: wait for the other deployment to finish, or settle the backend's deploy, then rerun the job.

- After the deploy: the new deployment is `ACTIVE` within 30 minutes, it built the tagged commit, and `https://app.openpb.org/` answers with status 200 (a redirect does not count). The run starts the deployment with a fresh build (`--force-rebuild`). If App Platform records another commit whose `app/` files are the same as the tag's (an older one from a reused build, or a newer one when `main` moved during the build without changing `app/`), the run passes with a warning that names that commit. The run's summary shows the tag, the commit, the deployment, its phase, the commit it built and the result.

The decisions are in `scripts/deploy-app.mjs`, tested in `src/deploy-app*.test.ts`.

Things to know:

- **Every release redeploys the whole app.** The backend's `web`, `worker` and `beat` restart on the digest they already run, and the `migrate` job runs and finds nothing to do.
- **The build is always `main`'s head.** App Platform's git source has no commit field, so it builds the branch, not the tag. That is why the tag must be the head. If something that changes `app/` merges between the check and the build, the run fails on the commit check, but that commit is live. Tag the new head if it is fine, or revert it on `main` and tag again.
- **Rolling back** means a revert on `main`, then a new tag on the new head. Running the workflow from an older tag does not roll back: that tag is not `main`'s head, so the run stops before approval.
- **A backend deploy also ships the app.** The backend's deploy rebuilds the app from frontend `main`'s head too, so keep `main` ready to release.
- A run by hand (Run workflow) from a `v*` tag repeats a release, for example after a refused check. The tag must still be `main`'s head. A run from a branch deploys nothing.

### Why the app joins the backend's app

App Platform routes paths only between components of one app. The app calls `/api/` and `/_allauth/` on its own origin, and the backend keeps `CORS_ALLOW_CREDENTIALS` off, so sign-in only works when the backend and the app share a host. `/oauth/` goes to Django on the same host too, and the service worker leaves it alone. It holds the partner token endpoints (`token/` and `revoke_token/`), which only partners call, and `authorize/`, where Log in with OPEN starts. The app never fetches any of them, but after a sign-in it can send the browser to `/oauth/authorize/`. The app is therefore a `static_sites` component in the backend's spec, `.do/production.yaml` in `openpickleball/backend` (app `open-backend-production`), next to its `web` service.

### What the spec sets for the app

This is the shape of it. Read the values in the backend's `.do/production.yaml`.

- A `static_sites` component named `app`, built from `app/` on `main` of this repository. Its `git` source takes a clone URL, so a merge here does not deploy it (see [Releases](#releases)).
- The build command is `pnpm build && pnpm check:build`, so a build that ships mock code or a broken content security policy fails the deploy.
- `PUBLIC_API_MOCK` is `off` and `APP_COMMIT` is the commit App Platform built, both at build time.
- `catchall_document` is `index.html`, so every path without a file gets the app's shell.
- `app.openpb.org` is a domain of the app. On it, `/api/`, `/_allauth/` and `/oauth/` go to the `web` service with the prefix kept, and every other path goes to `app`. Every path on `api.openpb.org` goes to `web`.

### Backend steps for the first deploy

These were the open items in the backend repository before the first deploy. There is no record here of how each was checked. They are kept for a future change of host.

- `DJANGO_ALLOWED_HOSTS` had to allow `app.openpb.org` as well as `${APP_DOMAIN}` (backend#183 sets the hosts).
- Adding `static_sites`, `domains` and `ingress`, and changing `DJANGO_ALLOWED_HOSTS`, must also update the backend's `config/tests/test_app_spec.py`. `test_spec_has_exactly_the_components` limits the top-level keys, `BINDINGS` pins `DJANGO_ALLOWED_HOSTS` to `${APP_DOMAIN}`, and `test_env_values_are_exactly_the_planned_ones` checks every env value. The backend's gate for the spec is that test plus `doctl apps spec validate`.
- Keep `SECURE_CONTENT_TYPE_NOSNIFF` on. `script-src 'self'` trusts every same-origin path, Django's included, so a response must never be run as a script because of a guessed type.
- Not checked: adding a custom domain may change what `${APP_DOMAIN}` resolves to. Check it before relying on it for the allowed hosts.

CSRF needs no extra trusted origin. The app and Django share the origin, so the `Origin` header matches the request host (with `SECURE_PROXY_SSL_HEADER` behind the platform's proxy).

### What App Platform cannot do

- **Response headers.** A static site component has no field for them. The content security policy (`src/csp.ts`) travels in the page instead, as the `<meta http-equiv="content-security-policy">` that SvelteKit writes into `build/index.html`.
- **Framing protection.** A meta policy ignores `frame-ancestors` (and `report-uri` and `sandbox`), and `X-Frame-Options` is a header. So any site can put the app in a frame. That gap stays open until the app is served by something that sends headers.
- **The service worker.** The meta policy covers the page, not `service-worker.js`. A worker gets its policy only from its own response headers, and the platform sends none.

`pnpm dev` and `pnpm preview` render pages on the fly, so they send the same policy as a response header, not the meta tag. In dev SvelteKit adds `'unsafe-inline'` to `style-src` and `style-src-attr` for Vite's injected styles. The built `index.html` is what App Platform serves.

### Open before the first deploy

These could not be checked before the first deploy, and there is no record here of how each turned out. They are kept for a future change of host, and are worth checking again then:

- The Node and pnpm versions the buildpack picks. The app needs Node 26 and the pnpm in `packageManager`. The `.nvmrc` sits at the repository root, outside `source_dir`, so the buildpack cannot see it. It reads `engines.node` in `package.json` instead, so check that the build log shows Node 26.
- Cache headers on `service-worker.js`, `index.html` and `/theme.js`. All three keep the same name across builds, so they must be revalidated on every load, or players keep an old shell, an old policy or an old theme script until the cache expires. Files under `/_app/immutable/` can be cached for a long time.
- `catchall_document` answers every missing path with `index.html` and status 200, including an old `/_app/immutable/` chunk that a new build removed. A page from the old build then gets HTML where it expected a script.
- That `/api/`, `/_allauth/` and `/oauth/` reach Django with their prefix, and that the session cookie and CSRF work on `app.openpb.org`.
- That the page shows no content security policy errors in the browser console.

## Tests

| Command            | What it runs                                                                                                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`        | Unit and component tests.                                                                                                                                                                                           |
| `pnpm e2e`         | Playwright tests against a production build with `PUBLIC_API_MOCK=all`. No backend.                                                                                                                                 |
| `pnpm e2e:webkit`  | The same tests in WebKit (iPhone 15). Needs `pnpm exec playwright install webkit`.                                                                                                                                  |
| `pnpm e2e:pwa`     | Manifest, service worker and offline shell, against a build with the mocks off (port 4184, or `E2E_PWA_PORT`). Do not run it at the same time as `pnpm e2e`.                                                        |
| `pnpm e2e:live`    | One happy path against the real local backend. Local only, never run in CI.                                                                                                                                         |
| `pnpm check:build` | After `pnpm build` with the mocks off: checks that `build/` has no msw code, no mock fixtures and no `mockServiceWorker.js`, and that `index.html` has one content security policy that hashes every inline script. |

`pnpm e2e` serves the build on port 4183. Set `E2E_PORT` to use another port, for example when two checkouts run at the same time:

```sh
E2E_PORT=4194 pnpm e2e
```

### Live happy path

`pnpm e2e:live` starts `pnpm dev` on port 5174 with `PUBLIC_API_MOCK=off` (set `E2E_LIVE_PORT` to change the port). Then one test signs in, records a singles match against another player, checks that the match page says it is waiting for the other team, and finds the match in the matches list.

It needs the backend running as described above, with seeded players that are verified. Pick two players from the snippet's output, and pass them in the environment:

```sh
LIVE_EMAIL=player1.example@example.com \
LIVE_PASSWORD=made-up-test-password \
LIVE_OPPONENT_CODE=P-CCCC-DDDD \
pnpm e2e:live
```

| Value                | What it is                               |
| -------------------- | ---------------------------------------- |
| `LIVE_EMAIL`         | The email of a verified, seeded player.  |
| `LIVE_PASSWORD`      | That player's password.                  |
| `LIVE_OPPONENT_CODE` | The OPEN Code of a second seeded player. |

The test skips, and says why, when the backend does not answer or `LIVE_EMAIL`, `LIVE_PASSWORD` or `LIVE_OPPONENT_CODE` is missing. It skips before `pnpm dev` starts when a value is missing. Each run adds one pending match to your local database. The scores come from the time of day. From the second run on one day, the app asks whether the same two played again, and the test answers Yes. The backend lets a match name at most 10 earlier ones, so after about ten runs on one day, use another opponent. It is not part of `pnpm e2e` or `pnpm test`.
