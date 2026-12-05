import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AgreementsStore, type AgreementName } from '../agreements.svelte.js';
import AgreementsNotice from './agreements-notice.svelte';

// The router and the sign out service have their own tests.
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));

function heldStore(pending: AgreementName[] = ['terms_of_service', 'privacy_policy']) {
	const store = new AgreementsStore();
	store.status = 'held';
	store.pending = pending;
	return store;
}

afterEach(async () => {
	await page.viewport(414, 896);
});

describe('AgreementsNotice', () => {
	it('shows nothing while the account is clear', async () => {
		const screen = await render(AgreementsNotice, { store: new AgreementsStore() });
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('names both agreements, each with a link that opens in a new tab', async () => {
		const screen = await render(AgreementsNotice, { store: heldStore() });
		await expect
			.element(
				screen.getByRole('heading', { name: 'We updated our Terms of Service and Privacy Policy' })
			)
			.toBeVisible();
		const terms = screen.getByRole('link', { name: 'Terms of Service (opens in a new tab)' });
		await expect.element(terms).toHaveAttribute('href', 'https://openpb.org/terms/');
		await expect.element(terms).toHaveAttribute('target', '_blank');
		await expect.element(terms).toHaveAttribute('rel', 'noopener');
		const privacy = screen.getByRole('link', { name: 'Privacy Policy (opens in a new tab)' });
		await expect.element(privacy).toHaveAttribute('href', 'https://openpb.org/privacy/');
		await expect.element(privacy).toHaveAttribute('target', '_blank');
		expect(screen.getByRole('checkbox').all()).toHaveLength(2);
		await expect.element(screen.getByRole('button', { name: 'Accept' })).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Sign out' })).toBeVisible();
		await expect.element(screen.getByRole('link', { name: 'Settings' })).toBeVisible();
	});

	it('names only the one that changed', async () => {
		const screen = await render(AgreementsNotice, { store: heldStore(['privacy_policy']) });
		await expect
			.element(screen.getByRole('heading', { name: 'We updated our Privacy Policy' }))
			.toBeVisible();
		expect(screen.getByRole('checkbox').all()).toHaveLength(1);
		await expect
			.element(screen.getByRole('checkbox', { name: /I agree to the updated Privacy Policy/ }))
			.toBeVisible();
		expect(screen.getByRole('link', { name: /Terms of Service/ }).all()).toHaveLength(0);
	});

	it('shows the error on an unticked box', async () => {
		const store = heldStore();
		const screen = await render(AgreementsNotice, { store });
		await screen.getByRole('checkbox', { name: /Terms of Service/ }).click();
		await screen.getByRole('button', { name: 'Accept' }).click();
		const privacy = screen.getByRole('checkbox', { name: /Privacy Policy/ });
		await expect.element(privacy).toHaveAttribute('aria-invalid', 'true');
		await expect.element(privacy).toHaveAccessibleDescription('Accept the Privacy Policy.');
		await expect
			.element(screen.getByRole('checkbox', { name: /Terms of Service/ }))
			.not.toHaveAttribute('aria-invalid');
	});

	it('shows the errors of a 422 on their fields', async () => {
		const store = heldStore();
		store.fieldErrors = { terms_of_service: 'Accept the Terms of Service.' };
		const screen = await render(AgreementsNotice, { store });
		const terms = screen.getByRole('checkbox', { name: /Terms of Service/ });
		await expect.element(terms).toHaveAttribute('aria-invalid', 'true');
		await expect.element(terms).toHaveAccessibleDescription('Accept the Terms of Service.');
	});

	it('sends what is ticked, and keeps the boxes ticked after a failure', async () => {
		const store = heldStore();
		const accept = vi.spyOn(store, 'accept').mockImplementation(async () => {
			store.failure = 'Something went wrong on our side. Wait a moment, then try again.';
		});
		const screen = await render(AgreementsNotice, { store });
		await screen.getByRole('checkbox', { name: /Terms of Service/ }).click();
		await screen.getByRole('checkbox', { name: /Privacy Policy/ }).click();
		await screen.getByRole('button', { name: 'Accept' }).click();
		expect(accept).toHaveBeenCalledWith({ terms_of_service: true, privacy_policy: true });
		await expect
			.element(screen.getByText('Something went wrong on our side. Wait a moment, then try again.'))
			.toBeVisible();
		await expect.element(screen.getByRole('checkbox', { name: /Terms of Service/ })).toBeChecked();
		await expect.element(screen.getByRole('checkbox', { name: /Privacy Policy/ })).toBeChecked();
	});

	it('marks Accept busy while sending', async () => {
		const store = heldStore();
		store.submitting = true;
		const screen = await render(AgreementsNotice, { store });
		const button = screen.getByRole('button', { name: /Accept/ });
		await expect.element(button).toHaveAttribute('aria-busy', 'true');
		await expect.element(button).toHaveAttribute('aria-disabled', 'true');
	});

	it('offers Try again when the list could not be read', async () => {
		const store = new AgreementsStore();
		store.status = 'error';
		store.failure = "We can't reach the server. Check your connection and try again.";
		const retry = vi.spyOn(store, 'retry').mockResolvedValue();
		const screen = await render(AgreementsNotice, { store });
		await expect
			.element(screen.getByText("We can't reach the server. Check your connection and try again."))
			.toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Sign out' })).toBeVisible();
		await screen.getByRole('button', { name: 'Try again' }).click();
		expect(retry).toHaveBeenCalledOnce();
	});

	it('moves focus to its heading when a hold starts after the page loaded', async () => {
		const store = new AgreementsStore();
		const screen = await render(AgreementsNotice, { store, focusOnHold: true });
		store.status = 'held';
		store.pending = ['privacy_policy'];
		flushSync();
		const heading = screen.getByRole('heading', { name: 'We updated our Privacy Policy' });
		await vi.waitFor(() => expect(document.activeElement).toBe(heading.element()));
		expect(getComputedStyle(heading.element()).scrollMarginTop).not.toBe('0px');
	});

	it('leaves focus alone when the hold was there on load', async () => {
		const store = new AgreementsStore();
		const screen = await render(AgreementsNotice, { store, focusOnHold: false });
		store.status = 'held';
		store.pending = ['privacy_policy'];
		flushSync();
		await expect.element(screen.getByRole('heading')).toBeVisible();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(document.activeElement).toBe(document.body);
	});

	it('leaves focus alone while a dialog is open', async () => {
		const dialog = document.createElement('div');
		dialog.setAttribute('role', 'dialog');
		document.body.append(dialog);
		try {
			const store = new AgreementsStore();
			const screen = await render(AgreementsNotice, { store, focusOnHold: true });
			store.status = 'held';
			store.pending = ['privacy_policy'];
			flushSync();
			await expect.element(screen.getByRole('heading')).toBeVisible();
			await new Promise((resolve) => setTimeout(resolve, 50));
			expect(document.activeElement).not.toBe(screen.getByRole('heading').element());
		} finally {
			dialog.remove();
		}
	});

	it('fits a 320px screen without scrolling sideways', async () => {
		await page.viewport(320, 800);
		const screen = await render(AgreementsNotice, { store: heldStore() });
		await expect.element(screen.getByRole('button', { name: 'Accept' })).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		expect((screen.container as HTMLElement).scrollWidth).toBeLessThanOrEqual(320);
	});

	it('works by keyboard in reading order: links, boxes, Accept, Sign out', async () => {
		const store = heldStore();
		const accept = vi.spyOn(store, 'accept').mockResolvedValue();
		const screen = await render(AgreementsNotice, { store });
		const order: string[] = [];
		for (let i = 0; i < 6; i++) {
			await userEvent.tab();
			const el = document.activeElement as HTMLElement;
			order.push(
				el.getAttribute('type') === 'checkbox' ? `box:${el.id}` : (el.textContent ?? '').trim()
			);
		}
		expect(order).toEqual([
			'box:agreements-terms_of_service',
			'Terms of Service (opens in a new tab)',
			'box:agreements-privacy_policy',
			'Privacy Policy (opens in a new tab)',
			'Accept',
			'Sign out'
		]);
		// Tick both from the keyboard, then accept.
		(screen.getByRole('checkbox', { name: /Terms/ }).element() as HTMLElement).focus();
		await userEvent.keyboard(' ');
		await userEvent.tab();
		await userEvent.tab();
		await userEvent.keyboard(' ');
		await userEvent.tab();
		await userEvent.tab();
		expect(document.activeElement?.textContent?.trim()).toBe('Accept');
		await userEvent.keyboard('{Enter}');
		expect(accept).toHaveBeenCalledWith({ terms_of_service: true, privacy_policy: true });
	});
});
