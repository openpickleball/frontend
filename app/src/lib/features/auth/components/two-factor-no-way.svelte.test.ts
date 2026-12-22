/**
 * An account with no password and no two-factor can't turn two-factor on, so the pages say so before
 * it scans a code (review finding 5, frontend#765). Made-up data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { session } from '../session.svelte.js';
import { getTotpSetup, listAuthenticators, type Authenticators } from '../two-factor.js';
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
vi.mock('../webauthn.js', () => ({
	PASSKEY_CANCELLED: 'cancelled',
	passkeyErrorMessage: vi.fn(),
	passkeysSupported: vi.fn(() => true)
}));

const NOTHING: Authenticators = { totp: null, recoveryCodes: null, passkeys: [] };
const ONE: Authenticators = {
	totp: null,
	recoveryCodes: { total: 10, unused: 10 },
	passkeys: [
		{
			id: 'pk-1',
			name: 'Made-up phone',
			createdAt: new Date('2026-11-01T12:00:00Z'),
			lastUsedAt: null
		}
	]
};
/** The list, and the session hears of it, as from the real call. */
function serve(list: Authenticators) {
	vi.mocked(listAuthenticators).mockImplementation(async () => {
		session.totp = list.totp !== null;
		session.passkeys = list.passkeys.length;
		session.mfaEnrolled = list.passkeys.length > 0;
		return list;
	});
}

beforeEach(() => {
	vi.mocked(passkeysSupported).mockReturnValue(true);
	vi.mocked(getTotpSetup)
		.mockReset()
		.mockResolvedValue({ status: 'off', secret: 'MOCKSECRET', totpUrl: 'otpauth://totp/x' });
	session.apply({ status: 'signed_in', email: 'tamsin.vale@example.com', passwordless: true });
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

describe.each([
	['two-factor', undefined],
	['passkeys', 'passkeys' as const]
])('the %s page', (_, only) => {
	it('says why in place of the setup, with the way to a password', async () => {
		serve(NOTHING);
		const screen = await render(TwoFactorSettings, { only });
		await expect.element(screen.getByText(/Your account has no password/)).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Password and security' }))
			.toHaveAttribute('href', '/profile/security');
		expect(getTotpSetup).not.toHaveBeenCalled();
		expect(screen.getByRole('textbox').elements()).toHaveLength(0);
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});

	it('keeps the list and its buttons for an account with a passkey', async () => {
		serve(ONE);
		const screen = await render(TwoFactorSettings, { only });
		await expect
			.element(screen.getByRole('button', { name: 'Rename Made-up phone' }))
			.toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'Remove Made-up phone' }))
			.toBeVisible();
		expect(screen.getByText(/Your account has no password/).elements()).toHaveLength(0);
	});
});

it('starts the setup once the account has a password', async () => {
	serve(NOTHING);
	const screen = await render(TwoFactorSettings);
	await expect.element(screen.getByText(/Your account has no password/)).toBeVisible();
	session.passwordless = false;
	await expect.element(screen.getByText('MOCKSECRET')).toBeVisible();
});
