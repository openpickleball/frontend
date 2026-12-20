/**
 * Defect: a clubs read that failed kept an old empty list (frontend#518). A club may have been made
 * since, so the list is not known to be empty any more. Made-up clubs and addresses only.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { loadAccountState } from './services';
import { session } from './session.svelte';

useMockApi();

const BASE = 'http://localhost';
const api = createApi({ baseUrl: BASE });

beforeEach(() => {
	server.use(http.get(`${BASE}/api/v1/clubs`, () => HttpResponse.error()));
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});
afterEach(() => session.reset());

it('a failed read makes an empty list unknown', async () => {
	session.clubs = [];
	await loadAccountState({ api });
	await expect.poll(() => session.clubsFailed).toBe(true);
	expect(session.clubs).toBeNull();
});
