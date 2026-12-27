/**
 * Review defect: a picture answer replaced the whole profile. A removal sent before a place save
 * answered put the old city and region back when it landed, and so did an upload whose answer was
 * read before the place changed. A picture answer changes only the picture and the upload right.
 */
import { describe, expect, it } from 'vitest';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
import type { MyProfile } from './types.js';

// Made-up details.
const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const OLD: MyProfile = {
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
const MOVED: MyProfile = { ...OLD, city: 'Brindlewick', region: 'Ostmere' };
const NEW_PICTURE = { small: '/made-up/new-128.png', large: '/made-up/new-512.png' };
const BLOB = new Blob(['made-up'], { type: 'image/jpeg' });

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => (resolve = res));
	return { promise, resolve };
}

async function ready(deps: Partial<ProfileDeps>) {
	const store = new ProfileStore({
		fetchMyProfile: async () => OLD,
		account: () => 'fern@example.com',
		ownCode: () => CODE,
		showPicture: () => {},
		...deps
	});
	await store.load();
	return store;
}

describe('ProfileStore: a picture answer keeps a newer place', () => {
	it('keeps the saved place when a removal sent before it lands after it', async () => {
		const patch = deferred<MyProfile>();
		const removal = deferred<void>();
		const store = await ready({
			updateMyPlace: () => patch.promise,
			removeMyPicture: () => removal.promise
		});
		const saving = store.savePlace({ city: 'Brindlewick', region: 'Ostmere' });
		const removing = store.removePicture();
		patch.resolve(MOVED);
		expect(await saving).toBe(true);
		removal.resolve();
		expect(await removing).toBe(true);
		expect(store.profile?.city).toBe('Brindlewick');
		expect(store.profile?.region).toBe('Ostmere');
		expect(store.profile?.picture).toBeNull();
	});

	it('keeps the saved place when an upload answer read before it lands after it', async () => {
		const upload = deferred<MyProfile>();
		const store = await ready({
			updateMyPlace: async () => MOVED,
			uploadMyPicture: () => upload.promise
		});
		const uploading = store.uploadPicture(BLOB);
		expect(await store.savePlace({ city: 'Brindlewick', region: 'Ostmere' })).toBe(true);
		upload.resolve({ ...OLD, picture: NEW_PICTURE, pictureUploadAllowed: false });
		expect(await uploading).toBe(true);
		expect(store.profile?.city).toBe('Brindlewick');
		expect(store.profile?.region).toBe('Ostmere');
		expect(store.profile?.picture).toEqual(NEW_PICTURE);
		expect(store.profile?.pictureUploadAllowed).toBe(false);
	});
});
