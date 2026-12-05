/**
 * Round 3 review of frontend#440 for the two-factor page: codes from an add by an account that
 * signed in while the page stayed open (E1), a setup key read for another account (E2), and new
 * recovery codes keeping the setup key (E3).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { addPasskey } from '../passkeys.js';
import { reauthPrompt } from '../reauth.svelte.js';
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

const SECRET = 'MOCKSECRETAAAAAAAAAAAAAAAAAAAAAA';
const OTHER_SECRET = 'MOCKSECRETBBBBBBBBBBBBBBBBBBBBBB';
const PHONE: Passkey = {
	id: 'pk-made-up-1',
	name: 'Made-up phone',
	createdAt: new Date('2026-11-01T12:00:00Z'),
	lastUsedAt: null
};
const CODES = { total: 10, unused: 10 };
const NOTHING: Authenticators = { totp: null, recoveryCodes: null, passkeys: [] };
const setup = (secret: string) => ({
	status: 'off' as const,
	secret,
	totpUrl: `otpauth://totp/OPEN:x?secret=${secret}`
});
const section = () => page.getByRole('region', { name: 'Passkeys' });
const settle = () => new Promise((done) => setTimeout(done, 200));

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'made-up-a@example.com' });
	vi.mocked(passkeysSupported).mockReturnValue(true);
	vi.mocked(getTotpSetup).mockResolvedValue(setup(SECRET));
});

afterEach(() => {
	vi.resetAllMocks();
	reauthPrompt.settle(false);
	session.reset();
});

describe('E1: another account signed in while the page stayed open', () => {
	it("shows that account's codes from its first passkey", async () => {
		vi.mocked(listAuthenticators).mockResolvedValue(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			vi.mocked(listAuthenticators).mockResolvedValue({
				totp: null,
				recoveryCodes: CODES,
				passkeys: [PHONE]
			});
			return { codes: ['made0001', 'made0002'], codesUnread: false };
		});
		await render(TwoFactorSettings);
		await expect.element(section()).toBeVisible();
		session.apply({ status: 'signed_in', email: 'made-up-b@example.com' });
		await section().getByRole('button', { name: 'Add a passkey' }).click();
		await expect.element(page.getByText('made0001')).toBeVisible();
	});
});

describe('E2: a quiet read for another account', () => {
	it('reads the setup key again', async () => {
		vi.mocked(listAuthenticators).mockResolvedValue(NOTHING);
		await render(TwoFactorSettings);
		await expect.element(page.getByText(SECRET)).toBeVisible();
		session.apply({ status: 'signed_in', email: 'made-up-b@example.com' });
		vi.mocked(getTotpSetup).mockResolvedValue(setup(OTHER_SECRET));
		vi.mocked(listAuthenticators).mockResolvedValue({
			totp: null,
			recoveryCodes: CODES,
			passkeys: [PHONE]
		});
		session.passkeys = 1;
		await expect.element(page.getByText(OTHER_SECRET)).toBeVisible();
	});
});

describe('E3: new recovery codes on an account with a passkey and no app', () => {
	it('keeps the setup key on screen', async () => {
		vi.mocked(listAuthenticators).mockResolvedValue({
			totp: null,
			recoveryCodes: CODES,
			passkeys: [PHONE]
		});
		vi.mocked(regenerateRecoveryCodes).mockImplementation(async () => {
			vi.mocked(getTotpSetup).mockResolvedValue(setup(OTHER_SECRET));
			return { codes: ['made0001', 'made0002'] } as Awaited<
				ReturnType<typeof regenerateRecoveryCodes>
			>;
		});
		await render(TwoFactorSettings);
		await expect.element(page.getByText(SECRET)).toBeVisible();
		await page.getByRole('button', { name: 'Make new recovery codes' }).click();
		await expect.element(page.getByText('made0001')).toBeVisible();
		await settle();
		expect(getTotpSetup).toHaveBeenCalledTimes(1);
		await expect.element(page.getByText(SECRET)).toBeVisible();
	});
});
