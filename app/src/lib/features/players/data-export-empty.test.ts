import { describe, expect, it } from 'vitest';
import { createApi, isAppError, type AppError } from '#lib/api/index.js';
import { downloadDataExport } from './data-export.js';

// openapi-fetch hands back `data: undefined` for a 200 with `Content-Length: 0`, and `''` for an
// empty body without one. Neither is a file: saving it would say "saved" for nothing.
function apiAnswering(answer: () => Response) {
	const fetchFake: typeof fetch = async () => answer();
	return createApi({
		baseUrl: 'http://localhost',
		fetch: fetchFake,
		getCookies: () => 'csrftoken=test'
	});
}

async function caught(promise: Promise<unknown>): Promise<AppError> {
	try {
		await promise;
	} catch (error) {
		if (isAppError(error)) return error;
		throw error;
	}
	throw new Error('expected the download to fail');
}

describe('downloadDataExport with an empty 200', () => {
	it('is a server error for a 200 with Content-Length: 0', async () => {
		const api = apiAnswering(
			() =>
				new Response(null, {
					status: 200,
					headers: { 'Content-Type': 'application/json', 'Content-Length': '0' }
				})
		);
		const error = await caught(downloadDataExport('k3y', { api }));
		expect(error.kind).toBe('server');
	});

	it('is a server error for an empty body without a length', async () => {
		const api = apiAnswering(
			() =>
				new Response(
					new ReadableStream({
						start(controller) {
							controller.close();
						}
					}),
					{ status: 200, headers: { 'Content-Type': 'application/json' } }
				)
		);
		const error = await caught(downloadDataExport('k3y', { api }));
		expect(error.kind).toBe('server');
	});
});
