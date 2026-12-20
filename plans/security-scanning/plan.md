# Security scanning: dependency audit, secret scan, CodeQL (issue #468)

**Status:** active

Risk tier: Medium, set by the maintainer. The change is CI only and nothing players use changes, but it is a security gate, and one that passes without checking is worse than none.

Domain skills: none apply. There is no UI, API, data model, authentication, payment, or email work.

## Goal

CI stops a known high or critical vulnerability, and a committed secret, before it merges. The backend already does both (its `audit.yml`, `secrets.yml`, and `scripts/audit_dependencies.py`), so this follows the same rules.

## Acceptance criteria

1. The `audit` job fails on a high or critical advisory in `app/pnpm-lock.yaml` or `site/pnpm-lock.yaml` that the exceptions list does not cover.
2. An exception needs an advisory id, a package, a project, a reason, and an expiry date. The audit fails on a missing or malformed field, an expired exception, a duplicate, and an exception that matches no current advisory.
3. The audit fails, and never passes, when it cannot check: the registry is down, pnpm prints something unreadable, the exceptions file or a lockfile is missing or unreadable, or a project names no exact pnpm version. It fails on a locked package that does not come from the npm registry, because pnpm cannot check it. It checks each project's `pnpm-lock.yaml`, and no setting in the repository can point the audit at another lockfile, leave packages out, hide an advisory or choose who answers.
4. `audit` runs on every pull request, every push to `main`, weekly, and by hand.
5. The `gitleaks` job scans the checked-out commit's full history on every pull request and push to `main`, with a pinned and checksummed binary and only the default rules. It includes what a merge commit changed by hand, and fails on a merge of three or more commits, which it cannot scan. It fails when git or gitleaks reports an error, and when no commit was scanned. The eight known findings, none a secret, are in `.gitleaksignore` with reasons.
6. Both workflows have no paths filter, read-only top-level permissions, and actions pinned by SHA.
7. CodeQL default setup runs the extended suite, and every open code scanning alert is fixed, or dismissed with a reason, or recorded as accepted (a repository setting, done by or with the approval of an administrator).
8. After the merge, `audit` and `gitleaks` are required checks on `main` (a repository setting).
9. `minimatch` (GHSA-3924-r96c-gp9w) is settled. Already true: overrides moved it to 11.0.10, and Scorecard no longer reports it.
10. `CONTRIBUTING.md` says what the two checks do and what to do when one fails.

## Files that change

- `app/scripts/audit-dependencies.mjs` (new): the audit. Node built-ins only, in the style of `deploy-app.mjs`: exported pure functions, JSDoc types, `isMain`.
- `app/src/audit-dependencies.test.ts`, `app/src/audit-dependencies-review.test.ts`, `app/src/audit-dependencies-checksums.test.ts`, `app/src/audit-dependencies-isolated.test.ts` and `app/src/audit-dependencies-folder.test.ts` (new): its tests, in the node project. The last four hold the defects the reviews found.
- `.github/audit-exceptions.json` (new): `{ "exceptions": [] }`.
- `.github/workflows/audit.yml` (new), job `audit`.
- `.github/workflows/secrets.yml` (new), job `gitleaks`, from the backend's, with gitleaks 8.30.1 and its sha256. Three things differ. The scan uses `--remerge-diff HEAD`, because `git log -p` prints nothing for a merge commit. `--remerge-diff` prints nothing for a merge with three or more parents, so the step fails when `git rev-list --min-parents=3 HEAD` finds one, and when that command fails. There is none today. The step also reads gitleaks' log, because gitleaks exits 0 when its own `git log` fails.
- `.gitleaksignore` (new): the eight fingerprints under Proof, with reasons.
- `CONTRIBUTING.md`: add `audit`, `gitleaks` and the missing `pull-request / check` to the list of checks, and a short "Security checks" section.

## Design of the audit

`node app/scripts/audit-dependencies.mjs` from the repository root, resolving paths from the script's own location. For each of `app` and `site`:

