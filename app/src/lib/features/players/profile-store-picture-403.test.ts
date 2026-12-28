/**
 * Review defect: every 403 on a picture change said "You can't add a picture right now." and read
 * the profile again. Only the plain refusal means pictures are off for this player. A 403 for
 * two-factor, the updated terms or the session check says what to do instead, as a place save
 * does, and reads nothing again.
 */
import { describe, expect, it, vi } from 'vitest';
import {
	AGREEMENTS_REQUIRED,
	AGREEMENTS_REQUIRED_MESSAGE,
	AppError,
	MFA_REQUIRED,
	MFA_REQUIRED_MESSAGE
} from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
import type { MyProfile } from './types.js';

// Made-up details.
const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const SAVED: MyProfile = {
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
const BLOB = new Blob(['made-up'], { type: 'image/jpeg' });
const CSRF_MESSAGE = 'Your session check failed. Reload the page, then try again.';

async function ready(error: AppError) {
	const fetchMyProfile = vi.fn<ProfileDeps['fetchMyProfile']>(async () => SAVED);
	const store = new ProfileStore({
		fetchMyProfile,
		uploadMyPicture: async () => {
			throw error;
		},
		removeMyPicture: async () => {
			throw error;
		},
		account: () => 'fern@example.com',
		ownCode: () => CODE,
		showPicture: () => {}
	});
	await store.load();
	return { store, fetchMyProfile };
}

const CASES: [string, AppError][] = [
	[
		'two-factor',
		new AppError({
			kind: 'forbidden',
			status: 403,
			code: MFA_REQUIRED,
			message: MFA_REQUIRED_MESSAGE,
			fields: {}
		})
	],
	[
		'the updated terms',
		new AppError({
			kind: 'forbidden',
			status: 403,
			code: AGREEMENTS_REQUIRED,
			message: AGREEMENTS_REQUIRED_MESSAGE,
			fields: {}
		})
	],
	[
		'the session check',
		new AppError({ kind: 'csrf', status: 403, code: 'csrf', message: CSRF_MESSAGE, fields: {} })
	]
];

describe('ProfileStore: a 403 that is not the plain refusal', () => {
	it.each(CASES)('shows what to do for %s on upload, and reads nothing again', async (_, error) => {
		const { store, fetchMyProfile } = await ready(error);
		expect(await store.uploadPicture(BLOB)).toBe(false);
		expect(store.pictureError).toBe(error.message);
		expect(fetchMyProfile).toHaveBeenCalledTimes(1);
	});

	it.each(CASES)(
		'shows what to do for %s on removal, and reads nothing again',
		async (_, error) => {
			const { store, fetchMyProfile } = await ready(error);
			expect(await store.removePicture()).toBe(false);
			expect(store.pictureError).toBe(error.message);
			expect(fetchMyProfile).toHaveBeenCalledTimes(1);
		}
	);
});
