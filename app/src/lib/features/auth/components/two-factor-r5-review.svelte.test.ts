/**
 * Round 5 review of frontend#440 for the two-factor page: codes from an action whose session
 * moved to another account meanwhile are not shown (H1), and leaving the account closes the Turn
 * off dialog and clears the typed code, its error and the page alert (H2).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toAppError } from '#lib/api/index.js';
import { reauthPrompt } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import {
	activateTotp,
	getRecoveryCodes,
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

const SECRET = 'MOCKSECRETAAAAAAAAAAAAAAAAAAAAAA';
const PHONE: Passkey = {
	id: 'pk-made-up-1',
	name: 'Made-up phone',
	createdAt: new Date('2026-11-01T12:00:00Z'),
	lastUsedAt: null
};
const CODES = { total: 10, unused: 10 };
const OFF: Authenticators = { totp: null, recoveryCodes: CODES, passkeys: [PHONE] };
const ON: Authenticators = {
	totp: { createdAt: new Date('2026-10-01T12:00:00Z') },
	recoveryCodes: CODES,
	passkeys: [PHONE]
};
const otherAccount = () => session.apply({ status: 'signed_in', email: 'made-up-b@example.com' });
const settle = () => new Promise((done) => setTimeout(done, 200));

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'made-up-a@example.com' });
	vi.mocked(passkeysSupported).mockReturnValue(true);
	vi.mocked(getTotpSetup).mockResolvedValue({
		status: 'off',
		secret: SECRET,
		totpUrl: `otpauth://totp/OPEN:x?secret=${SECRET}`
	});
	vi.mocked(listAuthenticators).mockResolvedValue(OFF);
});

afterEach(() => {
	vi.resetAllMocks();
	reauthPrompt.settle(false);
	session.reset();
});

describe('H1: an action whose session moved to another account', () => {
	it('shows no codes from new recovery codes', async () => {
		vi.mocked(regenerateRecoveryCodes).mockImplementation(async () => {
			otherAccount();
			return { codes: ['made0001', 'made0002'] } as Awaited<
				ReturnType<typeof regenerateRecoveryCodes>
			>;
		});
		await render(TwoFactorSettings);
		await page.getByRole('button', { name: 'Make new recovery codes' }).click();
		await settle();
		expect(page.getByText('made0001').query()).toBeNull();
	});

	it('shows no codes from turning on the app', async () => {
		vi.mocked(activateTotp).mockImplementation(async () => otherAccount());
		vi.mocked(getRecoveryCodes).mockResolvedValue({
			codes: ['made0001', 'made0002'],
			...CODES
		} as Awaited<ReturnType<typeof getRecoveryCodes>>);
		await render(TwoFactorSettings);
		await page.getByLabelText('Code from your app').fill('123456');
		await page.getByRole('button', { name: 'Turn on' }).click();
		await settle();
		expect(page.getByText('made0001').query()).toBeNull();
	});
});

describe('H2: leaving the account', () => {
	it('closes the Turn off dialog', async () => {
		vi.mocked(listAuthenticators).mockResolvedValue(ON);
		await render(TwoFactorSettings);
		await page.getByRole('button', { name: 'Turn off', exact: true }).click();
		await expect.element(page.getByRole('alertdialog')).toBeVisible();
		otherAccount();
		await settle();
		expect(page.getByRole('alertdialog').query()).toBeNull();
	});

	it('clears the typed code and its error', async () => {
		await render(TwoFactorSettings);
		const field = page.getByLabelText('Code from your app');
		await field.fill('12');
		await page.getByRole('button', { name: 'Turn on' }).click();
		await expect.element(field).toHaveAttribute('aria-invalid', 'true');
		otherAccount();
		await settle();
		await expect.element(page.getByLabelText('Code from your app')).toHaveValue('');
		await expect
			.element(page.getByLabelText('Code from your app'))
			.not.toHaveAttribute('aria-invalid', 'true');
	});

	it('clears the page alert', async () => {
		vi.mocked(regenerateRecoveryCodes).mockRejectedValue(
			toAppError({}, new Response(null, { status: 500 }))
		);
		await render(TwoFactorSettings);
		await page.getByRole('button', { name: 'Make new recovery codes' }).click();
		const alert = page.getByRole('alert');
		await expect.element(alert).toBeVisible();
		otherAccount();
		await settle();
		expect(page.getByRole('alert').query()).toBeNull();
	});
});
