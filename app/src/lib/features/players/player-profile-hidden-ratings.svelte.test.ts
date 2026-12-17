import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfile as Profile, PlayerRatings } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// A made-up player whose ratings answer a 404 after the profile answered, as when the account
// went inactive in between (no setting hides ratings, backend ADR 0097). The ratings section must
// never show, not even while the ratings load.

const CODE = 'P-A7VH-2DS3';
const IDRIS: Profile = {
	code: CODE,
	displayName: 'Idris Coldwell',
	city: null,
	region: null,
	genderDivision: null,
	age: null,
	picture: null
};

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
}

describe('PlayerProfile with hidden ratings', () => {
	it('never shows the ratings section when the profile answers before the ratings 404', async () => {
		const ratings = deferred<PlayerRatings | null>();
		const headings: string[] = [];
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: {
				fetchProfile: async () => IDRIS,
				engineVersion: noVersion,
				fetchRatings: () => ratings.promise
			}
		});
		const watch = new MutationObserver(() => {
			for (const h2 of screen.container.querySelectorAll('h2')) headings.push(h2.textContent ?? '');
		});
		watch.observe(screen.container, { childList: true, subtree: true, characterData: true });

		// The profile has answered and the ratings have not: still the page's loading state.
		await expect.element(screen.getByText('Loading this player…')).toBeVisible();
		expect(screen.container.querySelector('h2')).toBeNull();
		expect(screen.container.textContent).not.toContain('Loading ratings');

		ratings.resolve(null);
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Idris Coldwell' }))
			.toBeVisible();
		watch.disconnect();
		expect(screen.container.querySelector('h2')).toBeNull();
		expect(headings).toEqual([]);
	});
});
