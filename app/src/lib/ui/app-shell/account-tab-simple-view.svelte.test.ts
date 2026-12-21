/** The phone's Account sheet offers Simple view right after Settings (frontend#764). */
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import AccountTab from './account-tab.svelte';

const account = { name: 'Tamsin Vale', initials: 'TV', signOut: vi.fn() };

const tab = () => page.getByRole('button', { name: 'Account' });
const sheet = () => page.getByRole('dialog', { name: 'Tamsin Vale' });

describe('AccountTab with Simple view offered', () => {
	it('has Settings, Simple view, Send feedback, the separator, then Sign out', async () => {
		render(AccountTab, { pathname: '/', account: { ...account, simpleView: vi.fn() } });
		await tab().click();
		await expect.element(sheet()).toBeVisible();
		const rows = sheet().getByRole('listitem').elements();
		expect(rows.map((row) => row.textContent?.trim())).toEqual([
			'Settings',
			'Simple view',
			'Send feedback',
			'Sign out'
		]);
		// The separator, hidden from a screen reader, sits between Send feedback and Sign out.
		const separator = rows[2].nextElementSibling;
		expect(separator?.getAttribute('aria-hidden')).toBe('true');
		expect(separator?.nextElementSibling).toBe(rows[3]);
	});

	it('turns Simple view on from the keyboard, and the sheet closes', async () => {
		const simpleView = vi.fn();
		render(AccountTab, { pathname: '/', account: { ...account, simpleView } });
		(tab().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(sheet()).toBeVisible();
		const item = sheet().getByRole('button', { name: 'Simple view' });
		(item.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		expect(simpleView).toHaveBeenCalledOnce();
		await expect.element(sheet()).not.toBeInTheDocument();
	});

	it('has no Simple view item where it is not offered', async () => {
		render(AccountTab, { pathname: '/', account });
		await tab().click();
		await expect.element(sheet()).toBeVisible();
		expect(sheet().getByRole('button', { name: 'Simple view' }).elements()).toHaveLength(0);
	});
});
