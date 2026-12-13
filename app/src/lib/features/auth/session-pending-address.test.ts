/**
 * Whose address the session keeps while a verification is pending (frontend#277). Sign in names it
 * in "We sent a link to", so an account that was signed in here must not leave its own behind: the
 * pending one can be another account's, from another tab. Made-up addresses only.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { session } from './session.svelte.js';

const OLD = 'player@example.com';
const NEW = 'new@example.com';

afterEach(() => session.reset());

describe('the address of a pending verification', () => {
	it('is not the address of the account that was signed in here', () => {
		session.apply({ status: 'signed_in', email: OLD });
		session.apply({ status: 'pending_verification' });
		expect(session.status).toBe('pending_verification');
		expect(session.email).toBeNull();
	});

	it('stays unknown when the session is read again', () => {
		session.apply({ status: 'signed_in', email: OLD });
		session.apply({ status: 'pending_verification' });
		session.apply({ status: 'pending_verification' });
		expect(session.email).toBeNull();
	});

	it('is the typed one, also after a signed-in account', () => {
		session.apply({ status: 'signed_in', email: OLD });
		session.apply({ status: 'pending_verification' }, NEW);
		expect(session.email).toBe(NEW);
	});

	it('stays the typed one when the session is read again', () => {
		session.apply({ status: 'pending_verification' }, NEW);
		session.apply({ status: 'pending_verification' });
		expect(session.email).toBe(NEW);
	});

	it('is unknown after a signed-out session', () => {
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'pending_verification' });
		expect(session.email).toBeNull();
	});
});
