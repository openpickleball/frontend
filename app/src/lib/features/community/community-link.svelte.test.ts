import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import CommunityLink from './community-link.svelte';

describe('CommunityLink', () => {
	it.each(['', '?format=singles'])('links to the Community page, keeping "%s"', async (query) => {
		await render(CommunityLink, { query });
		const section = page.getByRole('region', { name: 'Community' });
		await expect
			.element(
				section.getByText(
					"See how many matches are played in OPEN, and how OPEN's predictions turned out in a published test.",
					{
						exact: true
					}
				)
			)
			.toBeVisible();
		await expect
			.element(section.getByRole('link', { name: 'Community page' }))
			.toHaveAttribute('href', `/insights/community${query}`);
	});
});
