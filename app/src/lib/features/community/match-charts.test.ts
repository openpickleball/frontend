import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '#lib/api/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import {
	chartNote,
	chartRows,
	chartSummary,
	chartTable,
	chartUnlock,
	countWords,
	matchChartsState,
	toMatchCharts
} from './match-charts.js';
import { fetchCommunityCharts } from './services.js';
import type { CommunityInsightsOut, MatchChart, MatchChartName } from './types.js';

// The words, rows and states of "Matches in OPEN" (frontend#793), from made-up counts.

useMockApi();

type ChartOut = CommunityInsightsOut['charts'][number];

const rounded = (atLeast: number | null) => ({
	at_least: atLeast,
	fewer_than: atLeast === null ? 10 : null
});

/** What a group says only in the charts of ratings by age and by division, which the app leaves out. */
const NO_RATINGS = { size: null, median: null, middle_low: null, middle_high: null };

/** A published chart as the API sends it. A null count is "fewer than 10". */
const sent = (
	chart: MatchChartName,
	counts: Record<string, number | null>,
	more: Partial<ChartOut> = {}
): ChartOut => ({
	chart,
	rating_format: null,
	status: 'published',
	released_on: '2026-12-21',
	methods_version: '1',
	demonstration: false,
	note: null,
	progress: null,
	groups: Object.entries(counts).map(([name, count]) => ({
		name,
		rating_from: null,
		rating_to: null,
		count: rounded(count),
		...NO_RATINGS
	})),
	...more
});

const only = (chart: ChartOut): MatchChart => toMatchCharts({ charts: [chart] })[0];
const months = (counts: Record<string, number | null>) => only(sent('matches_by_month', counts));
const days = (counts: Record<string, number | null>) => only(sent('matches_by_weekday', counts));
const formats = (counts: Record<string, number | null>) => only(sent('matches_by_format', counts));
const sparse = (progress: ChartOut['progress']) =>
	only(sent('matches_by_weekday', {}, { status: 'sparse', progress }));

describe('toMatchCharts', () => {
	it('keeps what the API sends', () => {
		const charts = toMatchCharts(COMMUNITY_INSIGHTS);
		expect(charts.map((chart) => chart.name)).toEqual([
			'matches_by_month',
			'matches_by_weekday',
			'matches_by_format'
		]);
		expect(charts[0]).toMatchObject({
			sparse: false,
			releasedOn: '2026-12-21',
			demonstration: false,
			progress: null
		});
		expect(charts[0].groups[0]).toEqual({ name: '2026-01', atLeast: null, fewerThan: 10 });
		expect(charts[0].groups[9]).toEqual({ name: '2026-10', atLeast: 120, fewerThan: null });
	});

	it('leaves out a chart it does not know, whatever its groups hold', () => {
		const later = { chart: 'ratings', groups: [{ name: '3.0', count: { players: 40 } }] };
		const answer = { charts: [later, sent('matches_by_format', { doubles: 200 })] };
		expect(
			toMatchCharts(answer as unknown as CommunityInsightsOut).map((chart) => chart.name)
		).toEqual(['matches_by_format']);
	});

	it.each([
		['neither value', { at_least: null, fewer_than: null }],
		['both values', { at_least: 30, fewer_than: 10 }],
		['no value at all', null]
	])('refuses a count with %s', (_, count) => {
		const chart = sent(
			'matches_by_month',
			{},
			{
				groups: [{ name: '2026-12', rating_from: null, rating_to: null, count, ...NO_RATINGS }]
			}
		);
		expect(() => toMatchCharts({ charts: [chart] })).toThrow('A rounded count needs');
	});

	it('takes a published chart with no groups as one that is not available', () => {
		expect(toMatchCharts({ charts: [sent('matches_by_month', {})] })).toEqual([]);
	});
});

describe('countWords', () => {
	it.each([
		[30, '30 or more'],
		[1250, '1,250 or more'],
		[null, 'fewer than 10']
	])('%s is "%s"', (atLeast, words) => {
		expect(countWords({ atLeast, fewerThan: atLeast === null ? 10 : null })).toBe(words);
	});
});

describe('chartSummary of a chart with no groups', () => {
	it.each<MatchChartName>(['matches_by_month', 'matches_by_weekday', 'matches_by_format'])(
		'is none for a sparse %s',
		(name) => {
			expect(chartSummary(only(sent(name, {}, { status: 'sparse' })))).toBeUndefined();
		}
	);
});

