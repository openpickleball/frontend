/**
 * Round 4 review of frontend#440 for the two-factor page (G1): when this tab's session moves to
 * another account while the page stays open, the setup key and the shown recovery codes are the
 * new account's, not the previous one's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { reauthPrompt } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import {
	getTotpSetup,
	listAuthenticators,
	regenerateRecoveryCodes,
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
const setup = (secret: string) => ({
	status: 'off' as const,
	secret,
	totpUrl: `otpauth://totp/OPEN:x?secret=${secret}`
});

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'made-up-a@example.com' });
	vi.mocked(passkeysSupported).mockReturnValue(true);
	vi.mocked(getTotpSetup).mockResolvedValue(setup(SECRET));
	vi.mocked(listAuthenticators).mockResolvedValue({
		totp: null,
		recoveryCodes: CODES,
		passkeys: [PHONE]
	});
	vi.mocked(regenerateRecoveryCodes).mockResolvedValue({
		codes: ['made0001', 'made0002']
	} as Awaited<ReturnType<typeof regenerateRecoveryCodes>>);
});

afterEach(() => {
	vi.resetAllMocks();
	reauthPrompt.settle(false);
	session.reset();
});

describe('G1: another account in this tab while the page stays open', () => {
	it.each([
		['after a sign out and a sign in', true],
		['straight to the other account', false]
	])('shows the new account key and none of the old codes, %s', async (_, signsOut) => {
		await render(TwoFactorSettings);
		await expect.element(page.getByText(SECRET)).toBeVisible();
		await page.getByRole('button', { name: 'Make new recovery codes' }).click();
		await expect.element(page.getByText('made0001')).toBeVisible();
		vi.mocked(getTotpSetup).mockResolvedValue(setup(OTHER_SECRET));
		if (signsOut) session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'made-up-b@example.com' });
		await expect.element(page.getByText(OTHER_SECRET)).toBeVisible();
		expect(page.getByText(SECRET).query()).toBeNull();
		expect(page.getByText('made0001').query()).toBeNull();
	});
});
