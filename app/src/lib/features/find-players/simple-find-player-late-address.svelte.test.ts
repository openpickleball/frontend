/**
 * Find a player in Simple view (frontend#762) when the address changes a moment after Search, as
 * it does in the app: focus still moves to the answer. Found by the end-to-end test, where focus
 * stayed on the Search button. Made-up players only.
 */
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import type { SearchFn } from './search.js';
import Fixture from './simple-find-player-late-fixture.test.svelte';

const KIT = buildCode('player', 'KQ3M7XW') as PlayerCode;

async function press(text: string) {
	await page.getByRole('searchbox', { name: 'Name or OPEN Code' }).fill(text);
	await page.getByRole('button', { name: 'Search', exact: true }).click();
}

describe('Find a player in Simple view with a late address', () => {
	it('moves focus to the results heading once the results arrive', async () => {
		const search = vi.fn<SearchFn>().mockResolvedValue({
			ok: true,
			items: [{ code: KIT, name: 'Kit Arbel' }]
		});
		await render(Fixture, { search });
		await press('kit');
		await expect
			.element(page.getByRole('heading', { level: 2, name: '1 player found' }))
			.toHaveFocus();
	});

	it('moves focus to the field when nobody is found', async () => {
		const search = vi.fn<SearchFn>().mockResolvedValue({ ok: true, items: [] });
		await render(Fixture, { search });
		await press('zzqx');
		await expect
			.element(page.getByText('No players found. Check the spelling, or search by OPEN Code.'))
			.toBeVisible();
		await expect.element(page.getByRole('searchbox', { name: 'Name or OPEN Code' })).toHaveFocus();
	});

	it('moves focus to the field for part of a code', async () => {
		await render(Fixture, { search: vi.fn<SearchFn>() });
		await press('P-KQ3M');
		await expect
			.element(page.getByText('Enter the whole OPEN Code, like P-XXXX-XXXX.'))
			.toBeVisible();
		await expect.element(page.getByRole('searchbox', { name: 'Name or OPEN Code' })).toHaveFocus();
	});
});
