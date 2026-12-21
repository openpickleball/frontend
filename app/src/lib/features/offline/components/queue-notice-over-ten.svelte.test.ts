/**
 * Delta review 4 of frontend#783: more earlier reports than a match can name. The send asks about the
 * first 10, and the read before No finds all 11, so No found the lists different and never deleted.
 * Made-up players and account.
 */
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import { createOfflineQueue } from '../queue.svelte.js';
import type { SendOutcome } from '../send.js';
import { memoryStore } from '../store.js';
import QueueNotice from './queue-notice.svelte';

const OWN = 'P-AAAA-BBBB' as PlayerCode;
const CODES = Array.from(
	{ length: 11 },
	(_, i) => buildCode('match', `MAT${String(i).padStart(4, '0')}AAAA`) as MatchCode
);
const earlier = (code: MatchCode) =>
	({
		code,
		status: 'pending',
		createdAt: '2026-11-14T12:00:00Z',
		teamA: { side: 'a', players: [{ code: OWN, displayName: 'Tamsin Vale' }] },
		teamB: { side: 'b', players: [{ code: 'P-CCCC-DDDD', displayName: 'Kit Ashdown' }] },
		games: [{ number: 1, teamA: 11, teamB: 6 }]
	}) as unknown as Match;

it('No deletes the match and opens the first one when there are more than it can name', async () => {
	const store = memoryStore();
	const send = vi
		.fn<() => Promise<SendOutcome>>()
		.mockResolvedValueOnce({ kind: 'ask', earlier: CODES.slice(0, 10).map(earlier) })
		.mockResolvedValue({ kind: 'retry', offline: false });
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
	const onopen = vi.fn();
	const readEarlier = vi.fn(async () => CODES.map(earlier));
	const screen = await render(QueueNotice, { queue, onfix: vi.fn(), onopen, readEarlier });
	await expect.poll(() => screen.getByRole('link', { name: '11-6' }).elements().length).toBe(10);

	await screen.getByRole('button', { name: "No, it's the same match" }).click();
	await vi.waitFor(() => expect(store.all()).toEqual([]));
	expect(onopen).toHaveBeenCalledWith(CODES[0]);
	expect(send).toHaveBeenCalledOnce();
});
