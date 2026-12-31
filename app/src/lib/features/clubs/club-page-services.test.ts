/** The two calls of a club's page (frontend#993), against the mock API. Made-up clubs only. */
import { beforeEach, expect, it } from 'vitest';
import { isAppError } from '#lib/api/index.js';
import {
	GRANTED_CLUB,
	MOCK_PASSWORD,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL
} from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { fetchClub, reportClub } from './services.js';

useMockApi();
beforeEach(() => void mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD));

it('reads a club the account does not manage, and gives null for a 404', async () => {
	const api = cookieJarApi();
	expect(await fetchClub(GRANTED_CLUB, { api })).toMatchObject({
		club: GRANTED_CLUB,
		name: 'Juniper Court Club'
	});
	expect(await fetchClub('C-ZZZZ-0000', { api })).toBeNull();
	mockStore.logout();
	await expect(fetchClub(GRANTED_CLUB, { api })).rejects.toMatchObject({ status: 401 });
});

it('sends one reason', async () => {
	const api = cookieJarApi();
	expect(await reportClub(UNGRANTED_CLUB, 'duplicate', { api })).toMatchObject({
		club: UNGRANTED_CLUB,
		reason: 'duplicate'
	});
	const again = await reportClub(UNGRANTED_CLUB, 'other', { api }).catch((error) => error);
	expect(isAppError(again) && again.code).toBe('report_open');
});
