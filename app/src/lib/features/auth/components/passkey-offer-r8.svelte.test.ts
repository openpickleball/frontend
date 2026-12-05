/**
 * Round 8 review of frontend#440 for the offer: focus after Not now skips controls Tab never
 * stops on (J1) and text fields that would open a phone's keyboard (J2), and the callout stays
 * on screen while its add finishes (J3).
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

describe('J1: controls Tab never stops on', () => {
	it('are skipped: a roving -1 tab stop, a hidden one and an inert one', async () => {
		const screen = await offerThen(`
			<button tabindex="-1">Made-up roving pill</button>
			<button hidden>Made-up hidden</button>
			<div inert><button>Made-up inert</button></div>
			<button>Made-up next control</button>`);
		await notNow(screen);
		await expect.element(page.getByRole('button', { name: 'Made-up next control' })).toHaveFocus();
	});
});

describe('J2: text fields', () => {
	it('are skipped, so no on-screen keyboard opens', async () => {
		const screen = await offerThen(`
			<input type="search" aria-label="Made-up search" />
			<textarea aria-label="Made-up notes"></textarea>
			<select aria-label="Made-up choice"><option>One</option></select>
			<div contenteditable="true" tabindex="0" aria-label="Made-up editor"></div>
			<input type="checkbox" aria-label="Made-up box" />`);
		await notNow(screen);
		await expect.element(page.getByRole('checkbox', { name: 'Made-up box' })).toHaveFocus();
	});
});

describe('J3: the callout while its add finishes', () => {
	it('stays on screen and keeps focus until Done takes it', async () => {
		let finish: () => void = () => undefined;
		vi.mocked(addPasskey).mockImplementation(async () => {
			// As `addPasskey` does: the offer is cleared before the account and the codes are read.
			session.passkeyOffer = false;
			session.passkeys = 1;
			await new Promise<void>((done) => (finish = done));
			return { codes: null, codesUnread: false };
		});
		const screen = await render(PasskeyOffer);
		const add = screen.getByRole('button', { name: 'Add a passkey' });
		(add.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await new Promise((done) => setTimeout(done, 100));
		await expect.element(screen.getByRole('region', { name: 'Add a passkey' })).toBeVisible();
		expect(document.activeElement).toBe(add.element());
		finish();
		await expect.element(screen.getByRole('button', { name: 'Done' })).toHaveFocus();
	});
});
