/**
 * Who the mock lets link an account: the backend's `shares_with_partners`
 * (`apps/players/sharing.py`). An active account and a stored birth date of 13 or more. A player
 * aged 13 to 17 links like an adult. Made-up players only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LINK_HANDLES, MINOR_PLAYER, PLAYERS } from './fixtures';
import { createMockStore } from './store';

const HANDLE = LINK_HANDLES.platform;
const NOT_SHAREABLE = {
	ok: false,
	kind: 'not_allowed',
	message: 'This OPEN player profile cannot be linked to a partner app.'
};

/** The minor's answer on a day when they are `age`, born in January. */
function approveAt(age: number) {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(`${MINOR_PLAYER.birthYear + age}-06-15T12:00:00Z`);
	return createMockStore().approveLink(HANDLE, MINOR_PLAYER.accountEmail);
}

afterEach(() => vi.useRealTimers());

describe('approveLink', () => {
	it.each([13, 15, 17, 18])('lets a player aged %i link their account', (age) => {
		expect(approveAt(age)).toMatchObject({ ok: true });
	});

	it('refuses a player under 13', () => {
		expect(approveAt(12)).toEqual(NOT_SHAREABLE);
	});

	it.each(['birthYear', 'birthMonth'] as const)('refuses a player with no %s', (field) => {
		const store = createMockStore();
		store.playerByCode(PLAYERS[0].code)![field] = null;
		expect(store.approveLink(HANDLE, PLAYERS[0].accountEmail)).toEqual(NOT_SHAREABLE);
	});

	it('refuses an account that is not active', () => {
		const saul = PLAYERS.find((p) => p.key === 'saul')!;
		expect(createMockStore().approveLink(HANDLE, saul.accountEmail)).toEqual(NOT_SHAREABLE);
	});
});
