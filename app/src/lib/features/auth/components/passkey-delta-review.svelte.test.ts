/**
 * Delta review of frontend#440 for the two-factor page: focus after a remove that fails or is
 * cancelled (D1), the announcement and focus when the Passkeys section goes away (D2), one read
 * per change that keeps the shown setup key, and only the newest read shown (D3), no codes from
 * another account (D4), and codes cleared once two-factor is off.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toAppError } from '#lib/api/index.js';
import { addPasskey, removePasskey } from '../passkeys.js';
import { ReauthCancelled, reauthPrompt } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import {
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
const OTHER_SECRET = 'MOCKSECRETBBBBBBBBBBBBBBBBBBBBBB';
const passkey = (id: string, name: string): Passkey => ({
	id,
	name,
	createdAt: new Date('2026-11-01T12:00:00Z'),
	lastUsedAt: null
});
const PHONE = passkey('pk-made-up-1', 'Made-up phone');
const TABLET = passkey('pk-made-up-2', 'Made-up tablet');
const CODES = { total: 10, unused: 10 };
const NOTHING: Authenticators = { totp: null, recoveryCodes: null, passkeys: [] };

const setup = (secret: string) => ({
	status: 'off' as const,
	secret,
	totpUrl: `otpauth://totp/OPEN:x?secret=${secret}`
});

/** The page reads `list` from now on, with no app. */
function serve(list: Authenticators) {
	vi.mocked(listAuthenticators).mockResolvedValue(list);
	vi.mocked(getTotpSetup).mockResolvedValue(setup(SECRET));
}

const section = () => page.getByRole('region', { name: 'Passkeys' });
const settle = () => new Promise((done) => setTimeout(done, 200));
const focusedName = () => document.activeElement?.textContent?.replace(/\s+/g, ' ').trim();

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'passkey@example.com' });
	vi.mocked(passkeysSupported).mockReturnValue(true);
});

afterEach(() => {
	vi.resetAllMocks();
	reauthPrompt.settle(false);
	session.reset();
});

describe('D1: a remove that does not happen', () => {
	it.each([
		['Cancel in the prompt', () => new ReauthCancelled()],
		[
			'409 last_mfa_admin',
			() =>
				toAppError(
					{ status: 409, errors: [{ code: 'last_mfa_admin', message: 'Made-up refusal.' }] },
					new Response(null, { status: 409 })
				)
		],
		['a server error', () => toAppError({}, new Response(null, { status: 500 }))]
	])('after %s, puts focus back on its Remove button', async (_, error) => {
		serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE, TABLET] });
		vi.mocked(removePasskey).mockRejectedValue(error());
		await render(TwoFactorSettings);
		await section().getByRole('button', { name: 'Remove Made-up tablet' }).click();
		await page.getByRole('button', { name: 'Remove passkey' }).click();
		await expect
			.element(section().getByRole('button', { name: 'Remove Made-up tablet' }))
			.toHaveFocus();
		await settle();
		expect(focusedName()).toBe('Remove Made-up tablet');
	});
});

describe('D2: the last passkey removed in a browser that cannot add one', () => {
	it('still says "Passkey removed" and puts focus on the next control', async () => {
		vi.mocked(passkeysSupported).mockReturnValue(false);
		serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
		vi.mocked(removePasskey).mockImplementation(async () => serve(NOTHING));
		await render(TwoFactorSettings);
		await section().getByRole('button', { name: 'Remove Made-up phone' }).click();
		await page.getByRole('button', { name: 'Remove passkey' }).click();
		const message = page.getByText('Passkey removed', { exact: true });
		await expect.element(message).toBeInTheDocument();
		expect(message.element().closest('[role="status"], [aria-live="polite"]')).not.toBeNull();
		await expect.element(page.getByLabelText('Code from your app')).toHaveFocus();
	});
});

describe('D3: reading the page after a change', () => {
	it('reads once after its own add, and keeps the setup key on screen', async () => {
		serve(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			// What `addPasskey` does to the session: the count is read again.
			session.passkeys = null;
			session.passkeys = 1;
			serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
			vi.mocked(getTotpSetup).mockResolvedValue(setup(OTHER_SECRET));
			return { codes: null, codesUnread: false };
		});
		await render(TwoFactorSettings);
		await expect.element(page.getByText(SECRET)).toBeVisible();
		await section().getByRole('button', { name: 'Add a passkey' }).click();
		await expect
			.element(section().getByText('Made-up phone', { exact: true }).first())
			.toBeVisible();
		await settle();
		expect(listAuthenticators).toHaveBeenCalledTimes(2);
		expect(getTotpSetup).toHaveBeenCalledTimes(1);
		await expect.element(page.getByText(SECRET)).toBeVisible();
	});

	it('shows only the newest read when two overlap', async () => {
		let resolveOld: (list: Authenticators) => void = () => undefined;
		vi.mocked(getTotpSetup).mockResolvedValue(setup(SECRET));
		vi.mocked(listAuthenticators)
			.mockResolvedValueOnce(NOTHING)
			.mockImplementationOnce(() => new Promise((done) => (resolveOld = done)))
			.mockResolvedValueOnce({ totp: null, recoveryCodes: CODES, passkeys: [PHONE, TABLET] });
		await render(TwoFactorSettings);
		await expect.element(section()).toBeVisible();
		session.passkeys = 1;
		await vi.waitFor(() => expect(listAuthenticators).toHaveBeenCalledTimes(2));
		session.passkeys = 2;
		await expect
			.element(section().getByText('Made-up tablet', { exact: true }).first())
			.toBeVisible();
		resolveOld({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
		await settle();
		await expect
			.element(section().getByText('Made-up tablet', { exact: true }).first())
			.toBeVisible();
	});
});

describe('D4: an add that ended in another account', () => {
	it('shows no recovery codes', async () => {
		serve(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
			return { codes: ['made0001', 'made0002'], codesUnread: false };
		});
		await render(TwoFactorSettings);
		await section().getByRole('button', { name: 'Add a passkey' }).click();
		await settle();
		expect(page.getByText('made0001').query()).toBeNull();
	});
});

describe('Codes once two-factor is off', () => {
	it('clears codes shown after the last passkey with no app is removed', async () => {
		serve(NOTHING);
		vi.mocked(addPasskey).mockImplementation(async () => {
			serve({ totp: null, recoveryCodes: CODES, passkeys: [PHONE] });
			return { codes: ['made0001', 'made0002'], codesUnread: false };
		});
		vi.mocked(removePasskey).mockImplementation(async () => serve(NOTHING));
		await render(TwoFactorSettings);
		await section().getByRole('button', { name: 'Add a passkey' }).click();
		await expect.element(page.getByText('made0001')).toBeVisible();
		await section().getByRole('button', { name: 'Remove Made-up phone' }).click();
		await page.getByRole('button', { name: 'Remove passkey' }).click();
		await expect.element(page.getByText('Passkey removed', { exact: true })).toBeInTheDocument();
		await settle();
		expect(page.getByText('made0001').query()).toBeNull();
	});
});
