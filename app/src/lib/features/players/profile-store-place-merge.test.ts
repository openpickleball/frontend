/**
 * Review defect: a place save answer and the 403 re-read replaced the whole profile. A place
 * answer built before a picture change brought the old picture back when it landed after that
 * change, and a re-read built before a place save brought the old place back. A place answer
 * changes only the place, and the re-read only the picture fields.
 */
import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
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
/** The place answer, read before the picture change committed. */
const MOVED: MyProfile = { ...OLD, city: 'Brindlewick', region: 'Ostmere' };
const PLACE = { city: 'Brindlewick', region: 'Ostmere' };
const BLOB = new Blob(['made-up'], { type: 'image/jpeg' });

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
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

describe('ProfileStore: a place answer keeps a newer picture', () => {
	it('keeps a removal that landed before an older place answer', async () => {
		const patch = deferred<MyProfile>();
		const store = await ready({
			updateMyPlace: () => patch.promise,
			removeMyPicture: async () => {}
		});
		const saving = store.savePlace(PLACE);
		expect(await store.removePicture()).toBe(true);
		patch.resolve(MOVED);
		expect(await saving).toBe(true);
		expect(store.profile?.picture).toBeNull();
		expect(store.profile?.city).toBe('Brindlewick');
		expect(store.profile?.region).toBe('Ostmere');
	});

	it('keeps an upload that landed before an older place answer', async () => {
		const patch = deferred<MyProfile>();
		const store = await ready({
			updateMyPlace: () => patch.promise,
			uploadMyPicture: async () => ({ ...OLD, picture: NEW_PICTURE })
		});
		const saving = store.savePlace(PLACE);
		expect(await store.uploadPicture(BLOB)).toBe(true);
		patch.resolve(MOVED);
		expect(await saving).toBe(true);
		expect(store.profile?.picture).toEqual(NEW_PICTURE);
		expect(store.profile?.city).toBe('Brindlewick');
	});
});

describe('ProfileStore: the 403 re-read keeps a newer place', () => {
	it('takes only the picture fields from a re-read built before a place save', async () => {
		const upload = deferred<MyProfile>();
		const reread = deferred<MyProfile>();
		let reads = 0;
		const store = await ready({
			fetchMyProfile: () => (reads++ === 0 ? Promise.resolve(OLD) : reread.promise),
			uploadMyPicture: () => upload.promise,
			updateMyPlace: async () => MOVED
		});
		const uploading = store.uploadPicture(BLOB);
		upload.reject(
			new AppError({ kind: 'forbidden', status: 403, code: 'x', message: 'x', fields: {} })
		);
		await Promise.resolve();
		expect(await store.savePlace(PLACE)).toBe(true);
		reread.resolve({ ...OLD, picture: null, pictureUploadAllowed: false });
		expect(await uploading).toBe(false);
		expect(store.profile?.city).toBe('Brindlewick');
		expect(store.profile?.region).toBe('Ostmere');
		expect(store.profile?.picture).toBeNull();
		expect(store.profile?.pictureUploadAllowed).toBe(false);
	});
});
