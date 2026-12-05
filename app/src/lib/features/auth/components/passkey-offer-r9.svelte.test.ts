/**
 * Round 9 review of frontend#440 for the offer: Not now does nothing while the add runs (K1),
 * focus after the offer skips controls that can't take it (K2), and the add's hold and result
 * belong to the account it started for (K3).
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

let added: HTMLElement[] = [];

beforeEach(() => {
	vi.mocked(passkeysSupported).mockReturnValue(true);
	session.apply({ status: 'signed_in', email: 'nopasskey@example.com' });
	session.passkeys = 0;
	session.passkeyOffer = true;
});

afterEach(() => {
	for (const element of added) element.remove();
	added = [];
	vi.resetAllMocks();
	session.reset();
	agreements.reset();
});

/** The offer, then `html` as the page after it. */
async function offerThen(html: string) {
	const screen = await render(PasskeyOffer);
	const after = document.createElement('div');
	after.innerHTML = html;
	screen.container.after(after);
	added.push(after);
	return screen;
}

async function notNow(screen: Awaited<ReturnType<typeof offerThen>>) {
	(screen.getByRole('button', { name: 'Not now' }).element() as HTMLElement).focus();
	await userEvent.keyboard('{Enter}');
	await expect
		.element(screen.getByRole('region', { name: 'Add a passkey' }))
		.not.toBeInTheDocument();
}

const A = 'nopasskey@example.com';
const B = 'made-up-b@example.com';

describe('K1: Not now while the add runs', () => {
	it('is held and does nothing', async () => {
		vi.mocked(addPasskey).mockImplementation(() => new Promise(() => undefined));
		const screen = await render(PasskeyOffer);
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		const notNow = screen.getByRole('button', { name: 'Not now' });
		await expect.element(notNow).toHaveAttribute('aria-disabled', 'true');
		(notNow.element() as HTMLElement).click();
		await new Promise((done) => setTimeout(done, 50));
		expect(session.passkeyOffer).toBe(true);
	});
});

describe('K2: controls that cannot take focus', () => {
	it('are skipped: disabled, in a disabled fieldset, or not visible', async () => {
		const screen = await offerThen(`
			<button disabled tabindex="0">Made-up disabled</button>
			<fieldset disabled><button>Made-up in fieldset</button></fieldset>
			<button style="visibility: hidden">Made-up invisible</button>
			<button>Made-up next control</button>`);
		await notNow(screen);
		await expect.element(page.getByRole('button', { name: 'Made-up next control' })).toHaveFocus();
	});
});

describe('K3: the add belongs to the account it started for', () => {
	it('drops the hold when another account signs in while it runs, and never shows its result', async () => {
		let finish: () => void = () => undefined;
		vi.mocked(addPasskey).mockImplementation(async () => {
			session.passkeyOffer = false;
			await new Promise<void>((done) => (finish = done));
			return { codes: null, codesUnread: false };
		});
		const screen = await render(PasskeyOffer);
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		session.apply({ status: 'signed_in', email: B });
		await expect
			.element(screen.getByRole('region', { name: 'Add a passkey' }))
			.not.toBeInTheDocument();
		session.apply({ status: 'signed_in', email: A });
		finish();
		await new Promise((done) => setTimeout(done, 100));
		expect(screen.getByRole('region', { name: 'Passkey added' }).query()).toBeNull();
		expect(screen.getByRole('region', { name: 'Add a passkey' }).query()).toBeNull();
	});

	it('drops a shown result when the account changes, and does not bring it back', async () => {
		vi.mocked(addPasskey).mockResolvedValue({ codes: null, codesUnread: false });
		const screen = await render(PasskeyOffer);
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		await expect.element(screen.getByRole('region', { name: 'Passkey added' })).toBeVisible();
		session.apply({ status: 'signed_in', email: B });
		await expect
			.element(screen.getByRole('region', { name: 'Passkey added' }))
			.not.toBeInTheDocument();
		session.apply({ status: 'signed_in', email: A });
		await new Promise((done) => setTimeout(done, 100));
		expect(screen.getByRole('region', { name: 'Passkey added' }).query()).toBeNull();
	});
});
