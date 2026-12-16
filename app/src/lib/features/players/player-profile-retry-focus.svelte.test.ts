import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import type { PlayerProfile as Profile } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// Try again is removed while the page loads again, so focus must land on the page's h1 once it
// settles, not fall back to the body. Made-up player.

const CODE = 'P-9HJD-3XKB';
const OREN: Profile = {
	code: CODE,
	displayName: 'Oren Quill',
	city: null,
	region: null,
	genderDivision: null,
	age: null,
	picture: null
};
const failure = () =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'server_error',
		message: 'Server error.',
		fields: {}
	});

async function pressTryAgain(fetchProfile: PlayerProfileDeps['fetchProfile']) {
	const screen = await render(PlayerProfile, {
		code: CODE,
		deps: { fetchProfile, engineVersion: noVersion, fetchRatings: async () => null }
	});
	const retry = screen.getByRole('button', { name: 'Try again' });
	await expect.element(retry).toBeVisible();
	(document.activeElement as HTMLElement | null)?.blur();
	await userEvent.tab();
	expect(document.activeElement).toBe(retry.element());
	await userEvent.keyboard('{Enter}');
	return screen;
}

describe('PlayerProfile focus after Try again', () => {
	it("moves focus to the player's name when the retry loads", async () => {
		const fetchProfile = vi
			.fn<PlayerProfileDeps['fetchProfile']>()
			.mockRejectedValueOnce(failure())
			.mockResolvedValue(OREN);
		const screen = await pressTryAgain(fetchProfile);
		const heading = screen.getByRole('heading', { level: 1, name: 'Oren Quill' });
		await expect.element(heading).toBeVisible();
		await expect.poll(() => document.activeElement).toBe(heading.element());
	});

	it('moves focus to the page title when the retry fails again', async () => {
		const fetchProfile = vi.fn<PlayerProfileDeps['fetchProfile']>(async () =>
			Promise.reject(failure())
		);
		const screen = await pressTryAgain(fetchProfile);
		await expect.poll(() => fetchProfile.mock.calls.length).toBe(2);
		const heading = screen.getByRole('heading', { level: 1, name: 'Player' });
		await expect.poll(() => document.activeElement).toBe(heading.element());
	});

	it('moves focus to the not-found title when the retry finds no player', async () => {
		const fetchProfile = vi
			.fn<PlayerProfileDeps['fetchProfile']>()
			.mockRejectedValueOnce(failure())
			.mockResolvedValue(null);
		const screen = await pressTryAgain(fetchProfile);
		const heading = screen.getByRole('heading', { level: 1, name: "We couldn't find this page" });
		await expect.element(heading).toBeVisible();
		await expect.poll(() => document.activeElement).toBe(heading.element());
	});
});
