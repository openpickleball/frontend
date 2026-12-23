/** Simple Find a player searches on a press, so the invite must go once the text is edited (frontend#899). */
import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { KIT, openSearch } from './testing/simple-find.js';

const HELP = 'Not on OPEN yet? They need an account before you can find them here.';
const invite = () => page.getByRole('button', { name: 'Invite them to OPEN' });

it.each([
	['a name', 'Bea Marlowe'],
	['a code', KIT]
])('takes the invite away for %s that is not searched yet', async (_, text) => {
	const { box, press, search } = await openSearch();
	await box.fill('zzqx');
	await press();
	await expect.element(invite()).toBeVisible();
	await box.fill(text);
	await expect.element(invite()).not.toBeInTheDocument();
	await expect.element(page.getByRole('status')).toHaveTextContent('');
	// The error over the field stays until Search is pressed.
	await expect.element(page.getByText(/^No players found/)).toBeVisible();
	expect(search).toHaveBeenCalledTimes(1);

	// The searched text again, spaces around it or not, is what the answer is about.
	await box.fill('zzqx ');
	await expect.element(invite()).toBeVisible();
	await expect.element(page.getByRole('status')).toHaveTextContent(HELP);
});