1. Read the project's `pnpm-lock.yaml`. Every package must be a plain version with an integrity hash, and its tarball, when named, must be the npm registry's own for that name and version. A package from git, another host, a local file or folder, or a resolution of an unknown form is a finding no exception covers. Node has no YAML parser, so the script reads only the layout pnpm writes, and any other shape is a failed check. That layout includes two top-level checksums, `packageExtensionsChecksum` (from `packageExtensions` in `pnpm-workspace.yaml`) and `pnpmfileChecksum` (from a `.pnpmfile.cjs`), each a `sha256-` value.
2. Run `pnpm audit --json --optional --registry=https://registry.npmjs.org/` in a new temporary folder, never in the project. In the project, pnpm follows `lockfileDir`, `gitBranchLockfile` or a `.pnpmfile.cjs` to another lockfile, and runs that file's code. The folder holds only the lockfile text that was just checked and a `package.json` with `private` and the project's `packageManager`, which asks for that pnpm version. When pnpm cannot verify the pinned version, it warns and runs the installed one. It is under the system's temporary folder and never inside the repository, because pnpm looks for a workspace file in the folders above, and it is removed whatever the result. When it cannot be written, the project could not be checked and the next one still is. When it cannot be removed, the audit prints one line that names it and keeps its result, so a clean audit still exits 0. pnpm needs nothing else: the counts equal an audit in place. The two flags still guard against the settings of the person or machine that runs the audit. There is no `--audit-level`, so the script decides on severity itself. pnpm exits 1 both for advisories and for a registry error, so the exit code alone says nothing. Valid output has an `advisories` object and `metadata.vulnerabilities`. Anything else, or a signal, is a failed check. Exit 0 with advisories, or exit 1 with none, is also a failed check.
3. When the metadata's count of high, or of critical, differs from the advisories listed at that severity, the check failed. pnpm 12.18.0 counts each listed advisory once. Its own `auditConfig.ignoreGhsas` and `auditLevel` settings drop advisories from the list but not from the counts, so this still stops a setting outside the repository that hides one.
4. Keep `high` and `critical`. Treat a severity that is not one of `info`, `low`, `moderate`, `high`, `critical` as high, so a new word never passes silently.
5. An exception covers one `github_advisory_id` in one `module_name` in one project.

Exit 0 when clean, 1 for findings or exception problems, 3 when the check could not run. Print each finding with project, package, versions, severity, id, patched versions and URL. Every message is forced onto one line, so text from an exception, a lockfile or pnpm cannot start a line of its own, which could be a workflow command. Audit both projects before exiting. `expires` is a real calendar date, `YYYY-MM-DD`, valid through that day in UTC. `--help` is not needed.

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
- The scan's error check reads gitleaks' log text. A new gitleaks version may word it differently: without "commits scanned" the step fails, so an upgrade shows it. If it rewords only its error lines, a partial scan could pass, so this step is checked when gitleaks is upgraded: with `NOSUCH` in place of `HEAD` in `--log-opts`, it must fail with "gitleaks reported an error". Failing with "gitleaks scanned no commits" is not enough. It means the error pattern no longer matches and needs updating. The workflow's upgrade comment says the same. The count is not compared with `git rev-list --count`, which differs on a good run because of merges.
- `.gitleaksignore` fingerprints name commits, so a history rewrite would break them. `main` forbids that. A squash or rebase merge also makes new commits, so a fingerprint for a pull request's own commit needs a merge commit. GitHub allows all three, so `CONTRIBUTING.md` says this.

- Known limit: a lockfile entry with only an integrity hash does not name its registry. A pull request that sets another registry for installs, in `.npmrc` or `pnpm-workspace.yaml`, could lock a package from there and still pass. Reviewers check those two files, and `CONTRIBUTING.md` says so.
- Known limit: the audit checks `pnpm-lock.yaml`, but the project's settings still decide which lockfile an install reads. With `gitBranchLockfile: true`, a clean `pnpm-lock.yaml` and a vulnerable `pnpm-lock.main.yaml`, the audit passes and `pnpm install --frozen-lockfile` on `main` installs the vulnerable package. That was tried with pnpm 12.18.0. `lockfileDir` and a `.pnpmfile.cjs` also choose the lockfile, so treat them the same. Neither project uses one, so reviewers refuse them.

## Decisions

