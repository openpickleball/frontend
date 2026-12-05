import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { toAppError } from '#lib/api/index.js';
import { addPasskey, removePasskey, renamePasskey } from '../passkeys.js';
import { ReauthCancelled } from '../reauth.svelte.js';
import type { Passkey } from '../two-factor.js';
import PasskeySettings from './passkey-settings.svelte';

vi.mock('../passkeys.js', () => ({
	PASSKEY_NAME_MAX: 100,
	addPasskey: vi.fn(),
	removePasskey: vi.fn(),
	renamePasskey: vi.fn()
}));

const PHONE: Passkey = {
	id: 'pk-made-up-1',
	name: 'Made-up phone',
	createdAt: new Date('2026-11-01T12:00:00Z'),
	lastUsedAt: null
};
const UNNAMED: Passkey = {
	id: 'pk-made-up-2',
	name: '',
	createdAt: new Date('2026-11-02T12:00:00Z'),
	lastUsedAt: new Date('2026-11-20T12:00:00Z')
};

async function setup(passkeys: Passkey[] = [PHONE], lastMethod = false) {
	const onchange = vi.fn();
	const onadded = vi.fn();
	const screen = await render(PasskeySettings, { passkeys, lastMethod, onchange, onadded });
	return { screen, onchange, onadded };
}

const lastAdmin = () =>
	toAppError(
		{
			status: 409,
			errors: [
				{
					code: 'last_mfa_admin',
					message:
						'You are the last admin with two-factor authentication of an organizer. Make another admin, or have one set up two-factor authentication, first.'
				}
			]
		},
		new Response(null, { status: 409 })
	);

afterEach(() => vi.resetAllMocks());

describe('PasskeySettings', () => {
	it('says what a passkey is, and lists each one with its dates', async () => {
		const { screen } = await setup([PHONE, UNNAMED]);
		await expect.element(screen.getByRole('heading', { name: 'Passkeys' })).toBeVisible();
		await expect.element(screen.getByText(/A passkey signs you in/)).toBeVisible();
		await expect.element(screen.getByText('Made-up phone', { exact: true }).first()).toBeVisible();
		await expect.element(screen.getByText(/Not used yet/)).toBeVisible();
		// An empty name shows as "Passkey".
		await expect.element(screen.getByText('Passkey', { exact: true }).first()).toBeVisible();
		await expect.element(screen.getByText(/Last used/)).toBeVisible();
	});

	it('adds a passkey with the name typed, then hands the result up', async () => {
		vi.mocked(addPasskey).mockResolvedValue({ codes: ['made0001'], codesUnread: false });
		const { screen, onadded } = await setup([]);
		await screen.getByLabelText('Name (optional)').fill('Made-up laptop');
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		await vi.waitFor(() =>
			expect(onadded).toHaveBeenCalledWith({ codes: ['made0001'], codesUnread: false })
		);
		expect(addPasskey).toHaveBeenCalledWith('Made-up laptop');
	});

	it('says no passkey was used when the player cancels the sheet', async () => {
		vi.mocked(addPasskey).mockRejectedValue(new DOMException('x', 'NotAllowedError'));
		const { screen, onadded } = await setup([]);
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		await expect.element(screen.getByText('No passkey was used.')).toBeVisible();
		expect(onadded).not.toHaveBeenCalled();
	});

	it('says the device already has a passkey for OPEN', async () => {
		vi.mocked(addPasskey).mockRejectedValue(new DOMException('x', 'InvalidStateError'));
		const { screen } = await setup([]);
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent('This device already has a passkey for OPEN.');
	});

	it("shows the backend's message for the name on the field", async () => {
		vi.mocked(addPasskey).mockRejectedValue(
			toAppError(
				{
					status: 400,
					errors: [{ code: 'invalid', param: 'name', message: "Enter the passkey's name as text." }]
				},
				new Response(null, { status: 400 })
			)
		);
		const { screen } = await setup([]);
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		await expect.element(screen.getByText("Enter the passkey's name as text.")).toBeVisible();
		await expect
			.element(screen.getByLabelText('Name (optional)'))
			.toHaveAttribute('aria-invalid', 'true');
	});

	it('says nothing when the player cancels the confirm prompt', async () => {
		vi.mocked(addPasskey).mockRejectedValue(new ReauthCancelled());
		const { screen } = await setup([]);
		await screen.getByRole('button', { name: 'Add a passkey' }).click();
		await vi.waitFor(() => expect(addPasskey).toHaveBeenCalled());
		expect(screen.container.querySelector('[role="alert"]')).toBeNull();
	});

	it('renames a passkey in a dialog', async () => {
		vi.mocked(renamePasskey).mockResolvedValue();
		const { screen, onchange } = await setup();
		await screen.getByRole('button', { name: 'Rename Made-up phone' }).click();
		const field = page.getByLabelText('Name', { exact: true });
		await expect.element(field).toHaveValue('Made-up phone');
		await field.fill('Made-up tablet');
		await page.getByRole('button', { name: 'Save' }).click();
		await vi.waitFor(() => expect(onchange).toHaveBeenCalled());
		expect(renamePasskey).toHaveBeenCalledWith('pk-made-up-1', 'Made-up tablet');
	});

	it('asks before it removes a passkey, then removes it', async () => {
		vi.mocked(removePasskey).mockResolvedValue();
		const { screen, onchange } = await setup();
		await screen.getByRole('button', { name: 'Remove Made-up phone' }).click();
		await expect.element(page.getByRole('alertdialog')).toBeVisible();
		await page.getByRole('button', { name: 'Remove passkey' }).click();
		await vi.waitFor(() => expect(onchange).toHaveBeenCalled());
		expect(removePasskey).toHaveBeenCalledWith('pk-made-up-1');
	});

	it('warns that removing the last method turns two-factor off', async () => {
		const { screen } = await setup([PHONE], true);
		await screen.getByRole('button', { name: 'Remove Made-up phone' }).click();
		await expect.element(page.getByRole('alertdialog')).toBeVisible();
		expect(page.getByRole('alertdialog').element().textContent).toContain(
			'turns two-factor authentication off'
		);
	});

	it("shows the backend's 409 last_mfa_admin and keeps the passkey", async () => {
		vi.mocked(removePasskey).mockRejectedValue(lastAdmin());
		const { screen, onchange } = await setup();
		await screen.getByRole('button', { name: 'Remove Made-up phone' }).click();
		await page.getByRole('button', { name: 'Remove passkey' }).click();
		await expect.element(screen.getByRole('alert')).toBeVisible();
		const text = screen.getByRole('alert').element().textContent ?? '';
		expect(text).toContain('the last admin');
		expect(onchange).not.toHaveBeenCalled();
		await expect.element(screen.getByText('Made-up phone', { exact: true }).first()).toBeVisible();
	});

	it('works by keyboard: tab to the name, the add button, then each passkey', async () => {
		const { screen } = await setup();
		await expect.element(screen.getByText('Made-up phone', { exact: true }).first()).toBeVisible();
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.tab();
		await expect
			.element(screen.getByRole('button', { name: 'Rename Made-up phone' }))
			.toHaveFocus();
		await userEvent.tab();
		await expect
			.element(screen.getByRole('button', { name: 'Remove Made-up phone' }))
			.toHaveFocus();
		await userEvent.tab();
		await expect.element(screen.getByLabelText('Name (optional)')).toHaveFocus();
		await userEvent.tab();
		await expect.element(screen.getByRole('button', { name: 'Add a passkey' })).toHaveFocus();
	});
});
