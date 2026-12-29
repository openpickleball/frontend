import { expect, it } from 'vitest';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

// `GET status/network` (`get_network_status`): public, with rounded counts. Made-up numbers.

useMockApi();

async function matchesTotal() {
	const { data, response } = await cookieJarApi().open.GET('/api/v1/status/network');
	expect(response.status).toBe(200);
	return data!.matches_total;
}

it('has no total at first, as in production', async () => {
	expect(await matchesTotal()).toEqual({ count: null, below_threshold: true });
});

it('sends the total a test sets', async () => {
	mockStore.state.networkMatches = 3430;
	expect(await matchesTotal()).toEqual({ count: 3430, below_threshold: false });
});
