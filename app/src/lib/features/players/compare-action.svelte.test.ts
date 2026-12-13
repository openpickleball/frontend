import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import CompareAction from './compare-action.svelte';

const THEM = 'P-9HJD-3XKB';
const ME = 'P-4RWN-8TQX';

describe('CompareAction', () => {
	it("links another player's profile to its compare page", async () => {
		await render(CompareAction, { code: THEM, viewer: ME });
		const link = page.getByRole('link', { name: 'Compare with you' });
		await expect.element(link).toBeVisible();
		await expect.element(link).toHaveAttribute('href', `/players/${THEM}/compare`);
	});

	it('is left out on your own profile', async () => {
		await render(CompareAction, { code: ME, viewer: ME });
		await expect
			.element(page.getByRole('link', { name: 'Compare with you' }))
			.not.toBeInTheDocument();
	});

	it('is left out when you have no player, or your code is not known yet', async () => {
		await render(CompareAction, { code: THEM, viewer: null });
		await expect
			.element(page.getByRole('link', { name: 'Compare with you' }))
			.not.toBeInTheDocument();
	});
});
