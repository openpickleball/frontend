/** The two calls of the Connected apps page, against the mock API. */
import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, ORGANIZER_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { listLinkedApps, removeLinkedApp } from './services';

useMockApi();

async function signedIn(): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: ORGANIZER_EMAIL, password: MOCK_PASSWORD }
	});
	return api;
}

describe('the linked app services', () => {
	it('list the apps in the order the backend sends them', async () => {
		const apps = await listLinkedApps({ api: await signedIn() });
		expect(apps.map((app) => app.name)).toEqual(['Paddle Planner', 'Larkspur Sign-ups']);
	});

	it('remove one app by its application', async () => {
		const api = await signedIn();
		const [first, second] = await listLinkedApps({ api });
		await expect(removeLinkedApp(first.application, { api })).resolves.toBeUndefined();
		expect(await listLinkedApps({ api })).toEqual([second]);
	});

	it('throw an AppError for an app that is not linked', async () => {
		const api = await signedIn();
		await expect(removeLinkedApp('x'.repeat(40), { api })).rejects.toMatchObject({
			kind: 'not_found',
			status: 404
		});
	});

	it('throw an AppError when nobody is signed in', async () => {
		await expect(listLinkedApps({ api: cookieJarApi() })).rejects.toMatchObject({ status: 401 });
	});

	it('encode the application, so it can never name another path', async () => {
		const paths: string[] = [];
		server.use(
			http.delete('*', ({ request }) => {
				paths.push(new URL(request.url).pathname);
				return new HttpResponse(null, { status: 204 });
			})
		);
		await removeLinkedApp('a/../b?c', { api: await signedIn() });
		expect(paths).toEqual(['/api/v1/me/linked-apps/a%2F..%2Fb%3Fc']);
	});
});
