import { describe, expect, it } from 'vitest';
import { LINK_NOT_ALLOWED, toAppError } from './index';

const refusal = (status: number, code: string, message: string) =>
	toAppError({ code, message, errors: [] }, new Response(null, { status }));

describe('a 403 link_not_allowed (frontend#520)', () => {
	it('shows the text of the backend, which says what is in the way', () => {
		const error = refusal(403, LINK_NOT_ALLOWED, 'Made-up reason from the server.');
		expect(error).toMatchObject({
			kind: 'forbidden',
			status: 403,
			code: 'link_not_allowed',
			message: 'Made-up reason from the server.'
		});
	});

	it('leaves the text of every other 403 as it was', () => {
		expect(refusal(403, 'forbidden', 'Made-up reason from the server.').message).toBe(
			"You can't do that. Only the players in a match can change it."
		);
	});
});
