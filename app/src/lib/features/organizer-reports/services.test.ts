import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { isAppError, type AppError } from '#lib/api/index.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { reportOrganizer } from './services.js';

useMockApi();

const ORGANIZER = 'G-TEST-0001';
const PATH = '*/api/v1/organizers/:code/reports';

async function failure(call: Promise<unknown>): Promise<AppError> {
	const error = await call.then(
		() => null,
		(e: unknown) => e
	);
	if (!isAppError(error)) throw new Error('expected an AppError');
	return error;
}

/** The backend's error body. */
const refusal = (status: number, code: string, headers?: Record<string, string>) =>
	HttpResponse.json({ code, message: 'Refused.', errors: [] }, { status, headers });

describe('reportOrganizer', () => {
	it('posts the reason to the organizer and returns the report', async () => {
		const seen: { method: string; path: string; body: unknown }[] = [];
		server.use(
			http.post(PATH, async ({ request }) => {
				seen.push({
					method: request.method,
					path: new URL(request.url).pathname,
					body: await request.json()
				});
				return HttpResponse.json(
					{ organizer: ORGANIZER, reason: 'ignores_disputes', created_at: '2026-11-28T12:00:00Z' },
					{ status: 201 }
				);
			})
		);
		const report = await reportOrganizer(ORGANIZER, 'ignores_disputes', { api: cookieJarApi() });
		expect(seen).toEqual([
			{
				method: 'POST',
				path: `/api/v1/organizers/${ORGANIZER}/reports`,
				body: { reason: 'ignores_disputes' }
			}
		]);
		expect(report).toEqual({
			organizer: ORGANIZER,
			reason: 'ignores_disputes',
			created_at: '2026-11-28T12:00:00Z'
		});
	});

	it.each([
		[401, 'unauthorized', 'unauthenticated'],
		[403, 'mfa_required', 'forbidden'],
		[404, 'not_found', 'not_found'],
		[409, 'conflict', 'conflict'],
		[422, 'validation_error', 'validation']
	] as const)('throws on a %i %s as kind %s', async (status, code, kind) => {
		server.use(http.post(PATH, () => refusal(status, code)));
		const error = await failure(reportOrganizer(ORGANIZER, 'other', { api: cookieJarApi() }));
		expect(error.kind).toBe(kind);
		expect(error.status).toBe(status);
		expect(error.code).toBe(code);
	});

	it('throws a throttled error with the wait on a 429', async () => {
		server.use(http.post(PATH, () => refusal(429, 'throttled', { 'Retry-After': '10800' })));
		const error = await failure(reportOrganizer(ORGANIZER, 'other', { api: cookieJarApi() }));
		expect(error.kind).toBe('throttled');
		expect(error.retryAfter).toBe(10800);
	});

	it('throws a network error when the API cannot be reached', async () => {
		server.use(http.post(PATH, () => HttpResponse.error()));
		const error = await failure(reportOrganizer(ORGANIZER, 'other', { api: cookieJarApi() }));
		expect(error.kind).toBe('network');
	});
});
