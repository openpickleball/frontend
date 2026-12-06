# Plan: Deploy the app to production from a frontend release (issue #450)

**Status:** active

Risk tier: High. The change adds a workflow that deploys the production App Platform app, holds a production DigitalOcean token, and restarts the backend services on every release.

Domain skills: none apply. No Django, allauth, Celery, Ninja, React, Expo or UI work: the change is a GitHub Actions workflow, a Node script with no dependencies, its unit tests, repository settings and docs. Context7 is not needed for doctl: its flags and JSON shapes were read from `doctl 1.146.0` itself (`--help`) and from the live app's read-only output.

## Goal

A merge to `main` does not reach players: the `app` static site in the backend's App Platform app `open-backend-production` builds only when that app deploys. After this change, a `v*` tag on `main`'s head (or a manual run from such a tag) deploys the app after a reviewer approves, and the run fails unless the deployment goes live with exactly the tagged commit.

## Acceptance criteria

1. `.github/workflows/deploy-app.yml` starts on a pushed `v*` tag and on `workflow_dispatch`. A run whose ref is not a `v*` tag deploys nothing (its jobs are skipped).
2. A first job with no secrets and no environment fails, before anyone is asked to approve, when the tagged commit is not on `main`, or is not `main`'s head.
3. The deploy job runs in the `production` environment. Only the steps that call doctl get `DIGITALOCEAN_ACCESS_TOKEN` (environment secret) and `DIGITALOCEAN_APP_ID` (environment variable). The workflow's default permissions are `contents: read`, and no step prints the live spec.
4. After approval, before deploying, the deploy job refuses to start when:
   - `main`'s head is no longer the tagged commit;
   - the app has a deployment in progress or pending (`in_progress_deployment`, `pending_deployment`, or any listed deployment created at or after the active one in a phase other than `ACTIVE`, `SUPERSEDED`, `ERROR`, `CANCELED`; an older deployment stuck in such a phase is ignored, so it cannot block every release);
   - a deployment created at or after the active one (an equal time with another id counts as newer) ended in a final phase with a spec that differs from the active deployment's spec, both read from `list-deployments` and compared as canonical JSON with sorted keys; a missing spec on either side counts as different. That is a spec change that is not live, which equal digests would not show. A newer failed deployment with the same spec, such as a failed frontend release, does not block the next tag. Spec content is never printed, only the id and phase. The check also refuses when the active deployment is not in the list, or has no readable time (one problem each, not one per deployment: the newer-deployment rule is skipped in both cases);
   - the app has no active deployment, the active deployment has no id (or a blank one; then the newer-deployment rule is skipped, as with no readable time, so that is the one problem besides any deployment in flight), the live spec or the active deployment's spec is missing or has no backend components, or the image digest of any backend component (`services`, `workers`, `jobs`) in the live spec differs from the same component in the active deployment's spec, or a component is in one and not the other, or a component has no image digest (a tag or a git source would build something unapproved);
   - the live spec differs from the active deployment's spec (both from `apps get`, compared as canonical JSON with sorted keys), when the components and digests agree: any other spec change (an env value, a route, a size) is not live, even with no listed deployment for it. No spec content is printed. On the live app on 2026-12-05 both hash equal.

   This stops a frontend release from shipping a backend release that failed or was never approved.
