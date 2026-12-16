import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import NeedsYouRow from './needs-you-row.svelte';

describe('NeedsYouRow', () => {
	it('is not there at 0', async () => {
		render(NeedsYouRow, { count: 0 });
		await expect.element(page.getByTestId('needs-you-row')).not.toBeInTheDocument();
	});

	it('says "1 match needs" for one and links to the Needs you list', async () => {
		render(NeedsYouRow, { count: 1 });
		const row = page.getByTestId('needs-you-row');
		await expect.element(row).toHaveTextContent('1 match needs your attention');
		await expect.element(row).toHaveAttribute('href', '/matches?show=needs-you');
	});

	it('links to the address the page gives it', async () => {
		render(NeedsYouRow, { count: 1, href: '/players/P-4RWN-8TQ3/matches?show=needs-you' });
		await expect
			.element(page.getByTestId('needs-you-row'))
			.toHaveAttribute('href', '/players/P-4RWN-8TQ3/matches?show=needs-you');
	});

	it('says "3 matches need" for three', async () => {
		render(NeedsYouRow, { count: 3 });
		await expect
			.element(page.getByTestId('needs-you-row'))
			.toHaveTextContent('3 matches need your attention');
	});

	it('is a boxed callout, with no top line of its own', async () => {
		render(NeedsYouRow, { count: 2 });
		// The component tests load no stylesheet, so this checks the classes.
		const row = page.getByTestId('needs-you-row');
		await expect.element(row).toHaveClass('border');
		await expect.element(row).toHaveClass('rounded-lg');
		await expect.element(row).not.toHaveClass('border-t');
	});
});
