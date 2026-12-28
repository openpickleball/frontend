import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { AppError, createApi } from '#lib/api/index.js';
import { fetchPeakRatings } from './highest-rating-services.js';
import { high, highOut } from './highest-rating-testing.js';
import { PROFILE_CODE } from './partner-stats-testing.js';

// `GET players/{code}/peak-ratings` (frontend#365). Made-up player and numbers.

const PATH = `/api/v1/players/${PROFILE_CODE}/peak-ratings`;

/** An API that gives `body`, and each address it was asked for. */
function answering(body: object, status = 200) {
	const sent: string[] = [];
	const api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => '',
		fetch: async (input, init) => {
			const url = new URL(new Request(input, init).url);
			sent.push(url.pathname + url.search);
			return HttpResponse.json(body, { status });
		}
	});
	return { api, sent };
}
const failure = { code: 'failed', message: 'Failed.', errors: [] };

describe('fetchPeakRatings', () => {
	it('reads the highs of any player', async () => {
		const { api } = answering({
			code: PROFILE_CODE,
			demonstration: true,
			minimum_reliability: 60,
			window_days: 365,
			window_start: '2025-12-12',
			replay: null,
			peaks: { singles: { window_peak: null, lifetime_high: highOut() } }
		});
		await expect(fetchPeakRatings(PROFILE_CODE, { api })).resolves.toEqual({
			code: PROFILE_CODE,
			windowDays: 365,
			minimumReliability: 60,
			formats: {
				singles: {
					windowPeak: null,
					lifetimeHigh: high({ rating: 3.4567, reliability: 64.4 })
				}
			}
		});
	});

	it('asks for the preview with view_as, and gives null on a 404', async () => {
		const { api, sent } = answering(failure, 404);
		await expect(fetchPeakRatings(PROFILE_CODE, { api })).resolves.toBeNull();
		await expect(fetchPeakRatings(PROFILE_CODE, { api, viewAs: 'signed_in' })).resolves.toBeNull();
		expect(sent).toEqual([PATH, `${PATH}?view_as=signed_in`]);
	});

	it('throws an AppError on a 500', async () => {
		const { api } = answering(failure, 500);
		await expect(fetchPeakRatings(PROFILE_CODE, { api })).rejects.toBeInstanceOf(AppError);
	});
});
