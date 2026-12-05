/**
 * Review round 1, F1: a read of `get_agreements` that shows nothing pending (or only an agreement
 * the app does not know) while the API keeps answering 403 `agreements_required` cleared the hold,
 * reran every load, and read again on each refusal, without end. One automatic rerun per hold at
 * most, then the `error` state with Try again.
 */
import { HttpResponse, delay, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { agreements, watchAgreementsRequired } from './agreements.svelte';
import { session } from './session.svelte';

useMockApi();

const BASE = 'http://localhost';
const HELD = { code: 'agreements_required', message: 'x', errors: [] };

afterEach(() => {
	agreements.reset();
	session.reset();
});

function heldEverywhere(list: unknown[]) {
	let reads = 0;
	server.use(
		http.get(`${BASE}/api/v1/accounts/me/agreements`, () => {
			reads++;
			return HttpResponse.json({ agreements: list });
		}),
		http.get(`${BASE}/api/v1/me/matches`, () => HttpResponse.json(HELD, { status: 403 }))
	);
	return () => reads;
}

describe('a hold the agreements list does not explain', () => {
	it('reruns the blocked loads at most once, then shows an error', async () => {
		const reads = heldEverywhere([]);
		const api = createApi({ baseUrl: BASE });
		session.apply({ status: 'signed_in', email: 'held.loop@example.com' });
		// Each rerun asks again, as the layout's loads do. Capped here, so a loop fails the test
		// instead of hanging it.
		const accepted = vi.fn<() => void>(() => {
			if (accepted.mock.calls.length <= 5) void api.open.GET('/api/v1/me/matches');
		});
		const stop = watchAgreementsRequired(accepted, { api });
		await api.open.GET('/api/v1/me/matches');
		await delay(300);
		stop();
		expect(accepted).toHaveBeenCalledOnce();
		expect(reads()).toBeLessThanOrEqual(2);
		expect(agreements.status).toBe('error');
		expect(agreements.failure).not.toBeNull();
	});

	it('does not count an agreement it does not know as accepted', async () => {
		heldEverywhere([
			{ agreement: 'community_rules', current_version: 2, accepted_version: 1, pending: true }
		]);
		const api = createApi({ baseUrl: BASE });
		session.apply({ status: 'signed_in', email: 'held.unknown@example.com' });
		const accepted = vi.fn();
		const stop = watchAgreementsRequired(accepted, { api });
		await api.open.GET('/api/v1/me/matches');
		await delay(100);
		stop();
		expect(accepted).not.toHaveBeenCalled();
		expect(agreements.status).not.toBe('clear');
	});
});
