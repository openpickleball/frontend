import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import AccountMenu from './account-menu.svelte';

const signOut = vi.fn();

/** The text the button shows, before the screen reader only part. */
const shownName = (el: Element) =>
	el.querySelector('span.truncate')?.firstChild?.textContent?.trim();

describe('AccountMenu name', () => {
	it('shows only the first name, and names the button by the full name', async () => {
		render(AccountMenu, {
			pathname: '/',
			account: { name: 'Tamsin Vale', firstName: 'Tamsin', initials: 'TV', signOut }
		});
		const button = page.getByRole('button', { name: 'Tamsin Vale, account menu' });
		await expect.element(button).toBeVisible();
		expect(shownName(button.element())).toBe('Tamsin');
	});

	it('shows the display name when there is no first name', async () => {
		render(AccountMenu, {
			pathname: '/',
			account: { name: 'Tamsin Vale', firstName: '', initials: 'TV', signOut }
		});
		const button = page.getByRole('button', { name: 'Tamsin Vale, account menu' });
		await expect.element(button).toBeVisible();
		expect(shownName(button.element())).toBe('Tamsin Vale');
	});
});
