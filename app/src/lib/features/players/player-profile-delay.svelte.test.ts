import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfile as Profile } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

afterEach(() => vi.useRealTimers());

const profile: Profile = {
	code: 'P-9HJD-3XKB',
	displayName: 'Oren Quill',
	city: null,
	region: null,
	genderDivision: null,
	age: null,
	picture: null
};
const ratings = { demonstration: true, ratings: [] };

describe('the player page loading delay (frontend#428)', () => {
	it('goes straight to the profile on a fast load, with no skeleton', async () => {
		const screen = await render(PlayerProfile, {
			code: profile.code,
			loadingDelay: 250,
			deps: {
				fetchProfile: async () => profile,
				engineVersion: noVersion,
				fetchRatings: async () => ratings
			}
		});
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Oren Quill' }))
			.toBeVisible();
		expect(document.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it('shows the spinner after the delay on a slow load, and announces it from the start', async () => {
		vi.useFakeTimers();
		const screen = await render(PlayerProfile, {
			code: profile.code,
			loadingDelay: 250,
			deps: {
				fetchProfile: () => new Promise<Profile>(() => {}),
				engineVersion: noVersion,
				fetchRatings: async () => ratings
			}
		});
		await expect.element(screen.getByRole('status')).toHaveTextContent('Loading this player…');
		const spinner = () => document.querySelector('[data-slot="loading-state"] svg');
		expect(spinner()).toBeNull();
		vi.advanceTimersByTime(300);
		await expect.poll(spinner).not.toBeNull();
	});

	it('shows the note under the name, once the player is found', async () => {
		const note = createRawSnippet(() => ({ render: () => '<p>A note</p>' }));
		const screen = await render(PlayerProfile, {
			code: profile.code,
			note,
			deps: {
				fetchProfile: async () => profile,
				engineVersion: noVersion,
				fetchRatings: async () => ratings
			}
		});
		await expect.element(screen.getByText('A note')).toBeVisible();
	});
});
