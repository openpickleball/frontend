/**
 * A held match its players reported that an organizer or an app confirmed, for the team that has
 * not confirmed it (frontend#719): it waits for the hold and for that team's confirmation, so the
 * panel has to say both.
 */
import { describe, expect, it } from 'vitest';
import { matchStatusCopy } from './status.js';
import { viewerMatch } from './testing.js';

const RATED = 'It is also rated only once a player on each team confirms the score.';

describe('a held report the other team alone confirmed', () => {
	const report = viewerMatch({ b: true }, { status: 'confirmed', viewerState: 'needs-you' });

	it('says what the rating waits for while her team has not vouched', () => {
		expect(matchStatusCopy(report, { vouched: false })).toEqual({
			title: 'On hold',
			text: `Another match has the same teams and date but other scores, so this one doesn't count yet. ${RATED}`,
			actions: ['confirm', 'vouch']
		});
	});

	it('says it once her team has vouched too, so Confirm is not a surprise', () => {
		expect(matchStatusCopy(report, { vouched: true })).toEqual({
			title: 'On hold',
			text: `Your team vouched for this match, and the hold ends once the others vouch too. ${RATED}`,
			actions: ['confirm']
		});
	});

	it('adds nothing to a held pending match, or once her team has confirmed', () => {
		const pending = viewerMatch({ b: true });
		const confirmed = viewerMatch(
			{ a: true, b: true },
			{ status: 'confirmed', viewerState: 'needs-you' }
		);
		for (const match of [pending, confirmed]) {
			expect(matchStatusCopy(match, { vouched: false }).text).not.toContain('rated');
		}
	});
});
