/** The three calls of the consent page, against the mock API. */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '#lib/api/index.js';
import { LINK_HANDLES, MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { approveLinkRequest, denyLinkRequest, getLinkRequest } from './services';

useMockApi();

async function signedIn(): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	return api;
}

describe('the link request services', () => {
	it('read a request', async () => {
		const request = await getLinkRequest(LINK_HANDLES.platform, { api: await signedIn() });
		expect(request.application).toBe('Paddle Planner');
	});

	it('allow a request, and give the address to open', async () => {
		const api = await signedIn();
		await getLinkRequest(LINK_HANDLES.platform, { api });
		const to = new URL(await approveLinkRequest(LINK_HANDLES.platform, { api }));
		expect(to.protocol).toBe('https:');
		expect(to.searchParams.has('code')).toBe(true);
	});

	it('turn a request down, and give the address to open', async () => {
		const api = await signedIn();
		await getLinkRequest(LINK_HANDLES.platform, { api });
		const to = new URL(await denyLinkRequest(LINK_HANDLES.platform, { api }));
		expect(to.searchParams.get('error')).toBe('access_denied');
		expect(to.searchParams.has('code')).toBe(false);
	});

	it('throw an AppError for a request that is gone', async () => {
		const api = await signedIn();
		for (const call of [getLinkRequest, approveLinkRequest, denyLinkRequest]) {
			await expect(call(LINK_HANDLES.ended, { api })).rejects.toMatchObject({
				kind: 'not_found',
				status: 404
			});
		}
	});
});
