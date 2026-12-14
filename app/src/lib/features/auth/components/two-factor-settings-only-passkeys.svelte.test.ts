/**
 * The Passkeys page (frontend#574): `TwoFactorSettings` with `only="passkeys"`. It shows the
 * passkeys and no authenticator app, never asks for a setup key, shows recovery codes only when
 * they were just made, and keeps what the two-factor page does after a change.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toAppError } from '#lib/api/index.js';
import { addPasskey, removePasskey, renamePasskey } from '../passkeys.js';
import { ReauthCancelled, reauthPrompt } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import {
	getTotpSetup,
	listAuthenticators,
	regenerateRecoveryCodes,
	type Authenticators,
	type Passkey
} from '../two-factor.js';
import { passkeysSupported } from '../webauthn.js';
import TwoFactorSettings from './two-factor-settings.svelte';

vi.mock('../two-factor.js', () => ({
	activateTotp: vi.fn(),
	deactivateTotp: vi.fn(),
	getRecoveryCodes: vi.fn(),
	getTotpSetup: vi.fn(),
	listAuthenticators: vi.fn(),
	regenerateRecoveryCodes: vi.fn()
}));

vi.mock('../passkeys.js', () => ({
	PASSKEY_NAME_MAX: 100,
	addPasskey: vi.fn(),
	removePasskey: vi.fn(),
	renamePasskey: vi.fn()
}));

vi.mock('../webauthn.js', async (original) => ({
	...(await original<typeof import('../webauthn.js')>()),
	passkeysSupported: vi.fn()
}));

const passkey = (id: string, name: string): Passkey => ({
	id,
	name,
	createdAt: new Date('2026-11-01T12:00:00Z'),
	lastUsedAt: null
});
const PHONE = passkey('pk-made-up-1', 'Made-up phone');
const TABLET = passkey('pk-made-up-2', 'Made-up tablet');
const CODES = { total: 10, unused: 10 };
const TOTP = { createdAt: new Date('2026-10-01T12:00:00Z') };
const NOTHING: Authenticators = { totp: null, recoveryCodes: null, passkeys: [] };
const ONE: Authenticators = { totp: null, recoveryCodes: CODES, passkeys: [PHONE] };
const FIRST_NOTE = /don't need to turn on two-factor authentication first/;

/** The page reads `list` from now on, and the session hears of it, as the real call does. */
function serve(list: Authenticators) {
	vi.mocked(listAuthenticators).mockImplementation(async () => {
		session.totp = list.totp !== null;
		session.passkeys = list.passkeys.length;
		session.mfaEnrolled = list.totp !== null || list.passkeys.length > 0;
		return list;
	});
}
const failReads = () =>
	vi
		.mocked(listAuthenticators)
		.mockRejectedValue(toAppError({}, new Response(null, { status: 500 })));

const renderPage = () => render(TwoFactorSettings, { only: 'passkeys' });
const section = () => page.getByRole('region', { name: 'Your passkeys' });
const codesSection = () => page.getByRole('region', { name: 'Recovery codes' });
const named = (name: string) => section().getByText(name, { exact: true }).first();
const addButton = () => section().getByRole('button', { name: 'Add a passkey' });
const settle = () => new Promise((done) => setTimeout(done, 200));

async function removeNamed(name: string) {
	await section()
		.getByRole('button', { name: `Remove ${name}` })
		.click();
	await page.getByRole('button', { name: 'Remove passkey' }).click();
}

async function announced(text: string) {
	const message = page.getByText(text, { exact: true });
	await expect.element(message).toBeInTheDocument();
	expect(message.element().closest('[role="status"]')).not.toBeNull();
}

let title: HTMLElement;

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'made-up-a@example.com' });
	vi.mocked(passkeysSupported).mockReturnValue(true);
	// The page's title, as `SettingsPage` renders it: focusable from script.
	title = document.createElement('h1');
	title.tabIndex = -1;
	title.textContent = 'Passkeys';
	document.body.prepend(title);
});

afterEach(() => {
	title.remove();
	vi.resetAllMocks();
	reauthPrompt.settle(false);
	session.reset();
});

