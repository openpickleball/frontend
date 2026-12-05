/**
 * Measured on origin/main (plan `accept-agreement-versions`): `outcomeOf` mapped every 403 other
 * than `mfa_required` to `refused`, so a queued match was marked refused for good, with "You can
 * only record a match you played in.", while the player was only held for new agreement versions
 * (backend ADR 0082). It is a wait: keep the match, say to accept the update, and send it later.
 */
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { Match, MatchCode } from '#lib/domain/index.js';
import { waitingText } from './copy.js';
import { createOfflineQueue } from './queue.svelte.js';
import { outcomeOf, type SendOutcome } from './send.js';
import { memoryStore } from './store.js';
import type { MatchBody } from './types.js';

const agreementsRequired = () =>
	new AppError({
		kind: 'forbidden',
		status: 403,
		code: 'agreements_required',
		message: 'Accept the updated terms at the top of the page, then try again.',
		fields: {}
	});

const body: MatchBody = {
	format: 'singles',
	played_on: '2026-11-14',
	team_a: ['P-AAAA-BBBB'],
	team_b: ['P-CCCC-DDDD'],
	games: [{ team_a: 11, team_b: 6 }]
};

describe('a queued match refused with agreements_required', () => {
	it('is a wait for the accept, not a refusal', () => {
		expect(outcomeOf(agreementsRequired())).toEqual({ kind: 'agreements' });
	});

	it('stays waiting, says why, and is sent on a later try', async () => {
		let answer = { kind: 'agreements' } as SendOutcome;
		const send = vi.fn(async () => answer);
		let ids = 0;
		const queue = createOfflineQueue({
			store: memoryStore(),
			send,
			online: () => true,
			newId: () => `id-${++ids}`,
			now: () => new Date(Date.UTC(2026, 10, 14, 10, 0, 0)),
			exclusive: (work) => work()
		});
		await queue.setAccount('wren.halloway@example.test');
		await queue.add({ own: 'P-AAAA-BBBB', body, form: { format: 'singles' } });
		await queue.flush();
		expect(queue.waiting).toHaveLength(1);
		expect(queue.refused).toHaveLength(0);
		expect(queue.reason).toBe('agreements');
		expect(waitingText(1, queue.reason, true)).toMatch(/accept/i);
		answer = { kind: 'sent', match: { code: 'M-9QF6-RD2K-X3BP' as MatchCode } as Match };
		await queue.flush();
		expect(queue.waiting).toHaveLength(0);
	});
});
