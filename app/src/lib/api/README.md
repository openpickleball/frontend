# api/

Transport only: generated types, the two openapi-fetch clients, CSRF handling and `AppError`. No Svelte and no `domain/` imports.

- `schema/open.json`, `schema/allauth.json`: committed snapshots of the backend's OpenAPI documents.
- `generated/`: types made from the snapshots by `pnpm api:gen`. Do not edit. CI re-runs `api:gen` and fails if the folder changes.
- `client.ts`: `createApi()` and the app-wide `api` (`api.open`, `api.allauth`, and `api.upload` for file uploads, with `api.uploadFetch`, its timed fetch, which an upload wraps so the CSRF resend goes through it too). The generated paths already include their prefix (`/api/v1/...`, `/_allauth/{client}/v1/...`), so the base URL is empty. Pass `allauthParams` on every allauth call. Call `api.initCsrf()` once at startup.
- `ApiOption` (`{ api?: Api }`) is the one way to use another client. Every feature service that calls `api` takes it as its last argument and uses the app-wide `api` without it. Node tests pass a client from `createApi({ baseUrl, fetch, getCookies })` with a cookie jar on each call, for example `listMatches(code, 0, { api })`. There is no module-level setter, so nothing has to be restored after a test.
- `api.onUnauthenticated`, `api.onMfaRequired` and `api.onAgreementsRequired` call a listener on every 401, 403 `mfa_required` or 403 `agreements_required` from `open` and `upload`. The caller still gets the response. The root layout registers them, so every screen is covered. `onUnauthenticated` also takes a `stamp` function, run as each request is sent, and hands its value for the refused request to the listener, so the session watcher can tell a late answer for an account that has left (frontend#609).
- `api.beforeChange` runs a check before every change, and again before a CSRF resend. When it throws, nothing is sent. The root layout registers `watchAccountBeforeChanges` with it, which asks the backend who is signed in, because another tab can have changed the account. allauth's calls for signing in, signing up, resetting a password and signing out are left out. A refused change is kind `conflict` with code `ACCOUNT_CHANGED` and no status.
- `csrf.ts`: copies the CSRF cookie into `X-CSRFToken` on unsafe methods and retries once after a CSRF 403. The cookie is `__Host-csrftoken` when the backend runs with DEBUG off (production) and `csrftoken` with DEBUG on (local). The app reads `__Host-csrftoken` first, then `csrftoken`, so one build works in both. The header is `X-CSRFToken` either way. The session cookie is HttpOnly and never read.
- `errors.ts`: `toAppError(error, response?)`. `unwrap.ts`: `unwrap(call)` returns data or throws an `AppError`.
  - Only a `fetch` that got no answer is kind `network`. The clients mark it as it happens. A 200 that is not JSON, an aborted call or any other thrown error is kind `server`, with the thrown value in `cause`.
  - `AppError` is a class that extends `Error`, so it has a stack and a cause. `isAppError` also accepts a plain object with the same fields, as tests build them.
  - A request with no answer after 20 seconds (`REQUEST_TIMEOUT_MS`, or `timeoutMs` on `createApi`) is aborted and becomes kind `network` with code `timeout`. An abort the caller asked for stays kind `server` with code `aborted`.
  - `api.upload` is `api.open` again, with the same middleware, for file uploads only. It waits 120 seconds (`UPLOAD_TIMEOUT_MS`, or `uploadTimeoutMs` on `createApi`), since a file of up to 1 MiB can take a while on a slow phone connection.
  - A 429 is kind `throttled`. The backend's sign-in lockout is a bare 429 now (backend ADR 0047). The older lockout form, a 400 with code `too_many_login_attempts`, is still handled and is `throttled` too.
  - `retryAfter` is the wait from a `Retry-After` header, in whole seconds, on any response that has one: delta seconds, or an IMF-fixdate in GMT turned into seconds from now. It is unset without the header and for any other value, such as another date format, `1.5` or a number too big to be a safe integer. allauth's 429, including the login lockout, sends none; the OPEN API's 429s do.
  - `fieldCodes` keeps the backend's codes for each field, keyed by the same field path as `fields`, such as `password: ['password_breached']`. It is unset when no field has a code.
  - `message` is safe to show and says what to do next. It is the backend's text only for `validation` and `duplicate`, where it names the field or the match. A `validation` error with no field says so instead of pointing at highlighted fields.

## Refreshing the snapshots

The backend commits its OPEN API document as `openapi/openapi.json`. To refresh the snapshot:

1. Update a backend checkout to the commit you want. It defaults to `../backend`, next to this repo. Set `BACKEND_DIR` to use another path (a relative path starts at the frontend repo root).
2. Run `pnpm api:pull`. It copies `openapi/openapi.json` to `schema/open.json` and formats it. It stops with a message if the file is missing.
3. Run `pnpm api:gen` and commit both.

allauth headless has no export command, so `pnpm api:pull:allauth` still fetches its document from a backend running on 127.0.0.1:8000. It is the same document `HEADLESS_SERVE_SPECIFICATION` serves. Run it only when the allauth routes change.

The allauth document describes endpoints OPEN disables (phone, codes). Wrap only the ones we use.
