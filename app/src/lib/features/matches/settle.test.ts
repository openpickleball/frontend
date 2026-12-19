import { describe, expect, it } from 'vitest';
import { AppError, MFA_REQUIRED, type AppErrorFields } from '#lib/api/index.js';
import * as copy from './settle.js';
import {
	CANT_SETTLE,
	CANT_SETTLE_CORRECTION,
	CONFIRMED_TOAST,
	CORRECTED_TOAST,
	CORRECT_SUBMIT_NOTE,
	CORRECT_TEXT,
	NO_LONGER_DISPUTED,
	OUTCOME_MEANS,
	REASON_NOTE,
	settleProblem
} from './settle.js';

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {}, ...fields });

describe('settle copy', () => {
	it('warns that the reason is kept for good and must not name a player', () => {
		expect(REASON_NOTE).toBe(
			"The reason is kept in the match's record, which can't be erased. Don't name a player in it."
		);
	});

	it('says that the match counts only for one that is not held', () => {
		expect(CONFIRMED_TOAST).toEqual({
			counts: 'Dispute settled. The match counts.',
			held: "Dispute settled. The match is on hold, so it doesn't count yet. See Held matches.",
			unknown: 'Dispute settled. The score is confirmed.'
		});
		expect(CORRECTED_TOAST).toEqual({
			counts: 'Correction saved. The corrected match counts.',
			held: "Correction saved. The corrected match is on hold, so it doesn't count yet. See Held matches.",
			unknown: 'Correction saved.'
		});
	});

	it("doesn't promise before settling that the match counts", () => {
		expect(OUTCOME_MEANS.confirmed).toBe("The match counts, unless it's on hold.");
		expect(CORRECT_TEXT).toBe(
			"Fix the date, the scoring or the games. The corrected match replaces this one, and counts unless it's on hold."
		);
		expect(CORRECT_SUBMIT_NOTE).toBe(
			"This voids the disputed match and records the corrected one with a new match code. The corrected match is confirmed, and counts unless it's on hold."
		);
	});

	it('never says moderator or OPEN rating, and uses no em dash', () => {
		for (const value of Object.values(copy)) {
			const texts =
				typeof value === 'string'
					? [value]
					: typeof value === 'object' && value
						? Object.values(value)
						: [];
			for (const text of texts) {
				if (typeof text !== 'string') continue;
				expect(text).not.toMatch(/moderator|OPEN rating|—/i);
			}
		}
	});
});

describe('settleProblem', () => {
	it('reads a 409 as a match that is no longer disputed', () => {
		const problem = settleProblem(error({ kind: 'conflict', status: 409 }), 'resolve');
		expect(problem).toEqual({ kind: 'conflict', text: NO_LONGER_DISPUTED });
		expect(NO_LONGER_DISPUTED).toBe(
			'This match is no longer disputed, so there is nothing to settle.'
		);
	});

	it("reads a 404 as a member who can't settle it, with the club part only for a correction", () => {
		expect(settleProblem(error({ kind: 'not_found', status: 404 }), 'resolve')).toEqual({
			kind: 'not_found',
			text: CANT_SETTLE
		});
		expect(settleProblem(error({ kind: 'not_found', status: 404 }), 'correct')).toEqual({
			kind: 'not_found',
			text: CANT_SETTLE_CORRECTION
		});
		expect(CANT_SETTLE).toBe(
			"You can't settle this dispute. You may no longer be a member of its organizer."
		);
		expect(CANT_SETTLE_CORRECTION).toBe(
			"You can't settle this dispute. You may no longer be a member of its organizer, or it may need a club's consent."
		);
	});

	it("shows the backend's message for mfa_required", () => {
		const cause = error({
			kind: 'forbidden',
			status: 403,
			code: MFA_REQUIRED,
			message: 'Two-factor authentication is required.'
		});
		expect(settleProblem(cause, 'resolve')).toEqual({
			kind: 'other',
			text: 'Two-factor authentication is required.'
		});
	});

	it('asks to check the connection when offline', () => {
		expect(settleProblem(error({ kind: 'network', status: null }), 'resolve').text).toBe(
			'This needs a connection. Check it, then try again.'
		);
	});

	it('says to try again for anything else', () => {
		expect(settleProblem(error({}), 'resolve').text).toBe(
			"We couldn't settle the dispute. Try again."
		);
		expect(settleProblem(new Error('boom'), 'correct').text).toBe(
			"We couldn't settle the dispute. Try again."
		);
	});
});
