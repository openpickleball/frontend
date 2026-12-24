import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '#lib/api/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { toMatchCharts } from './match-charts.js';
import {
	bandOf,
	countAxis,
	placeHelp,
	placeOf,
	placeText,
	ratingTicks,
	spreadNote,
	spreadSummary,
	spreadTable,
	spreadUnlock,
	toRatingSpreads
} from './rating-spread.js';
import { fetchRatingSpreads } from './services.js';
import type { CommunityInsightsOut, OwnRatings, RatingSpread } from './types.js';

// The words, bands and states of "How ratings are spread" (frontend#792), from made-up counts.

useMockApi();

type ChartOut = CommunityInsightsOut['charts'][number];
type Band = readonly [from: number, to: number, atLeast: number | null];

const group = ([from, to, atLeast]: Band): ChartOut['groups'][number] => ({
	name: `${from.toFixed(1)} to ${to.toFixed(1)}`,
	rating_from: from,
	rating_to: to,
	count: { at_least: atLeast, fewer_than: atLeast === null ? 10 : null },
	size: null,
	median: null,
	middle_low: null,
	middle_high: null
});

/** A published doubles spread as the API sends it. */
const sent = (bands: readonly Band[], more: Partial<ChartOut> = {}): ChartOut => ({
	chart: 'rating_spread',
	rating_format: 'doubles',
	status: 'published',
	released_on: '2026-12-21',
	methods_version: '1',
	demonstration: true,
	note: null,
	progress: null,
	groups: bands.map(group),
	...more
});

const only = (chart: ChartOut): RatingSpread => toRatingSpreads({ charts: [chart] })[0];
const BANDS: readonly Band[] = [
	[2, 3, 40],
	[3, 3.5, 120],
	[3.5, 4, 80],
	[4, 8, 10]
];
const DOUBLES = only(sent(BANDS));
const SINGLES = only(sent(BANDS, { rating_format: 'singles' }));
const sparse = (progress: ChartOut['progress']) => only(sent([], { status: 'sparse', progress }));

type Rating = NonNullable<OwnRatings>['ratings'][number];

const rating = (value: number, more: Partial<Rating> = {}): Rating => ({
	format: 'doubles',
	value,
	reliability: 66,
	reliabilityLevel: 'reliable',
	established: true,
	demonstration: true,
	updatedAt: '2026-12-20T09:00:00Z',
	matchesPlayed: 40,
	lastPlayed: '2026-12-19',
	percentile: null,
	...more
});
const ratings = (...all: Rating[]): OwnRatings => ({ ratings: all, demonstration: true });

describe('toRatingSpreads', () => {
	it('keeps both spreads as the API sends them, and leaves the match charts out', () => {
		const spreads = toRatingSpreads(COMMUNITY_INSIGHTS);
		expect(spreads.map(({ format, sparse }) => [format, sparse])).toEqual([
			['singles', true],
			['doubles', false]
		]);
		expect(spreads[0]).toEqual({
			format: 'singles',
			sparse: true,
			releasedOn: '2026-12-21',
			demonstration: true,
			progress: { soFar: { atLeast: 30, fewerThan: null }, minimum: 50 },
			bands: []
		});
		expect(spreads[1].bands[1]).toEqual({
			name: '3.0 to 3.5',
			from: 3,
			to: 3.5,
			atLeast: 120,
			fewerThan: null
		});
	});

	it('takes a published spread with no groups as one that was not sent', () => {
		expect(toRatingSpreads({ charts: [sent([])] })).toEqual([]);
	});

	it.each<[string, ChartOut]>([
		['a spread with no format', sent(BANDS, { rating_format: null })],
		['a band with no lower end', sent([], { groups: [{ ...group(BANDS[0]), rating_from: null }] })],
		['a band with no upper end', sent([], { groups: [{ ...group(BANDS[0]), rating_to: null }] })],
		[
			'a count with neither value',
			sent([], { groups: [{ ...group(BANDS[0]), count: { at_least: null, fewer_than: null } }] })
		],
		[
			'a count with both values',
			sent([], { groups: [{ ...group(BANDS[0]), count: { at_least: 30, fewer_than: 10 } }] })
		]
	])('refuses %s', (_, chart) => {
		expect(() => toRatingSpreads({ charts: [chart] })).toThrow();
	});

	it('is not broken by a broken match chart, nor the reverse', () => {
		const { charts } = COMMUNITY_INSIGHTS;
		const doubles = charts[1];
		const months = charts.find(({ chart }) => chart === 'matches_by_month')!;
		const count = { at_least: null, fewer_than: null };
		const badMonths = { ...months, groups: [{ ...months.groups[0], count }] };
		expect(toRatingSpreads({ charts: [doubles, badMonths] })).toHaveLength(1);
		const badSpread = { ...doubles, rating_format: null };
		expect(toMatchCharts({ charts: [badSpread, months] })).toHaveLength(1);
	});
});

