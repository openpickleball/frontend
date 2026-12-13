/**
 * The services for disputing an organizer's void (plan `void-disputes`), through the real client
 * and the mocks, whose rules are the backend's. Made-up players only.
 */
import { HttpResponse, delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { DURING, adminWithTwoFactor, signedIn } from '#lib/mocks/event-matches-testing.js';
import { COUNTED_EVENT_MATCH, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { hasMfa, mockStore } from '#lib/mocks/store.js';
import { MatchCache } from './cache.svelte.js';
import { disputeVoid, listMyVoidDisputes, withdrawVoidDispute } from './services.js';
import { KIT } from './testing.js';

useMockApi();

const CODE = buildCode('match', COUNTED_EVENT_MATCH) as MatchCode;

/** The cache follows whoever is signed in now, as the app-wide one does. */
const cacheOfSession = () =>
	new MatchCache(() => (session.email ? `${session.email}|${KIT}` : null));

/** Signs in the mocks and the session as this account. */
async function as(email: string): Promise<Api> {
	const api = await signedIn(email);
	const account = mockStore.accountByEmail(email)!;
	session.apply({ status: 'signed_in', email });
	session.organizers = structuredClone(account.organizers ?? []);
	session.mfaEnrolled = hasMfa(account);
	return api;
}

/** Another account signs in while the answer to `method path` is on its way. */
function switchDuring(method: 'get' | 'post', path: string): void {
	server.use(
		http[method](path, async () => {
			session.apply({ status: 'signed_out' });
			session.apply({ status: 'signed_in', email: 'b@example.com' });
			await delay(10);
			return undefined;
		})
	);
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	session.reset();
	const admin = await as(adminWithTwoFactor());
	await admin.open.POST('/api/v1/organizer/matches/{code}/void', {
		params: { path: { code: CODE } },
		body: { reason: 'It was a practice game.' }
	});
	expect(mockStore.matchByCode(CODE)!.status).toBe('voided');
});
afterEach(() => {
	vi.useRealTimers();
	session.reset();
});

describe('disputeVoid and withdrawVoidDispute', () => {
	it('give the match as the API now has it, still voided, and remember it', async () => {
		const api = await as(VERIFIED_EMAIL);
		const cache = cacheOfSession();
		const disputed = await disputeVoid(CODE, { cache, api });
		expect(disputed).toMatchObject({ status: 'voided', voidDispute: { open: true, mine: 'open' } });
		expect(cache.get(CODE)).toEqual(disputed);
		const withdrawn = await withdrawVoidDispute(CODE, { cache, api });
		expect(withdrawn.voidDispute).toMatchObject({ open: false, mine: 'withdrawn' });
		expect(cache.get(CODE)).toEqual(withdrawn);
	});

	it('throw a conflict when the void can no longer be disputed, or nothing is to withdraw', async () => {
		const api = await as(VERIFIED_EMAIL);
		await expect(withdrawVoidDispute(CODE, { api })).rejects.toMatchObject({ kind: 'conflict' });
		vi.setSystemTime(new Date('2027-02-01T12:00:00Z'));
		await expect(disputeVoid(CODE, { api })).rejects.toMatchObject({ kind: 'conflict' });
	});

	it.each([
		['a dispute', disputeVoid, '*/api/v1/matches/:code/void-dispute'],
		['a withdrawal', withdrawVoidDispute, '*/api/v1/matches/:code/void-dispute/withdraw']
	])("keep %s of A's match out of the cache when B signed in meanwhile", async (_, act, path) => {
		const api = await as(VERIFIED_EMAIL);
		if (act === withdrawVoidDispute) await disputeVoid(CODE, { cache: cacheOfSession(), api });
		const cache = cacheOfSession();
		switchDuring('post', path);
		await act(CODE, { cache, api });
		expect(session.email).toBe('b@example.com');
		expect(cache.get(CODE)).toBeUndefined();
	});
});

describe('listMyVoidDisputes', () => {
	const PATH = '*/api/v1/me/matches/void-disputes';

	it('gives a page of them and remembers each', async () => {
		const api = await as(VERIFIED_EMAIL);
		const cache = cacheOfSession();
		expect(await listMyVoidDisputes(0, { cache, api })).toEqual({ items: [], count: 0 });
		await disputeVoid(CODE, { api });
		const page = await listMyVoidDisputes(0, { cache, api });
		expect([page.count, page.items.map((m) => m.code)]).toEqual([1, [CODE]]);
		expect(cache.get(CODE)).toEqual(page.items[0]);
		expect(await listMyVoidDisputes(20, { api })).toEqual({ items: [], count: 1 });
	});

	it('is empty with a backend that has no such list, and throws any other failure', async () => {
		const api = await as(VERIFIED_EMAIL);
		server.use(http.get(PATH, () => new HttpResponse('Not found', { status: 404 })));
		expect(await listMyVoidDisputes(0, { api })).toEqual({ items: [], count: 0 });
		server.use(http.get(PATH, () => new HttpResponse('Oops', { status: 500 })));
		await expect(listMyVoidDisputes(0, { api })).rejects.toMatchObject({ kind: 'server' });
	});

	it("keeps A's page out of the cache when B signed in meanwhile", async () => {
		const api = await as(VERIFIED_EMAIL);
		await disputeVoid(CODE, { api });
		const cache = cacheOfSession();
		switchDuring('get', PATH);
		expect((await listMyVoidDisputes(0, { cache, api })).count).toBe(1);
		expect(cache.get(CODE)).toBeUndefined();
	});
});
