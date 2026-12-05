import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { addPasskey } from '../passkeys.js';
import { reauthPrompt } from '../reauth.svelte.js';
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
const PASSKEY_ONLY: Authenticators = {
	totp: null,
	recoveryCodes: { total: 10, unused: 10 },
	passkeys: [
		{
			id: 'pk-made-up-1',
			name: 'Made-up phone',
			createdAt: new Date('2026-11-01T12:00:00Z'),
			lastUsedAt: null
		}
	]
};
const NOTHING: Authenticators = { totp: null, recoveryCodes: null, passkeys: [] };

function totpOff(authenticators: Authenticators) {
	vi.mocked(listAuthenticators).mockResolvedValue(authenticators);
	vi.mocked(getTotpSetup).mockResolvedValue({
		status: 'off',
		secret: SECRET,
		totpUrl: `otpauth://totp/OPEN:x?secret=${SECRET}`
	});
}

const headings = (container: HTMLElement) =>
	[...container.querySelectorAll('h2')].map((heading) => heading.textContent?.trim());

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'passkey@example.com' });
	vi.mocked(passkeysSupported).mockReturnValue(true);
});

afterEach(() => {
	vi.resetAllMocks();
	reauthPrompt.settle(false);
	session.reset();
});

describe('TwoFactorSettings with passkeys', () => {
	it('shows the Passkeys section after the authenticator app', async () => {
		totpOff(NOTHING);
		const screen = await render(TwoFactorSettings);
		await expect.element(screen.getByRole('heading', { name: 'Passkeys' })).toBeVisible();
		expect(headings(screen.container)).toEqual(['Authenticator app', 'Passkeys']);
		expect(screen.container.querySelector('section#passkeys')).not.toBeNull();
	});

	it('hides every passkey option where the browser has none, and keeps TOTP', async () => {
		vi.mocked(passkeysSupported).mockReturnValue(false);
		totpOff(NOTHING);
		const screen = await render(TwoFactorSettings);
		await expect.element(screen.getByRole('heading', { name: 'Authenticator app' })).toBeVisible();
		expect(headings(screen.container)).toEqual(['Authenticator app']);
		expect(screen.container.textContent).not.toContain('passkey');
	});

	it('does not call two-factor off when the account has a passkey', async () => {
		totpOff(PASSKEY_ONLY);
		const screen = await render(TwoFactorSettings);
		await expect.element(screen.getByText('Made-up phone', { exact: true }).first()).toBeVisible();
		expect(screen.container.textContent).not.toContain('Two-factor authentication is off');
		await expect.element(screen.getByText(/No authenticator app is set up/)).toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'Make new recovery codes' }))
			.toBeVisible();
	});

	it('shows the recovery codes the first passkey made, once', async () => {
		totpOff(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			totpOff(PASSKEY_ONLY);
			return { codes: ['made0001', 'made0002'], codesUnread: false };
		});
		const screen = await render(TwoFactorSettings);
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		const codes = screen.getByRole('list', { name: 'Recovery codes' });
		await expect.element(codes).toBeVisible();
		await expect.element(codes.getByText('made0001')).toBeVisible();
	});

	it('says when the codes were made but could not be shown', async () => {
		totpOff(NOTHING);
		vi.mocked(addPasskey).mockResolvedValue({ codes: null, codesUnread: true });
		const screen = await render(TwoFactorSettings);
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		await expect.element(screen.getByText(/couldn't show your recovery codes/)).toBeVisible();
	});

	it('says turning the app off keeps the passkeys working', async () => {
		vi.mocked(listAuthenticators).mockResolvedValue({
			...PASSKEY_ONLY,
			totp: { createdAt: new Date('2026-10-01T12:00:00Z') }
		});
		const screen = await render(TwoFactorSettings);
		await screen.getByRole('button', { name: 'Turn off', exact: true }).click();
		const dialog = page.getByRole('alertdialog');
		await expect.element(dialog).toBeVisible();
		expect(dialog.element().textContent?.replace(/\s+/g, ' ')).toContain(
			'Your passkeys and recovery codes keep working'
		);
		await expect.element(page.getByRole('button', { name: 'Turn off the app' })).toBeVisible();
	});
});
