import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
import type { MyProfile, Picture } from './types.js';

// Made-up details.
const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const OTHER_CODE = buildCode('player', '9HJD3XK') as PlayerCode;
const ME = 'fern@example.com';

const PICTURE: Picture = {
	small: '/api/v1/players/P-4RWN-8TQ3/picture/m1/128',
	large: '/api/v1/players/P-4RWN-8TQ3/picture/m1/512'
};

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
	pictureUploadAllowed: true
};

const WITH_PICTURE: MyProfile = { ...SAVED, picture: PICTURE };

const NETWORK = "We can't reach the server. Check your connection and try again.";

function appError(
	kind: AppError['kind'],
	status: number | null,
	message = 'Something went wrong.',
	retryAfter?: number
): AppError {
	return new AppError({ kind, status, code: 'x', message, fields: {}, retryAfter });
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

const BLOB = new Blob(['made-up'], { type: 'image/jpeg' });

/** A loaded store for the account in `who`, which a test can change to sign out or switch. */
async function ready(deps: Partial<ProfileDeps> = {}, first: MyProfile = SAVED) {
	const who = { email: ME as string | null, code: CODE as PlayerCode | null };
	const showPicture = vi.fn<ProfileDeps['showPicture']>();
	const uploadMyPicture = vi.fn(async (): Promise<MyProfile> => WITH_PICTURE);
	const removeMyPicture = vi.fn(async (): Promise<void> => {});
	const store = new ProfileStore({
		fetchMyProfile: async () => first,
		updateMyPlace: async () => first,
		uploadMyPicture,
		removeMyPicture,
		account: () => who.email,
		ownCode: () => who.code,
		showPicture,
		...deps
	});
	await store.load();
	return { store, who, showPicture, uploadMyPicture, removeMyPicture };
}

describe('ProfileStore.uploadPicture', () => {
	it('sends the square, shows the answer and passes the new picture to the nav', async () => {
		const { store, uploadMyPicture, showPicture } = await ready();
		const sending = store.uploadPicture(BLOB);
		expect(store.pictureBusy).toBe(true);
		expect(await sending).toBe(true);
		expect(store.pictureBusy).toBe(false);
		expect(uploadMyPicture).toHaveBeenCalledWith(BLOB);
		expect(store.profile).toEqual(WITH_PICTURE);
		expect(store.picture).toEqual(PICTURE);
		expect(store.pictureError).toBeNull();
		expect(showPicture).toHaveBeenCalledWith(CODE, PICTURE);
	});

	it('takes pictureUploadAllowed from the answer', async () => {
		const uploadMyPicture = vi.fn(async () => ({ ...WITH_PICTURE, pictureUploadAllowed: false }));
		const { store } = await ready({ uploadMyPicture });
		await store.uploadPicture(BLOB);
		expect(store.profile?.pictureUploadAllowed).toBe(false);
	});

	it('does not send a second change while one is in flight', async () => {
		const answer = deferred<MyProfile>();
		const uploadMyPicture = vi.fn(() => answer.promise);
		const { store, removeMyPicture } = await ready({ uploadMyPicture });
		const first = store.uploadPicture(BLOB);
		expect(await store.uploadPicture(BLOB)).toBe(false);
		expect(await store.removePicture()).toBe(false);
		answer.resolve(WITH_PICTURE);
		await first;
		expect(uploadMyPicture).toHaveBeenCalledTimes(1);
		expect(removeMyPicture).not.toHaveBeenCalled();
	});

	it('does not send when nobody is signed in', async () => {
		const { store, who, uploadMyPicture } = await ready();
		who.email = null;
		expect(await store.uploadPicture(BLOB)).toBe(false);
		expect(uploadMyPicture).not.toHaveBeenCalled();
	});

	it('says the player cannot add one after a 403, and reads the profile again', async () => {
		const fetchMyProfile = vi
			.fn<ProfileDeps['fetchMyProfile']>()
			.mockResolvedValueOnce(SAVED)
			.mockResolvedValueOnce({ ...SAVED, pictureUploadAllowed: false });
		const uploadMyPicture = vi.fn(async () => {
			throw appError('forbidden', 403);
		});
		const { store } = await ready({ fetchMyProfile, uploadMyPicture });
		expect(await store.uploadPicture(BLOB)).toBe(false);
		expect(store.pictureError).toBe("You can't add a picture right now.");
		expect(fetchMyProfile).toHaveBeenCalledTimes(2);
		expect(store.profile?.pictureUploadAllowed).toBe(false);
		// The page stays: the read again never shows the loading state.
		expect(store.status).toBe('ready');
	});

	it.each([413, 422])('asks for another photo after a %i', async (status) => {
		const uploadMyPicture = vi.fn(async () => {
			throw appError(status === 422 ? 'validation' : 'server', status);
		});
		const { store } = await ready({ uploadMyPicture });
		await store.uploadPicture(BLOB);
		expect(store.pictureError).toBe(
			"We couldn't use this picture. Choose a JPEG, PNG or WebP photo."
		);
	});

	it('says when to try again after a 429', async () => {
		const uploadMyPicture = vi.fn(async () => {
			throw appError('throttled', 429, 'Too many requests.', 7200);
		});
		const { store } = await ready({ uploadMyPicture });
		await store.uploadPicture(BLOB);
		expect(store.pictureError).toBe('Too many picture changes today. Try again in 2 hours.');
	});

	it('says to try later after a 503', async () => {
		const uploadMyPicture = vi.fn(async () => {
			throw appError('server', 503);
		});
		const { store } = await ready({ uploadMyPicture });
		await store.uploadPicture(BLOB);
		expect(store.pictureError).toBe("We couldn't save your picture. Try again later.");
	});

	it("shows the app's network message when there is no answer", async () => {
		const uploadMyPicture = vi.fn(async () => {
			throw appError('network', null, NETWORK);
		});
		const { store } = await ready({ uploadMyPicture });
		await store.uploadPicture(BLOB);
		expect(store.pictureError).toBe(NETWORK);
		expect(store.profile).toEqual(SAVED);
	});

	it('clears the last error when sending again, and on request', async () => {
		const uploadMyPicture = vi
			.fn<ProfileDeps['uploadMyPicture']>()
			.mockRejectedValueOnce(appError('server', 503))
			.mockResolvedValueOnce(WITH_PICTURE);
		const { store } = await ready({ uploadMyPicture });
		await store.uploadPicture(BLOB);
		expect(await store.uploadPicture(BLOB)).toBe(true);
		expect(store.pictureError).toBeNull();
		await store.uploadPicture(BLOB);
		store.clearPictureError();
		expect(store.pictureError).toBeNull();
	});

	it('changes nothing when the answer lands after sign-out', async () => {
		const answer = deferred<MyProfile>();
		const { store, who, showPicture } = await ready({ uploadMyPicture: () => answer.promise });
		const sending = store.uploadPicture(BLOB);
		who.email = null;
		answer.resolve(WITH_PICTURE);
		expect(await sending).toBe(false);
		expect(store.profile).toEqual(SAVED);
		expect(showPicture).not.toHaveBeenCalled();
		expect(store.pictureBusy).toBe(false);
	});

	it('changes nothing when the answer lands after another account signed in', async () => {
		const answer = deferred<MyProfile>();
		const { store, who, showPicture } = await ready({ uploadMyPicture: () => answer.promise });
		const sending = store.uploadPicture(BLOB);
		who.email = 'other@example.com';
		who.code = OTHER_CODE;
		answer.resolve(WITH_PICTURE);
		expect(await sending).toBe(false);
		expect(store.profile).toEqual(SAVED);
		expect(showPicture).not.toHaveBeenCalled();
	});

	it('shows no error for a refusal that lands after another account signed in', async () => {
		const answer = deferred<MyProfile>();
		const { store, who } = await ready({ uploadMyPicture: () => answer.promise });
		const sending = store.uploadPicture(BLOB);
		who.email = 'other@example.com';
		answer.reject(appError('server', 503));
		expect(await sending).toBe(false);
		expect(store.pictureError).toBeNull();
	});

	it('reads nothing again for a 403 that lands after sign-out', async () => {
		const answer = deferred<MyProfile>();
		const fetchMyProfile = vi.fn<ProfileDeps['fetchMyProfile']>(async () => SAVED);
		const { store, who } = await ready({ fetchMyProfile, uploadMyPicture: () => answer.promise });
		const sending = store.uploadPicture(BLOB);
		who.email = null;
		answer.reject(appError('forbidden', 403));
		await sending;
		expect(fetchMyProfile).toHaveBeenCalledTimes(1);
		expect(store.pictureError).toBeNull();
	});

	it('drops a 403 that lands after a newer load, and reads nothing again', async () => {
		const answer = deferred<MyProfile>();
		const fetchMyProfile = vi
			.fn<ProfileDeps['fetchMyProfile']>()
			.mockResolvedValueOnce(SAVED)
			.mockResolvedValueOnce({ ...SAVED, city: 'Brindlewick' })
			.mockResolvedValue({ ...SAVED, city: 'Stale', pictureUploadAllowed: false });
		const { store } = await ready({ fetchMyProfile, uploadMyPicture: () => answer.promise });
		const sending = store.uploadPicture(BLOB);
		await store.load();
		answer.reject(appError('forbidden', 403));
		expect(await sending).toBe(false);
		expect(fetchMyProfile).toHaveBeenCalledTimes(2);
		expect(store.profile).toEqual({ ...SAVED, city: 'Brindlewick' });
		expect(store.pictureError).toBeNull();
	});

	it('drops the answer once the store has loaded again', async () => {
		const answer = deferred<MyProfile>();
		const { store } = await ready({ uploadMyPicture: () => answer.promise });
		const sending = store.uploadPicture(BLOB);
		await store.load();
		answer.resolve(WITH_PICTURE);
		expect(await sending).toBe(false);
		expect(store.profile).toEqual(SAVED);
	});

	it('passes the picture for the code it was sent for, so the nav can drop it', async () => {
		const answer = deferred<MyProfile>();
		const { store, who, showPicture } = await ready({ uploadMyPicture: () => answer.promise });
		const sending = store.uploadPicture(BLOB);
		// The store's account is the same, but the nav's code moved on: it decides.
		who.code = OTHER_CODE;
		answer.resolve(WITH_PICTURE);
		await sending;
		expect(showPicture).toHaveBeenCalledWith(CODE, PICTURE);
	});
});

describe('ProfileStore.removePicture', () => {
	it('removes the picture and shows initials everywhere', async () => {
		const { store, removeMyPicture, showPicture } = await ready({}, WITH_PICTURE);
		const removing = store.removePicture();
		expect(store.pictureBusy).toBe(true);
		expect(await removing).toBe(true);
		expect(store.pictureBusy).toBe(false);
		expect(removeMyPicture).toHaveBeenCalledTimes(1);
		expect(store.profile).toEqual({ ...WITH_PICTURE, picture: null });
		expect(store.picture).toBeNull();
		expect(showPicture).toHaveBeenCalledWith(CODE, null);
	});

	it('says when to try again after a 429', async () => {
		const removeMyPicture = vi.fn(async () => {
			throw appError('throttled', 429, 'Too many requests.', 30);
		});
		const { store } = await ready({ removeMyPicture }, WITH_PICTURE);
		expect(await store.removePicture()).toBe(false);
		expect(store.pictureError).toBe('Too many picture changes today. Try again in 30 seconds.');
		expect(store.picture).toEqual(PICTURE);
	});

	it("shows the app's network message when there is no answer", async () => {
		const removeMyPicture = vi.fn(async () => {
			throw appError('network', null, NETWORK);
		});
		const { store } = await ready({ removeMyPicture }, WITH_PICTURE);
		await store.removePicture();
		expect(store.pictureError).toBe(NETWORK);
	});

	it('changes nothing when the answer lands after sign-out', async () => {
		const answer = deferred<void>();
		const { store, who, showPicture } = await ready(
			{ removeMyPicture: () => answer.promise },
			WITH_PICTURE
		);
		const removing = store.removePicture();
		who.email = null;
		answer.resolve();
		expect(await removing).toBe(false);
		expect(store.picture).toEqual(PICTURE);
		expect(showPicture).not.toHaveBeenCalled();
	});

	it('changes nothing when the answer lands after another account signed in', async () => {
		const answer = deferred<void>();
		const { store, who, showPicture } = await ready(
			{ removeMyPicture: () => answer.promise },
			WITH_PICTURE
		);
		const removing = store.removePicture();
		who.email = 'other@example.com';
		answer.resolve();
		expect(await removing).toBe(false);
		expect(store.picture).toEqual(PICTURE);
		expect(showPicture).not.toHaveBeenCalled();
	});

	it('does not send when nobody is signed in', async () => {
		const { store, who, removeMyPicture } = await ready({}, WITH_PICTURE);
		who.email = null;
		expect(await store.removePicture()).toBe(false);
		expect(removeMyPicture).not.toHaveBeenCalled();
	});
});
