# /work-issue profile

Every section not defined here comes from `CLAUDE.md`, `AGENTS.md` and `README.md`.

## External sources

- GitHub: use `gh` with `--json` fields. No MCP calls.
- Sentry: none. Neither `site/` nor `app/` reports to Sentry yet. Add the org and project
  slugs here when the app does.
- Hosting (DigitalOcean): only for issues about hosting the app on App Platform (frontend#22),
  and for a failing check that App Platform reports once the app is hosted there. Load
  `mcp__digitalocean__invoke_tool` and call `apps/apps-get-deployment-status`, then
  `apps/apps-get-logs` for the failed deployment's build component. Skip `find_tools` and
  `retrieve_schema` unless one of these calls fails on its arguments. Read only, never
  change an app, env var, domain or database. App ID: none yet, record it here once the
  app exists.
- `site/` deploys to GitHub Pages, so its deploy failures are GitHub Actions logs: read them
  with `gh run view <id> --log-failed`.
