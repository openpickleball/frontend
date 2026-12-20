/**
 * Two tabs share one device's queue (frontend#783, review round 1). The queue changed a stored match
 * by its id alone, so a tab that still showed an older state acted on a newer one: its Yes named a
 * match its player never saw, its No deleted a match another tab had answered, and its late answer
 * wrote back a match another tab had deleted on sign out. Made-up players and account.
 */
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { createOfflineQueue } from '../queue.svelte.js';
import type { SendOutcome } from '../send.js';
import { memoryStore } from '../store.js';
import QueueNotice from './queue-notice.svelte';

const EMAIL = 'avery.nightjar@example.test';
const OWN = 'P-AAAA-BBBB';
const [FIRST, SECOND] = ['MAT1111AAAA', 'MAT1111BBBB'].map(
	(random) => buildCode('match', random) as MatchCode
);
const body = {
	format: 'singles' as const,
	played_on: '2026-11-14',
	team_a: [OWN],
	team_b: ['P-CCCC-DDDD'],
	games: [{ team_a: 11, team_b: 6 }]
};
const ask = (...codes: MatchCode[]): SendOutcome => ({
	kind: 'ask',
	earlier: codes.map((code) => ({ code }) as Match)
});

type Store = ReturnType<typeof memoryStore>;
/** One tab: its own queue over the device's one store. */
function tab(store: Store) {
	const send = vi.fn<() => Promise<SendOutcome>>(async () => ({ kind: 'retry', offline: false }));
	const queue = createOfflineQueue({
		store,
		send,
		online: () => true,
		newId: () => 'one',
		exclusive: (work) => work()
	});
	return { queue, send };
}

/** Tab A shows the question about the first match, and tab B is open on the same queue. */
async function twoTabs() {
	const store = memoryStore();
	const a = tab(store);
	const b = tab(store);
	await a.queue.setAccount(EMAIL);
	a.send.mockResolvedValueOnce(ask(FIRST));
	await a.queue.add({ own: OWN, body, form: {} });
	await vi.waitFor(() => expect(a.queue.asking).toHaveLength(1));
	a.send.mockClear();
	await b.queue.setAccount(EMAIL);
	const onopen = vi.fn();
	const readEarlier = vi.fn().mockRejectedValue(new Error('No answer.'));
	const props = { queue: a.queue, onfix: vi.fn(), onopen, readEarlier };
	const screen = await render(QueueNotice, props);
	await expect.element(screen.getByRole('link', { name: `Match ${FIRST}` })).toBeVisible();
	return { store, a, b, onopen, screen };
}

describe('a tab that shows an older question', () => {
	it('Yes names only the match it showed, and the notice asks what is asked now', async () => {
		const { store, a, b, screen } = await twoTabs();
		const other = await render(QueueNotice, {
			queue: b.queue,
			onfix: vi.fn(),
			readEarlier: vi.fn().mockRejectedValue(new Error('No answer.'))
		});
		b.send.mockResolvedValueOnce(ask(SECOND));
		await other.getByRole('button', { name: 'Yes, we played again' }).last().click();
		await vi.waitFor(() => expect(store.all()[0].problem?.earlier).toEqual([SECOND]));

		await screen.getByRole('button', { name: 'Yes, we played again' }).first().click();
		await vi.waitFor(() => expect(a.queue.asking[0]?.problem?.earlier).toEqual([SECOND]));
		await a.queue.flush();
		expect(store.all()[0].body.separate_from).toEqual([FIRST]);
		expect(store.all()[0].problem?.earlier).toEqual([SECOND]);
		expect(a.send).not.toHaveBeenCalled();
	});

	it('No keeps a match that the other tab answered and that waits to be sent', async () => {
		const { store, a, onopen, screen } = await twoTabs();
		const [asked] = store.all();
		const answered = { ...asked.body, separate_from: [FIRST] };
		await store.put({ ...asked, body: answered, problem: null });

		await screen.getByRole('button', { name: "No, it's the same match" }).click();
		await vi.waitFor(() => expect(a.queue.waiting).toHaveLength(1));
		expect(store.all()).toHaveLength(1);
		expect(store.all()[0].body.separate_from).toEqual([FIRST]);
		expect(onopen).not.toHaveBeenCalled();
	});
});

it.each<SendOutcome>([
	ask(FIRST),
	{ kind: 'refused', problem: { kind: 'refused', message: 'No.', fields: {} } }
])('a late answer ($kind) does not write back a match another tab deleted', async (outcome) => {
	const store = memoryStore();
	const { queue, send } = tab(store);
	let finish: (outcome: SendOutcome) => void = () => {};
	send.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
	await queue.setAccount(EMAIL);
	const item = await queue.add({ own: OWN, body, form: {} });
	await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
	// The player signed out in another tab.
	await store.removeAccount(item.account);
	finish(outcome);
	await queue.flush();
	expect(store.all()).toEqual([]);
	expect(queue.items).toEqual([]);
});
