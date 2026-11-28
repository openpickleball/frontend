# Generate FIELD_ENCRYPTION_KEYS in dev-stack (issue #326)

**Status:** done

Risk tier: Medium. A dev-only script, but it writes an encryption key, and a fresh stack plus two-factor setup can only be proven by a live drive. Not High: no production config, auth code or backend code changes.

Domain skills: django-allauth, not applicable because no backend or allauth code changes (the live drive only uses its TOTP endpoints). django, not applicable for the same reason. Others (UI, payments, email) not applicable.

## Goal

`pnpm dev:stack` creates the backend `.env` on first run. Today it leaves `FIELD_ENCRYPTION_KEYS=` empty, so anything that encrypts a field answers 500. Two-factor setup is the first place most people meet it, and a local staff account is stuck behind 403 `mfa_required`. When this is done, a fresh stack has a working key, and an existing `.env` is never changed.

## Acceptance criteria

1. When the backend `.env` does not exist, the script creates it from `.env.example` with `FRONTEND_URL=http://localhost:5173` (as today) and `FIELD_ENCRYPTION_KEYS` set to one freshly generated Fernet key. If `.env.example` has no `FIELD_ENCRYPTION_KEYS` line, the line is added.
2. The key is generated with `uv run python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` in the backend checkout. If generation fails or prints something that is not a Fernet key, the script stops with a clear message and leaves no `.env` behind (so the next run tries again).
3. The key is never printed to the terminal, and `.env.example` is never changed. The new `.env` is readable by its owner only (mode 600).
4. When `.env` exists and `FIELD_ENCRYPTION_KEYS` is missing, empty, or only quotes (`""`, `''`), the script prints a note with the generate command and leaves the file byte for byte unchanged.
5. When `.env` exists with a key set, the file is unchanged and no key note is printed.
6. The `FRONTEND_URL` note for an existing `.env` still works as before.
7. A fresh `pnpm dev:stack`-made `.env` lets a new local staff account (made with `createsuperuser`) finish TOTP setup against the real backend.

## Files that change

- `app/scripts/dev-stack-env.sh` (new): the backend `.env` step, taking the backend dir as its one argument. Split out so it can be tested without Docker.
- `app/scripts/dev-stack.sh`: calls it in place of lines 93 to 99.
- `app/src/dev-stack-env.test.ts` (new): node Vitest tests that run the script with bash against temp dirs, with a stub `uv` first on `PATH`.
- `app/README.md`: the "Run the whole stack" paragraph says the first run also sets a generated key, and what happens with an existing `.env`.
- This plan.

## Order of work

1. Red: write `src/dev-stack-env.test.ts` for criteria 1 to 6. It fails because the script does not exist.
2. Green: write `scripts/dev-stack-env.sh`, then switch `dev-stack.sh` to it.
3. README.
4. Gate: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build` in `app/`.
5. Live drive (criterion 7).

## Risks

- Overwriting a real key loses data. The script only writes `.env` when it does not exist. It generates the key in memory first, then opens `.env` with bash noclobber. That refuses a regular file that appears at `.env` mid-run, its exclusive create also refuses a dangling symlink, and a directory cannot be opened, but noclobber still opens a device or a symlink to one. So the run counts as a success only if `.env` is then a regular file and not a symlink, and otherwise it stops and leaves `.env` as it is. A failed write removes `.env` only when it is such a regular file, which this run created, so a failed run leaves nothing of its own. Two cases are not handled. A symlink to a device (such as `/dev/stdout` or a tty) that appears at `.env` during the uv run receives the file, key included, before the run stops. A FIFO that appears then blocks the open until something reads it.
- A dev key reaching production: the key goes only into the backend's `.env`, which the backend's `.gitignore` ignores (`.env`, `.env.*`). Nothing in this repo stores it.
- `uv run` before `uv sync`: `uv run` syncs the backend env itself, so the generate step works on a fresh clone. Run it with `--quiet`.
- A stub `uv` in tests means the real generate command is proven only by the live drive.

## Proof

- Criteria 1 to 6: `src/dev-stack-env.test.ts`.
- Criterion 7, live drive: copy the backend checkout (no `.env`, no `.venv`) to a scratch dir, run `scripts/dev-stack-env.sh` on it, check the key with Fernet, run the backend from the copy on port 8000 against a fresh database in the already running Postgres (`DATABASE_URL` in the process env wins over `.env`), create a made-up staff account with `createsuperuser`, run the app with `PUBLIC_API_MOCK=off`, and finish TOTP setup through the app's dev proxy on port 5173, with the same allauth browser endpoints the app calls (login, reauthenticate, then the TOTP code). Drop the scratch database afterwards. The backend repo itself is not changed.
- Last live drive covered commit `5cd45ec` (the noclobber write and resolved backend dir): a fresh `.env` from real uv had a key Fernet accepts, mode 600 and no key in the output, and a new made-up staff account finished TOTP setup, with `GET /api/v1/accounts/me` going from 403 `mfa_required` to 200. The test file also passes with `TMPDIR` set to a symlinked dir.
- The create check was run again on commit `2262997` (the regular-file check after the write): a fresh `.env` from real uv had a key Fernet accepts, mode 600 and no key in the output. The written file's contents and path did not change, so the TOTP drive on `5cd45ec` still covers criterion 7.
- Measured on main: `app/scripts/dev-stack.sh` lines 93 to 96 copy `.env.example` with only `FRONTEND_URL` replaced, and the backend `.env.example` has `FIELD_ENCRYPTION_KEYS=` (empty), so a fresh stack has no key.

## Steps

- [x] Tests (red)
- [x] Script and dev-stack.sh (green)
- [x] README
- [x] Gate
- [x] Live drive

## Decisions

- Generate the key with the backend's own `uv run` and `cryptography`, as the issue and `.env.example` say, rather than `openssl`, so the key is a Fernet key by construction.
- Only print a note for an existing `.env` with no key, never edit it. Changing a set key loses the data encrypted with it.
- The live drive calls the allauth browser endpoints through the app's dev proxy rather than clicking through the UI. The change is the backend `.env`, not app code, so the endpoints are the path that changed. On the copy with the generated key, TOTP setup answered 200 and `GET /api/v1/accounts/me` went from 403 `mfa_required` to 200. With `FIELD_ENCRYPTION_KEYS` empty, the same setup answered 500 `ImproperlyConfigured`.
- Review fixes. The printed generate command quotes the backend dir, so it works when pasted with a space in the path. The check of an existing `.env` reads it as the backend does: an optional `export `, the last line wins, and CR, blanks, quotes and empty comma entries count as no key. The note says "missing or empty". A `.env` that is a directory or a dangling symlink stops the script with nothing written. A `.env` made during the run is never overwritten. The key reaches `awk` through its environment, not its arguments, so it stays out of the process list.
- Second review fixes. The script resolves the backend dir with `pwd -P`, as `dev-stack.sh` does, so uv runs in the real checkout behind a symlink (such as the macOS temp dir), and a missing dir stops it with a clear message. `.env` is written straight from memory with noclobber, not through a temp file and a hard link: a hard link put the key inside a `.env` that became a directory mid-run, and always failed on filesystems without hard links. An unreadable `.env` gets a note and the stack carries on, as before this change.
- Third review fixes. After the write, the script checks that `.env` is a regular file and not a symlink, and removes it on a failed write only then, so a symlink to `/dev/null` or `/dev/full` that appears mid-run is reported and left in place. An unreadable `.env.example` stops the script before uv runs, with a message naming it.