describe('what the Passkeys page shows', () => {
	it.each([
		['nothing', NOTHING],
		['a passkey', ONE],
		['an app', { totp: TOTP, recoveryCodes: CODES, passkeys: [] }],
		['an app and a passkey', { ...ONE, totp: TOTP }]
	])('has only the passkeys for an account with %s', async (_, list) => {
		serve(list);
		const screen = await renderPage();
		await expect.element(section()).toBeVisible();
		await settle();
		const headings = [...screen.container.querySelectorAll('h2')].map((h) => h.textContent?.trim());
		expect(headings).toEqual(['Your passkeys']);
		// Each read of the setup makes a new key in the session, which this page does not show.
		expect(getTotpSetup).not.toHaveBeenCalled();
	});

	it('says two-factor does not have to be on first, for an account with no method', async () => {
		serve(NOTHING);
		await renderPage();
		await expect.element(section().getByText(FIRST_NOTE)).toBeVisible();
	});

	it.each([
		['a passkey', ONE],
		['an app', { totp: TOTP, recoveryCodes: CODES, passkeys: [] }]
	])('says nothing of that for an account with %s', async (_, list) => {
		serve(list);
		await renderPage();
		await expect.element(section()).toBeVisible();
		expect(page.getByText(FIRST_NOTE).query()).toBeNull();
	});
});

