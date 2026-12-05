/**
 * A held player (backend ADR 0082) creating an organizer or an Event reads the notice's pointer,
 * never "Verify your email address" or the two-factor and verification refusal.
 */
import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { eventErrorCopy } from './copy.js';
import { createErrorCopy } from './create-organizer-form.svelte.js';

const held = new AppError({
	kind: 'forbidden',
	status: 403,
	code: 'agreements_required',
	message: 'Accept the updated terms at the top of the page, then try again.',
	fields: {}
});

describe('organizer copy for a 403 agreements_required', () => {
	it('points to the notice when creating an organizer', () => {
		expect(createErrorCopy(held)).toEqual({ field: '', form: held.message });
	});

	it.each(['create', 'edit', 'delete'] as const)(
		'points to the notice on an Event %s',
		(action) => {
			expect(eventErrorCopy(held, action)).toMatchObject({
				message: held.message,
				twoFactorLink: false
			});
		}
	);
});
