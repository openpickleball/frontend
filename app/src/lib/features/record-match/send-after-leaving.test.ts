/**
 * The form reads the player's matches before it sends one (frontend#783, review round 1). The post
 * went out after that read even when the player was signing out or another account had signed in.
 * Made-up players and accounts.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { RecordForm, type QueueFn } from './form.svelte.js';
import { submitMatch, type SubmitFn } from './service.js';

const codeOf = (random: string) => buildCode('player', random) as PlayerCode;
const own = codeOf('SAM1111');

beforeEach(() => session.apply({ status: 'signed_in', email: 'avery.nightjar@example.test' }));
afterEach(() => session.reset());

/** A form that is being sent and waits for `answer`, the answer to the read before the post. */
async function sending() {
	const read = Promise.withResolvers<Response>();
	const methods: string[] = [];
	const api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => 'csrftoken=made-up-token',
		fetch: async (input, init) => {
			const { method } = new Request(input, init);
			methods.push(method);
			return method === 'GET' ? read.promise : new Response('{}', { status: 500 });
		}
	});
	const form = new RecordForm(own);
	form.format = 'singles';
	form.opponents[0].code = codeOf('RBN1111');
	form.games[0] = { a: '11', b: '7' };
	const submit: SubmitFn = (input, player, options) =>
		submitMatch(input, player, { ...options, api });
	const queue = vi.fn<QueueFn>(async () => undefined);
	const sent = form.send(submit, queue);
	await vi.waitFor(() => expect(methods).toEqual(['GET']));
	return { form, sent, queue, methods, read };
}
const none = () =>
	new Response(JSON.stringify({ items: [], count: 0 }), {
		headers: { 'Content-Type': 'application/json' }
	});

it.each<[string, () => void]>([
	['a sign out is under way', () => session.beginSignOut()],
	['the player signed out', () => session.apply({ status: 'signed_out' })],
	[
		'another account signed in',
		() => session.apply({ status: 'signed_in', email: 'rowan.pike@example.test' })
	]
])('sends and shows nothing when %s during the read', async (_, leave) => {
	const { form, sent, queue, methods, read } = await sending();
	leave();
	read.resolve(none());
	expect(await sent).toBeNull();
	expect(methods).toEqual(['GET']);
	expect([form.question, form.failure, form.sending]).toEqual([null, null, false]);
	expect(queue).not.toHaveBeenCalled();
});

it('queues nothing for the account that came after when the read gets no answer', async () => {
	const { form, sent, queue, read } = await sending();
	session.apply({ status: 'signed_in', email: 'rowan.pike@example.test' });
	read.reject(new TypeError('Failed to fetch'));
	expect(await sent).toBeNull();
	expect(queue).not.toHaveBeenCalled();
	expect(form.failure).toBeNull();
});
