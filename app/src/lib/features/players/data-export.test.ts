import { describe, expect, it } from 'vitest';
import { createApi, isAppError, reauthFlowsOf, type AppError } from '#lib/api/index.js';
import { downloadDataExport, requestDataExport } from './data-export.js';

type Call = { method: string; path: string; body: string };

/** A client whose fetch answers with `answer` and records each call. No backend. */
function fakeApi(answer: () => Response | Promise<Response>) {
	const calls: Call[] = [];
	const fetchFake: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		const path = new URL(request.url).pathname;
		calls.push({ method: request.method, path, body: await request.text() });
		return answer();
	};
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: fetchFake,
		// A CSRF cookie is already there, so the client sends no bootstrap call first.
		getCookies: () => 'csrftoken=test'
	});
	return { api, calls };
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json', ...headers }
	});

const ninjaError = (status: number, code: string, headers: Record<string, string> = {}) =>
	json(status, { code, message: 'Refused.', errors: [] }, headers);

async function caught(promise: Promise<unknown>): Promise<AppError> {
	try {
		await promise;
	} catch (error) {
		if (isAppError(error)) return error;
		throw error;
	}
	throw new Error('expected the call to fail');
}

describe('requestDataExport', () => {
	it('posts to me/export with no body and returns requested_at on 202', async () => {
		const { api, calls } = fakeApi(() => json(202, { requested_at: '2026-01-02T03:04:05Z' }));
		await expect(requestDataExport({ api })).resolves.toBe('2026-01-02T03:04:05Z');
		expect(calls).toEqual([{ method: 'POST', path: '/api/v1/me/export', body: '' }]);
	});

	it('turns a 403 reauthentication_required into the error withReauth reads', async () => {
		const { api } = fakeApi(() => ninjaError(403, 'reauthentication_required'));
		const error = await caught(requestDataExport({ api }));
		expect(error.code).toBe('reauthentication_required');
		expect(reauthFlowsOf(error)).toEqual(['password', 'code']);
	});

	it('turns a 429 into a throttled error with the app message', async () => {
		const { api } = fakeApi(() => ninjaError(429, 'throttled', { 'Retry-After': '3600' }));
		const error = await caught(requestDataExport({ api }));
		expect(error.kind).toBe('throttled');
		expect(error.message).toBe('Too many attempts. Wait a moment and try again.');
	});

	it('turns a 404 into a not_found error', async () => {
		const { api } = fakeApi(() => ninjaError(404, 'not_found'));
		expect((await caught(requestDataExport({ api }))).kind).toBe('not_found');
	});

	it('turns a lost connection into a network error', async () => {
		const { api } = fakeApi(() => {
			throw new TypeError('Failed to fetch');
		});
		expect((await caught(requestDataExport({ api }))).kind).toBe('network');
	});
});

describe('downloadDataExport', () => {
	it('posts the key to me/export/download and returns the body as the backend sent it', async () => {
		const file = '{\n  "format_version": "1",\n  "matches": []\n}';
		const { api, calls } = fakeApi(
			() =>
				new Response(file, {
					status: 200,
					headers: {
						'Content-Type': 'application/json',
						'Content-Disposition': 'attachment; filename="open-data-export.json"'
					}
				})
		);
		await expect(downloadDataExport('k3y-from-the-email', { api })).resolves.toBe(file);
		expect(calls).toEqual([
			{
				method: 'POST',
				path: '/api/v1/me/export/download',
				body: JSON.stringify({ key: 'k3y-from-the-email' })
			}
		]);
	});

	it('turns a 404 for a used or unknown key into a not_found error', async () => {
		const { api } = fakeApi(() => ninjaError(404, 'not_found'));
		expect((await caught(downloadDataExport('used', { api }))).kind).toBe('not_found');
	});

	it('turns a 429 into a throttled error', async () => {
		const { api } = fakeApi(() => ninjaError(429, 'throttled'));
		expect((await caught(downloadDataExport('k', { api }))).kind).toBe('throttled');
	});

	it('turns a 500 into a server error with the app message', async () => {
		const { api } = fakeApi(() => new Response('Internal', { status: 500 }));
		const error = await caught(downloadDataExport('k', { api }));
		expect(error.kind).toBe('server');
		expect(error.message).not.toContain('Internal');
	});
});
