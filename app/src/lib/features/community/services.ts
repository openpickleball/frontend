import { api as appApi, unwrap, type ApiOption } from '#lib/api/index.js';
import { toLivePredictions } from './live-predictions.js';
import { toMatchCharts } from './match-charts.js';
import { toPredictionResults } from './predictions.js';
import { toRatingGroups } from './rating-groups.js';
import { toRatingSpreads } from './rating-spread.js';
import type {
	LivePredictions,
	MatchChart,
	PredictionResults,
	RatingGroups,
	RatingSpread
} from './types.js';

/**
 * How the engine's predictions turned out, from `GET insights/predictions`
 * (`get_prediction_results`, backend#724). The same published table for every signed-in account.
 * Throws an `AppError` for any failure.
 */
export async function fetchPredictionResults({
	api = appApi
}: ApiOption = {}): Promise<PredictionResults> {
	return toPredictionResults(await unwrap(api.open.GET('/api/v1/insights/predictions')));
}

/**
 * How predictions turned out in OPEN's own matches, from the same address (`get_prediction_results`,
 * backend#735). It is a read of its own, so a value one of the two sections can't read never hides
 * the other. The same for every signed-in account. Throws as `fetchCommunityCharts` does.
 */
export async function fetchLivePredictions({
	api = appApi
}: ApiOption = {}): Promise<LivePredictions> {
	return toLivePredictions(await unwrap(api.open.GET('/api/v1/insights/predictions')));
}

/**
 * How many matches are played in OPEN, from `GET insights/community` (`get_community_insights`,
 * backend#722). The same rounded counts for every signed-in account, made once a week. A chart
 * that has no release now is not in the list. Throws an `AppError` for any failed request, and a
 * plain error for a count the page can't read.
 */
export async function fetchCommunityCharts({ api = appApi }: ApiOption = {}): Promise<
	MatchChart[]
> {
	return toMatchCharts(await unwrap(api.open.GET('/api/v1/insights/community')));
}

/**
 * How ratings are spread among OPEN's players, one spread per format, from the same address
 * (backend#723). It is a read of its own, so a broken match chart never hides it, nor the reverse.
 * A spread that has no release now is not in the list. Throws as `fetchCommunityCharts` does.
 */
export async function fetchRatingSpreads({ api = appApi }: ApiOption = {}): Promise<
	RatingSpread[]
> {
	return toRatingSpreads(await unwrap(api.open.GET('/api/v1/insights/community')));
}

/**
 * Ratings by age and by gender, each once per format, from the same address (backend#733). It is a
 * read of its own, like `fetchRatingSpreads`. They are made once a month. A chart that has no
 * release now is not in the list. Throws as `fetchCommunityCharts` does.
 */
export async function fetchRatingGroups({ api = appApi }: ApiOption = {}): Promise<RatingGroups[]> {
	return toRatingGroups(await unwrap(api.open.GET('/api/v1/insights/community')));
}