describe('bandOf', () => {
	it.each([
		[2, '2.0 to 3.0'],
		[2.999, '2.0 to 3.0'],
		[3.496, '3.0 to 3.5'],
		[3.5, '3.5 to 4.0'],
		[4, '4.0 to 8.0'],
		[8, '4.0 to 8.0']
	])('puts %d in %s, compared as sent', (value, name) => {
		expect(bandOf(DOUBLES, value)?.name).toBe(name);
	});

	it.each([1.99, 8.01])('has no band for %d, outside the chart', (value) => {
		expect(bandOf(DOUBLES, value)).toBeUndefined();
	});
});

describe('placeOf', () => {
	it('is the rating as sent and its band', () => {
		expect(placeOf(DOUBLES, ratings(rating(3.496)))).toEqual({
			kind: 'here',
			value: 3.496,
			band: DOUBLES.bands[1]
		});
	});

	it('marks a settled rating at any reliability, because the backend decides', () => {
		const low = rating(3.2, { reliability: 1, reliabilityLevel: 'new' });
		expect(placeOf(DOUBLES, ratings(low))).toMatchObject({ kind: 'here' });
	});

	it('is settling while the rating is not established', () => {
		expect(placeOf(DOUBLES, ratings(rating(3.2, { established: false })))).toEqual({
			kind: 'settling'
		});
	});

	it('is unrated with no rating in the format of the chart, or none at all', () => {
		expect(placeOf(SINGLES, ratings(rating(3.2)))).toEqual({ kind: 'unrated' });
		expect(placeOf(DOUBLES, ratings())).toEqual({ kind: 'unrated' });
		expect(placeOf(DOUBLES, null)).toEqual({ kind: 'unrated' });
	});

	it('is nothing for a rating outside the bands', () => {
		expect(placeOf(DOUBLES, ratings(rating(8.5)))).toBeNull();
	});

	it('says where a settled rating is only on a chart that has bands', () => {
		expect(placeOf(sparse(null), ratings(rating(3.2)))).toBeNull();
		expect(placeOf(sparse(null), ratings(rating(3.2, { established: false })))).toEqual({
			kind: 'settling'
		});
	});
});

