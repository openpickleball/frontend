/**
 * When an organizer may change an Event's matches, for display only (the backend decides): not in
 * its trial, and until 30 days after the Event's end date, in UTC.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '#lib/features/auth/index.js';
import { addBlocked, changesBlocked, lastChangeDay } from './change-window.js';
import { ADD_NOT_STARTED, CHANGES_CLOSED, CHANGES_IN_TRIAL } from './event-match-copy.js';
import {
	DAY_AFTER,
	DURING,
	IN_TRIAL,
	LAST_MINUTE,
	LEAGUE,
	signInMember
} from './event-match-testing.js';

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	signInMember();
});
afterEach(() => {
	session.reset();
	vi.useRealTimers();
});

describe('lastChangeDay', () => {
	it('is 30 days after the end date, over a month and a year', () => {
		expect(lastChangeDay(LEAGUE)).toBe('2027-01-13');
		expect(lastChangeDay({ ...LEAGUE, endDate: '2028-01-31' })).toBe('2028-03-01');
	});
});

describe('changesBlocked', () => {
	it('is nothing until the last minute of day 30, and the closed sentence after it', () => {
		expect(changesBlocked(LEAGUE)).toBeNull();
		vi.setSystemTime(LAST_MINUTE);
		expect(changesBlocked(LEAGUE)).toBeNull();
		vi.setSystemTime(DAY_AFTER);
		expect(changesBlocked(LEAGUE)).toBe(CHANGES_CLOSED);
	});

	it("is the trial sentence for the Event's organizer only, before the closed one", () => {
		signInMember(IN_TRIAL);
		expect(changesBlocked(LEAGUE)).toBe(CHANGES_IN_TRIAL);
		expect(changesBlocked({ ...LEAGUE, organizer: 'G-OTHR-0000' })).toBeNull();
		vi.setSystemTime(DAY_AFTER);
		expect(changesBlocked(LEAGUE)).toBe(CHANGES_IN_TRIAL);
	});
});

describe('addBlocked', () => {
	it('is what blocks a change, and the start before the first day anywhere on Earth', () => {
		expect(addBlocked(LEAGUE)).toBeNull();
		vi.setSystemTime(new Date('2026-11-01T09:59:00Z'));
		expect(addBlocked(LEAGUE)).toBe(ADD_NOT_STARTED);
		expect(ADD_NOT_STARTED).toBe('You can add matches from the day the event starts.');
		// 2 November has begun at UTC+14.
		vi.setSystemTime(new Date('2026-11-01T10:01:00Z'));
		expect(addBlocked(LEAGUE)).toBeNull();
		vi.setSystemTime(DAY_AFTER);
		expect(addBlocked(LEAGUE)).toBe(CHANGES_CLOSED);
	});
});
