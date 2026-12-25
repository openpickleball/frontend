import { describe, expect, it } from 'vitest';
import type { OpenComponents } from '#lib/api/index.js';
import {
	RATING_TERMS,
	engineDocsUrl,
	formatLastPlayed,
	formatMatchesPlayed,
	toPlayerRatings
} from './ratings.js';

describe('formatMatchesPlayed', () => {
	it('counts matches, and says "1 match" for one', () => {
		expect(formatMatchesPlayed(212)).toBe('212 matches');
		expect(formatMatchesPlayed(2)).toBe('2 matches');
		expect(formatMatchesPlayed(1)).toBe('1 match');
		expect(formatMatchesPlayed(0)).toBe('0 matches');
	});
});

describe('formatLastPlayed', () => {
	it('writes the date the backend sent, whatever the time zone', () => {
		expect(formatLastPlayed('2026-11-02')).toBe('Last played 2 Nov 2026');
		expect(formatLastPlayed('2026-01-01')).toBe('Last played 1 Jan 2026');
	});

	it('gives nothing for a missing or unreadable date', () => {
		expect(formatLastPlayed(null)).toBeNull();
		expect(formatLastPlayed('soon')).toBeNull();
	});
});

describe('toPlayerRatings', () => {
	it('keeps matches played and last played, and null when the backend holds them back', () => {
		const base = {
			rating: 3.4,
			reliability: 60,
			established: true,
			provisional: false,
			demonstration: true,
			spec_version: '1.0.0rc1',
			updated_at: '2026-11-17T09:00:00Z',
			reliability_level: 'reliable',
			reliability_path: null
		} as const;
		const found = toPlayerRatings({
			code: 'ABCD-1234',
			profile_url: 'https://example.test/ABCD-1234',
			demonstration: true,
			ratings: {
				singles: { ...base, official: true, matches_played: 31, last_played: '2026-11-15' },
				mixed_doubles: { ...base, official: false, matches_played: null, last_played: null }
			}
		} as OpenComponents['schemas']['PlayerRatingsOut']);
		expect(found.ratings.map((r) => [r.format, r.matchesPlayed, r.lastPlayed])).toEqual([
			['singles', 31, '2026-11-15'],
			['mixed_doubles', null, null]
		]);
	});

	it('keeps the rating lookup percentile as sent, and null where none is sent', () => {
		const base = {
			rating: 3.4,
			reliability: 60,
			established: true,
			provisional: false,
			demonstration: true,
			spec_version: '1.0.0rc1',
			updated_at: '2026-11-17T09:00:00Z',
			reliability_level: 'reliable',
			official: true,
			matches_played: 31,
			last_played: '2026-11-15',
			reliability_path: null
		} as const;
		const lookup = toPlayerRatings({
			code: 'ABCD-1234',
			profile_url: 'https://example.test/ABCD-1234',
			demonstration: true,
			ratings: {
				doubles: { ...base, percentile: 64 },
				singles: { ...base, percentile: null },
				mixed_doubles: { ...base, official: false, percentile: 0 }
			}
		} satisfies OpenComponents['schemas']['PlayerRatingLookupOut']);
		expect(lookup.ratings.map((r) => [r.format, r.percentile])).toEqual([
			['doubles', 64],
			['singles', null],
			['mixed_doubles', 0]
		]);
		// A plain rating, as other reads send it, has no percentile.
		const plain = toPlayerRatings({
			code: 'ABCD-1234',
			profile_url: 'https://example.test/ABCD-1234',
			demonstration: true,
			ratings: { doubles: base }
		} satisfies OpenComponents['schemas']['PlayerRatingsOut']);
		expect(plain.ratings.map((r) => r.percentile)).toEqual([null]);
	});
});

describe('reliability level', () => {
	it('is the backend level for each rating, never worked out from the number', () => {
		const base = {
			rating: 3.4,
			provisional: false,
			demonstration: true,
			spec_version: '1.0.0rc1',
			updated_at: '2026-11-17T09:00:00Z',
			official: true,
			matches_played: 3,
			last_played: '2026-11-15',
			reliability_path: null
		} as const;
		const found = toPlayerRatings({
			code: 'ABCD-1234',
			profile_url: 'https://example.test/ABCD-1234',
			demonstration: true,
			ratings: {
				singles: { ...base, reliability: 95, established: false, reliability_level: 'new' },
				doubles: { ...base, reliability: 5, established: true, reliability_level: 'reliable' },
				mixed_doubles: {
					...base,
					reliability: 61,
					established: true,
					reliability_level: 'building'
				}
			}
		} as OpenComponents['schemas']['PlayerRatingsOut']);
		expect(found.ratings.map((r) => [r.format, r.reliabilityLevel])).toEqual([
			['doubles', 'reliable'],
			['singles', 'new'],
			['mixed_doubles', 'building']
		]);
	});
});

