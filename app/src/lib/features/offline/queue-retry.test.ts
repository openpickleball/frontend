/**
 * A weak connection (frontend#1060): the device says that it is online, but a send gets no answer.
 * The queue tries again by itself, never while the page is hidden, never twice for a match OPEN has,
 * and never as another account. Made-up players.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { accountChanged, AppError, createApi } from '#lib/api/index.js';
import type { Match, MatchCode } from '#lib/domain/index.js';
import {
	createOfflineQueue,
	RETRY_FIRST_MS,
	RETRY_MAX_MS,
	type QueueDeps,
	type SentMatch
} from './queue.svelte.js';
import { sendQueued, type SendOutcome } from './send.js';
import { memoryStore } from './store.js';

const AVERY = 'avery.nightjar@example.test';
const ROWAN = 'rowan.pike@example.test';
const OWN = 'P-AAAA-BBBB';
const CODE = 'M-9QF6-RD2K-X3BP' as MatchCode;
const body = {
	format: 'singles' as const,
	played_on: '2026-11-14',
	team_a: [OWN],
	team_b: ['P-CCCC-DDDD'],
	games: [{ team_a: 11, team_b: 6 }]
};
const SENT: SendOutcome = { kind: 'sent', match: { code: CODE } as Match };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A started queue on a device that is online, where no send gets an answer. */
async function weak(deps: Partial<QueueDeps> = {}) {
	const store = memoryStore();
	const events = new EventTarget();
	let visible = true;
	let online = true;
	let ids = 0;
	const send = vi.fn<QueueDeps['send']>(async () => ({ kind: 'retry' }));
	const queue = createOfflineQueue({
		store,
		send,
		online: () => online,
		visible: () => visible,
		newId: () => `id-${++ids}`,
		exclusive: (work) => work(),
		...deps
	});
	const sent: SentMatch[] = [];
	queue.onSent((items) => sent.push(...items));
	const stop = queue.start(events as unknown as Window);
	await queue.setAccount(AVERY);
	const add = async () => {
		const item = await queue.add({ own: OWN, body, form: {} });
		await vi.advanceTimersByTimeAsync(0);
		return item;
	};
	return {
		queue,
		store,
		send,
		sent,
		stop,
		add,
		show(value: boolean) {
			visible = value;
			events.dispatchEvent(new Event('visibilitychange'));
		},
		setOnline(value: boolean) {
			online = value;
			events.dispatchEvent(new Event(value ? 'online' : 'offline'));
		}
	};
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const HOUR = 60 * 60 * 1000;

describe('trying again by itself', () => {
	it('waits longer each time, up to a limit', async () => {
		const { add, send } = await weak();
		await add();
		expect(send).toHaveBeenCalledTimes(1);
		let calls = 1;
		const waits = [1, 2, 4, 8].map((times) => times * RETRY_FIRST_MS);
		for (const wait of [...waits, RETRY_MAX_MS, RETRY_MAX_MS]) {
			await pass(wait - 1);
			expect(send).toHaveBeenCalledTimes(calls);
			await pass(1);
			expect(send).toHaveBeenCalledTimes(++calls);
		}
	});

	it('sends the match once an answer comes, says so, and then stops', async () => {
		const { queue, store, add, send, sent } = await weak();
		await add();
		send.mockResolvedValue(SENT);
		await pass(RETRY_FIRST_MS);
		expect(sent.map((match) => match.code)).toEqual([CODE]);
		expect(store.all()).toEqual([]);
		expect(queue.reason).toBe('idle');
		await pass(HOUR);
		expect(send).toHaveBeenCalledTimes(2);
	});

	it('sends nothing while the page is hidden, and sends when it is back', async () => {
		const { add, send, show } = await weak();
		await add();
		// Hidden after the next try was planned, and hidden while a try is out.
		show(false);
		await pass(HOUR);
		expect(send).toHaveBeenCalledTimes(1);
		const answer = Promise.withResolvers<SendOutcome>();
		send.mockReturnValueOnce(answer.promise);
		show(true);
		await pass(0);
		expect(send).toHaveBeenCalledTimes(2);
		show(false);
		answer.resolve({ kind: 'retry' });
		await pass(HOUR);
		expect(send).toHaveBeenCalledTimes(2);

		show(true);
		await pass(0);
		expect(send).toHaveBeenCalledTimes(3);
		// The wait starts short again.
		await pass(RETRY_FIRST_MS);
		expect(send).toHaveBeenCalledTimes(4);
	});

	it.each<SendOutcome['kind']>(['signin', 'mfa', 'agreements'])(
		'stops once the match waits for the player (%s)',
		async (kind) => {
			const { queue, add, send } = await weak();
			await add();
			send.mockResolvedValue({ kind } as SendOutcome);
			await pass(RETRY_FIRST_MS);
			expect(queue.reason).toBe(kind);
			await pass(HOUR);
			expect(send).toHaveBeenCalledTimes(2);
		}
	);

	it('stops once the device says it is offline, and goes on when it is back', async () => {
		const { queue, add, send, setOnline } = await weak();
		await add();
		setOnline(false);
		await pass(HOUR);
		expect(send).toHaveBeenCalledTimes(1);
		expect(queue.reason).toBe('offline');
		setOnline(true);
		expect(queue.reason).not.toBe('offline');
		await pass(0);
		expect(send).toHaveBeenCalledTimes(2);
	});

	it('stops when the match is deleted, the player signs out or the app stops it', async () => {
		const ends: ((ctx: Awaited<ReturnType<typeof weak>>, id: string) => unknown)[] = [
			({ queue }, id) => queue.remove(id),
			({ queue }) => queue.forget(),
			({ queue }) => queue.setAccount(null),
			({ stop }) => stop()
		];
		for (const end of ends) {
			const ctx = await weak();
			const { id } = await ctx.add();
			await end(ctx, id);
			await pass(HOUR);
			expect(ctx.send).toHaveBeenCalledTimes(1);
		}
	});

	it('Send now takes the place of the planned try', async () => {
		const { queue, add, send } = await weak();
		await add();
		await pass(RETRY_FIRST_MS - 1);
		await queue.flush();
		expect(send).toHaveBeenCalledTimes(2);
		await pass(1);
		expect(send).toHaveBeenCalledTimes(2);
	});

	it('shows as sending only when somebody asked for it', async () => {
		const { queue, add, send } = await weak();
		await add();
		const answer = Promise.withResolvers<SendOutcome>();
		send.mockReturnValueOnce(answer.promise);
		await pass(RETRY_FIRST_MS);
		expect(send).toHaveBeenCalledTimes(2);
		expect(queue.sending).toBe(false);
		// Pressed while that try is out: it joins it, and nothing goes out twice.
		const pressed = queue.flush();
		expect(queue.sending).toBe(true);
		answer.resolve(SENT);
		await pressed;
		expect(queue.sending).toBe(false);
		expect(send).toHaveBeenCalledTimes(2);
	});
});

it('only deletes a match OPEN has, when deleting it from the device failed', async () => {
	const { queue, store, add, send, sent } = await weak();
	send.mockResolvedValue(SENT);
	const remove = vi.spyOn(store, 'remove').mockRejectedValue(new Error('made up'));
	await add();
	expect(queue.waiting).toHaveLength(1);
	await pass(RETRY_FIRST_MS);
	remove.mockRestore();
	await pass(RETRY_MAX_MS);
	expect(send).toHaveBeenCalledOnce();
	expect(store.all()).toEqual([]);
	expect(queue.items).toEqual([]);
	expect(sent.map((match) => match.code)).toEqual([CODE]);
});

describe('another account signed in meanwhile', () => {
	/**
	 * The real send and the real API client, over a backend with no earlier match. `before` stands for
	 * the client's question who is signed in, which the root layout sets up (`beforeChange`).
	 */
	async function checked(
		before: () => Promise<void>,
		stillHere = (email: string): boolean => email === AVERY
	) {
		const methods: string[] = [];
		const api = createApi({
			baseUrl: 'http://localhost',
			getCookies: () => 'csrftoken=made-up-token',
			fetch: async (input, init) => {
				const { method } = new Request(input, init);
				methods.push(method);
				return Response.json(method === 'GET' ? { items: [], count: 0 } : {});
			}
		});
		api.beforeChange(() => before);
		const ctx = await weak({ send: (match, options) => sendQueued(match, { ...options, api }) });
		ctx.queue.setAccountCheck(stillHere);
		await ctx.add();
		return { ...ctx, posts: () => methods.filter((method) => method === 'POST').length };
	}

	it('posts nothing when the backend names another account, and keeps the match waiting', async () => {
		const before = vi.fn(async () => {
			throw accountChanged();
		});
		const { queue, store, posts } = await checked(before);
		expect(before).toHaveBeenCalledOnce();
		// The layout then shows the other account, and nothing is tried as it.
		await queue.setAccount(ROWAN);
		await pass(HOUR);
		expect(before).toHaveBeenCalledOnce();
		expect(posts()).toBe(0);
		expect(queue.items).toEqual([]);
		expect(store.all()).toHaveLength(1);
		expect(store.all()[0].problem).toBeNull();
	});

	it('tries again when the account changed back before this queue heard of it', async () => {
		const before = vi.fn(async () => {}).mockRejectedValueOnce(accountChanged());
		const { queue, posts } = await checked(before);
		expect(posts()).toBe(0);
		expect(queue.reason).toBe('retry');
		await pass(RETRY_FIRST_MS);
		expect(posts()).toBe(1);
		expect(queue.items).toEqual([]);
	});

	it('posts nothing while the backend does not say who is signed in, and tries again', async () => {
		const lost = new AppError({
			kind: 'network',
			status: null,
			code: 'network',
			message: 'Made-up lost connection.',
			fields: {}
		});
		const before = vi.fn(async () => {}).mockRejectedValueOnce(lost);
		const { store, posts } = await checked(before);
		expect(posts()).toBe(0);
		await pass(RETRY_FIRST_MS);
		expect(posts()).toBe(1);
		expect(store.all()).toEqual([]);
	});

	it('posts nothing once this tab has another account, before the queue is given it', async () => {
		const before = vi.fn(async () => {});
		const stillHere = vi.fn((email: string): boolean => email === ROWAN);
		const { store, posts } = await checked(before, stillHere);
		expect(stillHere).toHaveBeenCalledWith(AVERY);
		// The client would compare the backend's answer with the new account, and send.
		expect(before).not.toHaveBeenCalled();
		expect(posts()).toBe(0);
		expect(store.all()).toHaveLength(1);
	});
});
