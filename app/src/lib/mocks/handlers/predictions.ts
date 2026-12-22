import { openHttp as http } from '../http';
import { PREDICTION_RESULTS } from '../predictions';
import { unauthorized } from '../responses';
import type { MockStore } from '../store';

/**
 * `GET insights/predictions`, after `get_prediction_results` in the backend (backend#724): the
 * published table, the same for every signed-in account. Placed after the OPEN handlers in
 * `createHandlers`, so the `mfa_required` gate there runs first.
 */
export function createPredictionHandlers(store: MockStore) {
	return [
		http.get('/api/v1/insights/predictions', ({ response }) =>
			store.currentAccount()
				? response(200).json(PREDICTION_RESULTS)
				: response.untyped(unauthorized())
		)
	];
}
