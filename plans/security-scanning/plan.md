# Security scanning: dependency audit, secret scan, CodeQL (issue #468)

**Status:** active

Risk tier: Medium, set by the maintainer. The change is CI only and nothing players use changes, but it is a security gate, and one that passes without checking is worse than none.

Domain skills: none apply. There is no UI, API, data model, authentication, payment, or email work.

## Goal

CI stops a known high or critical vulnerability, and a committed secret, before it merges. The backend already does both (its `audit.yml`, `secrets.yml`, and `scripts/audit_dependencies.py`), so this follows the same rules.

## Acceptance criteria

1. The `audit` job fails on a high or critical advisory in `app/pnpm-lock.yaml` or `site/pnpm-lock.yaml` that the exceptions list does not cover.
2. An exception needs an advisory id, a package, a project, a reason, and an expiry date. The audit fails on a missing or malformed field, an expired exception, a duplicate, and an exception that matches no current advisory.
3. The audit fails, and never passes, when it cannot check: the registry is down, pnpm prints something unreadable, or the exceptions file is missing or unreadable.
4. `audit` runs on every pull request, every push to `main`, weekly, and by hand.
5. The `gitleaks` job scans the checked-out commit's full history on every pull request and push to `main`, with a pinned and checksummed binary and only the default rules. The eight known findings, none a secret, are in `.gitleaksignore` with reasons.
6. Both workflows have no paths filter, read-only top-level permissions, and actions pinned by SHA.
7. CodeQL default setup runs the extended suite, and every open code scanning alert is fixed, or dismissed with a reason, or recorded as accepted (a repository setting, done by or with the approval of an administrator).
8. After the merge, `audit` and `gitleaks` are required checks on `main` (a repository setting).
9. `minimatch` (GHSA-3924-r96c-gp9w) is settled. Already true: overrides moved it to 11.0.10, and Scorecard no longer reports it.
10. `CONTRIBUTING.md` says what the two checks do and what to do when one fails.

## Files that change

- `app/scripts/audit-dependencies.mjs` (new): the audit. Node built-ins only, in the style of `deploy-app.mjs`: exported pure functions, JSDoc types, `isMain`.
- `app/src/audit-dependencies.test.ts` (new): its tests, in the node project.
- `.github/audit-exceptions.json` (new): `{ "exceptions": [] }`.
- `.github/workflows/audit.yml` (new), job `audit`.
- `.github/workflows/secrets.yml` (new), job `gitleaks`, copied from the backend's, with gitleaks 8.30.1 and its sha256.
- `.gitleaksignore` (new): the eight fingerprints under Proof, with reasons.
- `CONTRIBUTING.md`: add `audit`, `gitleaks` and the missing `pull-request / check` to the list of checks, and a short "Security checks" section.

## Design of the audit

`node app/scripts/audit-dependencies.mjs` from the repository root, resolving paths from the script's own location. For each of `app` and `site`:

1. Run `pnpm audit --json` in the project, with no `--audit-level`, so the script decides on severity itself. pnpm exits 1 both for advisories and for a registry error, so the exit code alone says nothing. Valid output has an `advisories` object and `metadata.vulnerabilities`. Anything else, or a signal, is a failed check. Exit 0 with advisories, or exit 1 with none, is also a failed check.
2. When the metadata's count of high, or of critical, differs from the advisories listed at that severity, the check failed. pnpm 12.18.0 counts each listed advisory once. Its own `auditConfig.ignoreGhsas` and `auditLevel` settings drop advisories from the list but not from the counts, so this also stops an exception made there, with no reason or expiry date.
3. Keep `high` and `critical`. Treat a severity that is not one of `info`, `low`, `moderate`, `high`, `critical` as high, so a new word never passes silently.
4. An exception covers one `github_advisory_id` in one `module_name` in one project.

Exit 0 when clean, 1 for findings or exception problems, 3 when the check could not run. Print each finding with project, package, versions, severity, id, patched versions and URL. Audit both projects before exiting. `expires` is a real calendar date, `YYYY-MM-DD`, valid through that day in UTC. `--help` is not needed.

The workflow installs pnpm from `app/package.json` and Node from `.nvmrc`. It needs no `pnpm install`: the audit reads the lockfiles.

## Repository settings

The maintainer approved these on 2026-12-19:

- CodeQL default setup moves to the extended suite.
- CodeQL alerts 10, 11 and 12 are dismissed as used in tests: they flag regular expressions that strip Svelte's comment markers from a test's own server output.
- Scorecard alerts 1, 5, 6 and 7 (branch protection, code review, repository age, best practices badge) stay open. They are true, and dismissing them would hide real gaps. The triage is recorded in the pull request.
- `audit` and `gitleaks` join the `main` ruleset after the merge, so open branches without the workflows are not blocked first.

## Order of work

1. The audit's tests, then the script.
2. The exceptions file and `audit.yml`.
3. `.gitleaksignore` and `secrets.yml`.
4. `CONTRIBUTING.md`.
5. After review, with the maintainer's approval: the CodeQL suite and the alerts. After the merge: the required checks.

## Risks

- A silent pass is the riskiest failure, so most tests cover unreadable output.
- The npm registry being down blocks merges while `audit` is required. Accepted: rerun the job. `--ignore-registry-errors` would turn an outage into a pass.
- A new advisory can turn an unrelated pull request red. That is the purpose, and the exceptions list is the way out.
- `.gitleaksignore` fingerprints name commits, so a history rewrite would break them. `main` forbids that.

## Not doing

- Ignoring advisories through pnpm's own settings: they hold no reason or expiry date.
- `actions/dependency-review-action`, the issue's optional task (the maintainer agreed). The audit already covers vulnerabilities, so it would add only a license check.

## Proof

| Criterion | Proof |
| --- | --- |
| 1 to 3 | `audit-dependencies.test.ts`, with a stub `pnpm` on `PATH` and made-up advisories; a live run on both projects; a live run against a vulnerable lockfile; a live run with an unreachable registry |
| 4, 6 | Reading the workflow files; the pull request's own runs |
| 5 | The workflow's scan command run locally: clean with `.gitleaksignore`, 8 findings without it, and a planted made-up key in a scratch clone fails |
| 7, 8 | `gh api` output of the settings |
| 10 | Review |

Measured on `main` at c6558835, 2026-12-19:

- `pnpm audit --audit-level high --json` finds nothing in `app/` or `site/`.
- With an unreachable registry, pnpm prints `ERR_PNPM_AUDIT_BAD_RESPONSE`, no JSON, and exits 1.
- With `minimist` 1.2.0 and `lodash` 4.17.15 locked, `pnpm audit --json` exits 1 and lists advisories keyed by number, each with `github_advisory_id`, `module_name`, `severity`, `vulnerable_versions`, `patched_versions`, `url` and `findings[].version`.
- gitleaks 8.30.1 finds 8 matches in 2014 commits:
  - `74cc67991ae68e818cea382b8d617c756975fee3:app/src/lib/mocks/fixtures.ts:generic-api-key:146`, a made-up domain token in the API mocks.
  - `59982a13365a21e566fe2c624659854a7c554ea6:app/src/dev-stack-env.test.ts:generic-api-key:14`, a made-up Fernet key that decodes to "made-up-key-for-dev-stack-tests!".
  - `c461f7fc24825b803830af0ecea3c198ebfb5d3f:app/src/lib/api/schema/allauth.json:generic-api-key:` lines 732, 733, 751, 752, 773 and 774, the example tokens in django-allauth's published API schema.
