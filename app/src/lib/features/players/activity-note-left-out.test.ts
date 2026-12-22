import { describe, expect, it } from 'vitest';
import { activityNote, activityWindow } from './activity.js';
import type { Activity } from './types.js';

// The calendar holds every confirmed match with no hold, and one of those may not feed a rating
// yet: a player's own report that an organizer or an app confirmed. So the note says what is left
// out, and never calls what it shows "matches that count". Made-up days.
const played: Activity = {
	start: '2025-12-12',
	end: '2026-12-12',
	days: [
		{ date: '2026-11-08', matches: 1 },
		{ date: '2026-12-01', matches: 2 }
	]
};

const LEFT_OUT =
	'Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together.';

describe('what the note says is in the calendar', () => {
	it.each([
		['the whole year', 640, LEFT_OUT],
		['three months', 256, `${LEFT_OUT} The calendar shows the last 3 months.`]
	])('names the matches left out, with %s drawn', (_name, width, note) => {
		const text = activityNote(played, activityWindow(played, width));
		expect(text).not.toContain('that count');
		expect(text).toBe(note);
	});
});
