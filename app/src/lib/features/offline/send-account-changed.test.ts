/** A waiting match stays for its own player when another account turns out to be signed in. */
import { expect, it } from 'vitest';
import { accountChanged } from '#lib/api/index.js';
import { outcomeOf } from './send';

it('keeps the match, and does not mark it refused', () => {
	expect(outcomeOf(accountChanged())).toEqual({ kind: 'stopped' });
});
