import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { PlaceSearch } from '#lib/features/places/index.js';
import { myCode } from './my-code.svelte.js';
import ProfileDetails from './profile-details.svelte';
import type { MyProfile, PlaceChange } from './types.js';

// Made-up details: a region with no city, which `PATCH me/player` can store.
const SAVED: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: '',
	region: 'North Fen',
	estimatedRating: null,
	picture: null,
	pictureUploadAllowed: false
};

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'fern@example.com' });
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
});

afterEach(() => {
	myCode.reset();
	session.reset();
});

describe('ProfileDetails: a region with no city', () => {
	async function setup() {
		const updateMyPlace = vi.fn(async (change: PlaceChange): Promise<MyProfile> => ({
			...SAVED,
			city: change.city ?? '',
			region: change.region ?? ''
		}));
		const screen = await render(ProfileDetails, {
			deps: { fetchMyProfile: async () => SAVED, updateMyPlace },
			places: new PlaceSearch({ search: async () => [], delay: 0 })
		});
		return { screen, updateMyPlace, city: screen.getByRole('combobox', { name: 'City' }) };
	}

	it('shows the region', async () => {
		const { city } = await setup();
		await expect.element(city).toHaveValue('North Fen');
	});

	it('keeps the region when saved untouched, with the empty city as null', async () => {
		const { screen, updateMyPlace, city } = await setup();
		await expect.element(city).toHaveValue('North Fen');
		await screen.getByRole('button', { name: 'Save' }).click();
		await vi.waitFor(() =>
			expect(updateMyPlace).toHaveBeenCalledWith({ city: null, region: 'North Fen' })
		);
		await expect.element(city).toHaveValue('North Fen');
	});
});
