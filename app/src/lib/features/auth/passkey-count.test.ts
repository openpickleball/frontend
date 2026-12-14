/** The Passkeys row on Password and security says how many the account has (frontend#574). */
import { describe, expect, it } from 'vitest';
import { passkeyCount } from './passkey-count';

describe('passkeyCount', () => {
	it('says nothing while unknown', () => {
		expect(passkeyCount(null)).toBeNull();
	});

	it.each([
		[0, 'None'],
		[1, '1 passkey'],
		[2, '2 passkeys'],
		[11, '11 passkeys']
	])('says the number: %i', (passkeys, text) => {
		expect(passkeyCount(passkeys)).toBe(text);
	});
});
