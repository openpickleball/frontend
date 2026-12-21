import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import AppShell from './app-shell.svelte';

const children = createRawSnippet(() => ({ render: () => '<p>The page</p>' }));

describe('AppShell in Simple view', () => {
	it('has the OPEN mark linking to Home, and no tab bar, side nav, bell or account menu', async () => {
		await render(AppShell, { pathname: '/settings', children, simple: true });
		await expect.element(page.getByText('The page')).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'OPEN', exact: true }))
			.toHaveAttribute('href', '/');
		expect(page.getByRole('navigation').elements()).toHaveLength(0);
		expect(page.getByRole('link', { name: /Notifications/ }).elements()).toHaveLength(0);
		expect(page.getByRole('button', { name: /theme/ }).elements()).toHaveLength(0);
		expect(document.querySelectorAll('[data-account-trigger]')).toHaveLength(0);
	});

	it.each(['/settings', '/simple-view', '/players/P-9HJD-3XK/insights'])(
		'starts %s with a large Back to Home button, then the page',
		async (pathname) => {
			await render(AppShell, { pathname, children, simple: true });
			const back = page.getByRole('link', { name: 'Back to Home', exact: true });
			await expect.element(back).toHaveAttribute('href', '/');
			const main = document.getElementById('main');
			expect(main?.contains(back.element())).toBe(true);
			const text = page.getByText('The page').element();
			expect(
				back.element().compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING
			).toBeTruthy();
		}
	);

	it('has no Back to Home on Home', async () => {
		await render(AppShell, { pathname: '/', children, simple: true });
		await expect.element(page.getByText('The page')).toBeVisible();
		expect(page.getByRole('link', { name: 'Back to Home' }).elements()).toHaveLength(0);
	});

	it('keeps the footer with the source code link', async () => {
		await render(AppShell, { pathname: '/', children, simple: true });
		await expect
			.element(page.getByRole('contentinfo').getByRole('link', { name: /View the source code/ }))
			.toHaveAttribute('href', 'https://github.com/openpickleball/frontend');
	});

	it('has the skip link, which moves focus to the main area', async () => {
		await render(AppShell, { pathname: '/settings', children, simple: true });
		await userEvent.keyboard('{Tab}');
		const skip = page.getByRole('link', { name: 'Skip to content' });
		await expect.element(skip).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByRole('main')).toHaveFocus();
	});
});
