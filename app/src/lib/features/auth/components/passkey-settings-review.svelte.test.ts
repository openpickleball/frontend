/**
 * Review round 1 of frontend#440 for the two-factor page: changes keep the section and the
 * player's place and are announced (C10), the app line says what is true with a passkey (C13),
 * a passkey added elsewhere shows (C15), shown codes stay (C18), a browser without passkeys can
 * still rename and remove them (C21), and a busy section opens nothing (C22).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { addPasskey, removePasskey, renamePasskey } from '../passkeys.js';
import { reauthPrompt } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import {
	activateTotp,
	deactivateTotp,
	getRecoveryCodes,
	getTotpSetup,
	listAuthenticators,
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

const SECRET = 'MOCKSECRETAAAAAAAAAAAAAAAAAAAAAA';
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

/** The page reads `list` from now on, with no app unless it has one. */
function serve(list: Authenticators) {
	vi.mocked(listAuthenticators).mockResolvedValue(list);
	vi.mocked(getTotpSetup).mockResolvedValue({
		status: 'off',
		secret: SECRET,
		totpUrl: `otpauth://totp/OPEN:x?secret=${SECRET}`
	});
}

const section = () => page.getByRole('region', { name: 'Passkeys' });
const announced = async (text: string) => {
	const message = page.getByText(text, { exact: true });
	await expect.element(message).toBeInTheDocument();
	expect(message.element().closest('[aria-live="polite"], [role="status"]')).not.toBeNull();
};

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'passkey@example.com' });
	vi.mocked(passkeysSupported).mockReturnValue(true);
});

afterEach(() => {
	vi.resetAllMocks();
	reauthPrompt.settle(false);
	session.reset();
});

describe("C10: a change keeps the section, announces it and keeps the player's place", () => {
	it('after an add: "Passkey added", focus back on Add', async () => {
		serve({ totp: null, recoveryCodes: null, passkeys: [] });
		vi.mocked(addPasskey).mockImplementation(async () => {
			serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
			return { codes: null, codesUnread: false };
		});
		await render(TwoFactorSettings);
		await section().getByRole('button', { name: 'Add a passkey' }).click();
		await expect
			.element(section().getByText('Made-up phone', { exact: true }).first())
			.toBeVisible();
		await announced('Passkey added');
		await expect.element(section().getByRole('button', { name: 'Add a passkey' })).toHaveFocus();
	});

	it('after a rename: "Passkey renamed", focus on its Rename button', async () => {
		serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
		vi.mocked(renamePasskey).mockImplementation(async () => {
			serve({ totp: null, recoveryCodes: CODES, passkeys: [{ ...PHONE, name: 'Made-up laptop' }] });
		});
		await render(TwoFactorSettings);
		await section().getByRole('button', { name: 'Rename Made-up phone' }).click();
		await page.getByLabelText('Name', { exact: true }).fill('Made-up laptop');
		await page.getByRole('button', { name: 'Save' }).click();
		await announced('Passkey renamed');
		await expect
			.element(section().getByRole('button', { name: 'Rename Made-up laptop' }))
			.toHaveFocus();
	});

	it('after a remove: "Passkey removed", focus on Add', async () => {
		serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE, TABLET] });
		vi.mocked(removePasskey).mockImplementation(async () => {
			serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
		});
		await render(TwoFactorSettings);
		await section().getByRole('button', { name: 'Remove Made-up tablet' }).click();
		await page.getByRole('button', { name: 'Remove passkey' }).click();
		await announced('Passkey removed');
		await expect.element(section().getByRole('button', { name: 'Add a passkey' })).toHaveFocus();
		expect(section().getByText('Made-up tablet', { exact: true }).query()).toBeNull();
	});
});

describe('C13: the app line for an account that also has a passkey', () => {
	it('says sign-in asks for the app code or the passkey', async () => {
		serve({ totp: TOTP, recoveryCodes: CODES, passkeys: [PHONE] });
		const screen = await render(TwoFactorSettings);
		const app = screen.getByRole('region', { name: 'Authenticator app' });
		await expect.element(app).toBeVisible();
		expect(app.element().textContent?.replace(/\s+/g, ' ')).toContain(
			'asks for a code from your authenticator app or a passkey'
		);
	});
});

