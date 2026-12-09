import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { PlayerProfileView, initials } from './player-profile.svelte.js';
import type { PlayerProfile, PlayerRatings } from './types.js';

const CODE_A = 'P-4RWN-8TQ3';
const CODE_B = 'P-9HJD-3XKB';

const OREN: PlayerProfile = {
	code: CODE_B,
	displayName: 'Oren Quill',
	city: 'Zorvale',
	region: 'Quenmarch',
	genderDivision: 'mens',
	ageGroup: '35+',
	picture: null
};
const TAMSIN: PlayerProfile = {
	code: CODE_A,
	displayName: 'Tamsin Vale',
	city: null,
	region: null,
	genderDivision: null,
	ageGroup: null,
	picture: null
};
const RATINGS: PlayerRatings = { ratings: [], demonstration: true };

/** A promise the test settles by hand. */
function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

const failure = () =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'server_error',
		message: 'Server error.',
		fields: {}
	});

describe('PlayerProfileView', () => {
	it('loads the profile and the ratings, showing loading until each arrives', async () => {
		const profile = deferred<PlayerProfile | null>();
		const ratings = deferred<PlayerRatings | null>();
		const fetchProfile = vi.fn(() => profile.promise);
		const fetchRatings = vi.fn(() => ratings.promise);
		const view = new PlayerProfileView({ fetchProfile, fetchRatings });

		const done = view.load(CODE_B);
		expect(view.status).toBe('loading');
		expect(view.ratingsLoading).toBe(true);
		expect(fetchProfile).toHaveBeenCalledWith(CODE_B);
		expect(fetchRatings).toHaveBeenCalledWith(CODE_B);

		profile.resolve(OREN);
		ratings.resolve(RATINGS);
		await done;
		expect(view.status).toBe('ready');
		expect(view.profile).toBe(OREN);
		expect(view.ratings).toBe(RATINGS);
		expect(view.ratingsLoading).toBe(false);
		expect(view.ratingsFailed).toBe(false);
	});

	it('stays loading while the profile has answered and the ratings have not', async () => {
		const ratings = deferred<PlayerRatings | null>();
		const view = new PlayerProfileView({
			fetchProfile: async () => OREN,
			fetchRatings: () => ratings.promise
		});
		const done = view.load(CODE_B);
		await vi.waitFor(() => expect(view.profile).toBe(OREN));
		expect(view.status).toBe('loading');
		expect(view.ratingsLoading).toBe(true);

		ratings.resolve(null);
		expect(await done).toBe(true);
		expect(view.status).toBe('ready');
	});

	it('says a load was replaced when a later code took over', async () => {
		const first = deferred<PlayerProfile | null>();
		const view = new PlayerProfileView({
			fetchProfile: (code) => (code === CODE_A ? first.promise : Promise.resolve(OREN)),
			fetchRatings: async () => null
		});
		const stale = view.load(CODE_A);
		expect(await view.load(CODE_B)).toBe(true);
		first.resolve(TAMSIN);
		expect(await stale).toBe(false);
	});

	it('is not found when the profile is a 404', async () => {
		const view = new PlayerProfileView({
			fetchProfile: async () => null,
			fetchRatings: async () => null
		});
		await view.load(CODE_A);
		expect(view.status).toBe('not-found');
		expect(view.profile).toBeNull();
	});

	it('keeps the profile and no ratings when only the ratings are a 404', async () => {
		const view = new PlayerProfileView({
			fetchProfile: async () => OREN,
			fetchRatings: async () => null
		});
		await view.load(CODE_B);
		expect(view.status).toBe('ready');
		expect(view.ratings).toBeNull();
		expect(view.ratingsFailed).toBe(false);
		expect(view.ratingsLoading).toBe(false);
	});

	it('keeps the profile and marks the ratings failed when only the ratings fail', async () => {
		const view = new PlayerProfileView({
			fetchProfile: async () => OREN,
			fetchRatings: async () => Promise.reject(failure())
		});
		await view.load(CODE_B);
		expect(view.status).toBe('ready');
		expect(view.profile).toBe(OREN);
		expect(view.ratingsFailed).toBe(true);
	});

	it('is an error when the profile fails, and retry loads both again', async () => {
		const fetchProfile = vi
			.fn<(code: string) => Promise<PlayerProfile | null>>()
			.mockRejectedValueOnce(failure())
			.mockResolvedValueOnce(OREN);
		const fetchRatings = vi
			.fn<(code: string) => Promise<PlayerRatings | null>>()
			.mockRejectedValueOnce(failure())
			.mockResolvedValueOnce(RATINGS);
		const view = new PlayerProfileView({ fetchProfile, fetchRatings });

		await view.load(CODE_B);
		expect(view.status).toBe('error');
		expect(view.profile).toBeNull();

		await view.retry();
		expect(fetchProfile).toHaveBeenLastCalledWith(CODE_B);
		expect(fetchRatings).toHaveBeenCalledTimes(2);
		expect(view.status).toBe('ready');
		expect(view.profile).toBe(OREN);
		expect(view.ratings).toBe(RATINGS);
		expect(view.ratingsFailed).toBe(false);
	});

	it('drops late answers for an earlier code', async () => {
		const firstProfile = deferred<PlayerProfile | null>();
		const firstRatings = deferred<PlayerRatings | null>();
		const view = new PlayerProfileView({
			fetchProfile: (code) => (code === CODE_A ? firstProfile.promise : Promise.resolve(OREN)),
			fetchRatings: (code) => (code === CODE_A ? firstRatings.promise : Promise.resolve(RATINGS))
		});

		const stale = view.load(CODE_A);
		await view.load(CODE_B);
		expect(view.profile).toBe(OREN);

		firstProfile.resolve(TAMSIN);
		firstRatings.reject(failure());
		await stale;
		expect(view.status).toBe('ready');
		expect(view.profile).toBe(OREN);
		expect(view.ratings).toBe(RATINGS);
		expect(view.ratingsFailed).toBe(false);
		expect(view.ratingsLoading).toBe(false);
	});

	it('ignores answers that land after cancel', async () => {
		const profile = deferred<PlayerProfile | null>();
		const view = new PlayerProfileView({
			fetchProfile: () => profile.promise,
			fetchRatings: async () => RATINGS
		});
		const done = view.load(CODE_B);
		view.cancel();
		profile.resolve(OREN);
		await done;
		expect(view.profile).toBeNull();
	});

	describe('with a section', () => {
		function section() {
			const done = deferred<void>();
			return { done, load: vi.fn(() => done.promise), cancel: vi.fn() };
		}

		it('loads the section with the code and waits for it before the page is ready', async () => {
			const extra = section();
			const view = new PlayerProfileView(
				{ fetchProfile: async () => OREN, fetchRatings: async () => RATINGS },
				extra
			);
			const done = view.load(CODE_B);
			expect(extra.load).toHaveBeenCalledWith(CODE_B);
			await vi.waitFor(() => expect(view.ratingsLoading).toBe(false));
			expect(view.status).toBe('loading');
			extra.done.resolve();
			expect(await done).toBe(true);
			expect(view.status).toBe('ready');
		});

		it('does not wait for the section on a profile 404', async () => {
			const extra = section();
			const view = new PlayerProfileView(
				{ fetchProfile: async () => null, fetchRatings: async () => null },
				extra
			);
			expect(await view.load(CODE_B)).toBe(true);
			expect(view.status).toBe('not-found');
		});

		it('loads the section again on Try again, and cancels it with the page', async () => {
			const extra = section();
			extra.done.resolve();
			let fail = true;
			const view = new PlayerProfileView(
				{
					fetchProfile: async () => {
						if (fail) throw failure();
						return OREN;
					},
					fetchRatings: async () => RATINGS
				},
				extra
			);
			await view.load(CODE_B);
			expect(view.status).toBe('error');
			fail = false;
			expect(await view.retry()).toBe(true);
			expect(view.status).toBe('ready');
			expect(extra.load).toHaveBeenCalledTimes(2);
			view.cancel();
			expect(extra.cancel).toHaveBeenCalledOnce();
		});
	});
});

describe('initials', () => {
	it.each([
		['Oren Quill', 'OQ'],
		['Tamsin V.', 'TV'],
		['Bea', 'B'],
		['  kit   ashdown jones ', 'KA'],
		['élodie örn', 'ÉÖ'],
		['', '']
	])('takes the first letter of the first two words of %j', (name, expected) => {
		expect(initials(name)).toBe(expected);
	});
});
