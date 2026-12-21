import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import AppShell from './app-shell.svelte';

const children = createRawSnippet(() => ({ render: () => '<p>The page</p>' }));

/** The footer's first paragraph, which holds the license sentence. */
function licenseLine(): HTMLElement {
	const footer = page.getByRole('contentinfo').element();
	const line = footer.querySelector('p');
	if (!(line instanceof HTMLElement)) throw new Error('No footer paragraph');
	return line;
}

function footerLinks(): HTMLElement[] {
	return [...page.getByRole('contentinfo').element().querySelectorAll('a')];
}

describe('the Simple layout chrome (frontend#764)', () => {
	it('writes the footer text in text-muted, for 7 to 1, not text-faint', async () => {
		await render(AppShell, { pathname: '/settings', children, simple: true });
		await expect.element(page.getByText('The page')).toBeVisible();
		expect(licenseLine().classList.contains('text-muted')).toBe(true);
		expect(licenseLine().classList.contains('text-faint')).toBe(false);
	});

	it('makes every footer link at least 44px high', async () => {
		await render(AppShell, { pathname: '/settings', children, simple: true });
		await expect.element(page.getByText('The page')).toBeVisible();
		const links = footerLinks();
		expect(links).toHaveLength(4);
		for (const link of links) {
			expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
		}
	});

	it('makes the OPEN mark in the header at least 44px high', async () => {
		await render(AppShell, { pathname: '/settings', children, simple: true });
		const mark = page.getByRole('link', { name: 'OPEN', exact: true });
		await expect.element(mark).toBeVisible();
		expect(mark.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
	});
});

describe('the standard layout chrome', () => {
	it('keeps the footer text in text-faint and its links at text height', async () => {
		await render(AppShell, { pathname: '/settings', children });
		await expect.element(page.getByText('The page')).toBeVisible();
		expect(licenseLine().classList.contains('text-faint')).toBe(true);
		for (const link of footerLinks()) {
			expect(link.classList.contains('min-h-11')).toBe(false);
			expect(link.getBoundingClientRect().height).toBeLessThan(44);
		}
	});

	it('keeps the top bar OPEN mark at its own height', async () => {
		await render(AppShell, { pathname: '/settings', children });
		const mark = page.getByRole('link', { name: 'OPEN', exact: true });
		await expect.element(mark).toBeVisible();
		expect(mark.element().getBoundingClientRect().height).toBeLessThan(44);
	});
});
