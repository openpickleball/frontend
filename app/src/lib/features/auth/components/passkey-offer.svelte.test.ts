import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { agreements } from '../agreements.svelte.js';
import { addPasskey } from '../passkeys.js';
import { ReauthCancelled } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import PasskeyOffer from './passkey-offer.svelte';

vi.mock('../passkeys.js', () => ({ PASSKEY_NAME_MAX: 100, addPasskey: vi.fn() }));

const ADD = { name: 'Add a passkey' };
const A = 'nopasskey@example.com';
const B = 'made-up-b@example.com';

const onfinish = vi.fn();

beforeEach(() => {
	session.apply({ status: 'signed_in', email: A });
	session.passkeys = 0;
	session.passkeyOffer = true;
});

afterEach(() => {
	vi.resetAllMocks();
	session.reset();
	agreements.reset();
});

describe('PasskeyOffer, the step after a password sign-in', () => {
	it('shows the title, the passkey text and both buttons, not in a dialog', async () => {
		const screen = await render(PasskeyOffer, { onfinish });
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Sign in faster next time' }))
			.toBeVisible();
		await expect.element(screen.getByText(/fingerprint, face or screen lock/)).toBeVisible();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Sign in faster next time' }))
			.toHaveFocus();
		expect(screen.getByRole('dialog').query()).toBeNull();
		await expect.element(screen.getByRole('button', ADD)).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Not now' })).toBeVisible();
		expect(onfinish).not.toHaveBeenCalled();
	});

	it('continues on Not now, and the offer waits for the next sign-in', async () => {
		const screen = await render(PasskeyOffer, { onfinish });
		await screen.getByRole('button', { name: 'Not now' }).click();
		expect(onfinish).toHaveBeenCalledOnce();
		expect(session.passkeyOffer).toBe(false);
	});

	it('adds a passkey, shows the recovery codes, and continues on Continue', async () => {
		vi.mocked(addPasskey).mockImplementation(async () => {
			session.passkeys = 1;
			session.passkeyOffer = false;
			return { codes: ['made0001', 'made0002'], codesUnread: false };
		});
		const screen = await render(PasskeyOffer, { onfinish });
		await screen.getByRole('button', ADD).click();
		expect(addPasskey).toHaveBeenCalledWith('');
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Your passkey was added' }))
			.toBeVisible();
		const codes = screen.getByRole('list', { name: 'Recovery codes' });
		await expect.element(codes.getByText('made0001')).toBeVisible();
		// It has not moved on yet: the codes are shown once.
		expect(onfinish).not.toHaveBeenCalled();
		// The added screen replaces the step, and focus goes to its heading.
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Your passkey was added' }))
			.toHaveFocus();
		const next = screen.getByRole('button', { name: 'Continue' });
		await next.click();
		expect(onfinish).toHaveBeenCalledOnce();
	});

	it('says so when the codes could not be shown', async () => {
		vi.mocked(addPasskey).mockResolvedValue({ codes: null, codesUnread: true });
		const screen = await render(PasskeyOffer, { onfinish });
		await screen.getByRole('button', ADD).click();
		await expect.element(screen.getByText(/couldn't show your recovery codes/)).toBeVisible();
	});

	it('says no passkey was used on a cancel, and keeps the step', async () => {
		vi.mocked(addPasskey).mockRejectedValue(new DOMException('x', 'NotAllowedError'));
		const screen = await render(PasskeyOffer, { onfinish });
		await screen.getByRole('button', ADD).click();
		await expect.element(screen.getByText('No passkey was used.')).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Not now' })).toBeVisible();
		expect(onfinish).not.toHaveBeenCalled();
	});

	it('says nothing when the player closes the confirm prompt', async () => {
		vi.mocked(addPasskey).mockRejectedValue(new ReauthCancelled());
		const screen = await render(PasskeyOffer, { onfinish });
		await screen.getByRole('button', ADD).click();
		await vi.waitFor(() => expect(addPasskey).toHaveBeenCalled());
		expect(screen.container.querySelector('[role="alert"]')).toBeNull();
	});

	it('holds Not now while the add runs', async () => {
		vi.mocked(addPasskey).mockImplementation(() => new Promise(() => undefined));
		const screen = await render(PasskeyOffer, { onfinish });
		await screen.getByRole('button', ADD).click();
		const notNow = screen.getByRole('button', { name: 'Not now' });
		await expect.element(notNow).toHaveAttribute('aria-disabled', 'true');
		(notNow.element() as HTMLElement).click();
		await new Promise((done) => setTimeout(done, 50));
		expect(session.passkeyOffer).toBe(true);
		expect(onfinish).not.toHaveBeenCalled();
	});

	it('drops an add that finishes for an account that has since left', async () => {
		let finish: () => void = () => undefined;
		vi.mocked(addPasskey).mockImplementation(async () => {
			session.passkeyOffer = false;
			await new Promise<void>((done) => (finish = done));
			return { codes: null, codesUnread: false };
		});
		const screen = await render(PasskeyOffer, { onfinish });
		await screen.getByRole('button', ADD).click();
		session.apply({ status: 'signed_in', email: B });
		session.apply({ status: 'signed_in', email: A });
		finish();
		await new Promise((done) => setTimeout(done, 100));
		expect(screen.getByRole('heading', { name: 'Your passkey was added' }).query()).toBeNull();
	});

	it('works by keyboard and fits 320px', async () => {
		await page.viewport(320, 800);
		const screen = await render(PasskeyOffer, { onfinish });
		await expect.element(screen.getByRole('button', ADD)).toBeVisible();
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.tab();
		await expect.element(screen.getByRole('button', ADD)).toHaveFocus();
		await userEvent.tab();
		await expect.element(screen.getByRole('button', { name: 'Not now' })).toHaveFocus();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
	});
});
