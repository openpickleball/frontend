import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { FrequentOpponentsView, fetchMyOpponents } from './frequent-opponents.svelte.js';
import { EMPTY, OPPONENTS, SPARSE } from './frequent-opponents-testing.js';
import type { FrequentOpponents } from './types.js';

useMockApi();

const PATH = '*/api/v1/me/insights/opponents';
// Made-up codes.
const PLAYER_A = 'P-AAAA-AAAA';
const PLAYER_B = 'P-BBBB-BBBB';

describe('fetchMyOpponents', () => {
	let api: Api;

	beforeEach(async () => {
		api = cookieJarApi();
		await api.initCsrf();
		const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
		});
		expect(result.response.status).toBe(200);
	});

	it('maps the answer as sent, in the order sent', async () => {
		const record = (matches_played: number, wins: number, losses: number) => ({
			matches_played,
			wins,
			losses
		});
		server.use(
			http.get(PATH, () =>
				HttpResponse.json({
					state: 'ready',
					minimum: 3,
					needed: 0,
					opponents: [
						{
							opponent: { code: PLAYER_A, display_name: 'Kit Ashdown' },
							// Not what the two formats add up to, to show that nothing is added up.
							overall: record(9, 1, 2),
							singles: record(1, 1, 0),
							doubles: record(3, 0, 2),
							last_met_on: '2026-06-08'
						},
						{
							opponent: { code: null, display_name: 'Deleted player' },
							overall: record(12, 6, 6),
							singles: record(0, 0, 0),
							doubles: record(12, 6, 6),
							last_met_on: null
						}
					]
				})
			)
		);
		await expect(fetchMyOpponents({ api })).resolves.toEqual({
			state: 'ready',
			minimum: 3,
			needed: 0,
			opponents: [
				{
					opponent: { code: PLAYER_A, displayName: 'Kit Ashdown' },
					overall: { matchesPlayed: 9, wins: 1, losses: 2 },
					singles: { matchesPlayed: 1, wins: 1, losses: 0 },
					doubles: { matchesPlayed: 3, wins: 0, losses: 2 },
					lastMetOn: '2026-06-08'
				},
				{
					opponent: { code: null, displayName: 'Deleted player' },
					overall: { matchesPlayed: 12, wins: 6, losses: 6 },
					singles: { matchesPlayed: 0, wins: 0, losses: 0 },
					doubles: { matchesPlayed: 12, wins: 6, losses: 6 },
					lastMetOn: null
				}
			]
		});
	});

	const failWith = (status: number) =>
		server.use(
			http.get(PATH, () =>
				HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status })
			)
		);

	it('gives null on a 404, from a backend without the operation', async () => {
		failWith(404);
		await expect(fetchMyOpponents({ api })).resolves.toBeNull();
	});

	it('throws an AppError on a 500', async () => {
		failWith(500);
		await expect(fetchMyOpponents({ api })).rejects.toBeInstanceOf(AppError);
	});
});

/** A fetch whose calls the test settles by hand, in any order. */
function held() {
	const calls: {
		resolve: (value: FrequentOpponents | null) => void;
		reject: (error: unknown) => void;
	}[] = [];
	const fetch = () =>
		new Promise<FrequentOpponents | null>((resolve, reject) => {
			calls.push({ resolve, reject });
		});
	return { calls, view: new FrequentOpponentsView(fetch) };
}

describe('FrequentOpponentsView', () => {
	it('is idle until it is loaded, then loading, then ready', async () => {
		const { calls, view } = held();
		expect(view.status).toBe('idle');
		const loading = view.load(PLAYER_A);
		expect(view.status).toBe('loading');
		calls[0].resolve(OPPONENTS);
		await expect(loading).resolves.toBe(true);
		expect(view.status).toBe('ready');
		expect(view.answer).toEqual(OPPONENTS);
	});

	it('is hidden on a 404', async () => {
		const { calls, view } = held();
		const loading = view.load(PLAYER_A);
		calls[0].resolve(null);
		await expect(loading).resolves.toBe(true);
		expect(view.status).toBe('hidden');
		expect(view.answer).toBeNull();
	});

	it('asks for nothing without a player, and clears what it had', async () => {
		const { calls, view } = held();
		const loading = view.load(PLAYER_A);
		calls[0].resolve(OPPONENTS);
		await loading;
		await view.load(null);
		expect(view.status).toBe('idle');
		expect(view.answer).toBeNull();
		await expect(view.retry()).resolves.toBe(false);
		expect(calls).toHaveLength(1);
	});

	it.each([
		[new AppError({ kind: 'network', status: 0, code: 'x', message: 'x', fields: {} }), 'network'],
		[new Error('bad json'), 'server']
	])('keeps why it failed: %s', async (error, kind) => {
		const { calls, view } = held();
		const loading = view.load(PLAYER_A);
		calls[0].reject(error);
		await expect(loading).resolves.toBe(true);
		expect(view.status).toBe('error');
		expect(view.errorKind).toBe(kind);
	});

	it('drops a late answer and a late failure for another account', async () => {
		const { calls, view } = held();
		const first = view.load(PLAYER_A);
		const second = view.load(PLAYER_A);
		const last = view.load(PLAYER_B);
		calls[2].resolve(SPARSE);
		await last;
		calls[0].resolve(OPPONENTS);
		calls[1].reject(new Error('late'));
		await expect(first).resolves.toBe(false);
		await expect(second).resolves.toBe(false);
		expect(view.status).toBe('ready');
		expect(view.answer).toEqual(SPARSE);
	});

	it('drops an answer that lands after cancel()', async () => {
		const { calls, view } = held();
		const loading = view.load(PLAYER_A);
		view.cancel();
		calls[0].resolve(OPPONENTS);
		await expect(loading).resolves.toBe(false);
		expect(view.answer).toBeNull();
	});

	it('loads again on retry()', async () => {
		const { calls, view } = held();
		const loading = view.load(PLAYER_A);
		calls[0].reject(new Error('down'));
		await loading;
		const again = view.retry();
		expect(view.status).toBe('loading');
		expect(view.errorKind).toBeNull();
		calls[1].resolve(EMPTY);
		await expect(again).resolves.toBe(true);
		expect(view.status).toBe('ready');
	});
});
