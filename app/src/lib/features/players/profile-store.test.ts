import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
import type { MyProfile, PlaceChange } from './types.js';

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

const ME = 'fern@example.com';

function appError(
	kind: AppError['kind'],
	status: number | null,
	message = 'Something went wrong.',
	fields: Record<string, string[]> = {},
	retryAfter?: number
): AppError {
	return new AppError({ kind, status, code: 'x', message, fields, retryAfter });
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

/** A store for the account in `who`, which a test can change to sign out or switch accounts. */
function setup(deps: Partial<ProfileDeps> = {}) {
	const who = { email: ME as string | null };
	const update = vi.fn(async (change: PlaceChange): Promise<MyProfile> => ({
		...SAVED,
		city: change.city ?? '',
		region: change.region ?? ''
	}));
	const store = new ProfileStore({
		fetchMyProfile: async () => SAVED,
		updateMyPlace: update,
		account: () => who.email,
		...deps
	});
	return { store, who, update };
}

describe('ProfileStore.load', () => {
	it('is ready with every detail the backend holds', async () => {
		const { store } = setup();
		expect(store.status).toBe('idle');
		const loading = store.load();
		expect(store.status).toBe('loading');
		await loading;
		expect(store.status).toBe('ready');
		expect(store.profile).toEqual(SAVED);
	});

	it('is unavailable when me/player is not there', async () => {
		const { store } = setup({ fetchMyProfile: async () => null });
		await store.load();
		expect(store.status).toBe('unavailable');
		expect(store.profile).toBeNull();
	});

	it('is an error when the read fails, and ready after a retry', async () => {
		const fetchMyProfile = vi
			.fn<ProfileDeps['fetchMyProfile']>()
			.mockRejectedValueOnce(appError('network', null))
			.mockResolvedValueOnce(SAVED);
		const { store } = setup({ fetchMyProfile });
		await store.load();
		expect(store.status).toBe('error');
		await store.load();
		expect(store.status).toBe('ready');
	});

	it('drops an older read that answers after a newer one', async () => {
		const first = deferred<MyProfile | null>();
		const fetchMyProfile = vi
			.fn<ProfileDeps['fetchMyProfile']>()
			.mockReturnValueOnce(first.promise)
			.mockResolvedValueOnce({ ...SAVED, city: 'Brindlewick' });
		const { store } = setup({ fetchMyProfile });
		const older = store.load();
		await store.load();
		first.resolve({ ...SAVED, city: 'Stale' });
		await older;
		expect(store.profile?.city).toBe('Brindlewick');
	});

	it('changes nothing when the answer lands after sign-out', async () => {
		const read = deferred<MyProfile | null>();
		const { store, who } = setup({ fetchMyProfile: () => read.promise });
		const loading = store.load();
		who.email = null;
		read.resolve(SAVED);
		await loading;
		expect(store.profile).toBeNull();
		expect(store.status).not.toBe('ready');
	});

	it('changes nothing when the answer lands after another account signed in', async () => {
		const read = deferred<MyProfile | null>();
		const { store, who } = setup({ fetchMyProfile: () => read.promise });
		const loading = store.load();
		who.email = 'other@example.com';
		read.resolve(SAVED);
		await loading;
		expect(store.profile).toBeNull();
	});

	it('shows no error for a failure that lands after another account signed in', async () => {
		const read = deferred<MyProfile | null>();
		const { store, who } = setup({ fetchMyProfile: () => read.promise });
		const loading = store.load();
		who.email = 'other@example.com';
		read.reject(appError('network', null));
		await loading;
		expect(store.status).not.toBe('error');
	});
});

describe('ProfileStore.savePlace', () => {
	async function ready(deps: Partial<ProfileDeps> = {}) {
		const made = setup(deps);
		await made.store.load();
		return made;
	}

	it('sends the place, shows the saved one from the answer and says it saved', async () => {
		const updateMyPlace = vi.fn(async () => ({ ...SAVED, city: 'Brindlewick', region: '' }));
		const { store } = await ready({ updateMyPlace });
		const saving = store.savePlace({ city: 'Brindlewick', region: null });
		expect(store.saving).toBe(true);
		expect(await saving).toBe(true);
		expect(store.saving).toBe(false);
		expect(updateMyPlace).toHaveBeenCalledWith({ city: 'Brindlewick', region: null });
		expect(store.profile).toMatchObject({ city: 'Brindlewick', region: '' });
		expect(store.errors).toEqual({});
		expect(store.formError).toBeNull();
	});

	it('clears the place with null for both', async () => {
		const { store, update } = await ready();
		expect(await store.savePlace({ city: null, region: null })).toBe(true);
		expect(update).toHaveBeenCalledWith({ city: null, region: null });
		expect(store.profile).toMatchObject({ city: '', region: '' });
	});

	it('does not send a second save while one is in flight', async () => {
		const answer = deferred<MyProfile>();
		const updateMyPlace = vi.fn(() => answer.promise);
		const { store } = await ready({ updateMyPlace });
		const first = store.savePlace({ city: 'Brindlewick', region: null });
		expect(await store.savePlace({ city: null, region: null })).toBe(false);
		answer.resolve(SAVED);
		await first;
		expect(updateMyPlace).toHaveBeenCalledTimes(1);
	});

	it("shows the backend's city and region messages under the field", async () => {
		const updateMyPlace = vi.fn(async () => {
			throw appError('validation', 422, 'Please check the highlighted fields.', {
				city: ['Ensure this value has at most 100 characters (it has 120).'],
				region: ['Ensure this value has at most 100 characters (it has 130).']
			});
		});
		const { store } = await ready({ updateMyPlace });
		expect(await store.savePlace({ city: 'x', region: 'y' })).toBe(false);
		expect(store.errors).toEqual({
			city: 'Ensure this value has at most 100 characters (it has 120).',
			region: 'Ensure this value has at most 100 characters (it has 130).'
		});
		expect(store.formError).toBeNull();
		expect(store.profile).toEqual(SAVED);
	});

	it('shows any other 422 message in the form alert', async () => {
		const updateMyPlace = vi.fn(async () => {
			throw appError('validation', 422, 'Please check the highlighted fields.', {
				privacy: ['Something else was refused.']
			});
		});
		const { store } = await ready({ updateMyPlace });
		await store.savePlace({ city: 'x', region: null });
		expect(store.errors).toEqual({});
		expect(store.formError).toBe('Something else was refused.');
	});

	it('says when to try again after a 429', async () => {
		const updateMyPlace = vi.fn(async () => {
			throw appError('throttled', 429, 'Too many requests.', {}, 120);
		});
		const { store } = await ready({ updateMyPlace });
		await store.savePlace({ city: 'x', region: null });
		expect(store.formError).toBe('Too many changes. Try again in 2 minutes.');
	});

	it("shows the backend's message for any other failure", async () => {
		const updateMyPlace = vi.fn(async () => {
			throw appError('server', 500, 'Server error.');
		});
		const { store } = await ready({ updateMyPlace });
		await store.savePlace({ city: 'x', region: null });
		expect(store.formError).toBe('Server error.');
	});

	it('falls back to a plain message when the failure has none', async () => {
		const updateMyPlace = vi.fn(async () => {
			throw new Error('boom');
		});
		const { store } = await ready({ updateMyPlace });
		await store.savePlace({ city: 'x', region: null });
		expect(store.formError).toBe(
			"We couldn't save that. Something went wrong on our side. Wait a moment, then try again."
		);
	});

	it('clears the last error when saving again', async () => {
		const updateMyPlace = vi
			.fn<ProfileDeps['updateMyPlace']>()
			.mockRejectedValueOnce(appError('server', 500, 'Server error.'))
			.mockResolvedValueOnce(SAVED);
		const { store } = await ready({ updateMyPlace });
		await store.savePlace({ city: 'x', region: null });
		expect(await store.savePlace({ city: 'Zorvale', region: 'Quenmarch' })).toBe(true);
		expect(store.formError).toBeNull();
	});

	it('changes nothing when the answer lands after sign-out', async () => {
		const answer = deferred<MyProfile>();
		const { store, who } = await ready({ updateMyPlace: () => answer.promise });
		const saving = store.savePlace({ city: 'Brindlewick', region: null });
		who.email = null;
		answer.resolve({ ...SAVED, city: 'Brindlewick' });
		expect(await saving).toBe(false);
		expect(store.profile).toEqual(SAVED);
		expect(store.formError).toBeNull();
	});

	it('changes nothing when the answer lands after another account signed in', async () => {
		const answer = deferred<MyProfile>();
		const { store, who } = await ready({ updateMyPlace: () => answer.promise });
		const saving = store.savePlace({ city: 'Brindlewick', region: null });
		who.email = 'other@example.com';
		answer.resolve({ ...SAVED, city: 'Brindlewick' });
		expect(await saving).toBe(false);
		expect(store.profile).toEqual(SAVED);
	});

	it('shows no error for a refusal that lands after another account signed in', async () => {
		const answer = deferred<MyProfile>();
		const { store, who } = await ready({ updateMyPlace: () => answer.promise });
		const saving = store.savePlace({ city: 'Brindlewick', region: null });
		who.email = 'other@example.com';
		answer.reject(
			appError('validation', 422, 'Please check the highlighted fields.', { city: ['No.'] })
		);
		expect(await saving).toBe(false);
		expect(store.errors).toEqual({});
		expect(store.formError).toBeNull();
	});

	it('does not send when nobody is signed in', async () => {
		const { store, who, update } = await ready();
		who.email = null;
		expect(await store.savePlace({ city: 'x', region: null })).toBe(false);
		expect(update).not.toHaveBeenCalled();
	});

	it('drops a save answer once the store has loaded again', async () => {
		const answer = deferred<MyProfile>();
		const { store } = await ready({ updateMyPlace: () => answer.promise });
		const saving = store.savePlace({ city: 'Brindlewick', region: null });
		await store.load();
		answer.resolve({ ...SAVED, city: 'Brindlewick' });
		expect(await saving).toBe(false);
		expect(store.profile).toEqual(SAVED);
	});
});
