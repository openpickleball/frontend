/**
 * Verifier finding on frontend#440 (criterion 15): when the player ends the offer with Not now
 * or Done, focus moves to what comes after it, not to the top of the page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { agreements } from '../agreements.svelte.js';
import { addPasskey } from '../passkeys.js';
import { session } from '../session.svelte.js';
import { passkeysSupported } from '../webauthn.js';
import PasskeyOffer from './passkey-offer.svelte';

vi.mock('../passkeys.js', () => ({ PASSKEY_NAME_MAX: 100, addPasskey: vi.fn() }));

vi.mock('../webauthn.js', async (original) => ({
	...(await original<typeof import('../webauthn.js')>()),
	passkeysSupported: vi.fn()
}));

let after: HTMLButtonElement;

beforeEach(() => {
	vi.mocked(passkeysSupported).mockReturnValue(true);
	session.apply({ status: 'signed_in', email: 'nopasskey@example.com' });
	session.passkeys = 0;
	session.passkeyOffer = true;
});

afterEach(() => {
	after?.remove();
	vi.resetAllMocks();
	session.reset();
	agreements.reset();
});

/** The offer, then the page's first control after it. */
async function offerThenPage() {
	const screen = await render(PasskeyOffer);
	after = document.createElement('button');
	after.textContent = 'Made-up page control';
	screen.container.after(after);
	return screen;
}

describe('PasskeyOffer focus when it goes', () => {
	it('moves to the next control after Not now', async () => {
		const screen = await offerThenPage();
		(screen.getByRole('button', { name: 'Not now' }).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect
			.element(screen.getByRole('region', { name: 'Add a passkey' }))
			.not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Made-up page control' })).toHaveFocus();
	});

	it('moves to the next control after Done', async () => {
		vi.mocked(addPasskey).mockResolvedValue({ codes: null, codesUnread: false });
		const screen = await offerThenPage();
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		const done = screen.getByRole('button', { name: 'Done' });
		await expect.element(done).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await expect.element(done).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Made-up page control' })).toHaveFocus();
	});
});
