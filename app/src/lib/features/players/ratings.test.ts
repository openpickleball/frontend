import { describe, expect, it } from 'vitest';
import type { OpenComponents } from '#lib/api/index.js';
import { RATING_TERMS, formatLastPlayed, formatMatchesPlayed, toPlayerRatings } from './ratings.js';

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
			imported_reliability: null,
			established: true,
			provisional: false,
			demonstration: true,
			spec_version: '1.0.0rc1',
			updated_at: '2026-11-17T09:00:00Z',
			reliability_level: 'reliable'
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
});

describe('reliability level', () => {
	it('is the backend level for each rating, never worked out from the number', () => {
		const base = {
			rating: 3.4,
			imported_reliability: null,
			provisional: false,
			demonstration: true,
			spec_version: '1.0.0rc1',
			updated_at: '2026-11-17T09:00:00Z',
			official: true,
			matches_played: 3,
			last_played: '2026-11-15'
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

describe('RATING_TERMS', () => {
	it('explains the three levels, with no threshold of our own', () => {
		const text = RATING_TERMS.reliability.text;
		for (const word of ['New', 'Building', 'Reliable']) expect(text).toContain(word);
		expect(text).not.toMatch(/\d/);
		expect(text).not.toMatch(/accura|trust|confiden/i);
	});
	it('has no early estimate or provisional term', () => {
		expect(Object.keys(RATING_TERMS)).toEqual(['reliability', 'imported']);
	});
});
