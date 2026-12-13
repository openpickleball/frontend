/**
 * The 30-day limit on a new match (frontend#616), from backend ADR 0133: `earliest_played_on` and
 * the `earliest` of `validate_match` (`apps/matches/services.py`). Made-up players.
 */
import { describe, expect, it } from 'vitest';
import { buildCode } from './codes';
import * as domain from './index';

type Check = (
	draft: domain.MatchDraft,
	now: Date,
	earliest?: string
) => ReturnType<typeof domain.validateMatch>;
const validate: Check = domain.validateMatch;
const earliestPlayedOn = (now: Date): unknown =>
	(Reflect.get(domain, 'earliestPlayedOn') as ((now: Date) => string) | undefined)?.(now);

const NOW = new Date('2026-12-12T12:00:00Z');
const TOO_OLD = 'A match must be sent to OPEN within 30 days of the date it was played.';
const draft = (playedOn: string): domain.MatchDraft => ({
	format: 'singles',
	playedOn,
	teamA: [buildCode('player', 'AAAA111')],
	teamB: [buildCode('player', 'BBBB111')],
	games: [{ teamA: 11, teamB: 6 }]
});

describe('earliestPlayedOn', () => {
	it.each([
		['just after midnight UTC', '2026-12-12T00:00:00Z', '2026-11-12'],
		['just before midnight UTC', '2026-12-12T23:59:59Z', '2026-11-12'],
		['far behind UTC, where it is still the day before', '2026-12-11T23:00:00-11:00', '2026-11-12'],
		[
			'far ahead of UTC, where it is already the next day',
			'2026-12-13T01:00:00+14:00',
			'2026-11-12'
		],
		['across a leap day', '2028-03-10T12:00:00Z', '2028-02-09'],
		['across the new year', '2027-01-05T12:00:00Z', '2026-12-06']
	])('is 30 days before the UTC day: %s', (_name, now, earliest) => {
		expect(earliestPlayedOn(new Date(now))).toBe(earliest);
	});
});

describe('validateMatch with an earliest date', () => {
	it('takes that day and refuses the day before, with the code and text of the backend', () => {
		expect(validate(draft('2026-11-12'), NOW, '2026-11-12').ok).toBe(true);
		const refused = validate(draft('2026-11-11'), NOW, '2026-11-12');
		expect(refused.ok ? [] : refused.error).toEqual([
			{ field: 'played_on', code: 'too_old', message: TOO_OLD }
		]);
	});

	it('checks no age without one, so a correction keeps an old date', () => {
		expect(validate(draft('2020-01-01'), NOW).ok).toBe(true);
	});

	it.each([
		['not a date', 'invalid'],
		['2027-02-01', 'future_date']
	])('gives %s its own issue, and only that one', (playedOn, code) => {
		const refused = validate(draft(playedOn), NOW, '2026-11-12');
		expect(refused.ok ? [] : refused.error.map((issue) => issue.code)).toEqual([code]);
	});
});