describe('spreadSummary', () => {
	it.each<[what: string, bands: Band[], summary: string]>([
		[
			'one, wider than every other',
			[
				[2, 3.5, 20],
				[3.5, 4, 20],
				[4, 8, 30]
			],
			'The tallest bar in the doubles chart is 4.0 to 8.0, with 30 or more OPEN players. It covers a wider range than the others.'
		],
		[
			'one, wider than the only other',
			[
				[2, 3, 20],
				[3, 8, 30]
			],
			'The tallest bar in the doubles chart is 3.0 to 8.0, with 30 or more OPEN players. It covers a wider range than the other one.'
		],
		[
			'one, wider than no other',
			[
				[2, 3, 40],
				[3, 3.5, 120],
				[3.5, 4, 80],
				[4, 8, 10]
			],
			'The tallest bar in the doubles chart is 3.0 to 3.5, with 120 or more OPEN players.'
		],
		[
			'one, wider than some but not all',
			[
				[2, 3, 40],
				[3, 4, 90],
				[4, 4.5, 50],
				[4.5, 8, 10]
			],
			'The tallest bar in the doubles chart is 3.0 to 4.0, with 90 or more OPEN players. It covers a wider range than some of the others.'
		],
		[
			'several, of different widths',
			[
				[2, 3, 40],
				[3, 3.5, 90],
				[3.5, 8, 90]
			],
			'The tallest bars in the doubles chart are 3.0 to 3.5 and 3.5 to 8.0, with 90 or more OPEN players each. These ranges are not equally wide.'
		],
		[
			'several, equally wide, wider than every other',
			[
				[2.5, 3, 40],
				[3, 4, 90],
				[4, 5, 90],
				[5, 5.5, 10]
			],
			'The tallest bars in the doubles chart are 3.0 to 4.0 and 4.0 to 5.0, with 90 or more OPEN players each. They cover wider ranges than the others.'
		],
		[
			'several, equally wide, wider than the only other',
			[
				[2.5, 3, 40],
				[3, 4, 90],
				[4, 5, 90]
			],
			'The tallest bars in the doubles chart are 3.0 to 4.0 and 4.0 to 5.0, with 90 or more OPEN players each. They cover wider ranges than the other one.'
		],
		[
			'several, equally wide, wider than some but not all',
			[
				[2.5, 3, 40],
				[3, 4, 90],
				[4, 5, 90],
				[5, 8, 10]
			],
			'The tallest bars in the doubles chart are 3.0 to 4.0 and 4.0 to 5.0, with 90 or more OPEN players each. They cover wider ranges than some of the others.'
		],
		[
			'several, equally wide, wider than no other',
			[
				[2, 3, 40],
				[3, 3.5, 90],
				[3.5, 4, 90],
				[4, 8, 10]
			],
			'The tallest bars in the doubles chart are 3.0 to 3.5 and 3.5 to 4.0, with 90 or more OPEN players each.'
		],
		[
			'all, equally wide',
			[
				[2, 3, 20],
				[3, 4, 20],
				[4, 5, 20]
			],
			'Each range of doubles ratings has 20 or more OPEN players.'
		],
		[
			'all, of different widths',
			[
				[2, 3, 20],
				[3, 4, 20],
				[4, 8, 20]
			],
			'Each range of doubles ratings has 20 or more OPEN players. These ranges are not equally wide.'
		]
	])('names the tallest bars: %s', (_what, bands, summary) => {
		expect(spreadSummary(only(sent(bands)))).toBe(summary);
	});

	it('says which format it is when all are the same', () => {
		const same = only(
			sent(
				[
					[2, 3, 20],
					[3, 4, 20]
				],
				{ rating_format: 'singles' }
			)
		);
		expect(spreadSummary(same)).toBe('Each range of singles ratings has 20 or more OPEN players.');
	});

	it('names the chart of the picked format', () => {
		const singles = only(
			sent(
				[
					[2, 3, 20],
					[3, 4, 40]
				],
				{ rating_format: 'singles' }
			)
		);
		expect(spreadSummary(singles)).toBe(
			'The tallest bar in the singles chart is 3.0 to 4.0, with 40 or more OPEN players.'
		);
	});

	it('takes widths as equal when only floating point tells them apart', () => {
		expect(3.6 - 3.3).toBeGreaterThan(3.3 - 3);
		const one = only(
			sent([
				[3, 3.3, 40],
				[3.3, 3.6, 90]
			])
		);
		expect(spreadSummary(one)).toBe(
			'The tallest bar in the doubles chart is 3.3 to 3.6, with 90 or more OPEN players.'
		);
		const all = only(
			sent([
				[3, 3.3, 90],
				[3.3, 3.6, 90]
			])
		);
		expect(spreadSummary(all)).toBe('Each range of doubles ratings has 90 or more OPEN players.');
	});

	it('writes a count from 1,000 with a comma', () => {
		const many = only(
			sent([
				[2, 3, 40],
				[3, 4, 1230],
				[4, 8, 90]
			])
		);
		expect(spreadSummary(many)).toContain('with 1,230 or more OPEN players.');
	});
});

describe('the words for your place', () => {
	it('names the band and its count, and not the rating itself', () => {
		const text = placeText(DOUBLES, placeOf(DOUBLES, ratings(rating(3.496))));
		expect(text).toBe(
			'Your doubles rating is in the 3.0 to 3.5 range, which has 120 or more OPEN players. Only you see where you are on this chart.'
		);
	});

	const HOW =
		"To get a settled doubles rating, play doubles matches in a tournament, a league or verified recreational play. Matches you record yourself can count toward your rating too, once a player on each team confirms them, but they can't settle it on their own.";

	it('says why there is no place, and how to get one', () => {
		expect(placeText(DOUBLES, { kind: 'unrated' })).toBe(
			"You don't have a doubles rating yet, so the chart doesn't show where you are."
		);
		expect(placeText(DOUBLES, { kind: 'settling' })).toBe(
			"Your doubles rating is still settling, so the chart doesn't show where you are."
		);
		expect(placeHelp(DOUBLES, { kind: 'unrated' })).toBe(HOW);
		expect(placeHelp(DOUBLES, { kind: 'settling' })).toBe(HOW);
		expect(placeHelp(SINGLES, { kind: 'settling' })).toBe(HOW.replaceAll('doubles', 'singles'));
	});

	it('speaks of no chart where a sparse one has none', () => {
		expect(placeText(sparse(null), { kind: 'unrated' })).toBe(
			"You don't have a doubles rating yet."
		);
		expect(placeText(sparse(null), { kind: 'settling' })).toBe(
			'Your doubles rating is still settling.'
		);
	});

	it('has none for a rating outside the bands, and no help for a settled one', () => {
		expect(placeText(DOUBLES, null)).toBeUndefined();
		expect(placeHelp(DOUBLES, null)).toBeUndefined();
		expect(placeHelp(DOUBLES, placeOf(DOUBLES, ratings(rating(3.2))))).toBeUndefined();
	});
});

