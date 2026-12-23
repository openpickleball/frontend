/** An upload's matches as rows, groups and counts (plan `uploaded-matches`, criteria 2, 3 and 8). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DURING, LEAGUE, eventMatch, matchCode, playedByMember } from './event-match-testing.js';
import { statusCounts, tooOldToUpload, uploadGroups, voidable } from './upload-rows.js';

const match = (n: number, overrides: Parameters<typeof eventMatch>[0] = {}) =>
	eventMatch({ code: matchCode(`B${String(n).padStart(10, '0')}`), ...overrides });

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
});
afterEach(() => {
	vi.useRealTimers();
});

describe('uploadGroups', () => {
	it('puts the winners first, whichever team they were, with their points first', () => {
		const first = match(1);
		const second = match(2, {
			games: [
				{ number: 1, teamA: 3, teamB: 11 },
				{ number: 2, teamA: 9, teamB: 11 }
			]
		});
		const [{ label, rows }] = uploadGroups(LEAGUE.code, [first, second]);
		expect(label).toBeNull();
		expect(rows[0]).toEqual({
			key: first.code,
			href: `/organizer/events/${LEAGUE.code}/matches/${first.code}`,
			first: 'Tamsin Vale and Oren Quill',
			second: 'Bea Marlowe and Kit Ashdown',
			decided: true,
			date: '14 Nov 2026',
			scores: '11-7, 9-11, 11-4',
			badge: { label: 'Confirmed', variant: 'confirmed' },
			notes: []
		});
		expect(rows[1]).toMatchObject({
			first: 'Bea Marlowe and Kit Ashdown',
			second: 'Tamsin Vale and Oren Quill',
			scores: '11-3, 11-9'
		});
	});

	it('names no winner for a match that has none', () => {
		const tied = match(1, {
			games: [
				{ number: 1, teamA: 11, teamB: 7 },
				{ number: 2, teamA: 7, teamB: 11 }
			]
		});
		expect(uploadGroups(LEAGUE.code, [tied])[0].rows[0]).toMatchObject({
			decided: false,
			first: 'Tamsin Vale and Oren Quill',
			scores: '11-7, 7-11'
		});
	});

	it("shows the match's own status to a member who played", () => {
		const own = playedByMember({ status: 'pending' });
		expect(uploadGroups(LEAGUE.code, [own])[0].rows[0].badge).toEqual({
			label: 'Pending',
			variant: 'pending'
		});
	});

	it('groups by label in the order the file first has each, and names the rows with none', () => {
		const groups = uploadGroups(LEAGUE.code, [
			match(1, { eventLabel: 'Round 1' }),
			match(2),
			match(3, { eventLabel: 'Final' }),
			match(4, { eventLabel: 'Round 1' })
		]);
		expect(groups.map((g) => [g.label, g.rows.map((row) => row.key)])).toEqual([
			['Round 1', [match(1).code, match(4).code]],
			['No label', [match(2).code]],
			['Final', [match(3).code]]
		]);
	});

	it('has no group without matches', () => {
		expect(uploadGroups(LEAGUE.code, [])).toEqual([]);
	});
});

it('counts the matches by the status they have now', () => {
	const matches = [match(1), match(2, { status: 'voided' }), match(3, { status: 'voided' })];
	expect(statusCounts(matches)).toEqual([
		{ status: 'confirmed', label: 'Confirmed', count: 1 },
		{ status: 'pending', label: 'Pending', count: 0 },
		{ status: 'disputed', label: 'Disputed', count: 0 },
		{ status: 'voided', label: 'Voided', count: 2 }
	]);
});

describe('voidable', () => {
	const confirmed = match(1);
	const pending = match(2, { status: 'pending' });
	const disputed = match(3, { status: 'disputed' });
	const own = playedByMember({ status: 'disputed' });
	const all = [confirmed, pending, disputed, own, match(4, { status: 'voided' })];

	it('leaves out voided ones and a disputed one the member played in', () => {
		expect(voidable(all, false)).toEqual([confirmed, pending, disputed]);
	});

	it('has only the pending ones in the trial', () => {
		expect(voidable(all, true)).toEqual([pending]);
	});
});

it('counts the matches played more than 30 days ago, which no upload takes', () => {
	expect(
		tooOldToUpload([
			match(1, { playedOn: '2026-11-12' }),
			match(2, { playedOn: '2026-11-11' }),
			match(3, { playedOn: '2026-11-03' })
		])
	).toBe(2);
});
