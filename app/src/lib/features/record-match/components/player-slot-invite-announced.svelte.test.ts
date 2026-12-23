/** What a screen reader hears of the invite in a player slot (frontend#899): once, not on each return. */
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- as players see it, with the region hidden from view
import PlayerSlot from './player-slot.svelte';

const box = () => page.getByRole('combobox', { name: 'Your partner' });
const invite = () => page.getByRole('button', { name: 'Invite them to OPEN' });
const status = () => page.getByTestId('search-status');
const SAID = 'No players found. Check the spelling or enter their OPEN Code. Not on OPEN yet?';

/** Every text the region holds from now on. */
function heard() {
	const region = status().element();
	const texts: string[] = [];
	const watch = new MutationObserver(() => texts.push(region.textContent.trim()));
	watch.observe(region, { childList: true, characterData: true, subtree: true });
	return texts;
}
const settle = () => new Promise((done) => setTimeout(done, 50));

async function look(sentence: string) {
	await render(PlayerSlot, {
		id: 'partner',
		label: 'Your partner',
		code: null,
		invite: sentence,
		search: async () => ({ ok: true as const, items: [] }),
		oncommit: () => {},
		onremove: () => {}
	});
	await box().fill('zzqx');
}

it('says the invite once, not again on each return to the box', async () => {
	await look('Not on OPEN yet?');
	await expect.element(status()).toHaveTextContent(SAID);
	const texts = heard();
	for (let i = 0; i < 2; i++) {
		(invite().element() as HTMLElement).focus();
		await expect.element(invite()).toHaveFocus();
		await settle();
		(box().element() as HTMLElement).focus();
		await expect.element(box()).toHaveFocus();
		await settle();
	}
	expect(texts).toEqual([]);
	// It goes with the invite.
	await box().fill('zz');
	await expect.element(invite()).not.toBeInTheDocument();
	await expect.element(status()).toHaveTextContent('');
	expect(texts.at(-1)).toBe('');
});

it('still empties on leaving the box where there is no invite', async () => {
	await look('');
	await expect.element(page.getByTestId('search-note')).toBeVisible();
	const texts = heard();
	(box().element() as HTMLElement).blur();
	await settle();
	expect(texts).toEqual(['']);
});
