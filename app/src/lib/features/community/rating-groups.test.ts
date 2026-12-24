import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '#lib/api/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import {
	groupsAxis,
	groupsNote,
	groupsState,
	groupsSummary,
	groupsTable,
	groupsUnlock,
	toRatingGroups
} from './rating-groups.js';
import { fetchRatingGroups } from './services.js';
import type { CommunityInsightsOut, RatingGroups } from './types.js';

// The words, rows and states of "Ratings by age and gender" (frontend#801), from made-up ratings.

useMockApi();

type ChartOut = CommunityInsightsOut['charts'][number];
type GroupOut = ChartOut['groups'][number];
type Row = readonly [name: string, median: number, low?: number, high?: number];

const group = ([name, median, low = median - 0.5, high = median + 0.5]: Row): GroupOut => ({
	name,
	rating_from: null,
	rating_to: null,
	count: null,
	size: '20 to 49',
	median,
	middle_low: low,
	middle_high: high
});

/** A published chart as the API sends it. */
const sent = (
	chart: 'ratings_by_age' | 'ratings_by_division',
	rows: readonly Row[],
	more: Partial<ChartOut> = {}
): ChartOut => ({
	chart,
	rating_format: 'doubles',
	status: 'published',
	released_on: '2026-12-01',
	methods_version: '1',
	demonstration: true,
	note: null,
	progress: null,
	groups: rows.map(group),
	...more
});
const only = (chart: ChartOut): RatingGroups => toRatingGroups({ charts: [chart] })[0];
const byAge = (...rows: Row[]) => only(sent('ratings_by_age', rows));
const byGender = (...rows: Row[]) => only(sent('ratings_by_division', rows));

const AGES: Row[] = [
	['18 to 29', 3.5],
	['30 to 39', 3.6],
	['60 and over', 3.1]
];
const SPARSE: Partial<ChartOut> = { status: 'sparse', groups: [] };

describe('toRatingGroups', () => {
	it('keeps the numbers, names and order of the API', () => {
		expect(
			only(sent('ratings_by_age', [['18 to 39', 3.4, 3, 3.9]], { note: 'A made-up note.' }))
		).toEqual({
			by: 'age',
			format: 'doubles',
			sparse: false,
			releasedOn: '2026-12-01',
			demonstration: true,
			note: 'A made-up note.',
			groups: [{ name: '18 to 39', size: '20 to 49', median: 3.4, low: 3, high: 3.9 }]
		});
	});

	it('gives the divisions the names a player reads, and keeps one it does not know', () => {
		const names = byGender(['mens', 3.6], ['womens', 3.3], ['made-up', 3]).groups.map(
			({ name }) => name
		);
		expect(names).toEqual(["Men's division", "Women's division", 'made-up']);
	});

	it('looks at no other chart, so a broken one does no harm', () => {
		const broken = { ...sent('ratings_by_age', []), chart: 'rating_spread', rating_format: null };
		expect(toRatingGroups({ charts: [broken as ChartOut] })).toEqual([]);
	});

	it('leaves out a published chart with no groups, and keeps a sparse one', () => {
		expect(toRatingGroups({ charts: [sent('ratings_by_age', [])] })).toEqual([]);
		expect(only(sent('ratings_by_age', [], SPARSE)).sparse).toBe(true);
	});

	it('throws for a chart with no format', () => {
		expect(() => only(sent('ratings_by_age', AGES, { rating_format: null }))).toThrow('format');
	});

	it.each(['size', 'median', 'middle_low', 'middle_high'] as const)(
		'throws for a group with no %s',
		(field) => {
			const chart = sent('ratings_by_division', []);
			chart.groups = [{ ...group(['mens', 3.6]), [field]: null }];
			expect(() => only(chart)).toThrow('group');
		}
	);
});

describe('groupsSummary', () => {
	it('names the lowest and the highest median by age', () => {
		expect(groupsSummary(byAge(...AGES))).toBe(
			'The median doubles rating runs from 3.1 (60 and over) to 3.6 (30 to 39).'
		);
	});

	it('lists every group that ties, at both ends', () => {
		expect(
			groupsSummary(byAge(['18 to 29', 3.6], ['30 to 39', 3.6], ['40 to 49', 3], ['50 to 59', 3]))
		).toBe(
			'The median doubles rating runs from 3.0 (40 to 49 and 50 to 59) to 3.6 (18 to 29 and 30 to 39).'
		);
	});

	it('says so when every age group has the same median', () => {
		expect(groupsSummary(byAge(['18 to 39', 3.4], ['40 and over', 3.4]))).toBe(
			'The median doubles rating is 3.4 in every age group.'
		);
	});

	it('gives each division its median, in the picked format', () => {
		expect(groupsSummary(byGender(['mens', 3.6], ['womens', 3.3]))).toBe(
			"The median doubles rating is 3.6 in the men's division and 3.3 in the women's division."
		);
		const singles = sent('ratings_by_division', [['womens', 3]], { rating_format: 'singles' });
		expect(groupsSummary(only(singles))).toBe(
			"The median singles rating is 3.0 in the women's division."
		);
	});

	it('uses the form for age when it does not know a division', () => {
		expect(groupsSummary(byGender(['mens', 3.6], ['made-up', 3.3]))).toBe(
			"The median doubles rating runs from 3.3 (made-up) to 3.6 (Men's division)."
		);
		expect(groupsSummary(byGender(['mens', 3.6], ['made-up', 3.6]))).toBe(
			'The median doubles rating is 3.6 in every group.'
		);
	});

	it('is empty for a sparse chart', () => {
		expect(groupsSummary(only(sent('ratings_by_age', [], SPARSE)))).toBeUndefined();
	});
});