describe('C15: a passkey added from the offer while this page is open', () => {
	it('shows in the list', async () => {
		serve({ totp: null, recoveryCodes: null, passkeys: [] });
		await render(TwoFactorSettings);
		await expect.element(section()).toBeVisible();
		serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
		session.passkeys = 1;
		await expect
			.element(section().getByText('Made-up phone', { exact: true }).first())
			.toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Make new recovery codes' }))
			.toBeVisible();
	});
});

describe('C18: codes a first passkey made stay on screen', () => {
	it('when the app is then turned on', async () => {
		serve({ totp: null, recoveryCodes: null, passkeys: [] });
		vi.mocked(addPasskey).mockImplementation(async () => {
			serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
			return { codes: ['made0001', 'made0002'], codesUnread: false };
		});
		vi.mocked(activateTotp).mockImplementation(async () => {
			serve({ totp: TOTP, recoveryCodes: CODES, passkeys: [PHONE] });
		});
		vi.mocked(getRecoveryCodes).mockResolvedValue({ codes: [], ...CODES } as never);
		const screen = await render(TwoFactorSettings);
		await section().getByRole('button', { name: 'Add a passkey' }).click();
		const codes = screen.getByRole('list', { name: 'Recovery codes' });
		await expect.element(codes.getByText('made0001')).toBeVisible();
		await screen.getByLabelText('Code from your app').fill('123456');
		await screen.getByRole('button', { name: 'Turn on' }).click();
		await expect.element(screen.getByRole('button', { name: 'Turn off' })).toBeVisible();
		await expect.element(codes.getByText('made0001')).toBeVisible();
	});

	it('when the app is turned off and a passkey remains', async () => {
		serve({ totp: TOTP, recoveryCodes: null, passkeys: [] });
		vi.mocked(addPasskey).mockImplementation(async () => {
			serve({ totp: TOTP, recoveryCodes: CODES, passkeys: [PHONE] });
			return { codes: ['made0001', 'made0002'], codesUnread: false };
		});
		vi.mocked(deactivateTotp).mockImplementation(async () => {
			serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
		});
		const screen = await render(TwoFactorSettings);
		await section().getByRole('button', { name: 'Add a passkey' }).click();
		const codes = screen.getByRole('list', { name: 'Recovery codes' });
		await expect.element(codes.getByText('made0001')).toBeVisible();
		await screen.getByRole('button', { name: 'Turn off', exact: true }).click();
		await page.getByRole('button', { name: 'Turn off the app' }).click();
		await expect.element(screen.getByRole('button', { name: 'Turn on' })).toBeVisible();
		await expect.element(codes.getByText('made0001')).toBeVisible();
	});
});

describe('C21: a browser without passkeys', () => {
	it('still lists them with Rename and Remove, and says it cannot add one', async () => {
		vi.mocked(passkeysSupported).mockReturnValue(false);
		serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
		await render(TwoFactorSettings);
		await expect
			.element(section().getByText('Made-up phone', { exact: true }).first())
			.toBeVisible();
		await expect
			.element(section().getByRole('button', { name: 'Rename Made-up phone' }))
			.toBeVisible();
		await expect
			.element(section().getByRole('button', { name: 'Remove Made-up phone' }))
			.toBeVisible();
		await expect.element(section().getByText("This browser can't add a passkey.")).toBeVisible();
		expect(section().getByRole('button', { name: 'Add a passkey' }).query()).toBeNull();
	});
});

describe('C22: a busy section', () => {
	it('opens no dialog from Rename or Remove', async () => {
		serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
		vi.mocked(addPasskey).mockImplementation(() => new Promise(() => undefined));
		await render(TwoFactorSettings);
		await section().getByRole('button', { name: 'Add a passkey' }).click();
		(
			section().getByRole('button', { name: 'Rename Made-up phone' }).element() as HTMLElement
		).focus();
		await userEvent.keyboard('{Enter}');
		(
			section().getByRole('button', { name: 'Remove Made-up phone' }).element() as HTMLElement
		).focus();
		await userEvent.keyboard('{Enter}');
		await new Promise((done) => setTimeout(done, 100));
		expect(page.getByRole('dialog').query()).toBeNull();
		expect(page.getByRole('alertdialog').query()).toBeNull();
	});
});
