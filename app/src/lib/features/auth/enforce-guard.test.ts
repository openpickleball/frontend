/** The guard asks the session about an unconfirmed sign out (frontend#652). Made-up values only. */
import { beforeEach, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { bootstrap } from './services';
import { enforceGuard, session } from './index';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	bootstrap: vi.fn(async () => {})
}));

/** Where the guard sends a visit, or null. */
async function sentTo(pathname: string): Promise<string | null> {
	try {
		await enforceGuard({ pathname, search: '' });
		return null;
	} catch (cause) {
		if (isRedirect(cause)) return cause.location;
		throw cause;
	}
}

beforeEach(() => {
	session.reset();
	vi.mocked(bootstrap).mockClear();
});

it('keeps every page at the sign-out page until a sign out is confirmed', async () => {
	session.markSignOutUnconfirmed();
	expect(await sentTo('/account/login')).toBe('/account/sign-out');
	expect(await sentTo('/players')).toBe('/account/sign-out');
	expect(await sentTo('/account/sign-out')).toBeNull();
	session.apply({ status: 'signed_out' });
	expect(await sentTo('/account/sign-out')).toBe('/account/login');
	expect(await sentTo('/players')).toBeNull();
});

it('leaves the sign-out page open after a reload, signed in or with no answer', async () => {
	expect(session.status).toBe('unknown');
	expect(await sentTo('/account/sign-out')).toBeNull();
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	expect(await sentTo('/account/sign-out')).toBeNull();
});
