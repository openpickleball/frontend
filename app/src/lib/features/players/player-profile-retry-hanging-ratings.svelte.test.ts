import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import type { PlayerProfile as Profile, PlayerRatings } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// After Try again, a profile that fails or 404s at once ends the page's loading, even while the
// ratings still hang. Focus must move to the title then, and the ratings answering later must not
// pull focus back from wherever the player has gone. Made-up player code.

const CODE = 'P-9HJD-3XKB';
const failure = () =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'server_error',
		message: 'Server error.',
		fields: {}
	});

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
}

/** The first load fails. The retry's profile answers at once with `retried`, its ratings hang. */
async function retryWithHangingRatings(retried: () => Promise<Profile | null>) {
	const hanging = deferred<PlayerRatings | null>();
	let profileCalls = 0;
	let ratingsCalls = 0;
	const deps: PlayerProfileDeps = {
		fetchProfile: () => {
			profileCalls += 1;
			return profileCalls === 1 ? Promise.reject(failure()) : retried();
		},
		engineVersion: noVersion,
		fetchRatings: () => {
			ratingsCalls += 1;
			return ratingsCalls === 1 ? Promise.resolve(null) : hanging.promise;
		}
	};
	const screen = await render(PlayerProfile, { code: CODE, deps });
	const retry = screen.getByRole('button', { name: 'Try again' });
	await expect.element(retry).toBeVisible();
	(document.activeElement as HTMLElement | null)?.blur();
	await userEvent.tab();
	expect(document.activeElement).toBe(retry.element());
	await userEvent.keyboard('{Enter}');
	await expect.poll(() => ratingsCalls).toBe(2);
	return { screen, hanging };
}

const settle = () => new Promise((done) => setTimeout(done, 100));

describe('PlayerProfile focus after Try again while the ratings hang', () => {
	it('focuses the title when the profile fails again, and keeps focus where the player moves it', async () => {
		const { screen, hanging } = await retryWithHangingRatings(() => Promise.reject(failure()));
		const heading = screen.getByRole('heading', { level: 1, name: 'Player' });
		await expect.poll(() => document.activeElement).toBe(heading.element());

		await userEvent.tab();
		const retry = screen.getByRole('button', { name: 'Try again' });
		expect(document.activeElement).toBe(retry.element());
		hanging.resolve(null);
		await settle();
		expect(document.activeElement).toBe(retry.element());
	});

	it('focuses the not-found title when the profile 404s, and keeps focus where the player moves it', async () => {
		const { screen, hanging } = await retryWithHangingRatings(() => Promise.resolve(null));
		const heading = screen.getByRole('heading', { level: 1, name: "We couldn't find this page" });
		await expect.poll(() => document.activeElement).toBe(heading.element());

		await userEvent.tab();
		const home = screen.getByRole('link', { name: 'Back to home' });
		expect(document.activeElement).toBe(home.element());
		hanging.resolve(null);
		await settle();
		expect(document.activeElement).toBe(home.element());
	});
});
