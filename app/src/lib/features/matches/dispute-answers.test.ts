import { describe, expect, it } from 'vitest';
import { canDisputeConfirmed, matchStatusCopy } from './status.js';
import { viewerMatch } from './testing.js';

// The two cases of frontend#626. The player's latest decision says one thing, and the API's answers
// (`can_dispute` and `can_withdraw_dispute`) say another. The app follows the answers.
const NEITHER = { canDispute: false, canWithdrawDispute: false };
const HOLDS = [undefined, { vouched: false }, { vouched: true }];

describe('a player who disputed a match, withdrew and then confirmed it', () => {
	it('is not offered Dispute on the confirmed match', () => {
		const match = viewerMatch(
			{ a: true, b: true, decision: 'confirm' },
			{ status: 'confirmed', ...NEITHER }
		);
		expect(canDisputeConfirmed(match)).toBe(false);
		for (const hold of HOLDS) {
			const { actions } = matchStatusCopy(match, hold);
			expect(actions).not.toContain('dispute');
			expect(actions).not.toContain('withdraw');
		}
	});

	it('is not offered Dispute on a pending match', () => {
		for (const a of [true, false]) {
			const match = viewerMatch({ a, decision: 'confirm' }, NEITHER);
			for (const hold of HOLDS) {
				const { actions } = matchStatusCopy(match, hold);
				expect(actions).not.toContain('dispute');
				expect(actions).not.toContain('withdraw');
			}
		}
	});
});

describe('a player whose dispute the organizer settled, on a match another player disputes now', () => {
	const match = viewerMatch(
		{ a: true, b: true, decision: 'dispute' },
		{
			status: 'disputed',
			event: { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'G-TEST-0001' },
			...NEITHER
		}
	);

	it('is offered neither Dispute nor Withdraw my dispute', () => {
		for (const hold of HOLDS) {
			const { actions } = matchStatusCopy(match, hold);
			expect(actions).not.toContain('dispute');
			expect(actions).not.toContain('withdraw');
		}
	});

	it('is told a player disputed the match, not that they did', () => {
		for (const hold of HOLDS) {
			const { text } = matchStatusCopy(match, hold);
			expect(text).toMatch(/^A player disputed this match/);
			expect(text).not.toMatch(/you disputed|your dispute/i);
		}
	});
});
