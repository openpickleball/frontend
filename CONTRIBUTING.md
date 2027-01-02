# Contributing to the OPEN frontend

This guide covers the workflow for this repository. It adds to the [organization contributing guide](https://github.com/openpickleball/.github/blob/main/CONTRIBUTING.md), which still applies: read it first. If you use AI tools, follow its [AI-assisted contributions](https://github.com/openpickleball/.github/blob/main/CONTRIBUTING.md#ai-assisted-contributions) section, which also explains `CLAUDE.md`, `AGENTS.md` and `plans/` in general. [Files for AI coding tools](#files-for-ai-coding-tools) says what they hold in this repository. Report security problems privately, as described in the [security policy](https://github.com/openpickleball/.github/blob/main/SECURITY.md), never in a public issue.

To set up the projects, follow the [README](README.md).

## Two rules that are never negotiable

**No real player data, anywhere.** Do not put real player names, contact details, ratings, or match histories in code, fixtures, mock API responses, issues, pull requests, or screenshots. Use made-up or properly de-identified data.

**OPEN stays free.** The [mission charter](https://github.com/openpickleball/.github/blob/main/CHARTER.md) rules out subscriptions, paid tiers, advertisements, and premium features. Do not add payment flows or anything that puts part of OPEN behind a payment. Players can always export their data.

## What is in this repository

| Folder    | What it is                                                                                   |
| --------- | -------------------------------------------------------------------------------------------- |
| `site/`   | The static site live at openpb.org                                                           |
| `app/`    | The full SvelteKit frontend, live at app.openpb.org (a static build, released by a `v*` tag) |
| `plans/`  | Plans for work that spans more than one pull request                                         |
| `design/` | Design prototypes and the tools that export the logo                                         |

`site/` and `app/` are separate projects, each with its own dependencies and lockfile. Run `pnpm` from inside the one you are changing. Both use Node 26 (`.nvmrc`) and pnpm.

## Files for AI coding tools

`AGENTS.md` and `CLAUDE.md` are written for AI coding tools, but they also record how this repository works, and `plans/` records how larger work was meant to go. You don't need an AI tool to contribute.

- **`AGENTS.md`** is the source of truth for this repository's conventions. The root file has the folder map, general conventions, hard rules, contribution conventions and writing style. `site/AGENTS.md` covers the static site. `app/AGENTS.md` covers the app: its commands, content security policy, reuse order and layout rules. Some features have a guide of their own, in their folder: `app/AGENTS.md` lists them under Guides by area. `plans/AGENTS.md` says how plans work. Read the ones for the folders you change and follow them, whether or not you use an AI tool. If your change makes one wrong, update it in the same pull request.
- **`CLAUDE.md`** loads the `AGENTS.md` files into Claude Code and adds notes that only apply to Claude Code: the entries in `.claude/launch.json`, the checks to run before finishing, the rules for copy on openpb.org, and the git rules for a `/work-issue` workflow, which is not part of this repository. Read it if you use Claude Code. Otherwise you can skip it: this guide and the `AGENTS.md` files cover the same checks and copy rules. Put guidance that applies to everyone in `AGENTS.md`, not in `CLAUDE.md`.
- **`plans/`** has one folder per piece of work that spans more than one pull request or session, each with a `plan.md` that gives its status, goal, steps and decisions. Read a plan when an issue names it. To start one, copy `plans/_template/plan.md`. When you work on one, tick off steps and record decisions in the same pull request as the work. A change that fits in one pull request doesn't need a plan.

## Pick up an issue

New here? Start with an issue labeled [`good first issue`](https://github.com/openpickleball/frontend/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22).

1. Comment on the issue to say you are taking it, so two people do not do the same work. If someone already claimed it, pick another one or ask in the issue.
2. Read the issue in full. If it names a plan in `plans/`, read that plan, including its Decisions, before you start.
3. Ask questions in the issue. A question early saves a rewrite later.

Every pull request links an issue, so if none exists for your change, open one first.

## Branches and pull requests

1. Fork the repository, or, if you have write access, create a branch from an up-to-date `main`. Name it `issue-<N>-<slug>`, for example `issue-15-app-page-title`.
2. Keep each pull request to one change. Split unrelated fixes into their own pull requests.
3. Link the issue in the pull request description with `Closes #N`, so it closes when the pull request merges.
4. Fill in every section of the pull request template, including how you verified the change.
5. Add or update tests and docs when behavior changes.
6. Keep the branch up to date with `main` before review.

A pull request merges only when these checks pass:

- `app-checks`: passes only when the `lint-and-build` job and every part of the `unit` job passed. `lint-and-build` runs a check that the generated API types match the schema snapshots (`pnpm api:gen`, then no diff in `src/lib/api/generated`), `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm build`, `pnpm check:build` and `pnpm check:size` in `app/`. The `unit` parts share out `pnpm test:coverage` in `app/` (the tests in the node and browser projects), and `app-checks` prints one coverage summary for all of them.
- `app-e2e`: passes only when every part of the `e2e` job passed. The parts share out `pnpm e2e` in `app/`, the Playwright end-to-end tests at phone size, with axe accessibility checks. The first part also runs `pnpm e2e:pwa`, the installed app and offline checks.
- `teaser-build`: `pnpm build` in `site/`.
- `audit`: no locked package in `app/` or `site/` has a known high or critical vulnerability (see [Security checks](#security-checks)).
- `gitleaks`: the branch's history holds no secret (see [Security checks](#security-checks)).
- `sign-off`: every commit carries a DCO sign-off.
- `pull-request / check`: the commit messages follow the organization's [commit message rules](https://github.com/openpickleball/.github/blob/main/CONTRIBUTING.md#commit-messages), the title has no type prefix, and the description links an issue. It runs again when you edit the title or description.

A maintainer reviews and merges every pull request. A change under `site/` that merges to `main` goes live on openpb.org when the site is next deployed, so check site changes in a browser before you ask for review: both themes (black and ivory), a phone-sized window, and with reduced motion turned on.

## Sign off every commit

Every commit needs a [Developer Certificate of Origin](https://developercertificate.org/) sign-off. Add it with `-s`:

```bash
git commit -s -m "Describe your change"
```

If the `sign-off` check fails, add the missing sign-offs and push again. For the last commit only:

```bash
git commit --amend -s --no-edit
```

For every commit on your branch, fetch the current `main` and rebase onto it. In a fork, first add this repository as a remote once: `git remote add upstream https://github.com/openpickleball/frontend.git`.

```bash
git fetch upstream && git rebase --signoff upstream/main
```

For a branch in this repository, use `git fetch origin && git rebase --signoff origin/main` instead.

Both rewrite your branch, so push with `git push --force-with-lease`. Only do this on your own branch.

## Security checks

Both checks run on every pull request and every push to `main`. The audit also runs every Monday, because an advisory can appear after a package was locked.

**`audit`** runs `pnpm audit` on both lockfiles and fails on a high or critical advisory. It also fails on a package that does not come from the npm registry, such as one from git, a tarball URL or a local folder, because `pnpm audit` cannot check it. Run it from the repository root:

```bash
node app/scripts/audit-dependencies.mjs
```

When it fails:

1. Upgrade the package to a fixed version and run the tests. Dependabot may already have opened a pull request. If another package pulls in the old version, add an override in that project's `pnpm-workspace.yaml`.
2. If no fix exists, or it cannot land yet, and the vulnerability does not affect OPEN, a maintainer may accept it in `.github/audit-exceptions.json`. An entry needs the advisory `id`, the `package`, the `project` (`app` or `site`), a `reason` and an `expires` date. It covers that advisory in that package and project only. The audit fails once the date has passed or the entry matches no current advisory. pnpm's own ignore settings have no effect: the audit does not read the project's pnpm settings.
3. A vulnerability that does affect OPEN is a security problem. Report it privately, as the [security policy](https://github.com/openpickleball/.github/blob/main/SECURITY.md) describes, not in a public issue or pull request.
4. "does not come from the npm registry" has no exception. Use a published version of the package.
5. "package.json names no exact pnpm version" means the project's `packageManager` is missing or is not a version such as `pnpm@12.18.0`.
6. "could not check" with another message means there was no readable answer, for example because the npm registry was down. Run the job again. If it is about `pnpm-lock.yaml`, restore that file from `main`, then run `pnpm install` in that project to add your changes again. `pnpm install` alone often leaves the damaged line in place. If pnpm itself writes the form the audit does not know, update the script.

**`gitleaks`** scans the branch's whole history with the default rules of [gitleaks](https://github.com/gitleaks/gitleaks). It includes what a merge commit changed by hand, such as a resolved conflict. Inline `gitleaks:allow` comments are ignored. When it fails:

1. Treat a real secret as leaked: revoke it and tell the maintainers privately. Then remove it from your branch's commits. Never list a real secret as an exception.
2. If the finding is not a secret, such as a made-up test value, add its fingerprint to `.gitleaksignore` with a comment that says why. A fingerprint names a commit, so it goes stale when you rebase. Add it once your history is final. A squash or rebase merge makes new commits too, so a pull request that adds a fingerprint for one of its own commits needs a merge commit. Copy the fingerprint as the job prints it: for a file that had a conflict in a merge commit, its path starts with `b/`.
3. "gitleaks reported an error" or "gitleaks scanned no commits" means the history was not fully scanned. Read the error above it and run the job again.
4. "These commits merge more than one branch at once" means a commit has three or more parents, which the scan cannot read. Replace it with one merge per branch, or rebase, and push again.

gitleaks skips some paths, such as lockfiles and `.svg` files, and files git treats as binary. Reviewers check those by eye, with every change to `.gitleaksignore`, `.gitattributes`, `.github/audit-exceptions.json`, `.npmrc`, `pnpm-workspace.yaml` and `.pnpmfile.cjs`. The audit ignores the last three, but they still decide what an install gets. A lockfile does not always name the registry a package came from, so a `registry` setting needs a reason. A setting that makes pnpm install from another lockfile, such as `lockfileDir` or `gitBranchLockfile`, is refused, because the audit checks only `pnpm-lock.yaml`.

## Code style

The tools are the source of truth for style. Do not argue formatting in review: run them.

- In `app/`: [Prettier](https://prettier.io/) for formatting, [ESLint](https://eslint.org/) for lint, and `svelte-check` for types, with TypeScript in strict mode. `pnpm install` in `app/` turns on a pre-commit hook that runs Prettier and ESLint on staged `app/` files.
- In `site/`: edit `src/input.css`, not the generated `public/assets/css/main.css`. Use the color tokens in `src/input.css`, not hex values.
- Keep `tailwindcss` on the same exact version in `site/` and `app/` until the static site is removed.

These conventions are the ones a tool cannot check:

- **Only say what is true today.** No OPEN rating is live. Do not describe the rating method, rating data or the roadmap on the site until they are published, and do not label anything an OPEN rating. The home page may say how a match reaches a rating, and Where we are may list what is done and what is next, with no dates and no method (see `site/AGENTS.md`).
- **Do not name competing rating systems** in code, copy, docs, design notes, issues, or comments. Say "standard external rating system" or "external rating".
- **Write for players.** Visitors are pickleball players, not developers. Use plain, short sentences. No emojis and no em dashes.
- **Links that leave openpb.org** open in a new tab with `target="_blank" rel="noopener"` and a visually hidden "(opens in a new tab)".

## Tests

Every change to app behavior needs tests that would fail without it. A bug fix needs a test that reproduces the bug. Write them with [Vitest](https://vitest.dev/) next to the code they test, as in `app/src/routes/page.test.ts`, and run them with `pnpm test` in `app/`.

Vitest runs two projects. A file named `*.svelte.test.ts` renders components in a real headless browser (Chromium), and every other test file runs in node. The first run needs `pnpm exec playwright install chromium`. `pnpm test:coverage` runs the same tests and prints a coverage summary.

Property tests check a rule over many random inputs with [fast-check](https://fast-check.dev/). They suit pure functions that read untrusted or varied input, such as CSV parsing, OPEN codes and API mappers in `app/src/lib/domain/`. Put them in a `*.property.test.ts` file next to the module's other tests, so they run in node with the rest. Import fast-check on one line, `import fc from 'fast-check';`, because the OpenSSF Scorecard Fuzzing check reads each line on its own to find property tests. Keep fast-check's default of 100 runs: never set `numRuns` above 100. A failing property prints its `seed`, its `path` and the shrunk counterexample. To replay it, pass them to the failing `fc.assert` as `{ seed, path }` while you debug, then remove them. When a property finds a bug, add the counterexample to that `fc.assert` as an `examples` entry, so every run checks it.

End-to-end tests live in `app/e2e/`. Run them with `pnpm e2e` in `app/`: it builds the app, serves it on port 4183 (set `E2E_PORT` to change it) and runs Playwright at phone size with axe accessibility checks.

For local development, the `PUBLIC_API_MOCK` environment variable controls the mock API (`app/src/lib/mocks`):

- `off` (the default): no mocks. Requests go to the backend.
- `missing`: mocks only the endpoints the backend does not have yet.
- `all`: mocks every endpoint, so you need no backend. The e2e tests use this.

Any other value counts as `off`. Use made-up data in mocks, as everywhere else.
