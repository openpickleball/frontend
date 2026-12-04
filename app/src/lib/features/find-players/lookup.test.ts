import { describe, expect, it } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { useMockApi } from '#lib/mocks/node.js';
import { lookupPlayer } from './lookup.js';

useMockApi();

const BASE = 'http://localhost';

function codeOf(key: string): PlayerCode {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad code');
	return parsed.value;
}

/** The real client with a cookie jar, signed in as the mock player. */
async function signedIn(): Promise<Api> {
	const jar = new Map<string, string>();
	const fetchWithJar: typeof fetch = async (input, init) => {
		const response = await fetch(input, init);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	const api = createApi({ baseUrl: BASE, fetch: fetchWithJar, getCookies });
	await api.initCsrf();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	return api;
}

/** A client whose every request gets this answer. */
function answering(status: number, headers: Record<string, string> = {}): Api {
	return createApi({
		baseUrl: BASE,
		fetch: async () =>
			new Response(JSON.stringify({ detail: 'No' }), {
				status,
				headers: { 'Content-Type': 'application/json', ...headers }
			})
	});
}

describe('lookupPlayer', () => {
	it('answers the one player with the code', async () => {
		const api = await signedIn();
		const kit = PLAYERS.find((p) => p.key === 'kit')!;
		expect(await lookupPlayer(codeOf('kit'), { api })).toEqual({
			ok: true,
			items: [
				{ code: codeOf('kit'), name: kit.displayName, city: 'Plinthaven', region: 'Ostrevain' }
			]
		});
	});

	it('answers no players for a code nobody has (404)', async () => {
		expect(await lookupPlayer(codeOf('kit'), { api: answering(404) })).toEqual({
			ok: true,
			items: []
		});
	});

	it('reports a signed-out lookup (401)', async () => {
		expect(await lookupPlayer(codeOf('kit'), { api: createApi({ baseUrl: BASE }) })).toEqual({
			ok: false,
			kind: 'signed-out',
			retryAfter: null
		});
	});

	it('reports a 429 with the wait from Retry-After', async () => {
		const api = answering(429, { 'Retry-After': '42' });
		expect(await lookupPlayer(codeOf('kit'), { api })).toEqual({
			ok: false,
			kind: 'throttled',
			retryAfter: 42
		});
	});

	it('reports a 429 with no Retry-After as an unknown wait', async () => {
		expect(await lookupPlayer(codeOf('kit'), { api: answering(429) })).toEqual({
			ok: false,
			kind: 'throttled',
			retryAfter: null
		});
	});

	it('reports a lost connection as offline', async () => {
		const api = createApi({
			baseUrl: BASE,
			fetch: () => Promise.reject(new TypeError('Failed to fetch'))
		});
		expect(await lookupPlayer(codeOf('kit'), { api })).toMatchObject({
			ok: false,
			kind: 'offline'
		});
	});

	it('reports any other failure as other', async () => {
		expect(await lookupPlayer(codeOf('kit'), { api: answering(500) })).toEqual({
			ok: false,
			kind: 'other',
			retryAfter: null
		});
	});

	it('throws when the lookup was cancelled', async () => {
		const api = await signedIn();
		const controller = new AbortController();
		const pending = lookupPlayer(codeOf('kit'), { api, signal: controller.signal });
		controller.abort();
		await expect(pending).rejects.toBeDefined();
	});
});
