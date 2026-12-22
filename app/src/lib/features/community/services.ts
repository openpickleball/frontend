import { api as appApi, unwrap, type ApiOption } from '#lib/api/index.js';
import { toPredictionResults } from './predictions.js';
import type { PredictionResults } from './types.js';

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