- 2026-12-19: the maintainer approved one change to a frozen test, line 288 of `app/src/audit-dependencies-review.test.ts`, from exit 0 to exit 1. The test's exception covers only `app`, but its stub pnpm reports the same vulnerability in `site`, so the audit is right to fail. That was the only line changed then.
- 2026-12-19: the maintainer chose to fix the cause of the settings that mislead the audit: pnpm no longer runs in the project folder. That needed changes to the setup of two frozen test files, which the maintainer approved in two steps. First, in `app/src/audit-dependencies-review.test.ts`, the stub pnpm's paths to `found.json` and `clean.json` became absolute, with the comment that says where the stub runs. Then that file and `app/src/audit-dependencies-checksums.test.ts` each got a `package.json` in their made-up projects, because the audit now reads the pnpm version from it. No case and no assertion changed.

## Not doing

- Ignoring advisories through pnpm's own settings: they hold no reason or expiry date.
- `actions/dependency-review-action`, the issue's optional task (the maintainer agreed). The audit already covers vulnerabilities, so it would add only a license check.

## Proof

| Criterion | Proof |
| --- | --- |
| 1 to 3 | The `app/src/audit-dependencies*.test.ts` files, with a stub `pnpm` on `PATH` and made-up advisories; a live run on both projects; a live run against a vulnerable lockfile; a live run with an unreachable registry |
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

The review's defects in the audit script, 2026-12-19. `node app/scripts/audit-dependencies.mjs` ran in a scratch clone with pnpm 12.18.0 and changed `site/` files, with the script before and after the fix. Both lockfiles of this repository pass before and after.

| Change in `site/` | Before | After |
| --- | --- | --- |
| `minimist` 1.2.0 in `optionalDependencies`, `optional: false` in `pnpm-workspace.yaml` | exit 0, clean | exit 1, GHSA-xvch-5gv4-984h |
| `minimist` from `github:minimistjs/minimist#v1.2.5` | exit 0, clean | exit 1, not from the npm registry |
| `minimist` from a github.com `.tar.gz` | exit 0, clean | exit 1, not from the npm registry |
| A package from `file:../local`, and one from `link:../local` | exit 0, clean | exit 1, not from the npm registry |
| The vulnerable lockfile, and a local server that answers `{}` as `registry` in `.npmrc`, then in `pnpm-workspace.yaml` | exit 0, clean | exit 1, 4 findings |
| The vulnerable lockfile, and `registry=http://127.0.0.1:9/` in `.npmrc` | exit 3 | exit 1, 4 findings from the real registry |
| `https-proxy=http://127.0.0.1:9/` in both `.npmrc` files, so the registry cannot be reached | not run | exit 3 after 2 minutes 20 seconds |

The frozen tests failed before the fix: 26 of the 31 in `audit-dependencies-review.test.ts`, each because the audit passed or printed a second line.

The corrected test, "keeps the reason of an accepted exception on one line", is a regression guard and not a proof. It passes on the script from before the fix (86cb002b), which already put the reason on one line:

```
$ pnpm exec vitest run --project node src/audit-dependencies-review.test.ts -t 'keeps the reason'
 Test Files  1 passed (1)
```

The defect was in the message for an unused exception and in pnpm's own message. Two other tests, "keeps an unused exception on one line" and "keeps pnpm's own message on one line", failed before the fix and prove it.

The second review's defect, the checksums, 2026-12-19. pnpm 12.18.0 wrote a lockfile with both checksums for a project with `packageExtensions` and a `.pnpmfile.cjs`. In `site/` of a scratch clone, the audit exited 3 before the fix ("pnpm-lock.yaml line 165 has a form this audit does not know") and 0 after it. Three of the 13 tests in `audit-dependencies-checksums.test.ts`, the accepted forms, failed before the fix with that message. The other ten guard the forms that must still fail.

The third review's defect, the lockfile that pnpm chose, 2026-12-19. The audit ran with real pnpm 12.18.0 in a scratch clone, before and after pnpm moved to its own folder. `site/pnpm-lock.yaml` was the vulnerable lockfile, with a clean one beside it:

