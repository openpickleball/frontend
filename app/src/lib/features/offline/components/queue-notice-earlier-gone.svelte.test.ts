/**
 * A question about matches that are gone (frontend#783, review round 1). When the earlier match was
 * voided after the queue asked, the notice still said that OPEN had it, and No deleted the player's
 * only copy. Made-up players and account.
 */
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import { createOfflineQueue } from '../queue.svelte.js';
import type { SendOutcome } from '../send.js';
import { memoryStore } from '../store.js';
import QueueNotice from './queue-notice.svelte';

const OWN = 'P-AAAA-BBBB' as PlayerCode;
const [FIRST, SECOND] = ['MAT1111AAAA', 'MAT1111BBBB'].map(
	(random) => buildCode('match', random) as MatchCode
);
const earlier = (code: MatchCode) =>
	({
		code,
		status: 'pending',
		teamA: { side: 'a', players: [{ code: OWN, displayName: 'Tamsin Vale' }] },
		teamB: { side: 'b', players: [{ code: 'P-CCCC-DDDD', displayName: 'Kit Ashdown' }] },
		games: [{ number: 1, teamA: 11, teamB: 6 }]
	}) as unknown as Match;

/** The notice over a match that asks about both, and what OPEN still has when the notice reads. */
async function askedAbout(there: Match[], next: SendOutcome) {
	const store = memoryStore();
	const ask: SendOutcome = { kind: 'ask', earlier: [earlier(FIRST), earlier(SECOND)] };
	const send = vi
		.fn<() => Promise<SendOutcome>>()
		.mockResolvedValueOnce(ask)
		.mockResolvedValue(next);
	const queue = createOfflineQueue({
		store,
		send,
		online: () => true,
		newId: () => 'one',
		exclusive: (work) => work()
	});
	await queue.setAccount('avery.nightjar@example.test');
	const body = {
		format: 'singles' as const,
		played_on: '2026-11-14',
		team_a: [OWN],
		team_b: ['P-CCCC-DDDD'],
		games: [{ team_a: 11, team_b: 6 }]
	};
	await queue.add({ own: OWN, body, form: {} });
	await vi.waitFor(() => expect(queue.asking).toHaveLength(1));
	const readEarlier = vi.fn(async () => there);
	const screen = await render(QueueNotice, { queue, onfix: vi.fn(), readEarlier });
	return { store, queue, send, readEarlier, screen };
}

it('sends the match again when none of them is there any more, and names none', async () => {
	const { store, send } = await askedAbout([], { kind: 'sent', match: null });
	await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
	await vi.waitFor(() => expect(store.all()).toEqual([]));
	const [body] = send.mock.calls[1] as unknown as [{ separate_from?: string[] }];
	expect(body.separate_from ?? []).toEqual([]);
});

it('asks only about the ones that are still there, and Yes names only those', async () => {
	const { store, send, screen } = await askedAbout([earlier(SECOND)], {
		kind: 'retry',
		offline: false
	});
	await expect
		.element(screen.getByText('OPEN already has a match between these teams on this day:'))
		.toBeVisible();
	await expect
		.element(screen.getByRole('link', { name: '11-6' }))
		.toHaveAttribute('href', `/matches/${SECOND}`);
	expect(send).toHaveBeenCalledOnce();
	await screen.getByRole('button', { name: 'Yes, we played again' }).click();
	await vi.waitFor(() => expect(store.all()[0].body.separate_from).toEqual([SECOND]));
});

it('looks again only once when the send still finds a match that the read does not', async () => {
	const ask: SendOutcome = { kind: 'ask', earlier: [earlier(FIRST), earlier(SECOND)] };
	const { store, queue, send, screen } = await askedAbout([], ask);
	await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
	await expect.element(screen.getByRole('link', { name: `Match ${FIRST}` })).toBeVisible();
	await new Promise((resolve) => setTimeout(resolve, 100));
	expect(send).toHaveBeenCalledTimes(2);
	expect(queue.asking).toHaveLength(1);
	expect(store.all()[0].problem?.earlier).toEqual([FIRST, SECOND]);
});