describe('chartSummary by month', () => {
	it.each<[string, Record<string, number | null>, string]>([
		[
			'one month is the busiest',
			{ '2026-10': 120, '2026-11': 110, '2026-12': 40 },
			'The busiest of these 3 months was October 2026, with 120 or more matches.'
		],
		[
			'it is the month that is not over',
			{ '2026-10': null, '2026-11': 30, '2026-12': 40 },
			'The busiest of these 3 months is December 2026 so far, with 40 or more matches.'
		],
		[
			'two months tie',
			{ '2026-05': 40, '2026-06': 40, '2026-12': 10 },
			'The busiest of these 3 months were May 2026 and June 2026, with 40 or more matches each.'
		],
		[
			'three tie, one of them not over',
			{ '2026-05': 40, '2026-06': 40, '2026-07': 10, '2026-12': 40 },
			'The busiest of these 4 months were May 2026, June 2026, and December 2026 so far, with 40 or more matches each.'
		],
		[
			'every month has the same',
			{ '2026-11': 20, '2026-12': 20 },
			'Each of these 2 months has 20 or more matches.'
		],
		[
			'every month is under 10',
			{ '2026-11': null, '2026-12': null },
			'Each of these 2 months has fewer than 10 matches.'
		]
	])('when %s', (_, counts, summary) => {
		expect(chartSummary(months(counts))).toBe(summary);
	});
});

describe('chartSummary by day', () => {
	it.each<[string, Record<string, number | null>, string]>([
		[
			'one day is the busiest',
			{ friday: null, saturday: 90, sunday: 80 },
			'Saturday is the busiest day, with 90 or more matches.'
		],
		[
			'two days tie',
			{ friday: null, saturday: 90, sunday: 90 },
			'Saturday and Sunday are the busiest days, with 90 or more matches each.'
		],
		['every day has the same', { saturday: 20, sunday: 20 }, 'Every day has 20 or more matches.'],
		[
			'every day is under 10',
			{ saturday: null, sunday: null },
			'Each day has fewer than 10 matches.'
		]
	])('when %s', (_, counts, summary) => {
		expect(chartSummary(days(counts))).toBe(summary);
	});
});

describe('chartSummary by format', () => {
	it.each<[string, Record<string, number | null>, string]>([
		[
			'doubles leads',
			{ singles: 80, doubles: 240 },
			'Most matches are doubles: 240 or more, against 80 or more in singles.'
		],
		[
			'singles leads',
			{ singles: 240, doubles: 80 },
			'Most matches are singles: 240 or more, against 80 or more in doubles.'
		],
		[
			'singles is under 10',
			{ singles: null, doubles: 240 },
			'Most matches are doubles: 240 or more, against fewer than 10 in singles.'
		],
		[
			'both have the same',
			{ singles: 50, doubles: 50 },
			'Doubles and singles each have 50 or more matches.'
		]
	])('when %s', (_, counts, summary) => {
		expect(chartSummary(formats(counts))).toBe(summary);
	});

	it('says nothing when the formats are not the two it knows', () => {
		// "Most" could be false with a third format, and adding the counts up is not allowed.
		expect(chartSummary(formats({ singles: 80, doubles: 90, wheelchair: 80 }))).toBeUndefined();
	});
});

describe('chartRows', () => {
	it('marks the month of the release as so far, with short labels', () => {
		expect(chartRows(months({ '2026-01': null, '2026-11': 1250, '2026-12': 40 }))).toEqual([
			{ key: '2026-01', label: 'Jan', text: 'Fewer than 10', value: null, current: false },
			{ key: '2026-11', label: 'Nov', text: '1,250 or more', value: 1250, current: false },
			{ key: '2026-12', label: 'Dec so far', text: '40 or more', value: 40, current: true }
		]);
	});

	it('marks only that year of the month', () => {
		const rows = chartRows(months({ '2025-12': 20, '2026-12': 40 }));
		expect(rows.map((row) => row.current)).toEqual([false, true]);
	});

	it('has short days in the order sent, and doubles before singles', () => {
		const week = toMatchCharts(COMMUNITY_INSIGHTS)[1];
		expect(chartRows(week).map((row) => row.label)).toEqual([
			'Mon',
			'Tue',
			'Wed',
			'Thu',
			'Fri',
			'Sat',
			'Sun'
		]);
		expect(chartRows(formats({ singles: 80, doubles: 240 })).map((row) => row.label)).toEqual([
			'Doubles',
			'Singles'
		]);
	});

	it('prints a group it does not know as sent', () => {
		expect(chartRows(formats({ wheelchair: 80 }))[0].label).toBe('wheelchair');
		expect(chartRows(months({ '2026-13': 80 }))[0].label).toBe('2026-13');
	});
});

