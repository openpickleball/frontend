import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import type { PlayerProfile as Profile } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// Try again on player A, then the page moves to player B before A's retry answers. A's late
// answer must not move focus: the retry it belongs to is no longer the page's. Made-up players.

const CODE_A = 'P-9HJD-3XKB';
const CODE_B = 'P-4RWN-8TQ3';
const OREN: Profile = {
	code: CODE_A,
	displayName: 'Oren Quill',
	city: null,
	region: null,
	genderDivision: null,
	age: null,
	picture: null
};
const TAMSIN: Profile = {
	code: CODE_B,
	displayName: 'Tamsin Vale',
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

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
}

describe('PlayerProfile focus after a stale Try again', () => {
	it("does not move focus when the retried player's answer lands after the code changed", async () => {
		const retried = deferred<Profile | null>();
		let callsForA = 0;
		const deps: PlayerProfileDeps = {
			fetchProfile: (code) => {
				if (code === CODE_B) return Promise.resolve(TAMSIN);
				callsForA += 1;
				return callsForA === 1 ? Promise.reject(failure()) : retried.promise;
			},
			engineVersion: noVersion,
			fetchRatings: async () => null
		};
		const screen = await render(PlayerProfile, { code: CODE_A, deps });

		const retry = screen.getByRole('button', { name: 'Try again' });
		await expect.element(retry).toBeVisible();
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.tab();
		expect(document.activeElement).toBe(retry.element());
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => callsForA).toBe(2);

		await screen.rerender({ code: CODE_B, deps });
		const heading = screen.getByRole('heading', { level: 1, name: 'Tamsin Vale' });
		await expect.element(heading).toBeVisible();
		(document.activeElement as HTMLElement | null)?.blur();

		retried.resolve(OREN);
		await retried.promise;
		await new Promise((done) => setTimeout(done, 100));
		await expect.element(heading).toBeVisible();
		expect(document.activeElement).not.toBe(heading.element());
	});
});
