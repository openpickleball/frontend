/**
 * A match its players reported that an organizer or an app confirmed (frontend#719): the backend
 * says `confirmed` and `needs-you` for the team with no confirmation, and rates the match only
 * once that team confirms it too (backend#647).
 */
import { describe, expect, it } from 'vitest';
import { matchTag } from './format.js';
import { matchStatusCopy, panelIsQuiet } from './status.js';
import { viewerMatch } from './testing.js';

describe('a confirmed report the other team alone confirmed', () => {
	const report = () => viewerMatch({ b: true }, { status: 'confirmed', viewerState: 'needs-you' });

	it('is tagged Needs your confirmation, not Needs your vouch', () => {
		expect(matchTag(report())).toEqual({ label: 'Needs your confirmation', tone: 'action' });
	});

	it('shows a status panel that offers Confirm', () => {
		expect(panelIsQuiet(report())).toBe(false);
		expect(matchStatusCopy(report()).actions).toEqual(['confirm']);
	});
});