| In `site/` | Before | After |
| --- | --- | --- |
| `lockfileDir: ./clean` in `pnpm-workspace.yaml` | exit 0, clean | exit 1, 4 findings |
| `gitBranchLockfile: true` with a clean `pnpm-lock.main.yaml` | exit 0, clean | exit 1, 4 findings |
| A `.pnpmfile.cjs` whose `updateConfig` sets `lockfileDir` | exit 0, clean, and its code ran | exit 1, 4 findings, and its code did not run |
| The vulnerable lockfile alone | exit 1, 4 findings | exit 1, 4 findings |
| The real lockfiles | exit 0 | exit 0 |

After the move, `optional: false` and another `registry` in the project's files still change nothing: exit 1 with the findings. With `HTTPS_PROXY=http://127.0.0.1:9/` in the environment, the audit exits 3 after 2 minutes 20 seconds. A proxy in a project's `.npmrc`, as in the table above, no longer reaches pnpm. `pnpm audit` in place and in the temporary folder gave the same counts: 421 packages in `app` (42 dependencies, 365 dev, 77 optional) and 74 in `site` (1, 59 and 49), with no vulnerability. All 22 tests in `audit-dependencies-isolated.test.ts` failed before the fix.

The fourth review's defect, errors on the temporary folder, 2026-12-19, with real pnpm in a scratch clone:

| Case | Before | After |
| --- | --- | --- |
| `ulimit -f 8`, so the lockfile cannot be written | exit 1, a 19-line stack trace, `site` not checked | exit 3, one line for each project with `EFBIG` |
| The folder cannot be removed (a wrapper runs pnpm, then `chmod 500 .`), clean lockfiles | exit 1, a stack trace | exit 0, clean, with one line for each leftover folder |
| The same, with the vulnerable lockfile in `site/` | exit 1, a stack trace and no finding | exit 1, 4 findings, with one line for each leftover folder |

The five tests in `audit-dependencies-folder.test.ts` failed before the fix with those two errors. They cause both for real, with no mock. The three on removal are skipped for root, which may remove the folder anyway.

The `Scan the history` step, 2026-12-19. Its `run` text was taken from `secrets.yml` with a YAML parser, before and after the change, and run with `bash -e` and gitleaks 8.30.1 in scratch repositories:

| Repository | Before | After |
| --- | --- | --- |
| A clone of this branch | exit 0, 2022 commits scanned | exit 0, 2032 commits scanned |
| The same, with `HEAD` replaced by `NOSUCH` in the step | exit 0, "0 commits scanned", "no leaks found" | exit 3, "gitleaks reported an error" |
| Three commits, with the middle one's blob deleted from `.git/objects` | exit 0, "0 commits scanned", "no leaks found" | exit 3, "gitleaks reported an error" |
| One empty commit | exit 0, "0 commits scanned" | exit 3, "gitleaks scanned no commits" |
| A made-up key added while resolving a merge conflict in the file `a` | exit 0, "no leaks found" | exit 1, fingerprint `<merge commit>:b/a:generic-api-key:1` |
| The same, with that fingerprint in `.gitleaksignore` | not run | exit 0 |

The same step after the second review, 2026-12-19, run the same way. "Before" is the step in the table above:

| Repository | Before | After |
| --- | --- | --- |
| A clone of this branch, with no merge of three or more commits | exit 0, 2036 commits scanned | exit 0, 2036 commits scanned |
| `main`, `x` and `y` with a commit each, `git merge --no-commit x y`, and a made-up key added in `k.txt` | exit 0, "no leaks found" | exit 3, with the merge's hash and "Merge one branch at a time instead" |
| The same with only `x` merged | exit 1, fingerprint `<merge commit>:k.txt:generic-api-key:1` | the same |
| A parent commit deleted from `.git/objects`, so `git rev-list` fails | exit 3, "gitleaks reported an error" | exit 3, "git could not list the merge commits" |

The third row shows that a file added by hand in a merge has no `b/` before its path. Only a file that had a conflict does.

The repair step in `CONTRIBUTING.md`, 2026-12-19, in a scratch clone. A comment line was added to `site/pnpm-lock.yaml`, and the audit exited 3, naming the line. `pnpm install` exited 0 and left the line there, so the audit still exited 3. With a new dev dependency as well, restoring the file from the base commit and then running `pnpm install` gave a lockfile that has the dependency, and the audit exited 0.
