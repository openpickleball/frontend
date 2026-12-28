import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { PlaceSearch, type Place } from '#lib/features/places/index.js';
import { myCode } from './my-code.svelte.js';
import ProfileDetails from './profile-details.svelte';
import type { MyProfile } from './types.js';

// Made-up details and places.
const SAVED: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	estimatedRating: null,
	picture: null,
	pictureUploadAllowed: false
};
const BRINDLEWICK: Place = {
	city: 'Brindlewick',
	region: 'Ostmere',
	country: 'Nowhere',
	label: 'Brindlewick, Ostmere, Nowhere'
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

describe('ProfileDetails: a save in flight', () => {
	it('locks the City field until the answer, so no newer pick can be lost', async () => {
		let finish!: (value: MyProfile) => void;
		const updateMyPlace = vi.fn(
			() =>
				new Promise<MyProfile>((resolve) => {
					finish = resolve;
				})
		);
		const places = new PlaceSearch({ search: async () => [BRINDLEWICK], delay: 0 });
		const screen = await render(ProfileDetails, {
			deps: { fetchMyProfile: async () => SAVED, updateMyPlace },
			places
		});
		const city = screen.getByRole('combobox', { name: 'City' });
		await expect.element(city).toBeEnabled();
		await city.fill('Br');
		await screen.getByRole('option', { name: BRINDLEWICK.label }).click();
		await screen.getByRole('button', { name: 'Save' }).click();

		await expect.element(city).toBeDisabled();
		finish({ ...SAVED, city: 'Brindlewick', region: 'Ostmere' });
		await expect.element(city).toBeEnabled();
		await expect.element(city).toHaveValue('Brindlewick, Ostmere');
	});
});
