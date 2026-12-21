/**
 * `lead` is what a page puts above the profile, such as Home's Simple view note (frontend#764). It
 * shows only with the profile, never while the page loads, fails or finds nobody.
 */
import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfile as Profile, PlayerRatings } from './types.js';

const CODE = 'P-4RWN-8TQ3';
const RATINGS: PlayerRatings = { demonstration: true, ratings: [] };
const PERSON: Profile = {
	code: CODE,
	displayName: 'Tamsin Vale',
	city: null,
	region: null,
	genderDivision: null,
	age: null,
	picture: null
};
const noVersion = async () => null;
const lead = createRawSnippet(() => ({ render: () => '<p data-testid="lead">Lead</p>' }));

function props(fetchProfile: (code: string) => Promise<Profile | null>) {
	return {
		code: CODE,
		deps: { fetchProfile, fetchRatings: async () => RATINGS, engineVersion: noVersion },
		lead
	};
}

describe('PlayerProfile lead', () => {
	it('shows above the profile header once the profile is ready', async () => {
		const screen = await render(
			PlayerProfile,
			props(async () => PERSON)
		);
		const title = screen.getByRole('heading', { level: 1, name: 'Tamsin Vale' });
		await expect.element(title).toBeVisible();
		const shown = screen.getByTestId('lead').element();
		expect(
			shown.compareDocumentPosition(title.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('does not show while the profile loads', async () => {
		const screen = await render(
			PlayerProfile,
			props(() => new Promise<Profile>(() => {}))
		);
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Player' })).toBeVisible();
		expect(screen.getByTestId('lead').elements()).toHaveLength(0);
	});

	it('does not show when the profile fails', async () => {
		const failure = new AppError({
			kind: 'server',
			status: 500,
			code: 'server_error',
			message: '',
			fields: {}
		});
		const screen = await render(
			PlayerProfile,
			props(async () => {
				throw failure;
			})
		);
		await expect.element(screen.getByText("This player didn't load.")).toBeVisible();
		expect(screen.getByTestId('lead').elements()).toHaveLength(0);
	});

	it('does not show when nobody has the code', async () => {
		const screen = await render(
			PlayerProfile,
			props(async () => null)
		);
		await expect.element(screen.getByRole('heading', { level: 1 })).toBeVisible();
		expect(screen.getByTestId('lead').elements()).toHaveLength(0);
	});
});
