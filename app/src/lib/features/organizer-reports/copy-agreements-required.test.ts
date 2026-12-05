/** A held player (backend ADR 0082) reads the notice's pointer when a report is refused. */
import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { reportProblem } from './copy.js';

describe('reportProblem for a 403 agreements_required', () => {
	it('points to the notice', () => {
		const held = new AppError({
			kind: 'forbidden',
			status: 403,
			code: 'agreements_required',
			message: 'Accept the updated terms at the top of the page, then try again.',
			fields: {}
		});
		expect(reportProblem(held)).toEqual({ text: held.message, signIn: false });
	});
});
