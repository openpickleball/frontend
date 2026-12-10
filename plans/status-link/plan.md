# Plan: Link to the status page in the footer (issue #19)

**Status:** active

Risk tier: Medium. Two small link additions, but across site and app (more than a few files), and the app gains a new build-time setting that a unit test exercises only through its schema. Nothing touches auth, money, data or outward messages.

Domain skills: impeccable, not applicable because the link reuses the legal bar's existing link pattern and adds no new design. frontend-design, not applicable for the same reason. context7, not applicable because `defineEnvVars` is already used in `app/src/env.ts` and the new entry copies it. chrome-devtools-mcp:a11y-debugging, invoke for the live drive (link name with its new-tab text, both themes).

## Goal

Players and organizers can find OPEN's public status page (`https://status.openpb.org/`, served from openpickleball/status, which stays up when OPEN is down) from the site's footer and from Settings > Help and about in the app.

## Acceptance criteria

1. On openpb.org, the home page, `/terms/` and `/privacy/` each show a "Status" link in the footer's legal bar, after "Cookies". `404.html` has no footer, so it gets none (the issue's rule is "every page that has one").
2. Each site link points at `https://status.openpb.org/`, opens in a new tab (`target="_blank" rel="noopener"`) and carries the visually hidden " (opens in a new tab)", as the other off-site links in the bar do.
3. In the app, Settings > Help and about shows a "Status" row after "Privacy Policy" and before "App version", rendered with `externalRow`: a link that opens in a new tab, `rel="noopener"`, the external-link icon and the screen reader new-tab text.
4. The app reads the row's address from configuration: a new `PUBLIC_STATUS_URL` in `app/src/env.ts` (public, static). Unset, it is `https://status.openpb.org/`. A value that is not an absolute `http:` or `https:` URL also falls back to that default, so a typo or a `javascript:` value never reaches the link. A valid value reaches the link as its parsed, normalized address (`new URL(value).href`), not as the raw text.
5. Neither site nor app fetches anything from the status page. No CSP change, no new script, no new storage, so the Privacy Policy's cookies section stays as it is.
6. Site: `pnpm build` in `site/` passes, and the footer is checked in black and ivory. App: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test` and `pnpm build` pass in `app/`.

## Files that change

- `site/public/index.html`, `site/public/terms/index.html`, `site/public/privacy/index.html`: one `<a>` in the legal bar, after the Cookies link, with the same classes as its neighbors (`hover:text-secondary`) plus `target="_blank" rel="noopener"` and `<span class="sr-only"> (opens in a new tab)</span>`.
- `app/src/env.ts`: add `PUBLIC_STATUS_URL` to `defineEnvVars`, `public: true`, `static: true`, a description, and a schema that trims the value and, when it parses with protocol `http:` or `https:`, returns the parsed `href` (so `HTTPS://Example.org` gives `https://example.org/` and `http://localhost:3001` gains a trailing `/`), otherwise the default. Keep the file free of `lib/` imports, as its comment requires. Export the default as a named constant (for example `DEFAULT_STATUS_URL`) if the test needs it.
- `app/src/routes/settings/+page.svelte`: import `PUBLIC_STATUS_URL` from `$app/env/public`, then `{@render externalRow(PUBLIC_STATUS_URL, 'Status')}` after the Privacy Policy row. Update the `externalRow` comment, which today says it opens "an openpb.org page", since status.openpb.org is a subdomain it still holds, but say "an OPEN page outside the app" if clearer.
- `app/src/routes/settings/settings-page.test.ts`: a test for the Status row (href, `target="_blank"`, `rel="noopener"`, new-tab text, order after Privacy Policy and before App version). It needs `$app/env/public` to resolve in the node project; if it does not, mock it with `vi.mock('$app/env/public', ...)` as `hooks.client.test.ts` does.
- A new `app/src/env.test.ts`: the schema keeps a valid `https:` URL and an `http://localhost` one, gives `https://example.org/` for `https:example.org`, `https:/example.org` and `HTTPS://Example.org`, and returns the default for `undefined`, an empty string, `not a url`, `javascript:alert(1)` and `ftp://example.org/`.
- Phase 8 (docs, by the coordinator): `app/README.md` Settings table, `site/AGENTS.md` and `site/DESIGN.md` only where their text becomes wrong.

## Order of work

1. Red: write `env.test.ts` and the Settings row test. Run them and record the failures.
2. Green: `env.ts`, then the Settings row.
3. Site: the three footers. Run `pnpm build` in `site/`.
4. Full app gate: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build` in `app/`.
5. Live drive (below).

## Risks

- `$app/env/public` may not resolve in the node Vitest project for a route test. Fallback: mock it in the test, as `hooks.client.test.ts` does.
- How `defineEnvVars` passes an unset variable to `schema` (`undefined` or `''`). The schema handles both.
- An e2e or a11y test may count the Help and about rows or the footer links. Search `e2e/` for "Privacy Policy" and "App version" and update any count, without changing what a test asserts beyond the new row.
- The legal bar wraps (`flex-wrap`). One more short link is fine at 320px, but check it in the live drive.

## Not doing

- No incident banner and no status fetch (the issue defers it to the mobile apps).
- No Status link in the app's footer (the issue says not there).
- No row description in Settings: `externalRow` takes a title only, like Terms and Privacy.

## Proof

- Criterion 1 and 2: `grep -c 'https://status.openpb.org/' site/public/index.html site/public/terms/index.html site/public/privacy/index.html` gives 1 each, `404.html` 0, and the live drive shows the link in both themes.
- Criterion 3: the Settings row test.
- Criterion 4: `env.test.ts`.
- Criterion 5: the diff touches no `csp.ts`, no `<script>`, no storage.
- Criterion 6: the gate output.
- Live drive: serve `site/public/` and open `/`, `/terms/`, `/privacy/` in black and ivory, at 320px and desktop, and check the link name and target. Run the app with `PUBLIC_API_MOCK=all`, sign in as the mock player, open Settings, and check the Status row's href, new tab and accessible name. Then restart with `PUBLIC_STATUS_URL=https://example.org/status/` and check that the row follows it.
- Measured on the default branch: no test here asserts that two inputs behave alike or that a phrase is absent from existing output. Not applicable.

## Decisions

- The URL is `https://status.openpb.org/` (issue comment, openpickleball/backend#139). The trailing slash matches the site's canonical style.
- The site link goes in the legal bar, not the home page's Contact column, so all three pages show it in the same place.
- The app's default lives in `env.ts`, so a build with no `.env` still links to production, and staging can set `PUBLIC_STATUS_URL`.
- The schema returns the parsed URL's `href`, not the trimmed text. A value like `https:example.org` passes `URL.canParse` with protocol `https:`, but in an `href` the browser resolves the raw text relative to the page (`https://app.openpb.org/example.org`, an in-app 404). The parsed `href` is always absolute.
