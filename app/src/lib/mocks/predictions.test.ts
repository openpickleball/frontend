import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';

// `GET insights/predictions` (`get_prediction_results`, backend#724): the published table, the same
// for every signed-in account.

useMockApi();

let api: Api;

const read = () => api.open.GET('/api/v1/insights/predictions');

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
});

describe('GET insights/predictions', () => {
	it('needs a signed-in account', async () => {
		expect((await read()).response.status).toBe(401);
	});

	it('sends the published table, lowest chance first', async () => {
		const signedIn = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
		});
		expect(signedIn.response.status).toBe(200);
		const { data, response } = await read();
		expect(response.status).toBe(200);
		expect(data).toMatchObject({
			demonstration: true,
			matches_count: 285,
			clubs_count: 1,
			format: 'doubles',
			production_configuration: false,
			small_group_matches: 20
		});
		expect(data?.limits).toHaveLength(6);
		expect(data?.groups).toHaveLength(9);
		expect(data?.groups[0]).toEqual({
			chance_from: 0.1,
			chance_to: 0.2,
			predicted_chance: 0.146,
			win_rate: 0.2,
			win_rate_low: 0,
			win_rate_high: 0.6,
			matches_count: 5,
			small: true
		});
		// The groups add up to the matches the table covers, and "small" follows its own rule.
		const groups = data?.groups ?? [];
		expect(groups.reduce((sum, group) => sum + group.matches_count, 0)).toBe(data?.matches_count);
		for (const group of groups) {
			expect(group.small).toBe(group.matches_count < (data?.small_group_matches ?? 0));
		}
		const chances = groups.map((group) => group.predicted_chance);
		expect(chances).toEqual([...chances].sort((a, b) => a - b));
	});

	it("sends both charts of OPEN's own matches, a small group with no rates", async () => {
		await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
		});
		const { data } = await read();
		for (const [chart, groups, matches, sentences] of [
			[data?.live_predictions, 10, 460, 7],
			[data?.upset_rate, 5, 450, 8]
		] as const) {
			expect(chart).toMatchObject({
				status: 'published',
				released_on: '2026-12-07',
				demonstration: true,
				engine_version: '1.0.0',
				progress: null,
				matches: { at_least: matches, fewer_than: null }
			});
			expect(chart?.method).toHaveLength(sentences);
			expect(chart?.groups).toHaveLength(groups);
			// The matches are the rounded groups added up, as the backend does past 200.
			expect(chart?.groups.reduce((sum, group) => sum + (group.matches.at_least ?? 0), 0)).toBe(
				matches
			);
			for (const group of chart?.groups ?? []) {
				const small = group.matches.fewer_than === 20;
				expect(group.predicted_chance === null).toBe(small);
				expect(group.win_rate === null).toBe(small);
			}
		}
	});
});
