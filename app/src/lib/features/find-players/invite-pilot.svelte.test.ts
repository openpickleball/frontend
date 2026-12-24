/** The invite for a friend once the pilot is open (frontend#911): nothing is erased any more. */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import InviteFriend from './invite-friend.svelte';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));

afterEach(() => {
	for (const name of ['share', 'clipboard']) Reflect.deleteProperty(navigator, name);
});

it('invites a friend with what is true once the pilot is open', async () => {
	const writeText = vi.fn(async (text: string) => void text);
	for (const [name, value] of Object.entries({ share: undefined, clipboard: { writeText } }))
		Object.defineProperty(navigator, name, { configurable: true, value });
	await render(InviteFriend, {});
	await page.getByRole('button', { name: 'Invite them to OPEN', exact: true }).click();
	await expect
		.element(page.getByTestId('invite-status'))
		.toHaveTextContent('Invite copied. Paste it in a message to them.');
	expect(writeText.mock.calls).toEqual([
		[
			'Join me on OPEN, the free, open-source pickleball rating system. Create an account and we can record our matches together. Today every rating is a pilot rating, and it can change. Confirmed matches will count when official ratings launch.\nhttps://app.openpb.org/account/signup'
		]
	]);
});
