/**
 * The queue reads the player's matches before it sends one (frontend#783, review round 1). The post
 * went out after that read even when the player had signed out or the account had changed meanwhile,
 * so a deleted match could be recorded, or go out as another account. Made-up players.
 */
import { expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { createOfflineQueue, type QueueDeps } from './queue.svelte.js';
import { sendQueued } from './send.js';
import { memoryStore } from './store.js';

const AVERY = 'avery.nightjar@example.test';
const ROWAN = 'rowan.pike@example.test';
const body = {
	format: 'singles' as const,
	played_on: '2026-11-14',
	team_a: ['P-AAAA-BBBB'],
	team_b: ['P-CCCC-DDDD'],
	games: [{ team_a: 11, team_b: 6 }]
};

/** A queue whose read of the day's matches waits until `answerRead`. */
async function reading() {
	const read = Promise.withResolvers<void>();
	const methods: string[] = [];
	const api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => 'csrftoken=made-up-token',
		fetch: async (input, init) => {
			const { method } = new Request(input, init);
			methods.push(method);
			if (method === 'GET') await read.promise;
			const answer = method === 'GET' ? { items: [], count: 0 } : {};
			const status = method === 'GET' ? 200 : 201;
			const headers = { 'Content-Type': 'application/json' };
			return new Response(JSON.stringify(answer), { status, headers });
		}
	});
	const store = memoryStore();
	const send: QueueDeps['send'] = (match, options) => sendQueued(match, { ...options, api });
	const queue = createOfflineQueue({
		store,
		send,
		online: () => true,
		newId: () => 'one',
		exclusive: (work) => work()
	});
	await queue.setAccount(AVERY);
	await queue.add({ own: 'P-AAAA-BBBB', body, form: {} });
	await vi.waitFor(() => expect(methods).toEqual(['GET']));
	return { queue, store, methods, answerRead: read.resolve };
}

it('sends nothing once the player signed out during the read', async () => {
	const { queue, store, methods, answerRead } = await reading();
	await queue.forget();
	answerRead();
	await queue.flush();
	expect(methods).toEqual(['GET']);
	expect(store.all()).toEqual([]);
});

it('sends nothing as another account, and keeps the match for its own', async () => {
	const { queue, store, methods, answerRead } = await reading();
	const changed = queue.setAccount(ROWAN);
	answerRead();
	await changed;
	await queue.flush();
	expect(methods).toEqual(['GET']);
	expect(store.all()).toHaveLength(1);
	expect(store.all()[0].problem).toBeNull();
});
