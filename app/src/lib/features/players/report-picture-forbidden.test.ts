/**
 * Review defect: a plain 403 on a report (pictures turned off) fell to "We couldn't send the
 * report. Try again.", which invites a retry that cannot work.
 */
import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { reportPictureProblem } from './report-picture-copy.js';

describe('reportPictureProblem: the plain 403', () => {
	it('says the player cannot report pictures now, without asking for a retry', () => {
		const cause = new AppError({
			kind: 'forbidden',
			status: 403,
			code: 'permission_denied',
			message: "You can't do that. Only the players in a match can change it.",
			fields: {}
		});
		expect(reportPictureProblem(cause)).toEqual({
			text: "You can't report pictures right now.",
			signIn: false
		});
	});
});
