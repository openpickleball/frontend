import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { createEngineVersion } from './services.js';

// The engine version for the link to how reliability is calculated, from `status_ratings`. It is
// public, so nobody signs in. Made-up versions.

useMockApi();

const BASE = 'http://localhost';
const PATH = `${BASE}/api/v1/status/ratings`;

function counted() {
	let reads = 0;
	const fetchCounted: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		if (new URL(request.url).pathname === '/api/v1/status/ratings') reads += 1;
		return fetch(request);
	};
	return { api: createApi({ baseUrl: BASE, fetch: fetchCounted }), reads: () => reads };
}

describe('createEngineVersion', () => {
	it("gives the mocks' made-up engine version", async () => {
		const { api } = counted();
		expect(await createEngineVersion({ api })()).toBe('1.0.0');
	});

	it('reads once for many calls', async () => {
		const { api, reads } = counted();
		const engineVersion = createEngineVersion({ api });
		const [first, second] = await Promise.all([engineVersion(), engineVersion()]);
		expect(await engineVersion()).toBe('1.0.0');
		expect([first, second]).toEqual(['1.0.0', '1.0.0']);
		expect(reads()).toBe(1);
	});

	it('gives null on a server error', async () => {
		server.use(http.get(PATH, () => HttpResponse.json({ detail: 'down' }, { status: 500 })));
		const { api } = counted();
		expect(await createEngineVersion({ api })()).toBeNull();
	});

	it('gives null on a network error', async () => {
		server.use(http.get(PATH, () => HttpResponse.error()));
		const { api } = counted();
		expect(await createEngineVersion({ api })()).toBeNull();
	});

	it('gives null when the answer has no engine version', async () => {
		server.use(http.get(PATH, () => HttpResponse.json({ status: 'ok' })));
		const { api } = counted();
		expect(await createEngineVersion({ api })()).toBeNull();
	});
});
