/**
 * The labels on Community (frontend#911). The ratings there are everybody's.
 * The predictions are no ratings, so they have words of their own: one label for the published test,
 * and another for OPEN's own matches.
 */
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import { PREDICTION_RESULTS } from '#lib/mocks/predictions.js';
import { PILOT_ANY, labelSays } from '#lib/ui/demonstration-badge/testing.js';
import LivePredictions from './live-predictions.svelte';
import { toLivePredictions } from './live-predictions.js';
import MatchCharts from './match-charts.svelte';
import { toMatchCharts } from './match-charts.js';
import PredictionResults from './prediction-results.svelte';
import { toPredictionResults } from './predictions.js';
import RatingGroups from './rating-groups.svelte';
import { toRatingGroups } from './rating-groups.js';
import RatingSpread from './rating-spread.svelte';
import { toRatingSpreads } from './rating-spread.js';

describe('the labels on Community', () => {
	it('explains how ratings are spread, with no "your"', async () => {
		await render(RatingSpread, {
			format: 'doubles',
			fetch: async () => toRatingSpreads(COMMUNITY_INSIGHTS),
			readCode: async () => null,
			readRatings: async () => null
		});
		expect(await labelSays('How ratings are spread')).toBe(PILOT_ANY);
	});

	it('does the same on Ratings by age and gender', async () => {
		await render(RatingGroups, {
			format: 'doubles',
			fetch: async () => toRatingGroups(COMMUNITY_INSIGHTS)
		});
		expect(await labelSays('Ratings by age and gender')).toBe(PILOT_ANY);
	});

	it('does the same on Matches in OPEN when the API marks a chart', async () => {
		const charts = toMatchCharts(COMMUNITY_INSIGHTS);
		await render(MatchCharts, {
			fetch: async () => charts.map((chart) => ({ ...chart, demonstration: true }))
		});
		expect(await labelSays('Matches in OPEN')).toBe(PILOT_ANY);
	});

	it('calls the predictions test results, not a rating', async () => {
		await render(PredictionResults, {
			fetch: async () => toPredictionResults(PREDICTION_RESULTS)
		});
		expect(await labelSays('How our predictions turned out', 'Test results')).toBe(
			"These numbers show how the method behind pilot ratings did in a published test. They aren't ratings, and they may change as we refine the system."
		);
	});

	it("calls the predictions in OPEN's matches pilot results, not a rating", async () => {
		await render(LivePredictions, { fetch: async () => toLivePredictions(PREDICTION_RESULTS) });
		expect(await labelSays("Predictions in OPEN's matches", 'Pilot results')).toBe(
			"These numbers show how chances worked out from pilot ratings turned out in matches recorded in OPEN. They aren't ratings, and they may change as we refine the system."
		);
	});
});
