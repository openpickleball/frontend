/**
 * Seen in the live drive of frontend#783: after "Yes, we played again" on the only waiting match,
 * focus went to the notice's heading, the send finished, and the notice left with the focus, which
 * fell to the page's body. Made-up players and account.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { createOfflineQueue } from '../queue.svelte.js';
import type { SendOutcome } from '../send.js';
import { memoryStore } from '../store.js';
import QueueNotice from './queue-notice.svelte';

const EARLIER = {
	code: buildCode('match', 'MAT1111AAAA') as MatchCode,
	status: 'pending',
	teamA: { side: 'a', players: [{ code: 'P-AAAA-BBBB', displayName: 'Tamsin Vale' }] },
	teamB: { side: 'b', players: [{ code: 'P-CCCC-DDDD', displayName: 'Kit Ashdown' }] },
	games: [{ number: 1, teamA: 11, teamB: 6 }]
} as unknown as Match;

afterEach(() => document.getElementById('main')?.remove());

it('moves focus to the main area when the match the player answered for is sent', async () => {
	const main = document.createElement('main');
	main.id = 'main';
	document.body.append(main);
	let finish: (outcome: SendOutcome) => void = () => {};
	const send = vi
		.fn<() => Promise<SendOutcome>>()
		.mockResolvedValueOnce({ kind: 'ask', earlier: [EARLIER] })
		.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
	const queue = createOfflineQueue({
		store: memoryStore(),
		send,
		online: () => true,
		newId: () => 'one',
		exclusive: (work) => work()
	});
	await queue.setAccount('avery.nightjar@example.test');
	const body = {
		format: 'singles' as const,
		played_on: '2026-11-14',
		team_a: ['P-AAAA-BBBB'],
		team_b: ['P-CCCC-DDDD'],
		games: [{ team_a: 11, team_b: 6 }]
	};
	await queue.add({ own: 'P-AAAA-BBBB', body, form: {} });
	await queue.flush();
	const readEarlier = async () => [EARLIER];
	const screen = await render(QueueNotice, { queue, onfix: vi.fn(), readEarlier });

	await screen.getByRole('button', { name: 'Yes, we played again' }).click();
	const heading = screen.getByRole('heading', { name: 'Matches not sent yet' });
	await expect.element(heading).toHaveFocus();
	finish({ kind: 'sent', match: null });

	await expect.element(heading).not.toBeInTheDocument();
	await vi.waitFor(() => expect(document.activeElement).toBe(main));
});
