import { describe, expect, it } from 'vitest';
import type { OpenComponents } from '#lib/api/index.js';
import {
	EVERYWHERE,
	RANKING_DEPTH,
	RANKING_FORMATS,
	areaQuery,
	formatUpdated,
	hasArea,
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
		expect(page.areaTooSmall).toBe(false);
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

	it('keeps area_too_small and a null as_of', () => {
		const page = toRankingPage(dto({ area_too_small: true, as_of: null }));
		expect(page.areaTooSmall).toBe(true);
		expect(page.asOf).toBeNull();
		expect(page.entries).toEqual([]);
	});
});

describe('rankingQuery', () => {
	it('sends only the format for the first page everywhere', () => {
		expect(rankingQuery('doubles', EVERYWHERE, 0)).toEqual({ rating_format: 'doubles' });
	});

	it('sends the offset after the first page, and never a limit', () => {
		expect(rankingQuery('singles', EVERYWHERE, 25)).toEqual({
			rating_format: 'singles',
			offset: 25
		});
	});

	it('trims the region and city', () => {
		expect(rankingQuery('doubles', { region: '  Quenmarch ', city: ' Zorvale ' }, 0)).toEqual({
			rating_format: 'doubles',
			region: 'Quenmarch',
			city: 'Zorvale'
		});
	});

	it('leaves out an empty city, and a city with no region', () => {
		expect(rankingQuery('doubles', { region: 'Quenmarch', city: '   ' }, 0)).toEqual({
			rating_format: 'doubles',
			region: 'Quenmarch'
		});
		expect(rankingQuery('doubles', { region: ' ', city: 'Zorvale' }, 0)).toEqual({
			rating_format: 'doubles'
		});
	});
});

describe('areaQuery and hasArea', () => {
	it('trims both and drops a city with no region', () => {
		expect(areaQuery({ region: ' Quenmarch ', city: ' Zorvale ' })).toEqual({
			region: 'Quenmarch',
			city: 'Zorvale'
		});
		expect(areaQuery({ region: '', city: 'Zorvale' })).toEqual(EVERYWHERE);
	});

	it('is false only for everywhere', () => {
		expect(hasArea(EVERYWHERE)).toBe(false);
		expect(hasArea({ region: '  ', city: '' })).toBe(false);
		expect(hasArea({ region: 'Quenmarch', city: '' })).toBe(true);
	});
});

describe('the address', () => {
	it('is empty for Doubles everywhere', () => {
		expect(rankingAddress('doubles', EVERYWHERE)).toBe('');
	});

	it('keeps the format, region and city', () => {
		expect(rankingAddress('singles', { region: 'Quen march', city: 'Zorvale' })).toBe(
			'?format=singles&region=Quen+march&city=Zorvale'
		);
		expect(rankingAddress('doubles', { region: 'Quenmarch', city: '' })).toBe('?region=Quenmarch');
	});

	it('reads back what it wrote', () => {
		const area = { region: 'Quen march', city: 'Zorvale' };
		const read = parseRankingAddress(new URLSearchParams(rankingAddress('singles', area).slice(1)));
		expect(read).toEqual({ format: 'singles', area });
	});

	it('reads an unknown or missing format as Doubles', () => {
		for (const format of ['mixed_doubles', 'SINGLES', '', 'x']) {
			expect(parseRankingAddress(new URLSearchParams({ format })).format).toBe('doubles');
		}
		expect(parseRankingAddress(new URLSearchParams()).format).toBe('doubles');
	});

	it('reads a city with no region as everywhere', () => {
		expect(parseRankingAddress(new URLSearchParams({ city: 'Zorvale' })).area).toEqual(EVERYWHERE);
	});

	it('reads a region or city past the backend limit of 100 characters as everywhere', () => {
		const read = (region: string, city = '') =>
			parseRankingAddress(new URLSearchParams({ region, city })).area;
		// Counted in characters (code points), as the backend counts them, not UTF-16 units.
		const wide = '\u{1D538}';
		expect(read('Q'.repeat(100))).toEqual({ region: 'Q'.repeat(100), city: '' });
		expect(read(wide.repeat(100))).toEqual({ region: wide.repeat(100), city: '' });
		expect(read('Q'.repeat(101))).toEqual(EVERYWHERE);
		expect(read(wide.repeat(101))).toEqual(EVERYWHERE);
		expect(read('Quenmarch', 'Z'.repeat(100))).toEqual({
			region: 'Quenmarch',
			city: 'Z'.repeat(100)
		});
		expect(read('Quenmarch', 'Z'.repeat(101))).toEqual(EVERYWHERE);
		// Spaces at each end are not sent, so they do not count.
		expect(read(` ${'Q'.repeat(100)} `)).toEqual({ region: 'Q'.repeat(100), city: '' });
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
