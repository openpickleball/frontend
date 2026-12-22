import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';

// `GET insights/community` (`get_community_insights`, backend#722): made-up rounded counts, the
// same for every signed-in account.

useMockApi();

let api: Api;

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

	it('sends the three charts in the order of the backend, none a demonstration', async () => {
		const charts = await signedInCharts();
		expect(charts.map((chart) => chart.chart)).toEqual([
			'matches_by_month',
			'matches_by_weekday',
			'matches_by_format'
		]);
		for (const chart of charts) {
			expect(chart).toMatchObject({
				status: 'published',
				released_on: '2026-12-21',
				demonstration: false,
				progress: null
			});
		}
	});

	it('has the 12 months that end with the month of the release, the 7 days and the 2 formats', async () => {
		const [months, days, formats] = await signedInCharts();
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
			chart.groups.map((group) => group.count)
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
