import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { PLAYERS } from '../fixtures';
import { createMockStore } from '../store';
import { createHandlers, createMissingHandlers } from './index';

const BASE = 'http://localhost';
const tamsin = PLAYERS[0].code;

describe('createMissingHandlers (PUBLIC_API_MOCK=missing)', () => {
	const handlers = createMissingHandlers();

	it.each([
		['GET', '/api/v1/me/player'],
		['POST', '/api/v1/me/player'],
		['PATCH', '/api/v1/me/player'],
		['GET', `/api/v1/players/${tamsin}`],
		['GET', `/api/v1/players/${tamsin}/ratings`],
		['GET', `/api/v1/players/${tamsin}/rating-history`],
		['GET', `/api/v1/players/${tamsin}/peak-ratings`],
		['GET', `/api/v1/players/${tamsin}/stats`],
		['GET', `/api/v1/players/${tamsin}/stats/partners`],
		['GET', `/api/v1/players/${tamsin}/stats/head-to-head/${PLAYERS[1].code}`],
		['POST', '/api/v1/me/player/picture'],
		['DELETE', '/api/v1/me/player/picture'],
		['GET', `/api/v1/players/${tamsin}/picture/1/128`],
		['POST', `/api/v1/players/${tamsin}/picture/reports`]
	])('leaves %s %s to the real backend', async (method, path) => {
		const request = new Request(`${BASE}${path}`, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: method === 'GET' ? undefined : JSON.stringify({ city: 'Vexmoor' })
		});
		expect(await getResponse(handlers, request)).toBeUndefined();
	});
});

describe('createHandlers (PUBLIC_API_MOCK=all)', () => {
	const handlers = createHandlers(createMockStore());

	it.each([
		['POST', '/api/v1/me/player/picture'],
		['DELETE', '/api/v1/me/player/picture'],
		['GET', `/api/v1/players/${tamsin}/picture/1/128`],
		['POST', `/api/v1/players/${tamsin}/picture/reports`]
	])('answers %s %s itself (401 with nobody signed in)', async (method, path) => {
		const request = new Request(`${BASE}${path}`, { method });
		expect((await getResponse(handlers, request))?.status).toBe(401);
	});
});
