/** Settings in Simple view (frontend#758): the Simple layout has no side nav to hold Sign out. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';
import SettingsPage from './+page.svelte';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	beforeNavigate: vi.fn(),
	goto: vi.fn()
}));

/** The block that holds Sign out on the page. */
const signOutBlock = () =>
	page.getByRole('button', { name: 'Sign out' }).element().parentElement as HTMLElement;

afterEach(() => {
	session.reset();
	simpleView.chosen = false;
});

describe('Sign out on Settings', () => {
	it('shows at every width in Simple view', async () => {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		simpleView.chosen = true;
		await render(SettingsPage);
		await expect.element(page.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
		expect(signOutBlock().classList.contains('lg:hidden')).toBe(false);
	});

	it('leaves it to the side nav from 1024px in the standard view', async () => {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		await render(SettingsPage);
		await expect.element(page.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
		expect(signOutBlock().classList.contains('lg:hidden')).toBe(true);
	});
});
