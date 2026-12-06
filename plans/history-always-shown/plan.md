# Match and rating history always shown to signed-in players (backend ADR 0097)

**Status:** active

Folded into the #448 PR by the owner's decision (2026-12-05), with the one Privacy Policy Version 10. Backend#459 and backend PR #487 (merged) made the change; ADR 0097 records it. The profile preview of ADR 0098 is not part of this work (frontend#467).

Risk tier: High. It changes privacy settings and their copy, the before-18 locks, the mocks' read rules and the Privacy Policy, and it re-syncs the API schema.

Domain skills:
- superpowers:test-driven-development: invoke.
- frontend-design: invoke for the settings list after the three rows go (no new visual language).
- django, django-allauth, django-ninja-api, django-celery: not applicable because the backend is only read.

## Goal

The app matches backend `origin/main` after ADR 0097: the three retired settings are gone from Settings and from every read or write, the copy no longer says a player can hide their matches, rating history or current ratings from signed-in players, and the two new before-18 locks show like the existing ones.

All paths are under `app/` unless they start with `../`.

## What the backend does now (ADR 0097, `apps/players/services.py`, `models.py`, `api.py`, `apps/ratings/`)

- A signed-in, active Account sees every active player's confirmed match history with scores, rating history, current ratings and profile, minors included. Signed out sees nothing more than before.
- `match_history_visibility`, `rating_history_visibility` and `rating_visibility` are out of `PrivacyIn`, `PrivacyOut`, `update_privacy()` and the data export (format version "2"). Sending one is a 422 for an unknown key.
- Category ratings (men's, women's, mixed doubles) and their rating history rows show to another Account only while `gender_division_visibility` shows the division; `singles` and `doubles` always show.
- `update_privacy()` refuses widening `gender_division_visibility` and `ranking_visibility` to signed-in players while `is_name_format_locked()` (13 to 17, or no birth year and month), with a fixed 422 on that field, as `search_visibility` and `city_region_visibility` already are. Narrowing and the stored value are accepted.
- Stats, partner records and head-to-head need only `stats_visibility`. Rankings use only the ranking settings.

## Acceptance criteria

1. The API schema and generated types are re-synced from backend `origin/main` with `pnpm api:pull` and `pnpm api:gen`, in their own commit. No hand edits.
2. Nothing in `src/` reads or sends the three retired keys: Settings > Privacy, `features/players/services.ts`, `types.ts`, `settings.ts`, the mocks (`player-rules.ts`, `store.ts`, `fixtures.ts`, `rankings.ts`, `handlers/player-stats.ts`) and their tests. The mocks follow ADR 0097's read rules: history, rating history and current ratings shown to any signed-in active Account; category ratings and rows only while the gender division shows; stats, partner records and head-to-head on `stats_visibility` alone; rankings on the ranking settings alone; an unknown privacy key is a 422.
3. Copy that says a player can hide their matches, rating history or current ratings from signed-in players is gone or corrected, including the match history note from #256 and the gender division note ("Hiding it doesn't hide a rating in men's or women's doubles", now false). Copy says what is true: matches, rating history and current ratings show to every signed-in player.
4. For a player aged 13 to 17 (`name_format_locked`), Gender division and Appear in rankings show locked exactly as Player search and City and region do today (same control state and note pattern), and the backend's fixed 422 on either field shows as those do. The mock's `update_privacy` refuses the same widenings with the backend's messages.
5. Any data export copy in the app that lists the three settings or the export's privacy keys is corrected.
6. Tests cover the removed rows, the new locks (control state, note, 422), the corrected copy, 320px width and keyboard use of the privacy list. The full gate passes.
7. Privacy Policy Version 10 (`../site/public/privacy/index.html`) also describes ADR 0097 truthfully (done by the coordinator, checked against backend code).

## Steps

- [x] Plan committed
- [ ] Schema re-sync
- [ ] Settings, services and mocks
- [ ] Copy and tests
- [x] Privacy Policy
- [ ] Review and verification

## Decisions

- **Folded into the #448 PR (owner, 2026-12-05)**, so the Privacy Policy changes once, as Version 10.
- **No profile preview here.** ADR 0098's `view_as=signed_in` belongs to frontend#467.
