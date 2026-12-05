import { describe, expect, it } from 'vitest';
import type { OpenComponents } from '#lib/api/index.js';
import {
	RANKING_DEPTH,
	RANKING_FORMATS,
	formatUpdated,
	parseRankingAddress,
	rankingAddress,
	rankingQuery,
	toRankingPage
} from './rankings.js';

type RankingOut = OpenComponents['schemas']['RankingOut'];
type RankingEntryOut = OpenComponents['schemas']['RankingEntryOut'];

// Made-up players.
const entry = (rank: number, more: Partial<RankingEntryOut> = {}): RankingEntryOut => ({
	rank,
	code: `P-TEST-00${rank}A`,
	display_name: `Wren Hollis ${rank}`,
	rating: 4 - rank / 10,
	reliability: 70.4,
	imported_reliability: null,
	established: true,
	provisional: false,
	demonstration: true,
	...more
});

const dto = (more: Partial<RankingOut> = {}): RankingOut => ({
	rating_format: 'doubles',
	region: null,
	city: null,
	demonstration: true,
	as_of: '2026-12-02',
	area_too_small: false,
	has_more: false,
	entries: [],
	...more
});

describe('toRankingPage', () => {
	it('keeps the entries in the order sent, with the ranks as sent', () => {
		const sent = [
			entry(1),
			entry(2, { rating: 3.5 }),
			entry(2, { code: 'P-TEST-002B', rating: 3.5 }),
			entry(4)
		];
		const page = toRankingPage(dto({ entries: sent, has_more: true }));
		expect(page.entries.map((e) => e.rank)).toEqual([1, 2, 2, 4]);
		expect(page.entries.map((e) => e.code)).toEqual(sent.map((e) => e.code));
		expect(page.hasMore).toBe(true);
		expect(page.asOf).toBe('2026-12-02');
	});

	it('maps each entry field', () => {
		const page = toRankingPage(
			dto({
				entries: [
					entry(3, {
						code: 'P-ABCD-EFG1',
						display_name: 'Juniper Ashgrove',
						rating: 3.21,
						reliability: 55,
						imported_reliability: 30,
						established: true,
						provisional: true
					})
				]
			})
		);
		expect(page.entries[0]).toEqual({
			rank: 3,
			code: 'P-ABCD-EFG1',
			displayName: 'Juniper Ashgrove',
			rating: 3.21,
			reliability: 55,
			importedReliability: 30,
			provisional: true
		});
	});

	it('keeps a null as_of', () => {
		const page = toRankingPage(dto({ as_of: null }));
		expect(page.asOf).toBeNull();
		expect(page.entries).toEqual([]);
	});
});

describe('rankingQuery', () => {
	it('sends only the format for the first page, everywhere', () => {
		expect(rankingQuery('doubles', 0)).toEqual({ rating_format: 'doubles' });
	});

	it('sends the offset after the first page, and never a limit', () => {
		expect(rankingQuery('singles', 25)).toEqual({ rating_format: 'singles', offset: 25 });
	});
});

describe('the address', () => {
	it('is empty for Doubles and names Singles', () => {
		expect(rankingAddress('doubles')).toBe('');
		expect(rankingAddress('singles')).toBe('?format=singles');
	});

	it('reads back what it wrote', () => {
		for (const format of RANKING_FORMATS) {
			const read = parseRankingAddress(new URLSearchParams(rankingAddress(format).slice(1)));
			expect(read).toEqual({ format });
		}
	});

	it('reads an unknown or missing format as Doubles', () => {
		for (const format of ['mixed_doubles', 'SINGLES', '', 'x']) {
			expect(parseRankingAddress(new URLSearchParams({ format })).format).toBe('doubles');
		}
		expect(parseRankingAddress(new URLSearchParams()).format).toBe('doubles');
	});

	it('reads only the format, so an old area link shows everywhere', () => {
		expect(
			parseRankingAddress(new URLSearchParams({ format: 'singles', region: 'Quenmarch' }))
		).toEqual({ format: 'singles' });
	});
});

describe('formatUpdated', () => {
	it('gives the day, month and year in UTC', () => {
		expect(formatUpdated('2026-12-02')).toBe('Updated 2 Dec 2026');
	});

	it('is null when there is no date or it is not one', () => {
		expect(formatUpdated(null)).toBeNull();
		expect(formatUpdated('not a date')).toBeNull();
	});
});

describe('the limits', () => {
	it('offers Singles and Doubles only, and lists at most 100', () => {
		expect(RANKING_FORMATS).toEqual(['singles', 'doubles']);
		expect(RANKING_DEPTH).toBe(100);
	});
});