describe('chartTable', () => {
	it('has the same words as the bars, with full names', () => {
		const { columns, rows } = chartTable(
			months({ '2026-10': 120, '2026-11': null, '2026-12': 40 })
		);
		expect(columns.map((column) => column.label)).toEqual(['Month', 'Matches']);
		expect(rows.map((row) => row.cells)).toEqual([
			['October 2026', '120 or more'],
			['November 2026', 'Fewer than 10'],
			['December 2026, so far', '40 or more']
		]);
		expect(chartTable(days({ saturday: 90 }))).toMatchObject({
			columns: [{ label: 'Day' }, { label: 'Matches' }],
			rows: [{ cells: ['Saturday', '90 or more'] }]
		});
		expect(chartTable(formats({ singles: null, doubles: 240 }))).toMatchObject({
			columns: [{ label: 'Format' }, { label: 'Matches' }],
			rows: [{ cells: ['Doubles', '240 or more'] }, { cells: ['Singles', 'Fewer than 10'] }]
		});
	});
});

describe('chartNote', () => {
	it('has the date of the release, the same in every time zone, and names the month', () => {
		expect(chartNote(months({ '2026-12': 40 }))).toBe(
			'As of 21 Dec 2026, before the end of December.'
		);
		expect(chartNote(days({ saturday: 90 }))).toBe('Every match so far, as of 21 Dec 2026.');
		expect(chartNote(formats({ doubles: 90 }))).toBe('Every match so far, as of 21 Dec 2026.');
		expect(
			chartNote(only(sent('matches_by_month', { '2026-12': 40 }, { released_on: '2026-12-01' })))
		).toBe('As of 1 Dec 2026, before the end of December.');
	});

	it('has only the date on a sparse chart', () => {
		expect(chartNote(sparse(null))).toBe('As of 21 Dec 2026.');
	});
});

describe('chartUnlock', () => {
	const NOT_ENOUGH = "There aren't enough matches for this chart yet.";

	it('gives the minimum and the progress as sent', () => {
		expect(chartUnlock(sparse({ minimum: 100, so_far: rounded(30) }))).toEqual({
			text: NOT_ENOUGH,
			unlock: 'It opens at 100 matches.',
			progress: { atLeast: 30 }
		});
		expect(chartUnlock(sparse({ minimum: 100, so_far: rounded(null) }))).toEqual({
			text: NOT_ENOUGH,
			unlock: 'It opens at 100 matches.',
			progress: { atLeast: null }
		});
	});

	it('has the first sentence only with no progress', () => {
		expect(chartUnlock(sparse(null))).toEqual({ text: NOT_ENOUGH });
	});
});

describe('matchChartsState', () => {
	it('is empty for one that was not sent, sparse, or full', () => {
		expect(matchChartsState(undefined)).toBe('empty');
		expect(matchChartsState(sparse(null))).toBe('sparse');
		expect(matchChartsState(days({ saturday: 90 }))).toBe('full');
	});
});

describe('fetchCommunityCharts', () => {
	let api: Api;

	beforeEach(async () => {
		api = cookieJarApi();
		await api.initCsrf();
	});

	it('reads the charts', async () => {
		await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
		});
		expect(await fetchCommunityCharts({ api })).toEqual(toMatchCharts(COMMUNITY_INSIGHTS));
	});

	it('throws an AppError for a 401 and a 500', async () => {
		await expect(fetchCommunityCharts({ api })).rejects.toMatchObject({ kind: 'unauthenticated' });
		server.use(
			http.get('*/api/v1/insights/community', () => new HttpResponse(null, { status: 500 }))
		);
		await expect(fetchCommunityCharts({ api })).rejects.toMatchObject({ kind: 'server' });
	});
});