5. It starts the deployment with `doctl apps create-deployment --force-rebuild`, takes the new deployment's id from doctl's output (an empty or unreadable id fails the run), and waits up to 30 minutes. The run passes only when that deployment is `ACTIVE` and its `app` static site's `source_commit_hash` is the tagged commit, or a commit whose `app/` tree (`git rev-parse <commit>:app`) equals the tag's, with a warning that names the built commit. It fails on `ERROR`, `CANCELED`, `SUPERSEDED`, a wrong or missing commit with a different `app/` tree, five failed `get-deployment` calls in a row, or the timeout, with a message that says what to do. A doctl error prints only the error's `detail`, never the rest of doctl's output. The run tells a refusal (exit 1) from unreadable doctl output (exit 3) and says which.
6. After it goes live, the run checks that `https://app.openpb.org/` answers with status 200 exactly, not a redirect (with retries), and writes a summary: tag, commit, deployment id, phase, built commit, result.
7. The outcome decisions of criteria 4 and 5, including the same-app-tree rule (`status --repo <path>`: git runs with argument lists, never a shell, and only on two values checked as 40 lowercase hex), live in `app/scripts/deploy-app.mjs` (Node built-ins only, so the job needs no `pnpm install`) and are unit tested in `app/src/deploy-app*.test.ts`, on both array and object shapes of doctl's JSON, with the error-detail extraction, and the tree rule on a git repository made in the test. Loop control (the 5-failure stop and the 30-minute deadline) stays in the workflow.
8. GitHub settings, applied with `gh api` and read back: a `production` environment on `openpickleball/frontend` with required reviewer GeoBradDev, a deployment policy that allows only `v*` tags, and the variable `DIGITALOCEAN_APP_ID`. A tag ruleset "Protect release tags" on `refs/tags/v*` with rules `creation`, `update` and `deletion`, active, with the repository admin role as the bypass actor, matching the backend's. The secret `DIGITALOCEAN_ACCESS_TOKEN` is set by the maintainer, not by this run.
9. `app/README.md`, "Hosting on App Platform", says the app is live, that the backend's `.do/production.yaml` is the source of truth for the spec, and has a "Releases" subsection: how to tag, what the run checks, that every release redeploys the whole app (backend services restart on the digest they run, `migrate` runs and finds nothing), that the build is always `main`'s head (so the tag must be the head), how to roll back (revert on `main`, then a new tag), that a backend deploy also ships frontend `main`, and the settings the maintainer owns: the `production` environment (reviewer, `v*` tags only, `DIGITALOCEAN_APP_ID`), the token (its own DigitalOcean token, custom-scoped to `app:read`, `app:update`, `actions:read`, `regions:read` and `sizes:read`, no database scopes, with `database:read` and `database:update` as the fallback if a release fails on a missing scope), how to rotate it, and why the tag ruleset restricts `v*` tags. The old `deploy_on_push: false` comment in its spec block points to "Releases". The "Releases" subsection also says that the tag is not the app version Settings shows (`app/package.json`, unchanged by a release; the commit shown is the built one), and that one maintainer can tag and approve their own release while the environment's "Prevent self-review" is off. The sections that listed open items before the first deploy ("Backend steps", "Check on the first deploy") are reworded as a record kept for a future host change, without claiming any item was checked. `app/AGENTS.md`, the root `AGENTS.md`, the root `README.md`, `CONTRIBUTING.md` and `site/AGENTS.md` no longer say the app is not deployed. `site/public/` is not touched: `funding.json` and the legal pages go to separate issues.
10. An issue is opened in `openpickleball/backend` asking its README ("Releases and deploys") to say that a frontend release redeploys the whole app on the digest the live spec names.

## Files that change

- `.github/workflows/deploy-app.yml` (new).
- `app/scripts/deploy-app.mjs` (new).
- `app/src/deploy-app.test.ts` (new).
- `app/README.md`, "Hosting on App Platform".
- `app/AGENTS.md`, intro line; root `AGENTS.md`, `README.md` and `CONTRIBUTING.md`, the `app/` row; `site/AGENTS.md`, intro line.
- `app/src/deploy-app-*.test.ts` other than `deploy-app.test.ts` (new, frozen): one file per round of review and verification findings on the script, and the same-app-tree rule with its fetch.
- `plans/app-release-deploy/plan.md` (this plan).

## Order of work

1. Tests first (`app/src/deploy-app.test.ts`), red, then `app/scripts/deploy-app.mjs`:
   - `checkApp(app, deployments)`: returns a list of problems for criterion 4 (the deployment and digest checks). `app` and `deployments` may be doctl's array or a bare object.
   - `deploymentId(output)`: the id from `create-deployment -o json` output (array or object), or null.
   - `errorDetails(output)`: the `errors[].detail` strings of a doctl error JSON, each on one line.
   - `deploymentStatus(deployment, commit, repo?, timeouts?)`: `{ id, phase, builtCommit, outcome, warning? }`, where outcome is `live` (ACTIVE and the commit matches, or, with `repo`, another 40-hex commit with the same `app/` tree, which also sets `warning`), `wrong-commit` (ACTIVE, other or no commit, or trees that differ or cannot be compared), `failed` (ERROR, CANCELED, SUPERSEDED), or `waiting`. Its git calls have time limits (60 seconds for a fetch, 10 for the others), and a timeout counts as not comparable.
   - A CLI with subcommands `check <app.json> <deployments.json>`, `id <out.json>`, `error <out.json>`, `status <deployment.json> --commit <sha> [--repo <path>]` (with `--repo`, the same-app-tree rule, with its warning on stderr). Exit codes: `check` 0 or 1; `id` 0 or 1 (no id); `error` 0; `status` 0 live, 1 failed or wrong commit, 2 waiting. Every command exits 3 on a file it cannot read or parse, or on bad arguments, so the workflow can tell a broken input from a decision. Messages go to stderr, the `id`, the error details and the `status` line `<id> <phase> <built commit or none>` to stdout. No file content is ever printed beyond ids, phases, component names, digests, commits and error details. Values from doctl are printed as one word each (whitespace replaced), and the CLI runs also when started through a symlinked path. `id` accepts only a UUID, since the workflow passes it back to doctl.
2. `.github/workflows/deploy-app.yml`, modeled on the backend's `.github/workflows/deploy.yml`: pinned actions by SHA (the same `actions/checkout`, `actions/setup-node`, `digitalocean/action-doctl` versions and SHAs this repo and the backend already use, doctl `1.146.0`, `no_auth: true`), `shell: bash` defaults, values through `env`, never `${{ }}` inside `run`. Job `check` (`if: startsWith(github.ref, 'refs/tags/v')`, full history, commit on `origin/main` and equal to it). Job `deploy` (`needs: check`, `environment: production`, `concurrency: { group: deploy-app-production, cancel-in-progress: false }`, `timeout-minutes: 45`): checkout with full history (to compare `app/` trees), setup-node from `.nvmrc`, install doctl, check the commit input, recheck `main`'s head with `git ls-remote`, `check` (the app id check is here, in the first step that calls doctl), `create-deployment --force-rebuild`, wait loop with `doctl apps get-deployment`, readiness check with curl comparing `%{http_code}` to 200, summary (`if: always()`), remove the work files (`if: always()`). Work files under `$RUNNER_TEMP` with `umask 077`.
3. Docs (criterion 9).
4. Settings (criterion 8) after the plan is approved; read each back.
5. Backend issue (criterion 10) after the PR is open.

