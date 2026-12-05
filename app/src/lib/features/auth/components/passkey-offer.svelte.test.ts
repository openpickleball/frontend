import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { agreements } from '../agreements.svelte.js';
import { addPasskey } from '../passkeys.js';
import { ReauthCancelled } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import { passkeysSupported } from '../webauthn.js';
import PasskeyOffer from './passkey-offer.svelte';

vi.mock('../passkeys.js', () => ({ PASSKEY_NAME_MAX: 100, addPasskey: vi.fn() }));

vi.mock('../webauthn.js', async (original) => ({
	...(await original<typeof import('../webauthn.js')>()),
	passkeysSupported: vi.fn()
}));

const OFFER = { name: 'Add a passkey' };

/** Signed in just now, with no passkey: the offer's state after a password sign-in. */
function signedInWithNoPasskey() {
	session.apply({ status: 'signed_in', email: 'nopasskey@example.com' });
	session.passkeys = 0;
	session.passkeyOffer = true;
}

beforeEach(() => {
	vi.mocked(passkeysSupported).mockReturnValue(true);
	signedInWithNoPasskey();
});

afterEach(() => {
	vi.resetAllMocks();
	session.reset();
	agreements.reset();
});

describe('PasskeyOffer', () => {
	it('offers a passkey after a sign-in, in a region that is not a dialog', async () => {
		const screen = await render(PasskeyOffer);
		const region = screen.getByRole('region', OFFER);
		await expect.element(region).toBeVisible();
		await expect.element(region.getByText(/fingerprint, face or screen lock/)).toBeVisible();
		expect(screen.getByRole('dialog').query()).toBeNull();
		await expect.element(screen.getByRole('button', OFFER)).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Not now' })).toBeVisible();
	});

	it('shows nothing until the account is known to have no passkey', async () => {
		session.passkeys = null;
		const screen = await render(PasskeyOffer);
		expect(screen.getByRole('region', OFFER).query()).toBeNull();
		session.passkeys = 0;
		await expect.element(screen.getByRole('region', OFFER)).toBeVisible();
	});

	it('shows nothing to an account that has a passkey', async () => {
		session.passkeys = 1;
		const screen = await render(PasskeyOffer);
		expect(screen.container.textContent).toBe('');
	});

	it('shows nothing where the browser has no passkeys', async () => {
		vi.mocked(passkeysSupported).mockReturnValue(false);
		const screen = await render(PasskeyOffer);
		expect(screen.container.textContent).toBe('');
	});

	it('shows nothing while the agreements notice holds the account', async () => {
		agreements.status = 'held';
		const screen = await render(PasskeyOffer);
		expect(screen.container.textContent).toBe('');
	});

	it('goes away on Not now, until the next sign-in', async () => {
		const screen = await render(PasskeyOffer);
		await screen.getByRole('button', { name: 'Not now' }).click();
		await expect.element(screen.getByRole('region', OFFER)).not.toBeInTheDocument();
		expect(session.passkeyOffer).toBe(false);
	});

	it('goes away when the player signs out', async () => {
		const screen = await render(PasskeyOffer);
		await expect.element(screen.getByRole('region', OFFER)).toBeVisible();
		session.reset();
		await expect.element(screen.getByRole('region', OFFER)).not.toBeInTheDocument();
	});

	it('adds a passkey with the default name, then says so and offers Done', async () => {
		vi.mocked(addPasskey).mockImplementation(async () => {
			session.passkeys = 1;
			session.passkeyOffer = false;
			return { codes: null, codesUnread: false };
		});
		const screen = await render(PasskeyOffer);
		await screen.getByRole('button', OFFER).click();
		await expect.element(screen.getByText('Your passkey was added.')).toBeVisible();
		expect(addPasskey).toHaveBeenCalledWith('');
		const done = screen.getByRole('button', { name: 'Done' });
		await expect.element(done).toHaveFocus();
		await done.click();
		expect(screen.container.textContent).toBe('');
	});

	it('shows the recovery codes the first passkey made', async () => {
		vi.mocked(addPasskey).mockImplementation(async () => {
			session.passkeys = 1;
			session.passkeyOffer = false;
			return { codes: ['made0001', 'made0002'], codesUnread: false };
		});
		const screen = await render(PasskeyOffer);
		await screen.getByRole('button', OFFER).click();
		const codes = screen.getByRole('list', { name: 'Recovery codes' });
		await expect.element(codes).toBeVisible();
		await expect.element(codes.getByText('made0001')).toBeVisible();
	});

	it('says no passkey was used on a cancel, and keeps the offer', async () => {
		vi.mocked(addPasskey).mockRejectedValue(new DOMException('x', 'NotAllowedError'));
		const screen = await render(PasskeyOffer);
		await screen.getByRole('button', OFFER).click();
		await expect.element(screen.getByText('No passkey was used.')).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Not now' })).toBeVisible();
	});

	it('says nothing when the player closes the confirm prompt', async () => {
		vi.mocked(addPasskey).mockRejectedValue(new ReauthCancelled());
		const screen = await render(PasskeyOffer);
		await screen.getByRole('button', OFFER).click();
		await vi.waitFor(() => expect(addPasskey).toHaveBeenCalled());
		expect(screen.container.querySelector('[role="alert"]')).toBeNull();
	});

	it('works by keyboard and fits 320px', async () => {
		await page.viewport(320, 800);
		const screen = await render(PasskeyOffer);
		await expect.element(screen.getByRole('button', OFFER)).toBeVisible();
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.tab();
		await expect.element(screen.getByRole('button', OFFER)).toHaveFocus();
		await userEvent.tab();
		await expect.element(screen.getByRole('button', { name: 'Not now' })).toHaveFocus();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
	});
});
