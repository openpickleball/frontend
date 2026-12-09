import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import ProfileHeader from './profile-header.svelte';

// The header shared by Home, a profile and the Insights pages. Made-up player.

describe('ProfileHeader', () => {
	it('shows the name as the h1 with the place and division, and no page label', async () => {
		render(ProfileHeader, {
			name: 'Oren Quill',
			titleId: 'player-title',
			place: 'Harrowmere, Quenmarch',
			divisionAge: "Men's division · Age group 35+"
		});
		await expect.element(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
		await expect.element(page.getByText('Harrowmere, Quenmarch')).toBeVisible();
		await expect.element(page.getByTestId('player-division-age')).toBeVisible();
		await expect.element(page.getByText('Insights')).not.toBeInTheDocument();
	});

	it('shows the page label above the name in the compact variant', async () => {
		render(ProfileHeader, {
			name: 'Oren Quill',
			titleId: 'player-title',
			place: 'Harrowmere, Quenmarch',
			pageName: 'Rating history',
			compact: true
		});
		await expect.element(page.getByText('Rating history')).toBeVisible();
		await expect.element(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
		await expect.element(page.getByTestId('player-place')).toBeVisible();
	});

	it('leaves out place and division that the viewer is not shown', async () => {
		render(ProfileHeader, { name: 'Oren Quill', titleId: 'player-title' });
		await expect.element(page.getByTestId('player-place')).not.toBeInTheDocument();
		await expect.element(page.getByTestId('player-division-age')).not.toBeInTheDocument();
	});
});
