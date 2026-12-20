import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { NotFound } from './index.js';

describe('NotFound', () => {
	it('titles the page and says it was not found, with a link home', async () => {
		const screen = await render(NotFound);
		await expect
			.element(screen.getByRole('heading', { level: 1, name: "We couldn't find this page" }))
			.toBeVisible();
		await expect.element(screen.getByText('Check the address, or go back home.')).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Back to home' }))
			.toHaveAttribute('href', '/');
		expect(document.title).toBe("We couldn't find this page · OPEN Pickleball");
	});

	it('leaves the link home out when asked, for a layout that has its own', async () => {
		const screen = await render(NotFound, { homeLink: false });
		await expect.element(screen.getByRole('heading', { level: 1 })).toBeVisible();
		expect(screen.container.querySelector('a')).toBeNull();
	});

	it('lets the title take focus when given a heading id', async () => {
		const screen = await render(NotFound, { headingId: 'page-title' });
		const heading = screen.getByRole('heading', { level: 1 });
		await expect.element(heading).toHaveAttribute('id', 'page-title');
		await expect.element(heading).toHaveAttribute('tabindex', '-1');
	});
});
