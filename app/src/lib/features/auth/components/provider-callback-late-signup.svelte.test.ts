/**
 * A return sent twice (frontend#766): the first one can leave a sign-up that waits for its details,
 * after this page opened with `error=unknown`. Go to sign in then shows that sign-up, because Sign in
 * has no way to it. Made-up data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { pendingProviderEmail } from '../provider-sign-in.js';
import { refreshSession } from '../services.js';
import { session, type SessionState } from '../session.svelte.js';
import ProviderCallback from './provider-callback.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));
vi.mock('../services.js', () => ({
	bootstrap: vi.fn(),
	checkSignupAge: vi.fn(),
	refreshSession: vi.fn()
}));
vi.mock('../provider-sign-in.js', async (original) => ({
	...(await original<typeof import('../provider-sign-in.js')>()),
	pendingProviderEmail: vi.fn()
}));

const providerSignup = { id: 'made-up', name: 'Made Up Provider' };
const inPlace = { replaceState: true };

beforeEach(() => {
	vi.mocked(goto).mockReset().mockResolvedValue(undefined);
	vi.mocked(pendingProviderEmail)
		.mockReset()
		.mockResolvedValue({ email: 'tamsin.vale@example.com', verified: true });
	vi.mocked(refreshSession).mockReset();
	session.reset();
	session.apply({ status: 'signed_out' });
});
afterEach(() => session.reset());

/** Press Go to sign in, with `state` as what the backend says by then. */
async function press(state: SessionState, query: Record<string, string>) {
	vi.mocked(refreshSession).mockImplementation(async () => {
		session.apply(state);
		return state;
	});
	const screen = await render(ProviderCallback, { search: new URLSearchParams(query) });
	// The router gives the page its new address.
	vi.mocked(goto).mockImplementation(async (to) => {
		const { pathname, searchParams } = new URL(String(to), location.origin);
		if (pathname === '/account/provider/callback') await screen.rerender({ search: searchParams });
	});
	await screen.getByRole('link', { name: 'Go to sign in' }).click();
	await vi.waitFor(() => expect(goto).toHaveBeenCalled());
	return screen;
}

describe('a sign-up that waits by the time Go to sign in is pressed', () => {
	it.each<[string, SessionState]>([
		['alone', { status: 'signed_out', providerSignup }],
		['beside an older code', { status: 'pending_mfa', types: ['totp'], providerSignup }],
		['beside an older email', { status: 'pending_verification', providerSignup }]
	])('shows, in place of the error: %s', async (_, state) => {
		const screen = await press(state, { error: 'unknown' });
		expect(vi.mocked(goto).mock.calls).toEqual([['/account/provider/callback', inPlace]]);
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Finish creating your account' }))
			.toBeVisible();
	});

	it('keeps next when there is one', async () => {
		const state = { status: 'signed_out', providerSignup } as const;
		await press(state, { error: 'unknown', error_process: 'login', next: '/matches' });
		expect(vi.mocked(goto).mock.calls).toEqual([
			['/account/provider/callback?next=%2Fmatches', inPlace]
		]);
	});
});

it.each<[string, SessionState, string]>([
	['signed in', { status: 'signed_in', email: 'tamsin.vale@example.com' }, '/'],
	['a code', { status: 'pending_mfa', types: ['totp'] }, '/account/login'],
	['an email to verify', { status: 'pending_verification' }, '/account/login']
])('goes on as before for %s', async (_, state, to) => {
	await press(state, { error: 'unknown' });
	expect(vi.mocked(goto).mock.calls).toEqual([[to, inPlace]]);
});