describe('spreadTable', () => {
	it('has a row per band in the words of the API, and marks yours', () => {
		const table = spreadTable(DOUBLES, placeOf(DOUBLES, ratings(rating(3.5))));
		expect(table.caption).toBe('OPEN players by doubles rating');
		expect(table.columns.map(({ label }) => label)).toEqual(['Rating', 'Players']);
		expect(table.rows.map(({ cells }) => cells)).toEqual([
			['2.0 to 3.0', '40 or more'],
			['3.0 to 3.5', '120 or more'],
			['3.5 to 4.0 (you are here)', '80 or more'],
			['4.0 to 8.0', '10 or more']
		]);
	});

	it('marks none without a place', () => {
		const table = spreadTable(DOUBLES, { kind: 'settling' });
		expect(JSON.stringify(table)).not.toContain('you are here');
	});
});

describe('spreadUnlock', () => {
	it.each([
		[{ at_least: 30, fewer_than: null }, 30],
		[{ at_least: null, fewer_than: 10 }, null]
	])('says what opens a sparse chart, with progress as sent', (so_far, atLeast) => {
		expect(spreadUnlock(sparse({ so_far, minimum: 50 }))).toEqual({
			text: "There aren't enough OPEN players with a settled doubles rating for this chart yet.",
			unlock: 'It opens at 50 players.',
			progress: { atLeast }
		});
	});

	it('blames no number of players once there are enough of them', () => {
		expect(spreadUnlock(sparse(null))).toEqual({
			text: "There isn't enough variety in doubles ratings to show this chart yet."
		});
	});

	it('says that a missing chart is not available, and nothing about players', () => {
		expect(spreadUnlock(undefined)).toEqual({ text: "This chart isn't available right now." });
	});
});

it('spreadNote says when the chart was made and whom it counts', () => {
	expect(spreadNote(DOUBLES)).toBe(
		'As of 21 Dec 2026. Numbers are rounded down and updated once a week. The chart counts players aged 18 or older who appear in rankings and have a settled rating. A rating that just changed may not be counted until a later update.'
	);
});

describe('the axes', () => {
	it('labels the whole ratings, and every second one when they do not fit', () => {
		expect(ratingTicks(DOUBLES, 100)).toEqual([2, 3, 4, 5, 6, 7, 8]);
		expect(ratingTicks(DOUBLES, 5)).toEqual([2, 4, 6, 8]);
	});

	it('starts at the first whole rating inside the bands', () => {
		const inner = only(
			sent([
				[2.5, 3, 40],
				[3, 3.5, 40],
				[3.5, 5.5, 40]
			])
		);
		expect(ratingTicks(inner, 100)).toEqual([3, 4, 5]);
	});

	it.each([
		[10, [0, 10]],
		[120, [0, 50, 100, 150]],
		[1230, [0, 500, 1000, 1500]]
	])('counts from 0 in whole steps up to %d', (most, ticks) => {
		const spread = only(
			sent([
				[2, 3, 10],
				[3, 4, most],
				[4, 8, 10]
			])
		);
		expect(countAxis(spread).ticks).toEqual(ticks);
	});

	it('still has an axis when no count has a value', () => {
		expect(countAxis(only(sent([[2, 8, null]]))).min).toBe(0);
	});
});

describe('fetchRatingSpreads', () => {
	let api: Api;

	beforeEach(async () => {
		api = cookieJarApi();
		await api.initCsrf();
		await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
		});
	});

	it('reads both spreads', async () => {
		const spreads = await fetchRatingSpreads({ api });
		expect(spreads.map(({ format }) => format)).toEqual(['singles', 'doubles']);
	});

	it('throws an AppError when the read fails', async () => {
		server.use(
			http.get('*/api/v1/insights/community', () => HttpResponse.json({}, { status: 500 }))
		);
		await expect(fetchRatingSpreads({ api })).rejects.toMatchObject({ kind: 'server' });
	});
});
