/**
 * "Try again" on a player page reads nothing while a sign out is under way or not confirmed
 * (frontend#652), and works again once the player turns out to be signed in. Made-up values only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { myCode } from './my-code.svelte.js';
import { pageOwner, type PageOwner } from './page-owner.svelte.js';
import { fetchMyPlayer } from './services.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	fetchMyPlayer: vi.fn()
}));

const CODE = PLAYERS[0].code;

let owner: PageOwner;
let stop: () => void;
beforeEach(async () => {
	const error = { kind: 'server', status: 500, code: 'x', message: '', fields: {} } as const;
	vi.mocked(fetchMyPlayer).mockReset().mockRejectedValue(new AppError(error));
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	stop = $effect.root(() => {
		owner = pageOwner({ code: () => CODE, asked: () => false });
	});
	flushSync();
	await vi.waitFor(() => expect(owner.status).toBe('failed'));
	vi.mocked(fetchMyPlayer).mockReset().mockResolvedValue('none');
});
afterEach(() => {
	stop();
	myCode.reset();
	session.reset();
});

it('waits for a sign out, and reads when the player is still there', async () => {
	session.beginSignOut();
	flushSync();
	await owner.retry();
	expect(fetchMyPlayer).not.toHaveBeenCalled();
	// The page still offers Try again.
	expect(owner.status).toBe('failed');
	session.endSignOut();
	flushSync();
	await owner.retry();
	expect(fetchMyPlayer).toHaveBeenCalledOnce();
	expect(owner.status).toBe('ready');
});

it('reads nothing after a sign out that was not confirmed', async () => {
	session.markSignOutUnconfirmed();
	flushSync();
	vi.mocked(fetchMyPlayer).mockClear();
	await owner.retry();
	expect(fetchMyPlayer).not.toHaveBeenCalled();
});
