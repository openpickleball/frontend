import { describe, expect, it } from 'vitest';
import { notificationCopy } from '#lib/features/notifications/index.js';
import { actionProblem } from './action-problem.js';
import { matchStatusCopy, statusInfo } from './status.js';
import { viewerMatch } from './testing.js';

// A player can dispute a match for more than its score, so no text after a dispute says why.
describe('the wording after a dispute', () => {
	it('never says the score is why, on hold or not, whoever disputed', () => {
		for (const decision of ['none', 'confirm', 'dispute', 'withdraw'] as const) {
			for (const hold of [undefined, { vouched: false }, { vouched: true }]) {
				const match = viewerMatch({ decision }, { status: 'disputed' });
				const { text } = matchStatusCopy(match, hold);
				expect(text).toMatch(/disputed this match|still disputes this match/);
				expect(text).not.toMatch(/score|wrong/);
				expect(statusInfo(match, hold)?.terms[0].text).not.toMatch(/score|wrong/);
			}
		}
	});

	it('is the same in the notification and when a dispute fails', () => {
		expect(notificationCopy('match_disputed').text).not.toMatch(/score|wrong/);
		expect(actionProblem(new Error('network'), 'dispute')).not.toMatch(/score|wrong/);
	});
});
