import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { TWO_FACTOR_LINK } from '../copy.js';
import TwoFactorNeeded from './two-factor-needed.svelte';

describe('TwoFactorNeeded', () => {
	it('shows the title, the text and a link to set up two-factor', async () => {
		await render(TwoFactorNeeded, {
			title: 'Turn on two-factor sign-in to see members.',
			text: 'Organizer members need two-factor sign-in.'
		});
		await expect
			.element(page.getByText('Turn on two-factor sign-in to see members.'))
			.toBeVisible();
		await expect
			.element(page.getByText(/Organizer members need two-factor sign-in\./))
			.toBeVisible();
		const link = page.getByRole('link', { name: TWO_FACTOR_LINK });
		await expect.element(link).toBeVisible();
		await expect.element(link).toHaveAttribute('href', expect.stringMatching(/two-factor$/));
	});

	it('passes a class to the alert', async () => {
		const { container } = await render(TwoFactorNeeded, {
			title: 'Title',
			text: 'Text',
			class: 'mt-8 max-w-md'
		});
		expect(container.querySelector('[role="alert"], [data-slot="alert"]')?.className).toContain(
			'max-w-md'
		);
	});
});
