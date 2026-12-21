/**
 * Review round 2 of frontend#783: when a question shrank by itself (an earlier match was voided),
 * the link the player had focused left with it, and focus fell to the page's body. Made-up players
 * and account.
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

it('moves focus to the heading when the focused match leaves the question', async () => {
	const ask: SendOutcome = { kind: 'ask', earlier: [earlier(FIRST), earlier(SECOND)] };
	const queue = createOfflineQueue({
		store: memoryStore(),
		send: vi.fn<() => Promise<SendOutcome>>().mockResolvedValue(ask),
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
	const read = Promise.withResolvers<Match[]>();
	const screen = await render(QueueNotice, {
		queue,
		onfix: vi.fn(),
		readEarlier: () => read.promise
	});
	const link = screen.getByRole('link', { name: `Match ${FIRST}` });
	(link.element() as HTMLElement).focus();
	await expect.element(link).toHaveFocus();

	// Only the second still stands.
	read.resolve([earlier(SECOND)]);
	await vi.waitFor(() => expect(queue.asking[0]?.problem?.earlier).toEqual([SECOND]));
	await expect.element(screen.getByRole('heading', { name: 'Matches not sent yet' })).toHaveFocus();
});
