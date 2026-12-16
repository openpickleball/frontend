import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { createEngineVersion } from './services.js';

// A 200 whose body is not an object must give null like any other failure, not a rejection that
// stays cached for the page load. Made-up answers.

useMockApi();

const BASE = 'http://localhost';
const PATH = `${BASE}/api/v1/status/ratings`;
const api = () => createApi({ baseUrl: BASE });

describe('createEngineVersion with a body that is not an object', () => {
	it('gives null for a 200 with JSON null, every time it is asked', async () => {
		server.use(http.get(PATH, () => HttpResponse.json(null)));
		const engineVersion = createEngineVersion({ api: api() });
		await expect(engineVersion()).resolves.toBeNull();
		await expect(engineVersion()).resolves.toBeNull();
	});

	it('gives null for a 200 with a JSON string or a number', async () => {
		server.use(http.get(PATH, () => HttpResponse.json('1.0.0')));
		await expect(createEngineVersion({ api: api() })()).resolves.toBeNull();
		server.use(http.get(PATH, () => HttpResponse.json(1)));
		await expect(createEngineVersion({ api: api() })()).resolves.toBeNull();
	});
});
