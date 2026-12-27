import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import AccountMenu from './account-menu.svelte';

// A link click would leave the test page. Keep the click, drop the navigation.
const stay = (event: MouseEvent) => {
	if ((event.target as Element).closest('a')) event.preventDefault();
};

const signOut = vi.fn();
const account = { name: 'Tamsin Vale', initials: 'TV', signOut };

describe('AccountMenu', () => {
	beforeEach(() => {
		signOut.mockClear();
		document.addEventListener('click', stay);
	});
	afterEach(() => document.removeEventListener('click', stay));

	const button = () => page.getByRole('button', { name: 'Tamsin Vale, account menu' });
	const menu = () => page.getByRole('menu');

	it('opens with Settings, Send feedback and Sign out, in that order', async () => {
		render(AccountMenu, { pathname: '/', account });
		await button().click();
		await expect.element(menu()).toBeVisible();
		const items = page.getByRole('menuitem').elements();
		expect(items.map((item) => item.textContent?.trim())).toEqual([
			'Settings',
			'Send feedback',
			'Sign out'
		]);
		// The separator sits between Send feedback and Sign out.
		const children = [...menu().element().children];
		const separator = children.findIndex((child) => child.getAttribute('role') === 'separator');
		expect(children[separator - 1].textContent?.trim()).toBe('Send feedback');
		expect(children[separator + 1].textContent?.trim()).toBe('Sign out');
		expect(page.getByRole('menuitem', { name: 'Public profile' }).elements()).toHaveLength(0);
		expect(page.getByRole('menuitem', { name: 'Edit details' }).elements()).toHaveLength(0);
	});

	it('opens and moves with the keyboard, and Escape gives focus back to the button', async () => {
		render(AccountMenu, { pathname: '/', account });
		(button().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(menu()).toBeVisible();
		// Opened from the keyboard, the first item has focus.
		await expect.element(page.getByRole('menuitem', { name: 'Settings' })).toHaveFocus();
		await userEvent.keyboard('{ArrowDown}');
		await expect.element(page.getByRole('menuitem', { name: 'Send feedback' })).toHaveFocus();
		await userEvent.keyboard('{ArrowDown}');
		await expect.element(page.getByRole('menuitem', { name: 'Sign out' })).toHaveFocus();
		await userEvent.keyboard('{Escape}');
		await expect.element(menu()).not.toBeInTheDocument();
		await expect.element(button()).toHaveFocus();
	});

	it('opens the feedback dialog from Send feedback', async () => {
		render(AccountMenu, { pathname: '/', account });
		await button().click();
		await page.getByRole('menuitem', { name: 'Send feedback' }).click();
		await expect.element(menu()).not.toBeInTheDocument();
		await expect.element(page.getByRole('dialog', { name: 'Send feedback' })).toBeVisible();
		// Closing it puts focus back on the account button, not the page body.
		await userEvent.keyboard('{Escape}');
		await expect
			.element(page.getByRole('dialog', { name: 'Send feedback' }))
			.not.toBeInTheDocument();
		await expect.element(button()).toHaveFocus();
	});

	it('signs out from the keyboard', async () => {
		render(AccountMenu, { pathname: '/', account });
		(button().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByRole('menuitem', { name: 'Settings' })).toHaveFocus();
		await userEvent.keyboard('{ArrowDown}{ArrowDown}');
		await expect.element(page.getByRole('menuitem', { name: 'Sign out' })).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => signOut.mock.calls.length).toBe(1);
	});

	it('marks Settings on Profile details and on its other pages', async () => {
		const first = await render(AccountMenu, { pathname: '/profile/details', account });
		await expect.element(button()).toHaveAttribute('data-current');
		await button().click();
		await expect
			.element(page.getByRole('menuitem', { name: 'Settings' }))
			.toHaveAttribute('aria-current', 'page');
		await userEvent.keyboard('{Escape}');
		await first.unmount();

		render(AccountMenu, { pathname: '/profile/data', account });
		await expect.element(button()).toHaveAttribute('data-current');
		await button().click();
		await expect
			.element(page.getByRole('menuitem', { name: 'Settings' }))
			.toHaveAttribute('aria-current', 'page');
	});

	it('does not look current on other pages', async () => {
		render(AccountMenu, { pathname: '/players', account });
		await expect.element(button()).not.toHaveAttribute('data-current');
	});
});
