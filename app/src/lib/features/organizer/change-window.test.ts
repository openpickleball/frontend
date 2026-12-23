/**
 * When an organizer may change an Event's matches, for display only (the backend decides): not in
 * its trial, and until 30 days after the Event's end date, in UTC. Adding opens on the Event's first
 * day where the member is, since the record form takes no later date.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { todayLocal } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { RecordForm, blankOrganizerDraft } from '#lib/features/record-match/index.js';
import { addBlocked, changesBlocked, lastChangeDay, windowClosed } from './change-window.js';
import { ADD_NOT_STARTED, CHANGES_CLOSED, CHANGES_IN_TRIAL } from './event-match-copy.js';
import { formDates, startingDate } from './event-match-form.js';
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

describe('windowClosed', () => {
	it('is false until the last minute of day 30, and in the trial too', () => {
		signInMember(IN_TRIAL);
		vi.setSystemTime(LAST_MINUTE);
		expect(windowClosed(LEAGUE)).toBe(false);
		vi.setSystemTime(DAY_AFTER);
		expect(windowClosed(LEAGUE)).toBe(true);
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

/** A minute before the Event's first day begins there, and a minute after. */
const FIRST_DAY = [
	['behind UTC', 'America/Los_Angeles', '2026-11-02T07:59:00Z', '2026-11-02T08:01:00Z'],
	['in UTC', 'UTC', '2026-11-01T23:59:00Z', '2026-11-02T00:01:00Z'],
	['ahead of UTC', 'Pacific/Auckland', '2026-11-01T10:59:00Z', '2026-11-01T11:01:00Z']
] as const;

describe('addBlocked', () => {
	afterEach(() => vi.unstubAllEnvs());

	it.each(FIRST_DAY)(
		'opens on the first day where the member is, %s, with a date that can be sent',
		(_name, zone, before, after) => {
			vi.stubEnv('TZ', zone);
			vi.setSystemTime(new Date(before));
			expect(todayLocal()).toBe('2026-11-01');
			expect(addBlocked(LEAGUE)).toBe(ADD_NOT_STARTED);
			vi.setSystemTime(new Date(after));
			expect(todayLocal()).toBe(LEAGUE.startDate);
			expect(addBlocked(LEAGUE)).toBeNull();

			const form = new RecordForm(null, {
				organizer: { asksReason: false, dates: formDates(LEAGUE) }
			});
			form.restore(blankOrganizerDraft(startingDate(LEAGUE)));
			form.submitted = true;
			expect(form.playedOn).toBe(LEAGUE.startDate);
			expect(form.errors.played_on).toBeUndefined();
		}
	);

	it('is what blocks a change once the Event has started', () => {
		expect(ADD_NOT_STARTED).toBe('You can add matches from the day the event starts.');
		expect(addBlocked(LEAGUE)).toBeNull();
		vi.setSystemTime(DAY_AFTER);
		expect(addBlocked(LEAGUE)).toBe(CHANGES_CLOSED);
	});
});