describe('loading and errors speak of passkeys', () => {
	it('while loading', async () => {
		vi.mocked(listAuthenticators).mockImplementation(() => new Promise(() => undefined));
		const screen = await renderPage();
		await expect.element(page.getByText('Loading your passkeys…')).toBeInTheDocument();
		expect(screen.container.textContent).not.toContain('two-factor');
	});

	it('when the read fails, and Try again reads it', async () => {
		failReads();
		const screen = await renderPage();
		await expect.element(page.getByText(/We can't load your passkeys right now/)).toBeVisible();
		expect(screen.container.textContent).not.toContain('two-factor');
		serve(ONE);
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(named('Made-up phone')).toBeVisible();
	});

	it('when the read after a change fails, and keeps the page', async () => {
		serve({ ...ONE, passkeys: [PHONE, TABLET] });
		vi.mocked(renamePasskey).mockImplementation(async () => {
			failReads();
		});
		await renderPage();
		await section().getByRole('button', { name: 'Rename Made-up phone' }).click();
		await page.getByRole('button', { name: 'Save' }).click();
		await expect.element(page.getByText(/We couldn't refresh your passkeys/)).toBeVisible();
		await expect.element(named('Made-up tablet')).toBeVisible();
	});
});

describe('adding a passkey', () => {
	it('shows the codes a first passkey made, drops the note, and keeps focus on Add', async () => {
		serve(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			serve(ONE);
			return { codes: ['made0001', 'made0002'], codesUnread: false };
		});
		await renderPage();
		await addButton().click();
		await expect.element(named('Made-up phone')).toBeVisible();
		await expect.element(codesSection().getByText('made0001')).toBeVisible();
		await announced('Passkey added');
		await expect.element(addButton()).toHaveFocus();
		expect(page.getByText(FIRST_NOTE).query()).toBeNull();
		expect(getTotpSetup).not.toHaveBeenCalled();
	});

	it('drops the note when the page could not be read after the add', async () => {
		serve(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			session.mfaEnrolled = true;
			failReads();
			return { codes: ['made0001'], codesUnread: false };
		});
		await renderPage();
		await expect.element(section().getByText(FIRST_NOTE)).toBeVisible();
		await addButton().click();
		await expect.element(page.getByText('made0001')).toBeVisible();
		expect(page.getByText(FIRST_NOTE).query()).toBeNull();
	});

	it('offers new codes when the made ones could not be read, and keeps focus on the button', async () => {
		serve(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			serve(ONE);
			return { codes: null, codesUnread: true };
		});
		vi.mocked(regenerateRecoveryCodes).mockResolvedValue({
			codes: ['made0003'],
			...CODES
		} as Awaited<ReturnType<typeof regenerateRecoveryCodes>>);
		await renderPage();
		await addButton().click();
		await expect
			.element(codesSection().getByText(/couldn't show your recovery codes/))
			.toBeVisible();
		const again = codesSection().getByRole('button', { name: 'Make new recovery codes' });
		await again.click();
		await expect.element(codesSection().getByText('made0003')).toBeVisible();
		await settle();
		expect(page.getByText(/couldn't show your recovery codes/).query()).toBeNull();
		await expect.element(again).toHaveFocus();
	});

	it('offers new codes even when the page could not be read after the add', async () => {
		serve(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			failReads();
			return { codes: null, codesUnread: true };
		});
		await renderPage();
		await addButton().click();
		await expect
			.element(codesSection().getByRole('button', { name: 'Make new recovery codes' }))
			.toBeVisible();
	});

	it('shows no codes from an add that ended in another account', async () => {
		serve(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			session.apply({ status: 'signed_in', email: 'made-up-b@example.com' });
			return { codes: ['made0001'], codesUnread: false };
		});
		await renderPage();
		await addButton().click();
		await settle();
		expect(page.getByText('made0001').query()).toBeNull();
	});
});

describe('removing a passkey', () => {
	it('clears the shown codes with the last one', async () => {
		serve(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			serve(ONE);
			return { codes: ['made0001'], codesUnread: false };
		});
		vi.mocked(removePasskey).mockImplementation(async () => serve(NOTHING));
		await renderPage();
		await addButton().click();
		await expect.element(codesSection()).toBeVisible();
		await section().getByRole('button', { name: 'Remove Made-up phone' }).click();
		const dialog = page.getByRole('alertdialog');
		await expect.element(dialog).toBeVisible();
		expect(dialog.element().textContent?.replace(/\s+/g, ' ')).toContain(
			'this turns two-factor authentication off'
		);
		await page.getByRole('button', { name: 'Remove passkey' }).click();
		await announced('Passkey removed');
		expect(codesSection().query()).toBeNull();
		await expect.element(addButton()).toHaveFocus();
		await expect.element(section().getByText(FIRST_NOTE)).toBeVisible();
	});

	it('keeps the passkey and says why on a 409 last_mfa_admin', async () => {
		serve(ONE);
		vi.mocked(removePasskey).mockRejectedValue(
			toAppError(
				{ status: 409, errors: [{ code: 'last_mfa_admin', message: 'Made-up refusal.' }] },
				new Response(null, { status: 409 })
			)
		);
		await renderPage();
		await removeNamed('Made-up phone');
		await expect.element(section().getByText('Made-up refusal.')).toBeVisible();
		await expect
			.element(section().getByRole('button', { name: 'Remove Made-up phone' }))
			.toHaveFocus();
	});

	it('changes nothing after Cancel in the prompt', async () => {
		serve(ONE);
		vi.mocked(removePasskey).mockRejectedValue(new ReauthCancelled());
		await renderPage();
		await removeNamed('Made-up phone');
		await settle();
		await expect.element(named('Made-up phone')).toBeVisible();
		expect(page.getByRole('alert').query()).toBeNull();
	});
});

describe('a browser that cannot add a passkey', () => {
	beforeEach(() => vi.mocked(passkeysSupported).mockReturnValue(false));

	it('lists them, then says so with none left and puts focus on the page title', async () => {
		serve(ONE);
		vi.mocked(removePasskey).mockImplementation(async () => serve(NOTHING));
		await renderPage();
		await expect
			.element(section().getByRole('button', { name: 'Rename Made-up phone' }))
			.toBeVisible();
		await removeNamed('Made-up phone');
		await announced('Passkey removed');
		await expect.element(section().getByText("This browser can't add a passkey.")).toBeVisible();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
		// It can't add one, so it says nothing of a first passkey.
		expect(page.getByText(FIRST_NOTE).query()).toBeNull();
	});
});

describe('changes from outside the page', () => {
	it('reads the list again when the number of passkeys changes elsewhere', async () => {
		serve(NOTHING);
		await renderPage();
		await expect.element(section()).toBeVisible();
		serve(ONE);
		session.passkeys = 1;
		await expect.element(named('Made-up phone')).toBeVisible();
		expect(getTotpSetup).not.toHaveBeenCalled();
	});

	it.each([
		['after a sign out and a sign in', true],
		['straight to the other account', false]
	])('clears the page and reads it for another account, %s', async (_, signsOut) => {
		serve(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			serve(ONE);
			return { codes: ['made0001'], codesUnread: false };
		});
		await renderPage();
		await addButton().click();
		await expect.element(page.getByText('made0001')).toBeVisible();
		serve({ ...ONE, passkeys: [TABLET] });
		if (signsOut) session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'made-up-b@example.com' });
		await expect.element(named('Made-up tablet')).toBeVisible();
		expect(page.getByText('Made-up phone', { exact: true }).query()).toBeNull();
		expect(page.getByText('made0001').query()).toBeNull();
	});
});
