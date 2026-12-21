/** The side nav's account menu offers Simple view right after Settings (frontend#764). */
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import AccountMenu from './account-menu.svelte';

const account = { name: 'Tamsin Vale', initials: 'TV', signOut: vi.fn() };

const button = () => page.getByRole('button', { name: 'Tamsin Vale, account menu' });
const menu = () => page.getByRole('menu');
const items = () => page.getByRole('menuitem').elements();

describe('AccountMenu with Simple view offered', () => {
	it('has Settings, Simple view, Send feedback, the separator, then Sign out', async () => {
		render(AccountMenu, { pathname: '/', account: { ...account, simpleView: vi.fn() } });
		await button().click();
		await expect.element(menu()).toBeVisible();
		expect(items().map((item) => item.textContent?.trim())).toEqual([
			'Settings',
			'Simple view',
			'Send feedback',
			'Sign out'
		]);
		// The separator sits between Send feedback and Sign out, as before.
		const children = [...menu().element().children];
		const separator = children.findIndex((child) => child.getAttribute('role') === 'separator');
		expect(children[separator - 1].textContent?.trim()).toBe('Send feedback');
		expect(children[separator + 1].textContent?.trim()).toBe('Sign out');
	});

	it('turns Simple view on from the keyboard, and the menu closes', async () => {
		const simpleView = vi.fn();
		render(AccountMenu, { pathname: '/', account: { ...account, simpleView } });
		(button().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByRole('menuitem', { name: 'Settings' })).toHaveFocus();
		await userEvent.keyboard('{ArrowDown}');
		await expect.element(page.getByRole('menuitem', { name: 'Simple view' })).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		expect(simpleView).toHaveBeenCalledOnce();
		await expect.element(menu()).not.toBeInTheDocument();
	});

	it('has no Simple view item where it is not offered', async () => {
		render(AccountMenu, { pathname: '/', account });
		await button().click();
		await expect.element(menu()).toBeVisible();
		expect(page.getByRole('menuitem', { name: 'Simple view' }).elements()).toHaveLength(0);
	});
});
