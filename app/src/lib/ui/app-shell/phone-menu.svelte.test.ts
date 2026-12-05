import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import PhoneMenu from './phone-menu.svelte';

// A link click would leave the test page. Keep the click, drop the navigation.
const stay = (event: MouseEvent) => {
	if ((event.target as Element).closest('a')) event.preventDefault();
};

describe('PhoneMenu', () => {
	beforeEach(() => document.addEventListener('click', stay));
	afterEach(() => document.removeEventListener('click', stay));

	const menu = () => page.getByRole('button', { name: 'Menu' });
	const sheet = () => page.getByRole('dialog', { name: 'Menu' });

	it('opens a sheet with Players, Rankings, Profile, Settings and the help links for a player', async () => {
		render(PhoneMenu, { pathname: '/' });
		await expect.element(menu()).toHaveAttribute('aria-expanded', 'false');
		await menu().click();
		await expect.element(sheet()).toBeVisible();
		await expect.element(menu()).toHaveAttribute('aria-expanded', 'true');
		const links = sheet().getByRole('navigation', { name: 'More' }).getByRole('link');
		expect(links.elements().map((link) => link.textContent?.trim())).toEqual([
			'Players',
			'Rankings',
			'Profile',
			'Settings'
		]);
		await expect.element(sheet().getByRole('heading', { level: 3, name: 'Help' })).toBeVisible();
		await expect.element(sheet().getByRole('button', { name: 'Send feedback' })).toBeVisible();
		await expect
			.element(sheet().getByRole('link', { name: 'Help for players' }))
			.toHaveAttribute('href', 'mailto:info@openpb.org?subject=Player%20help');
		await expect.element(sheet().getByRole('link', { name: 'Help for partners' })).toBeVisible();
		expect(sheet().getByRole('link', { name: 'Help for organizers' }).elements()).toHaveLength(0);
	});

	it('adds Events between Players and Profile, and organizer help, for an organizer member', async () => {
		render(PhoneMenu, { pathname: '/', organizer: true });
		await menu().click();
		const links = sheet().getByRole('navigation', { name: 'More' }).getByRole('link');
		await expect.element(links.nth(2)).toHaveTextContent('Events');
		expect(links.elements().map((link) => link.getAttribute('href'))).toEqual([
			'/players',
			'/rankings',
			'/organizer',
			'/profile',
			'/settings'
		]);
		await expect.element(sheet().getByRole('link', { name: 'Help for organizers' })).toBeVisible();
	});

	it('opens from the bottom of the screen', async () => {
		render(PhoneMenu, { pathname: '/' });
		await menu().click();
		await expect.element(sheet()).toHaveAttribute('data-side', 'bottom');
	});

	it('moves focus into the sheet, and Escape closes it and gives focus back to Menu', async () => {
		render(PhoneMenu, { pathname: '/' });
		(menu().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(sheet()).toBeVisible();
		await expect.poll(() => sheet().element().contains(document.activeElement)).toBe(true);
		await userEvent.keyboard('{Escape}');
		await expect.element(sheet()).not.toBeInTheDocument();
		await expect.element(menu()).toHaveFocus();
	});

	it('closes with the close button and gives focus back to Menu', async () => {
		render(PhoneMenu, { pathname: '/' });
		await menu().click();
		await sheet().getByRole('button', { name: 'Close' }).click();
		await expect.element(sheet()).not.toBeInTheDocument();
		await expect.element(menu()).toHaveFocus();
	});

	it('closes when a page link is chosen', async () => {
		render(PhoneMenu, { pathname: '/' });
		await menu().click();
		await sheet().getByRole('link', { name: 'Profile' }).click();
		await expect.element(sheet()).not.toBeInTheDocument();
	});

	it('marks the current page in the sheet, and Menu looks current', async () => {
		render(PhoneMenu, { pathname: '/organizer/events/E-1234', organizer: true });
		await expect.element(menu()).toHaveAttribute('data-current');
		await menu().click();
		await expect
			.element(sheet().getByRole('link', { name: 'Events' }))
			.toHaveAttribute('aria-current', 'page');
		await expect
			.element(sheet().getByRole('link', { name: 'Profile' }))
			.not.toHaveAttribute('aria-current');
	});

	it('marks Settings, not Profile, on a settings page, and Menu looks current', async () => {
		render(PhoneMenu, { pathname: '/profile/privacy' });
		await expect.element(menu()).toHaveAttribute('data-current');
		await menu().click();
		await expect
			.element(sheet().getByRole('link', { name: 'Settings' }))
			.toHaveAttribute('aria-current', 'page');
		await expect
			.element(sheet().getByRole('link', { name: 'Profile' }))
			.not.toHaveAttribute('aria-current');
	});

	it('closes when Settings is chosen', async () => {
		render(PhoneMenu, { pathname: '/' });
		await menu().click();
		await sheet().getByRole('link', { name: 'Settings' }).click();
		await expect.element(sheet()).not.toBeInTheDocument();
	});

	it('does not look current on a tab page', async () => {
		render(PhoneMenu, { pathname: '/matches', organizer: true });
		await expect.element(menu()).not.toHaveAttribute('data-current');
	});
});
