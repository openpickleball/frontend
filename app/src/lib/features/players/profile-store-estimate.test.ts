/**
 * Removing the player's own estimated rating from the profile store (frontend#982). It can't be
 * undone, so it goes out once, for the account the page shows. Made-up details.
 */
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
import type { MyProfile } from './types.js';

const SAVED: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	estimatedRating: '3.50',
	picture: null,
	pictureUploadAllowed: true
};
const PICTURE = { small: '/made-up/128.png', large: '/made-up/512.png' };

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

function failure(kind: AppError['kind'], status: number | null, retryAfter?: number): AppError {
	return new AppError({ kind, status, code: 'x', message: 'It failed.', fields: {}, retryAfter });
}

async function ready(deps: Partial<ProfileDeps> = {}) {
	const who = { email: 'fern@example.com' as string | null };
	const removal = deferred<string | null>();
	const removeMyEstimate = vi.fn(() => removal.promise);
	const store = new ProfileStore({
		fetchMyProfile: async () => SAVED,
		removeMyEstimate,
		account: () => who.email,
		ownCode: () => null,
		...deps
	});
	await store.load();
	return { store, who, removal, removeMyEstimate };
}

describe('ProfileStore.removeEstimate', () => {
	it('is busy until the backend answers, then has none', async () => {
		const { store, removal } = await ready();
		const removing = store.removeEstimate();
		expect(store.estimateBusy).toBe(true);
		expect(store.profile?.estimatedRating).toBe('3.50');
		removal.resolve(null);
		expect(await removing).toBe(true);
		expect(store.estimateBusy).toBe(false);
		expect(store.profile).toEqual({ ...SAVED, estimatedRating: null });
	});

	it('sends one at a time', async () => {
		const { store, removal, removeMyEstimate } = await ready();
		const removing = store.removeEstimate();
		expect(await store.removeEstimate()).toBe(false);
		removal.resolve(null);
		await removing;
		expect(removeMyEstimate).toHaveBeenCalledTimes(1);
	});

	it.each([
		[failure('server', 500), 'It failed.'],
		[failure('network', null), 'It failed.'],
		[failure('throttled', 429, 60), 'Too many changes. Try again in a minute.']
	])('keeps it after a failure, says why, and can be tried again', async (error, text) => {
		const removeMyEstimate = vi
			.fn<ProfileDeps['removeMyEstimate']>()
			.mockRejectedValueOnce(error)
			.mockResolvedValueOnce(null);
		const { store } = await ready({ removeMyEstimate });
		expect(await store.removeEstimate()).toBe(false);
		expect(store.estimateError).toBe(text);
		expect(store.estimateBusy).toBe(false);
		expect(store.profile?.estimatedRating).toBe('3.50');
		expect(await store.removeEstimate()).toBe(true);
		expect(store.estimateError).toBeNull();
		expect(store.profile?.estimatedRating).toBeNull();
	});

	it.each([null, 'other@example.com'])(
		'changes nothing when the answer lands with %j signed in',
		async (email) => {
			const { store, who, removal } = await ready();
			const removing = store.removeEstimate();
			who.email = email;
			removal.resolve(null);
			expect(await removing).toBe(false);
			expect(store.profile?.estimatedRating).toBe('3.50');
			expect(store.estimateError).toBeNull();
		}
	);

	it('says nothing about a failure that lands for another account', async () => {
		const { store, who, removal } = await ready();
		const removing = store.removeEstimate();
		who.email = 'other@example.com';
		removal.reject(failure('server', 500));
		expect(await removing).toBe(false);
		expect(store.estimateError).toBeNull();
	});

	it('leaves the answer of a newer load alone', async () => {
		const { store, removal } = await ready();
		const removing = store.removeEstimate();
		await store.load();
		removal.resolve(null);
		expect(await removing).toBe(false);
		expect(store.profile?.estimatedRating).toBe('3.50');
	});

	it('sends nothing with nobody signed in, or with no profile', async () => {
		const { store, who, removeMyEstimate } = await ready();
		who.email = null;
		expect(await store.removeEstimate()).toBe(false);
		const empty = new ProfileStore({ removeMyEstimate, account: () => 'fern@example.com' });
		expect(await empty.removeEstimate()).toBe(false);
		expect(removeMyEstimate).not.toHaveBeenCalled();
	});

	it('changes only the estimate: a place saved meanwhile stays', async () => {
		const { store, removal } = await ready({
			updateMyPlace: async () => ({ ...SAVED, city: 'Brindlewick', region: 'Ostmere' })
		});
		const removing = store.removeEstimate();
		await store.savePlace({ city: 'Brindlewick', region: 'Ostmere' });
		removal.resolve(null);
		await removing;
		expect(store.profile).toEqual({
			...SAVED,
			city: 'Brindlewick',
			region: 'Ostmere',
			estimatedRating: null
		});
	});

	it('is not undone by an older answer to a place or picture change', async () => {
		const place = deferred<MyProfile>();
		const picture = deferred<MyProfile>();
		const { store, removal } = await ready({
			updateMyPlace: () => place.promise,
			uploadMyPicture: () => picture.promise
		});
		const saves = [
			store.savePlace({ city: 'Brindlewick', region: 'Ostmere' }),
			store.uploadPicture(new Blob())
		];
		const removing = store.removeEstimate();
		removal.resolve(null);
		await removing;
		// Built before the removal, so both still have the estimate.
		place.resolve({ ...SAVED, city: 'Brindlewick', region: 'Ostmere' });
		picture.resolve({ ...SAVED, picture: PICTURE });
		await Promise.all(saves);
		expect(store.profile).toMatchObject({ city: 'Brindlewick', picture: PICTURE });
		expect(store.profile?.estimatedRating).toBeNull();
	});
});
