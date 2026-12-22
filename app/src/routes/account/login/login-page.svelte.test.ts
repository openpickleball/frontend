import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	agreements,
	goAfterSignIn,
	loadAccountState,
	loadPasskeyOffer,
	session
} from '#lib/features/auth/index.js';
import Page from './+page.svelte';

const real = await vi.importActual<typeof import('#lib/features/auth/index.js')>(
	'#lib/features/auth/index.js'
);
const offer = await real.loadPasskeyOffer();

vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/account/login') } }));

vi.mock('#lib/features/auth/index.js', async (original) => ({
	...(await original<typeof import('#lib/features/auth/index.js')>()),
	loadAccountState: vi.fn(),
	goAfterSignIn: vi.fn(),
	loadPasskeyOffer: vi.fn(),
	passkeysSupported: () => true,
	LoginForm: (await import('./login-form-stub.svelte')).default
}));

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'nopasskey@example.com' });
	session.passkeyOffer = true;
	vi.mocked(loadPasskeyOffer).mockResolvedValue(offer);
	vi.mocked(loadAccountState).mockImplementation(async () => {
		session.passkeys = 0;
	});
});

afterEach(() => {
	vi.resetAllMocks();
	session.reset();
	agreements.reset();
});

describe('the sign-in page after a sign-in', () => {
	it('shows the passkey step, and moves focus to its heading', async () => {
		const screen = await render(Page);
		await screen.getByRole('button', { name: 'Made-up sign in' }).click();
		const heading = screen.getByRole('heading', { level: 1, name: 'Sign in faster next time' });
		await expect.element(heading).toHaveFocus();
		expect(goAfterSignIn).not.toHaveBeenCalled();
	});

	it('goes on to the page at once when the account has a passkey', async () => {
		vi.mocked(loadAccountState).mockImplementation(async () => {
			session.passkeys = 1;
		});
		const screen = await render(Page);
		await screen.getByRole('button', { name: 'Made-up sign in' }).click();
		await vi.waitFor(() => expect(goAfterSignIn).toHaveBeenCalledOnce());
	});

	it('goes on with no step when the account state cannot be read', async () => {
		vi.mocked(loadAccountState).mockRejectedValue(new Error('offline'));
		const screen = await render(Page);
		await screen.getByRole('button', { name: 'Made-up sign in' }).click();
		await vi.waitFor(() => expect(goAfterSignIn).toHaveBeenCalledOnce());
		expect(screen.getByRole('heading', { name: 'Sign in faster next time' }).query()).toBeNull();
	});

	it('goes on with no step when the code of the step cannot be loaded', async () => {
		vi.mocked(loadPasskeyOffer).mockRejectedValue(new TypeError('Failed to fetch'));
		const screen = await render(Page);
		await screen.getByRole('button', { name: 'Made-up sign in' }).click();
		await vi.waitFor(() => expect(goAfterSignIn).toHaveBeenCalledOnce());
		expect(screen.getByRole('heading', { name: 'Sign in faster next time' }).query()).toBeNull();
	});
});