## Risks

- A deployment restarts web, worker and beat and runs `migrate`. The digest check (criterion 4) keeps that a no-op for the backend. Two deploys from two repos cannot share a concurrency group, so the in-progress check is the guard, with a race window of seconds between the check and the start. A collision shows up as `SUPERSEDED` and fails the run.
- The git source builds `main`'s head, not the tag. A merge between the head check and the build would ship an unapproved commit: the post-deploy commit check fails the run, but the commit is live. The README says so and says how to recover (tag the new head or revert).
- `create-deployment` might reuse a previous static site build. On 2026-12-04T23:22Z a deployment reused the `app` build and recorded `source_commit_hash` `43b051e` while `main`'s head was `295fb490`, with no commit under `app/` between them. Without a fix, a release whose tag changed nothing under `app/` since the last build would fail as a wrong commit. The run now starts with `--force-rebuild`, and a built commit whose `app/` tree equals the tag's passes with a warning. Untested on a real run: whether `--force-rebuild` does anything to the image components beyond pulling the same digests.
- A tag runs the workflow as it is at the tagged commit, so the tag ruleset limits who can create `v*` tags.
- The live spec holds encrypted secret values. The workflow never fetches the spec to a log: `apps get -o json` goes to a private file, and the script prints only component names and digests.
- The real deploy cannot run before merge (a tag runs the workflow at the tagged commit on `main`). The first release after merge is the end-to-end check, done by the maintainer.

Not done: moving the app to its own App Platform app, deploying `site/`, pinning the commit in the spec (the `git` source has no commit field).

## Proof

- Criteria 4, 5, 7: `pnpm test` runs `app/src/deploy-app*.test.ts`.
- Criteria 1 to 3, 5, 6: `actionlint` (Docker image `rhysd/actionlint`) on the workflow, and a read of the workflow against each criterion.
- Live drive (read-only, no deployment started): run `deploy-app.mjs check` on the live app's `doctl apps get -o json` and `list-deployments -o json` (expect pass), and `status` on the active deployment `7edf2683-8610-4840-97f9-b793fd0d8d63` with its commit `43b051e05d7c9993a43d4401f557ac5ff30dbf4f` (expect live) and with `main`'s head (expect wrong-commit). Edit a private copy of the app JSON to change one digest and to add an in-progress deployment (expect refusal for each). Never print the files.
- Criterion 8: `gh api` reads of the environment, its branch policies, variables and the ruleset.
- Measured on `origin/main` (71775832): no `v*` tags exist (`git ls-remote --tags origin` is empty); the live spec's and the active deployment's backend digests are equal (all `sha256:7d9057eb...`), and `in_progress_deployment` is null.

## Decisions

- The `production` environment keeps `can_admins_bypass: true`, as the backend's does, so a repository admin can deploy without the approval. The README says so.
- The tag must be `main`'s head, checked before approval, again after approval, and against the built commit after the deploy (maintainer's choice, 2026-12-05). The alternative, shipping the head and only reporting it, lets a tag name a commit that never shipped.
- The run creates the `production` environment and the tag ruleset with `gh api` (maintainer's choice). The maintainer sets the token secret.
- The backend README change goes to a backend issue, not a PR (maintainer's choice).
- A newer failed deployment blocks a release only when its spec differs from the active deployment's (second review, 2026-12-05). Refusing every newer failed deployment would block every tag after a failed frontend release, with no recovery: the documented fixes need a new tag. On the live app, redeploys of one config (6eeff3c0, f56453e1, 6d46ba04) have byte-identical specs in `list-deployments`, while deployments with config changes differ, so the spec comparison tells the two apart.
- The same-app-tree rule lives in the script, not in workflow bash (maintainer's choice after the verifier, 2026-12-05), so it is unit tested. The workflow keeps only the loop.
- Compare the whole live spec with the active deployment's spec, not only digests (third review, 2026-12-05). A spec change made with no listed deployment, or one whose deployment was dropped from the list, would otherwise ship with a frontend release. The difference is reported only when the components and digests agree, since those messages already explain it, and never with spec content.
- Start every release with `--force-rebuild` (review of this PR, 2026-12-05). This reverses the earlier choice not to add it preemptively: the 2026-12-04 deployment above shows a reused `app` build with an older commit, which the commit check alone would fail. Accepting a built commit with the same `app/` tree as the tag covers a reuse that happens anyway.
- The script is Node, in `app/scripts/`, tested by the app's Vitest, like `check-csp.mjs`. The backend's Python script cannot be reused across repositories.
