/**
 * Round 6 review of frontend#440 for the two-factor page (I1): an action that fails after the
 * session moved to another account writes no alert and no code error there, and turning on the
 * app shows no codes when the account changes while they are read.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError, toAppError } from '#lib/api/index.js';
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

const typedWrong = () =>
	new AppError({
		kind: 'validation',
		status: 400,
		code: 'incorrect_code',
		message: 'Incorrect code.',
		fields: { code: ['Incorrect code.'] }
	});

describe('I1: an action that fails after the account changed', () => {
	it('writes no page alert', async () => {
		vi.mocked(regenerateRecoveryCodes).mockImplementation(async () => {
			otherAccount();
			throw toAppError({}, new Response(null, { status: 500 }));
		});
		await render(TwoFactorSettings);
		await page.getByRole('button', { name: 'Make new recovery codes' }).click();
		await settle();
		expect(page.getByRole('alert').query()).toBeNull();
	});

	it('writes no code error and moves no focus', async () => {
		vi.mocked(activateTotp).mockImplementation(async () => {
			otherAccount();
			throw typedWrong();
		});
		await render(TwoFactorSettings);
		await page.getByLabelText('Code from your app').fill('000000');
		await page.getByRole('button', { name: 'Turn on' }).click();
		await settle();
		expect(page.getByText('Incorrect code.').query()).toBeNull();
		await expect
			.element(page.getByLabelText('Code from your app'))
			.not.toHaveAttribute('aria-invalid', 'true');
		expect(document.activeElement?.id).not.toBe('totp-code');
	});
});

describe('I1: turning on the app while the account changes as the codes are read', () => {
	it('shows no codes when the read answers', async () => {
		vi.mocked(activateTotp).mockResolvedValue(undefined as never);
		vi.mocked(getRecoveryCodes).mockImplementation(async () => {
			otherAccount();
			return { codes: ['made0001', 'made0002'], ...CODES } as Awaited<
				ReturnType<typeof getRecoveryCodes>
			>;
		});
		await render(TwoFactorSettings);
		await page.getByLabelText('Code from your app').fill('123456');
		await page.getByRole('button', { name: 'Turn on' }).click();
		await settle();
		expect(page.getByText('made0001').query()).toBeNull();
	});

	it('shows no codes notice when the read fails', async () => {
		vi.mocked(activateTotp).mockResolvedValue(undefined as never);
		vi.mocked(getRecoveryCodes).mockImplementation(async () => {
			otherAccount();
			throw toAppError({}, new Response(null, { status: 500 }));
		});
		await render(TwoFactorSettings);
		await page.getByLabelText('Code from your app').fill('123456');
		await page.getByRole('button', { name: 'Turn on' }).click();
		await settle();
		expect(page.getByText(/We couldn't show your recovery codes/).query()).toBeNull();
	});
});
