/**
 * A player page does not read whose it is while a sign out is under way or not confirmed
 * (frontend#652): the sign out clears the known code, and a read would bring the player back. It
 * looks again if the player is still signed in. Made-up values only.
 */
import { flushSync } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { session } from '#lib/features/auth/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { myCode } from './my-code.svelte.js';
import { pageOwner } from './page-owner.svelte.js';
import { fetchMyPlayer } from './services.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	fetchMyPlayer: vi.fn(async () => 'none')
}));

const CODE = PLAYERS[0].code;
const EMAIL = 'quill@example.com';

let stop: () => void;
beforeEach(() => {
	vi.mocked(fetchMyPlayer).mockClear();
	session.apply({ status: 'signed_in', email: EMAIL });
	myCode.status = 'ready';
	myCode.code = CODE as typeof myCode.code;
	stop = $effect.root(() => void pageOwner({ code: () => CODE, asked: () => false }));
	flushSync();
});
afterEach(() => {
	stop();
	myCode.reset();
	session.reset();
});

it('waits for a sign out, and looks again when the player is still there', () => {
	session.beginSignOut();
	myCode.reset();
	flushSync();
	expect(fetchMyPlayer).not.toHaveBeenCalled();
	session.endSignOut();
	flushSync();
	expect(fetchMyPlayer).toHaveBeenCalledOnce();
});

it('reads nothing after a sign out that was not confirmed', () => {
	session.beginSignOut();
	myCode.reset();
	session.markSignOutUnconfirmed();
	session.endSignOut();
	flushSync();
	expect(fetchMyPlayer).not.toHaveBeenCalled();
});
