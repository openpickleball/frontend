import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';

// `GET insights/community` (`get_community_insights`, backend#723, #733 and #722): made-up rounded
// counts, the same for every signed-in account.

useMockApi();

let api: Api;

/** The charts that are made once a month. */
const MONTHLY = ['ratings_by_age', 'ratings_by_division'];

const read = () => api.open.GET('/api/v1/insights/community');

async function signedInCharts() {
	const signedIn = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(signedIn.response.status).toBe(200);
	const { data, response } = await read();
	expect(response.status).toBe(200);
	return data!.charts;
}

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
});

describe('GET insights/community', () => {
	it('needs a signed-in account', async () => {
		expect((await read()).response.status).toBe(401);
	});

	it('sends the charts of ratings, then of matches, and marks only the first as demonstrations', async () => {
		const charts = await signedInCharts();
		expect(charts.map((chart) => [chart.chart, chart.rating_format, chart.status])).toEqual([
			['rating_spread', 'singles', 'sparse'],
			['rating_spread', 'doubles', 'published'],
			['ratings_by_age', 'singles', 'sparse'],
			['ratings_by_age', 'doubles', 'published'],
			['ratings_by_division', 'singles', 'sparse'],
			['ratings_by_division', 'doubles', 'published'],
			['matches_by_month', null, 'published'],
			['matches_by_weekday', null, 'published'],
			['matches_by_format', null, 'published']
		]);
		for (const chart of charts) {
			const monthly = MONTHLY.includes(chart.chart);
			expect(chart.released_on).toBe(monthly ? '2026-12-01' : '2026-12-21');
			expect(chart.demonstration).toBe(monthly || chart.chart === 'rating_spread');
			// Only a sparse chart has progress, never one by age or by division, and it has no groups.
			expect(chart.progress === null).toBe(monthly || chart.status === 'published');
			expect(chart.note !== null).toBe(
				chart.chart === 'ratings_by_division' && chart.status === 'published'
			);
			expect(chart.groups.length > 0).toBe(chart.status === 'published');
		}
	});

	it('has rating bands that follow on from 2.0 to 8.0, with merged ones at the ends', async () => {
		const [, doubles] = await signedInCharts();
		const bands = doubles.groups;
		expect(bands.length).toBeGreaterThanOrEqual(3);
		expect(bands[0].rating_from).toBe(2);
		expect(bands.at(-1)!.rating_to).toBe(8);
		bands.forEach((band, index) => {
			expect(band.name).toBe(`${band.rating_from!.toFixed(1)} to ${band.rating_to!.toFixed(1)}`);
			if (index > 0) expect(band.rating_from).toBe(bands[index - 1].rating_to);
			expect(band.count!.at_least).toBeGreaterThanOrEqual(10);
		});
		const widths = bands.map((band) => band.rating_to! - band.rating_from!);
		expect(widths[0]).toBeGreaterThan(0.5);
		expect(widths.at(-1)).toBeGreaterThan(0.5);
		// Tamsin's doubles rating, 3.41, is inside a band and not at an edge.
		expect(bands.some((band) => band.rating_from! < 3.41 && 3.41 < band.rating_to!)).toBe(true);
	});

	it('gives rating ends only to the bands of a spread', async () => {
		for (const { chart, groups } of await signedInCharts()) {
			for (const group of groups) {
				expect(group.rating_from === null).toBe(chart !== 'rating_spread');
				expect(group.rating_to === null).toBe(chart !== 'rating_spread');
			}
		}
	});

	it('gives a size and three ratings only to a group by age or by division, and no count', async () => {
		for (const { chart, groups } of await signedInCharts()) {
			const monthly = MONTHLY.includes(chart);
			for (const { count, size, median, middle_low, middle_high } of groups) {
				expect(count === null).toBe(monthly);
				for (const value of [size, median, middle_low, middle_high]) {
					expect(value !== null).toBe(monthly);
				}
				if (!monthly) continue;
				expect(middle_low!).toBeLessThanOrEqual(median!);
				expect(median!).toBeLessThanOrEqual(middle_high!);
			}
		}
	});

	it('has a merged age group at the end, and both divisions', async () => {
		const [, , , ages, , divisions] = await signedInCharts();
		expect(ages.groups.at(-1)!.name).toBe('60 and over');
		expect(divisions.groups.map((group) => group.name)).toEqual(['mens', 'womens']);
	});

	it('has the 12 months that end with the month of the release, the 7 days and the 2 formats', async () => {
		const [months, days, formats] = (await signedInCharts()).slice(6);
		expect(months.groups.map((group) => group.name)).toEqual(
			Array.from({ length: 12 }, (_, index) => `2026-${String(index + 1).padStart(2, '0')}`)
		);
		expect(days.groups.map((group) => group.name)).toEqual([
			'monday',
			'tuesday',
			'wednesday',
			'thursday',
			'friday',
			'saturday',
			'sunday'
		]);
		expect(formats.groups.map((group) => group.name)).toEqual(['singles', 'doubles']);
	});

	it('rounds each count as the backend does, in one of the two forms', async () => {
		const counts = (await signedInCharts()).flatMap((chart) =>
			MONTHLY.includes(chart.chart) ? [] : chart.groups.map((group) => group.count!)
		);
		for (const { at_least, fewer_than } of counts) {
			if (at_least === null) expect(fewer_than).toBe(10);
			else {
				expect(fewer_than).toBeNull();
				expect(at_least).toBeGreaterThan(0);
				expect(at_least % 10).toBe(0);
			}
		}
		// Some months are under 10, so the page shows that form too.
		expect(counts.some((count) => count.fewer_than === 10)).toBe(true);
	});
});
