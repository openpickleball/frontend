import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { mainNav, signIn } from './helpers';

// Simple Home (frontend#759) on the mock build, where Simple view is offered before the release.
// The made-up player has ratings and matches waiting for them.

test('Simple Home shows the greeting, a waiting match, the ratings and the tasks', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
	await page.goto('/');

	await expect(page.getByRole('heading', { level: 1, name: /^Hello/ })).toBeFocused();
	await expect(mainNav(page)).toHaveCount(0);
	await expect(
		page.getByText(/^\d+ match(es)? (is|are) waiting for you to check\.$/)
	).toBeVisible();
	const check = page.getByRole('link', { name: 'Check the score', exact: true });
	await expect(check).toHaveAttribute('href', /^\/matches\/M-/);
	await expect(page.getByText('Your doubles rating', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Find a player', exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Get help', exact: true })).toHaveAttribute(
		'href',
		/^mailto:/
	);

	// A button opens its page, and Back to Home comes back.
	await page.getByRole('link', { name: 'Find a player', exact: true }).click();
	await expect(page).toHaveURL('/players');
	await page.getByRole('link', { name: 'Back to Home', exact: true }).click();
	await expect(page).toHaveURL('/');

	// The way back to the standard view.
	await page.getByRole('button', { name: 'Use the standard view', exact: true }).click();
	await expect(page).toHaveURL('/settings');
	await expect(mainNav(page)).toHaveCount(1);
	await page.getByRole('link', { name: 'Home', exact: true }).filter({ visible: true }).click();
	await expect(page.getByRole('heading', { level: 2, name: 'Current ratings' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Use the standard view' })).toHaveCount(0);
});
