/** The player slot never says "No players found" about text it has not searched yet (frontend#899). */
import { tick } from 'svelte';
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { INVITE_HELP, type SearchFn } from '#lib/features/find-players/index.js';
import PlayerSlot from './player-slot.svelte';

it.each([
	['with the invite', INVITE_HELP.record],
	['with no invite', '']
])('says that it is searching right after new text, %s', async (_, invite) => {
	const search = vi.fn<SearchFn>(async () => ({ ok: true, items: [] }));
	await render(PlayerSlot, {
		id: 'partner',
		label: 'Your partner',
		code: null,
		invite,
		search,
		oncommit: () => {},
		onremove: () => {}
	});
	const box = page.getByRole('combobox', { name: 'Your partner' });
	const status = page.getByTestId('search-status');
	await box.fill('zzqx');
	await expect.poll(() => status.element().textContent).toContain('No players found');

	// Typed in the page and read at once, so the next search has not been sent.
	const input = box.element() as HTMLInputElement;
	for (const text of ['Bea', 'Bea M']) {
		input.value = text;
		input.dispatchEvent(new Event('input', { bubbles: true }));
		await tick();
		expect(search).toHaveBeenCalledTimes(1);
		expect(page.getByTestId('search-note').element().textContent.trim()).toBe('Searching…');
		expect(status.element().textContent.trim()).toBe('');
		expect(page.getByRole('button', { name: 'Invite them to OPEN' }).elements()).toHaveLength(0);
	}
});
