/** A held organizer member (backend ADR 0082) reads the notice's pointer when settling fails. */
import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { settleProblem } from './settle.js';

const held = new AppError({
	kind: 'forbidden',
	status: 403,
	code: 'agreements_required',
	message: 'Accept the updated terms at the top of the page, then try again.',
	fields: {}
});

describe('settleProblem for a 403 agreements_required', () => {
	it.each(['resolve', 'correct'] as const)('points to the notice on %s', (action) => {
		expect(settleProblem(held, action)).toEqual({ kind: 'other', text: held.message });
	});
});
