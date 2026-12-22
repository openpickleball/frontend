import { COMMUNITY_INSIGHTS } from '../community';
import { openHttp as http } from '../http';
import { unauthorized } from '../responses';
import type { MockStore } from '../store';

/**
 * `GET insights/community`, after `get_community_insights` in the backend (backend#722): the same
 * charts for every signed-in account. Placed after the OPEN handlers in `createHandlers`, so the
 * `mfa_required` gate there runs first.
 */
export function createCommunityHandlers(store: MockStore) {
	return [
		http.get('/api/v1/insights/community', ({ response }) =>
			store.currentAccount()
				? response(200).json(COMMUNITY_INSIGHTS)
				: response.untyped(unauthorized())
		)
	];
}
