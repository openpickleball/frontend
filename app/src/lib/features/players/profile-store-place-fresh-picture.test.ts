/**
 * Review defect: a place answer never took the picture fields, so a picture a moderator removed
 * (and an upload block) stayed on Profile details after the player saved a city, until a reload.
 * With no picture change since the save was sent, the place answer is the freshest read, so it
 * takes the picture fields too and passes a changed picture to the nav.
 */
import { describe, expect, it, vi } from 'vitest';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
import type { MyProfile } from './types.js';

// Made-up details.
const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const LOADED: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	estimatedRating: null,
	picture: { small: '/made-up/picture-128.png', large: '/made-up/picture-512.png' },
	pictureUploadAllowed: true
};
const REMOVED_BY_MODERATOR: MyProfile = {
	...LOADED,
	city: 'Brindlewick',
	region: 'Ostmere',
	picture: null,
	pictureUploadAllowed: false
};

describe('ProfileStore.savePlace: a fresher picture with no picture change', () => {
	it('takes the picture fields from the answer and tells the nav', async () => {
		const showPicture = vi.fn<ProfileDeps['showPicture']>();
		const store = new ProfileStore({
			fetchMyProfile: async () => LOADED,
			updateMyPlace: async () => REMOVED_BY_MODERATOR,
			account: () => 'fern@example.com',
			ownCode: () => CODE,
			showPicture
		});
		await store.load();
		expect(await store.savePlace({ city: 'Brindlewick', region: 'Ostmere' })).toBe(true);
		expect(store.profile?.city).toBe('Brindlewick');
		expect(store.profile?.picture).toBeNull();
		expect(store.profile?.pictureUploadAllowed).toBe(false);
		expect(showPicture).toHaveBeenCalledWith(CODE, null);
	});

	it('leaves the nav alone when the picture did not change', async () => {
		const showPicture = vi.fn<ProfileDeps['showPicture']>();
		const store = new ProfileStore({
			fetchMyProfile: async () => LOADED,
			updateMyPlace: async () => ({ ...LOADED, city: 'Brindlewick', region: 'Ostmere' }),
			account: () => 'fern@example.com',
			ownCode: () => CODE,
			showPicture
		});
		await store.load();
		expect(await store.savePlace({ city: 'Brindlewick', region: 'Ostmere' })).toBe(true);
		expect(store.profile?.picture).toEqual(LOADED.picture);
		expect(showPicture).not.toHaveBeenCalled();
	});
});
