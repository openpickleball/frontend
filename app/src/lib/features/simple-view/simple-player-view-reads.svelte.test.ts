/**
 * A player page in Simple view (frontend#762) reads with the owner's `viewAs`: your own code is
 * the preview of what other players see, and another player's page asks for nothing more. A
 * made-up player.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { fetchPlayerProfile, fetchRatings } from '#lib/features/players/index.js';
import SimplePlayerView from './simple-player-view.svelte';
import { BOTH, CODE, owner, person } from './testing/simple-player.js';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('#lib/features/players/index.js', async (actual) => ({
	...(await actual<object>()),
	fetchPlayerProfile: vi.fn(async () => person()),
	fetchRatings: vi.fn(async () => BOTH)
}));

afterEach(() => {
	vi.mocked(fetchPlayerProfile).mockClear();
	vi.mocked(fetchRatings).mockClear();
});

describe('the reads of a Simple player page', () => {
	it('ask for the preview on your own page', async () => {
		await render(SimplePlayerView, { code: CODE, owner: owner('ready', true) });
		await expect.element(page.getByText('Doubles rating', { exact: true })).toBeVisible();
		expect(fetchPlayerProfile).toHaveBeenCalledWith(CODE, { viewAs: 'signed_in' });
		expect(fetchRatings).toHaveBeenCalledWith(CODE, { viewAs: 'signed_in' });
	});

	it('ask for nothing more on another player page', async () => {
		await render(SimplePlayerView, { code: CODE, owner: owner('ready', false) });
		await expect.element(page.getByText('Doubles rating', { exact: true })).toBeVisible();
		expect(fetchPlayerProfile).toHaveBeenCalledWith(CODE, { viewAs: undefined });
		expect(fetchRatings).toHaveBeenCalledWith(CODE, { viewAs: undefined });
	});
});
