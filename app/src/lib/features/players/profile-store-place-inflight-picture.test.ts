/**
 * Review defect: a place save sent while a picture change was already in flight took the picture
 * fields from its answer. That answer can be built before the picture change commits, so when it
 * landed after the picture answer it wrote the old picture back and passed it to the nav.
 */
import { describe, expect, it, vi } from 'vitest';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
import type { MyProfile } from './types.js';

// Made-up details.
const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const OLD_PICTURE = { small: '/made-up/picture-128.png', large: '/made-up/picture-512.png' };
const NEW_PICTURE = { small: '/made-up/new-128.png', large: '/made-up/new-512.png' };
const OLD: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	estimatedRating: null,
	picture: OLD_PICTURE,
	pictureUploadAllowed: true
};
/** The place answer, built before the picture change committed. */
const MOVED: MyProfile = { ...OLD, city: 'Brindlewick', region: 'Ostmere' };
const PLACE = { city: 'Brindlewick', region: 'Ostmere' };
const BLOB = new Blob(['made-up'], { type: 'image/jpeg' });

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => (resolve = res));
	return { promise, resolve };
}

async function ready(deps: Partial<ProfileDeps>) {
	const showPicture = vi.fn<ProfileDeps['showPicture']>();
	const store = new ProfileStore({
		fetchMyProfile: async () => OLD,
		account: () => 'fern@example.com',
		ownCode: () => CODE,
		showPicture,
		...deps
	});
	await store.load();
	return { store, showPicture };
}

describe('ProfileStore.savePlace: a picture change already in flight', () => {
	it('keeps a removal sent before the save, when the older place answer lands last', async () => {
		const removal = deferred<void>();
		const patch = deferred<MyProfile>();
		const { store, showPicture } = await ready({
			removeMyPicture: () => removal.promise,
			updateMyPlace: () => patch.promise
		});
		const removing = store.removePicture();
		const saving = store.savePlace(PLACE);
		removal.resolve();
		expect(await removing).toBe(true);
		patch.resolve(MOVED);
		expect(await saving).toBe(true);
		expect(store.profile?.picture).toBeNull();
		expect(store.profile?.city).toBe('Brindlewick');
		expect(showPicture).toHaveBeenLastCalledWith(CODE, null);
	});

	it('keeps an upload sent before the save, when the older place answer lands last', async () => {
		const upload = deferred<MyProfile>();
		const patch = deferred<MyProfile>();
		const { store, showPicture } = await ready({
			uploadMyPicture: () => upload.promise,
			updateMyPlace: () => patch.promise
		});
		const uploading = store.uploadPicture(BLOB);
		const saving = store.savePlace(PLACE);
		upload.resolve({ ...OLD, picture: NEW_PICTURE });
		expect(await uploading).toBe(true);
		patch.resolve(MOVED);
		expect(await saving).toBe(true);
		expect(store.profile?.picture).toEqual(NEW_PICTURE);
		expect(store.profile?.city).toBe('Brindlewick');
		expect(showPicture).toHaveBeenLastCalledWith(CODE, NEW_PICTURE);
	});
});
