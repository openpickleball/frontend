import { expect, test } from './fixtures';
import { GRANTED_CLUB, MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// A pick for a club's rankings changes the address (frontend#993). It must not load the club again,
// which would take the page away for a moment and drop keyboard focus. Runs against
// PUBLIC_API_MOCK=all.

test('a pick with the keyboard keeps the page and its focus, and reads only the ranking', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(`/clubs/${GRANTED_CLUB}`);
	const rankings = page.getByRole('region', { name: 'Rankings' });
	await expect(rankings.getByRole('listitem')).toHaveCount(1);
	await expect(page.getByRole('region', { name: 'Members' }).getByRole('listitem')).toHaveCount(6);
	const reads: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (pathname.startsWith('/api/')) reads.push(pathname + search);
	});
	const singles = rankings.getByRole('radio', { name: 'Singles' });
	await rankings.getByRole('radio', { name: 'Doubles' }).focus();
	await page.keyboard.press('ArrowRight');
	await expect(page).toHaveURL(`/clubs/${GRANTED_CLUB}?format=singles`);
	await expect(rankings.getByRole('list', { name: 'Singles rankings' })).toBeVisible();
	await page.waitForLoadState('networkidle');
	await expect(singles).toBeChecked();
	await expect(singles).toBeFocused();
	expect(reads).toEqual([`/api/v1/clubs/${GRANTED_CLUB}/rankings?rating_format=singles`]);
});
