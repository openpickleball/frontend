/**
 * Review round 1, finding 1 (issue #448). (a) A load while a confirm's POST is in flight read
 * `GET me/player` before the create committed and `GET me/signup-details` after it, so a player
 * that exists got the empty form, and the 201 was dropped. (b) A change or submit while a
 * confirm was in flight was handed the confirm's `{}` create, so the edits were dropped.
 */
import { describe, expect, it, vi } from 'vitest';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { createMyCode } from './my-code.svelte.js';
import type { CreateMyPlayerResult, PlayerCreateIn } from './services.js';
import type { MyPlayer, SignupDetails } from './types.js';

const PLAYER: MyPlayer = {
	code: buildCode('player', '4RWN8TQ') as PlayerCode,
	displayName: 'Odile Varnum',
	firstName: 'Odile',
	division: null,
	city: '',
	region: '',
	picture: null
};

const WAITING: SignupDetails = {
	firstName: 'Odile',
	lastName: 'Varnum',
	birthYear: 1988,
	birthMonth: 3,
	genderDivision: 'womens',
	city: '',
	region: ''
};

const VALUES: PlayerCreateIn = {
	first_name: 'Wren',
	last_name: 'Holt',
	birth_year: 1985,
	birth_month: 2,
	gender_division: 'womens'
};

/** A backend whose create commits only when `commit()` is called. */
function slowBackend() {
	let created = false;
	let commit: () => void = () => {};
	const committed = new Promise<void>((resolve) => {
		commit = () => {
			created = true;
			resolve();
		};
	});
	const posts: PlayerCreateIn[] = [];
	let reads = 0;
	const deps = {
		fetchMyPlayer: async (): Promise<MyPlayer | 'none'> => (created ? PLAYER : 'none'),
		fetchMySignupDetails: async (): Promise<SignupDetails | 'none'> => {
			reads += 1;
			// The first read is the load's, and read 2 is the confirm's own re-read before it
			// posts. Later reads answer only after the create commits, as when the GET lands
			// just after it.
			if (reads > 2 && !created) await committed;
			return created ? 'none' : WAITING;
		},
		createMyPlayer: async (body: PlayerCreateIn): Promise<CreateMyPlayerResult> => {
			posts.push(body);
			await committed;
			return { kind: 'created', player: PLAYER };
		}
	};
	return { deps, commit, posts };
}

describe('myCode while a create is in flight', () => {
	it('a load waits for it, so a player that exists never gets the empty form', async () => {
		const backend = slowBackend();
		const mine = createMyCode(backend.deps);
		await mine.load();
		expect(mine.status).toBe('confirm-details');
		const confirming = mine.confirmDetails();
		await vi.waitFor(() => expect(backend.posts).toHaveLength(1));
		const loading = mine.load();
		await Promise.resolve();
		await Promise.resolve();
		backend.commit();
		await Promise.all([confirming, loading]);
		expect(mine.status).toBe('ready');
		expect(mine.code).toBe(PLAYER.code);
	});

	it('refuses a change or a submit, and never hands them the confirm', async () => {
		const backend = slowBackend();
		const mine = createMyCode(backend.deps);
		await mine.load();
		const confirming = mine.confirmDetails();
		await vi.waitFor(() => expect(backend.posts).toHaveLength(1));
		expect(mine.sending).toBe(true);
		mine.changeDetails();
		expect(mine.status).toBe('confirm-details');
		await mine.submitDetails(VALUES);
		expect(backend.posts).toEqual([{}]);
		backend.commit();
		await confirming;
		expect(mine.sending).toBe(false);
		expect(mine.status).toBe('ready');
	});
});