describe('reliability path', () => {
	const base = {
		rating: 3.4,
		reliability: 45,
		established: false,
		provisional: true,
		demonstration: true,
		spec_version: '1.0.0rc1',
		updated_at: '2026-11-17T09:00:00Z',
		official: true,
		matches_played: 12,
		last_played: '2026-11-15',
		reliability_level: 'building'
	} as const;
	const answer = (doubles: object) =>
		toPlayerRatings({
			code: 'ABCD-1234',
			profile_url: 'https://example.test/ABCD-1234',
			demonstration: true,
			ratings: { doubles }
		} as unknown as OpenComponents['schemas']['PlayerRatingsOut']).ratings[0];

	it('keeps what the next step says, as sent, and not the target', () => {
		const found = answer({
			...base,
			reliability_path: {
				target: 60,
				matches_needed_new_contacts: 8,
				matches_needed_same_contacts: null,
				verified_matches_needed: 3,
				connectivity_capped: false,
				assumed_match: {
					match_type: 'league',
					best_of: 3,
					games_played: 3,
					game_target: 11,
					effective_weight: 1.116,
					played_on: '2026-11-17'
				},
				engine_version: '1.0.0'
			} satisfies OpenComponents['schemas']['ReliabilityPathOut']
		});
		expect(found.reliabilityPath).toEqual({
			newContacts: 8,
			sameContacts: null,
			verifiedNeeded: 3,
			connectivityCapped: false,
			assumedMatch: { type: 'league', bestOf: 3, gameTarget: 11 }
		});
	});

	it('is null when the backend sent null, and when an older one sends no such field', () => {
		expect(answer({ ...base, reliability_path: null }).reliabilityPath).toBeNull();
		expect(answer(base).reliabilityPath).toBeNull();
	});
});

describe('RATING_TERMS', () => {
	it('explains reliability in four terms, in this order', () => {
		expect(Object.values(RATING_TERMS).map((item) => item.term)).toEqual([
			'Reliability',
			'What raises reliability',
			'What lowers reliability',
			'What reliability is not'
		]);
	});

	it('says what reliability measures, with the three levels', () => {
		expect(RATING_TERMS.reliability.text).toBe(
			'How settled a rating is, and how much varied play it rests on. New: only a few matches so far. Building: more matches, still settling. Reliable: settled, with enough matches from a tournament, a league or verified recreational play.'
		);
	});

	it('says what raises it, what lowers it, and that it is not skill', () => {
		expect(RATING_TERMS.raises.text).toBe(
			'It goes up with play. Matches from a tournament, a league or verified recreational play count more than self-reported matches. Playing with and against different people also helps. Self-reported matches alone never bring a rating to Reliable.'
		);
		expect(RATING_TERMS.lowers.text).toBe('It goes down slowly during a break from play.');
		expect(RATING_TERMS.isNot.text).toBe(
			'It is not a measure of skill and does not change the rating.'
		);
	});

	it('has no number or threshold of our own', () => {
		for (const item of Object.values(RATING_TERMS)) expect(item.text).not.toMatch(/\d/);
	});
});

describe('engineDocsUrl', () => {
	const at = (tag: string) =>
		`https://github.com/openpickleball/engine/blob/${tag}/docs/model.md#reliability`;

	it("points at the engine's reliability docs at the tag of a plain version", () => {
		expect(engineDocsUrl('1.0.0')).toBe(at('v1.0.0'));
		expect(engineDocsUrl('2.14')).toBe(at('v2.14'));
	});

	it('takes a pre-release suffix of letters, digits and dots', () => {
		expect(engineDocsUrl('1.1.0rc1')).toBe(at('v1.1.0rc1'));
		expect(engineDocsUrl('1.1.0-beta.2')).toBe(at('v1.1.0-beta.2'));
	});

	it('refuses anything that is not a plain version', () => {
		for (const version of [
			'',
			' ',
			'main',
			'v1.0.0',
			'1.0.0 ',
			'1..0',
			'.1.0',
			'1.0.0/../../evil',
			'1.0.0#x',
			'1.0.0?x',
			'1.0.0-',
			'https://example.org'
		]) {
			expect(engineDocsUrl(version), version).toBeNull();
		}
	});
});
