/**
 * Delta review 4 of frontend#783: No found that the earlier match was corrected since, and the
 * question changed in place to ask about the new match. Focus stayed on No and nothing was said, so a
 * second press answered about a match the player had not seen. Made-up players and account.
 */
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import { createOfflineQueue } from '../queue.svelte.js';
import type { SendOutcome } from '../send.js';
import { memoryStore } from '../store.js';
import QueueNotice from './queue-notice.svelte';

const OWN = 'P-AAAA-BBBB' as PlayerCode;
const [FIRST, CORRECTED] = ['MAT1111AAAA', 'MAT2222CCCC'].map(
	(random) => buildCode('match', random) as MatchCode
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

/** The notice over a match that asks about FIRST. `reads` answers each read in turn. */
async function asked(reads: Match[][]) {
	const store = memoryStore();
	const send = vi
		.fn<() => Promise<SendOutcome>>()
		.mockResolvedValueOnce({ kind: 'ask', earlier: [earlier(FIRST)] })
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
	const readEarlier = vi.fn(async () => reads.shift() ?? [earlier(CORRECTED)]);
	const onopen = vi.fn();
	const screen = await render(QueueNotice, { queue, onfix: vi.fn(), onopen, readEarlier });
	return { store, send, onopen, screen };
}

it('moves focus to the question when No finds that it changed, so the new match is read', async () => {
	const { store, onopen, screen } = await asked([[earlier(FIRST)], [earlier(CORRECTED)]]);
	await expect
		.element(screen.getByRole('link', { name: '11-6' }))
		.toHaveAttribute('href', `/matches/${FIRST}`);
	await screen.getByRole('button', { name: "No, it's the same match" }).click();
	await vi.waitFor(() => expect(store.all()[0]?.problem?.earlier).toEqual([CORRECTED]));
	const box = screen.getByTestId('same-teams');
	await expect.element(box).toHaveFocus();
	await expect
		.element(box.getByRole('link', { name: '11-6' }))
		.toHaveAttribute('href', `/matches/${CORRECTED}`);
	expect(onopen).not.toHaveBeenCalled();
});