describe('groupsTable', () => {
	it('has the size as sent and each rating with one decimal', () => {
		expect(groupsTable(byAge(['18 to 39', 3, 2.6, 4]))).toEqual({
			caption: "OPEN players' doubles ratings by age",
			columns: [
				{ key: 'group', label: 'Age' },
				{ key: 'players', label: 'Players', align: 'end' },
				{ key: 'median', label: 'Median', align: 'end' },
				{ key: 'middle', label: 'Middle half', align: 'end' }
			],
			rows: [{ key: '18 to 39', cells: ['18 to 39', '20 to 49', '3.0', '2.6 to 4.0'] }]
		});
	});

	it('has its own words by gender', () => {
		const { caption, columns, rows } = groupsTable(byGender(['mens', 3.6]));
		expect(caption).toBe("OPEN players' doubles ratings by gender");
		expect(columns[0].label).toBe('Division');
		expect(rows[0].cells[0]).toBe("Men's division");
	});
});

describe('groupsNote', () => {
	it('says when the ages were taken, by the year of the release, and who is left out', () => {
		expect(groupsNote(byAge(...AGES))).toBe(
			'As of 1 Dec 2026. Age is as of January 1, 2026. Players who hide their age are left out.'
		);
		const later = sent('ratings_by_age', AGES, { released_on: '2027-01-01' });
		expect(groupsNote(only(later))).toBe(
			'As of 1 Jan 2027. Age is as of January 1, 2027. Players who hide their age are left out.'
		);
	});

	it("prints the API's note by gender, and only the date with none", () => {
		const chart = sent('ratings_by_division', [['mens', 3.6]], { note: 'Made-up words.' });
		expect(groupsNote(only(chart))).toBe('As of 1 Dec 2026. Made-up words.');
		expect(groupsNote({ ...only(chart), note: null })).toBe('As of 1 Dec 2026.');
	});

	it('has only the date for a sparse chart', () => {
		for (const name of ['ratings_by_age', 'ratings_by_division'] as const) {
			expect(groupsNote(only(sent(name, [], SPARSE)))).toBe('As of 1 Dec 2026.');
		}
	});
});

describe('the states', () => {
	it('tells a missing chart from one with too few players', () => {
		const sparse = only(sent('ratings_by_age', [], SPARSE));
		expect(groupsState(undefined)).toBe('empty');
		expect(groupsUnlock(undefined)).toEqual({ text: "This chart isn't available right now." });
		expect(groupsState(sparse)).toBe('sparse');
		expect(groupsUnlock(sparse)).toEqual({
			text: 'Not enough players yet to show this without pointing at someone.'
		});
		expect(groupsState(byAge(...AGES))).toBe('full');
	});
});

describe('groupsAxis', () => {
	it('holds every bar in steps of a half or more, and need not start at 0', () => {
		expect(groupsAxis(byAge(['a', 3.4, 3, 3.9], ['b', 3.1, 2.7, 3.5])).ticks).toEqual([
			2.5, 3, 3.5, 4
		]);
		expect(groupsAxis(byAge(['a', 5, 2, 8])).ticks).toEqual([2, 4, 6, 8]);
		expect(groupsAxis(byAge(['a', 3.5, 3.5, 3.5])).ticks).toEqual([3, 3.5, 4]);
	});
});

describe('fetchRatingGroups', () => {
	let api: Api;
	beforeEach(async () => {
		api = cookieJarApi();
		await api.initCsrf();
	});

	it('reads the charts of both formats', async () => {
		await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
		});
		const found = await fetchRatingGroups({ api });
		expect(found).toEqual(toRatingGroups(COMMUNITY_INSIGHTS));
		expect(found.map(({ by, format, sparse }) => [by, format, sparse])).toEqual([
			['age', 'singles', true],
			['age', 'doubles', false],
			['gender', 'singles', true],
			['gender', 'doubles', false]
		]);
	});

	it('throws an AppError when the request fails', async () => {
		server.use(
			http.get('*/api/v1/insights/community', () => HttpResponse.json({}, { status: 500 }))
		);
		await expect(fetchRatingGroups({ api })).rejects.toMatchObject({ kind: 'server' });
	});
});
