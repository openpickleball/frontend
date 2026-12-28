import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { ProfileStore } from './profile-store.svelte.js';
import type { MyProfile } from './types.js';

// Made-up details.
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

describe('ProfileStore.clearErrors', () => {
	it('forgets the field messages and the form message of the last save', async () => {
		const store = new ProfileStore({
			fetchMyProfile: async () => SAVED,
			updateMyPlace: async () => {
				throw new AppError({
					kind: 'validation',
					status: 422,
					code: 'x',
					message: 'Please check the highlighted fields.',
					fields: { city: ['Too long.'], privacy: ['Something else.'] }
				});
			},
			account: () => 'fern@example.com'
		});
		await store.load();
		await store.savePlace({ city: 'x', region: null });
		expect(store.errors).toEqual({ city: 'Too long.' });
		expect(store.formError).toBe('Something else.');

		store.clearErrors();
		expect(store.errors).toEqual({});
		expect(store.formError).toBeNull();
		expect(store.profile).toEqual(SAVED);
	});
});
