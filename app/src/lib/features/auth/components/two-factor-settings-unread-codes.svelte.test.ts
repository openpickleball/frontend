/**
 * Review of frontend#574 (F1): the first passkey's recovery codes could not be shown, then a
 * second passkey is added, which makes no codes. The notice and the way to make new codes stay
 * until codes are shown, because the player has not seen any.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { addPasskey } from '../passkeys.js';
import { reauthPrompt } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import { listAuthenticators, regenerateRecoveryCodes, type Passkey } from '../two-factor.js';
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

function serve(passkeys: Passkey[]) {
	vi.mocked(listAuthenticators).mockResolvedValue({
		totp: null,
		recoveryCodes: passkeys.length > 0 ? CODES : null,
		passkeys
	});
}

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'made-up-a@example.com' });
	vi.mocked(passkeysSupported).mockReturnValue(true);
});

afterEach(() => {
	vi.resetAllMocks();
	reauthPrompt.settle(false);
	session.reset();
});

it('keeps the notice through a second add, until new codes are made', async () => {
	serve([]);
	vi.mocked(addPasskey)
		.mockImplementationOnce(async () => {
			serve([PHONE]);
			return { codes: null, codesUnread: true };
		})
		.mockImplementationOnce(async () => {
			serve([PHONE, TABLET]);
			return { codes: null, codesUnread: false };
		});
	vi.mocked(regenerateRecoveryCodes).mockResolvedValue({
		codes: ['made0001'],
		...CODES
	} as Awaited<ReturnType<typeof regenerateRecoveryCodes>>);
	await render(TwoFactorSettings, { only: 'passkeys' });
	const list = page.getByRole('region', { name: 'Your passkeys' });
	const codes = page.getByRole('region', { name: 'Recovery codes' });
	const notice = page.getByText(/couldn't show your recovery codes/);
	const add = list.getByRole('button', { name: 'Add a passkey' });

	await add.click();
	await expect.element(list.getByText('Made-up phone', { exact: true }).first()).toBeVisible();
	await expect.element(notice).toBeVisible();

	await add.click();
	await expect.element(list.getByText('Made-up tablet', { exact: true }).first()).toBeVisible();
	await expect.element(notice, { timeout: 2000 }).toBeVisible();

	await codes.getByRole('button', { name: 'Make new recovery codes' }).click();
	await expect.element(codes.getByText('made0001')).toBeVisible();
	await expect.element(notice).not.toBeInTheDocument();
});
