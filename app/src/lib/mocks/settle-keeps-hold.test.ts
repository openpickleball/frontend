/**
 * Settling a dispute as confirmed does not end a possible duplicate hold (backend
 * `resolve_match_dispute`): the match is confirmed and still doesn't count, until both matches of
 * the hold are vouched for. The mock keeps the hold too.
 */
import { expect, it } from 'vitest';
import { buildCode } from '../domain/codes';
import { EVENT_MATCH, MANAGER_EMAIL } from './fixtures';
import { createMockStore } from './store';

it('keeps the hold of a match whose dispute is settled as confirmed', () => {
	const store = createMockStore();
	const match = store.matchByCode(buildCode('match', EVENT_MATCH))!;
	match.hold = { vouched: [], otherVouched: false };
	expect(store.resolveDispute(MANAGER_EMAIL, match.code, 'confirmed').ok).toBe(true);
	expect(match.status).toBe('confirmed');
	expect(match.hold).toEqual({ vouched: [], otherVouched: false });
});
