import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import AccountTab from './account-tab.svelte';
import TabBar from './tab-bar.svelte';

// A link click would leave the test page. Keep the click, drop the navigation.
const stay = (event: MouseEvent) => {
	if ((event.target as Element).closest('a')) event.preventDefault();
};

const signOut = vi.fn();
const account = { name: 'Tamsin Vale', initials: 'TV', signOut };

describe('AccountTab', () => {
	beforeEach(() => {
		signOut.mockClear();
		document.addEventListener('click', stay);
	});
	afterEach(() => document.removeEventListener('click', stay));

	const tab = () => page.getByRole('button', { name: 'Account' });
	const sheet = () => page.getByRole('dialog', { name: 'Tamsin Vale' });

	it('opens a sheet from the bottom with the account items in order', async () => {
		render(AccountTab, { pathname: '/', account });
		await expect.element(tab()).toHaveAttribute('aria-expanded', 'false');
		await tab().click();
		await expect.element(sheet()).toBeVisible();
		await expect.element(sheet()).toHaveAttribute('data-side', 'bottom');
		const rows = sheet().getByRole('listitem').elements();
		expect(rows.map((row) => row.textContent?.trim()).filter(Boolean)).toEqual([
			'Settings',
			'Send feedback',
			'Sign out'
		]);
		// The separator, hidden from a screen reader, sits between Send feedback and Sign out.
		const separator = rows[1].nextElementSibling;
		expect(separator?.getAttribute('aria-hidden')).toBe('true');
		expect(separator?.nextElementSibling).toBe(rows[2]);
		await expect
			.element(sheet().getByRole('link', { name: 'Settings' }))
			.toHaveAttribute('href', '/settings');
		expect(sheet().getByRole('link', { name: 'Edit details' }).elements()).toHaveLength(0);
		// No Record a match, no Organize, no help links: those are tabs or in Settings.
		for (const gone of ['Record a match', 'Organize', 'Help for players']) {
			expect(sheet().getByText(gone).elements()).toHaveLength(0);
		}
	});

	it('moves focus into the sheet, and Escape closes it and gives focus back to the tab', async () => {
		render(AccountTab, { pathname: '/', account });
		(tab().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(sheet()).toBeVisible();
		await expect.poll(() => sheet().element().contains(document.activeElement)).toBe(true);
		await userEvent.keyboard('{Escape}');
		await expect.element(sheet()).not.toBeInTheDocument();
		await expect.element(tab()).toHaveFocus();
	});

	it('closes when a link is chosen', async () => {
		render(AccountTab, { pathname: '/', account });
		await tab().click();
		await sheet().getByRole('link', { name: 'Settings' }).click();
		await expect.element(sheet()).not.toBeInTheDocument();
	});

	it('opens the feedback dialog and closes the sheet', async () => {
		render(AccountTab, { pathname: '/', account });
		await tab().click();
		await sheet().getByRole('button', { name: 'Send feedback' }).click();
		await expect.element(sheet()).not.toBeInTheDocument();
		await expect.element(page.getByRole('dialog', { name: 'Send feedback' })).toBeVisible();
		// Closing it puts focus back on the Account tab, not the page body.
		await userEvent.keyboard('{Escape}');
		await expect
			.element(page.getByRole('dialog', { name: 'Send feedback' }))
			.not.toBeInTheDocument();
		await expect.element(tab()).toHaveFocus();
	});

	it('signs out and closes the sheet', async () => {
		render(AccountTab, { pathname: '/', account });
		await tab().click();
		await sheet().getByRole('button', { name: 'Sign out' }).click();
		expect(signOut).toHaveBeenCalledOnce();
		await expect.element(sheet()).not.toBeInTheDocument();
	});

	it('marks Settings on Profile details and on its other pages', async () => {
		const first = await render(AccountTab, { pathname: '/profile/details', account });
		await expect.element(tab()).toHaveAttribute('data-current');
		await tab().click();
		await expect
			.element(sheet().getByRole('link', { name: 'Settings' }))
			.toHaveAttribute('aria-current', 'page');
		await userEvent.keyboard('{Escape}');
		await first.unmount();

		render(AccountTab, { pathname: '/profile/privacy', account });
		await expect.element(tab()).toHaveAttribute('data-current');
		await tab().click();
		await expect
			.element(sheet().getByRole('link', { name: 'Settings' }))
			.toHaveAttribute('aria-current', 'page');
	});

	it('does not look current on a tab page', async () => {
		render(AccountTab, { pathname: '/players', account });
		await expect.element(tab()).not.toHaveAttribute('data-current');
	});
});

describe('TabBar at 320px', () => {
	// Five tabs for an organizer member or a club admin: Home, Record, Players, Organize and Account. Each label stays
	// on one line and no tab is wider than its column, also when its label is semibold.
	it('fits five tabs with no wrap and no overflow', async () => {
		await page.viewport(320, 800);
		for (const pathname of [
			'/',
			'/organizer',
			'/record',
			'/players',
			'/clubs/C-TEST-0001/manage',
			'/profile/privacy'
		]) {
			const view = await render(TabBar, { pathname, account, organize: true });
			const bar = page.getByRole('navigation', { name: 'Main' }).element() as HTMLElement;
			expect(bar.scrollWidth, pathname).toBeLessThanOrEqual(bar.clientWidth);
			const tabs = [...bar.children] as HTMLElement[];
			expect(tabs).toHaveLength(5);
			for (const item of tabs) {
				expect(item.scrollWidth, `${pathname}: ${item.textContent}`).toBeLessThanOrEqual(
					item.clientWidth
				);
				const label = item.tagName === 'A' ? item.lastChild : null;
				if (label) {
					const range = document.createRange();
					range.selectNodeContents(item);
					const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
					// The icon sits above the label: two rows at most (icon, label), never a wrapped label.
					expect(lines.size, `${pathname}: ${item.textContent}`).toBeLessThanOrEqual(2);
				}
			}
			await view.unmount();
		}
	});
});
