/**
 * A player held for new agreement versions (backend ADR 0082) reads the notice's pointer on a
 * confirm, dispute, withdraw or vouch, never "You can only confirm or dispute a match you played in."
 */
import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { actionProblem } from './action-problem.js';

const held = new AppError({
	kind: 'forbidden',
	status: 403,
	code: 'agreements_required',
	message: 'Accept the updated terms at the top of the page, then try again.',
	fields: {}
});

describe('actionProblem for a 403 agreements_required', () => {
	it.each(['confirm', 'dispute', 'withdraw', 'vouch'] as const)(
		'points to the notice on %s',
		(action) => {
			expect(actionProblem(held, action)).toBe(held.message);
		}
	);
});
