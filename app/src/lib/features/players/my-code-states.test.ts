/**
 * `myCode`: the states a load, a confirm or a submit ends in when the backend refuses or fails,
 * and when two of them overlap. Each block starts with the finding it covers. Each keeps its own
 * helpers, so every block builds its backend afresh.
 */
import { describe, expect, it, vi } from 'vitest';
import { AGREEMENTS_REQUIRED, AppError, MFA_REQUIRED, type AppErrorKind } from '#lib/api/index.js';
import { createMyCode } from './my-code.svelte.js';
import type { CreateMyPlayerResult, PlayerCreateIn } from './services.js';
import { SHOWN, player } from './testing/my-code.js';
import type { MyPlayer, SignupDetails } from './types.js';

/**
 * Measured on origin/main (plan `accept-agreement-versions`): `failureStatus` mapped every 403
 * other than `mfa_required` to `unverified`, so a player held for new agreement versions (backend
 * ADR 0082) was told to verify their email. A 403 `agreements_required` has its own status.
 */
describe('a 403 agreements_required', () => {
	const agreementsRequired = () =>
		new AppError({
			kind: 'forbidden',
			status: 403,
			code: 'agreements_required',
			message: 'Accept the updated terms at the top of the page, then try again.',
			fields: {}
		});

	describe('myCode on a 403 agreements_required', () => {
		it('is agreements-required when reading the player is refused', async () => {
			const mine = createMyCode({
				fetchMyPlayer: async () => {
					throw agreementsRequired();
				}
			});
			await mine.load();
			expect(mine.status).toBe('agreements-required');
			expect(mine.code).toBeNull();
		});

		it('is agreements-required when reading the waiting details is refused', async () => {
			const mine = createMyCode({
				fetchMyPlayer: async () => 'none',
				fetchMySignupDetails: async () => {
					throw agreementsRequired();
				}
			});
			await mine.load();
			expect(mine.status).toBe('agreements-required');
		});

		it('is agreements-required when creating the player is refused', async () => {
			const mine = createMyCode({
				fetchMyPlayer: async () => 'none',
				fetchMySignupDetails: async () => 'none',
				createMyPlayer: async () => {
					throw agreementsRequired();
				}
			});
			await mine.load();
			await mine.submitDetails({ first_name: 'Fern' });
			expect(mine.status).toBe('agreements-required');
		});
	});
});

/**
 * Review finding G, my code (frontend#261): a 403 `mfa_required` from `me/player` became
 * `error`, which the gates word as a connection problem. It has its own status now, so they can
 * explain two-factor instead.
 */
describe('a 403 mfa_required', () => {
	const mfaRequired = () =>
		new AppError({
			kind: 'forbidden',
			status: 403,
			code: 'mfa_required',
			message: 'x',
			fields: {}
		});

	describe('myCode on a 403 mfa_required', () => {
		it('is mfa-required when reading the player is refused', async () => {
			const mine = createMyCode({
				fetchMyPlayer: async () => {
					throw mfaRequired();
				}
			});
			await mine.load();
			expect(mine.status).toBe('mfa-required');
			expect(mine.code).toBeNull();
		});

		it('is mfa-required when reading the waiting details is refused', async () => {
			const mine = createMyCode({
				fetchMyPlayer: async () => 'none',
				fetchMySignupDetails: async () => {
					throw mfaRequired();
				}
			});
			await mine.load();
			expect(mine.status).toBe('mfa-required');
		});
	});
});

describe('the first name', () => {
	async function load(firstName: string): Promise<ReturnType<typeof createMyCode>> {
		const mine = createMyCode({
			fetchMyPlayer: async () => player(firstName, 'Tamsin Vale')
		});
		await mine.load();
		return mine;
	}

	describe('MyCode first name', () => {
		it('holds the first name the backend sent, and clears it on reset', async () => {
			const mine = await load('Tamsin');
			expect(mine.firstName).toBe('Tamsin');
			mine.reset();
			expect(mine.firstName).toBe('');
		});

		it('is empty when the backend holds none, and the display name is not split', async () => {
			const mine = await load('');
			expect(mine.firstName).toBe('');
			expect(mine.displayName).toBe('Tamsin Vale');
		});
	});
});

/**
 * CI fix round (issue #448). `peek()` checked only that the status was still idle after its read.
 * A sign-out during the read, then another account signing in, calls `reset()` and leaves the
 * status idle again, so the previous account's code would show for the new one. A read that
 * started before a reset must be dropped. Made-up details.
 */
describe('peek after a reset', () => {
	describe('myCode.peek after a reset', () => {
		it("drops the previous account's code when a reset lands during the read", async () => {
			let answer: (player: MyPlayer) => void = () => undefined;
			const mine = createMyCode({
				fetchMyPlayer: () => new Promise<MyPlayer>((resolve) => (answer = resolve))
			});
			const peeking = mine.peek();
			mine.reset();
			answer(player());
			await peeking;
			expect(mine.status).toBe('idle');
			expect(mine.code).toBeNull();
			expect(mine.displayName).toBeNull();
		});
	});
});

/**
 * Review round 1, finding 2 (issue #448). Tab A shows account X's details to check. In tab B, X
 * signs out and Y signs in, with details waiting too. Tab A's "These are my details" sent `{}`
 * on Y's session and confirmed Y's details, which nobody had seen. `confirmDetails()` must read
 * the details again and send `{}` only when they are the ones on screen.
 */
describe('confirm reads the details again', () => {
	const Y: SignupDetails = {
		...SHOWN,
		firstName: 'Bram',
		lastName: 'Selby',
		genderDivision: 'mens'
	};

	function make(answers: (SignupDetails | 'none')[]) {
		const posts: PlayerCreateIn[] = [];
		let reads = 0;
		const mine = createMyCode({
			fetchMyPlayer: async () => 'none',
			fetchMySignupDetails: async () => answers[Math.min(reads++, answers.length - 1)],
			createMyPlayer: async (body: PlayerCreateIn): Promise<CreateMyPlayerResult> => {
				posts.push(body);
				return { kind: 'created', player: player() };
			}
		});
		return { mine, posts };
	}

	describe('myCode.confirmDetails reads the details again first', () => {
		it('sends {} when they are the ones on screen', async () => {
			const { mine, posts } = make([SHOWN, { ...SHOWN }]);
			await mine.load();
			await mine.confirmDetails();
			expect(posts).toEqual([{}]);
			expect(mine.status).toBe('ready');
		});

		it('sends nothing when they changed, and shows the new ones to check', async () => {
			const { mine, posts } = make([SHOWN, Y]);
			await mine.load();
			await mine.confirmDetails();
			expect(posts).toEqual([]);
			expect(mine.status).toBe('confirm-details');
			expect(mine.signupDetails).toEqual(Y);
			expect(mine.detailProblem).toBe('Your details changed. Check them again before you confirm.');
		});

		it.each([
			['new', null, '3.50'],
			['different', '3.50', '4.00'],
			['removed', '3.50', null]
		])('counts a %s estimate as changed details', async (_, before, after) => {
			const { mine, posts } = make([
				{ ...SHOWN, estimatedRating: before },
				{ ...SHOWN, estimatedRating: after }
			]);
			await mine.load();
			await mine.confirmDetails();
			expect(posts).toEqual([]);
			expect(mine.signupDetails?.estimatedRating).toBe(after);
			expect(mine.detailProblem).toBe('Your details changed. Check them again before you confirm.');
		});

		it('sends nothing when none wait any more, and shows what a load would', async () => {
			const { mine, posts } = make([SHOWN, 'none']);
			await mine.load();
			await mine.confirmDetails();
			expect(posts).toEqual([]);
			expect(mine.status).toBe('needs-details');
			expect(mine.signupDetails).toBeNull();
		});
	});
});

/**
 * Review round 2, finding 4 (issue #448). A failed re-read before a confirm went to the error
 * screen and dropped the details. Offline or a 5xx must keep the details on screen with a
 * problem line, as a failed confirm does, and send nothing. Made-up details.
 */
describe('a failed re-read before a confirm', () => {
	function make(failure: AppError) {
		const posts: PlayerCreateIn[] = [];
		let reads = 0;
		const mine = createMyCode({
			fetchMyPlayer: async () => 'none',
			fetchMySignupDetails: async () => {
				reads += 1;
				if (reads > 1) throw failure;
				return SHOWN;
			},
			createMyPlayer: async (body) => {
				posts.push(body);
				throw new Error('no create expected');
			}
		});
		return { mine, posts };
	}

	const failure = (kind: AppErrorKind, status: number | null, message: string) =>
		new AppError({ kind, status, code: kind, message, fields: {} });

	describe('a confirm whose re-read fails', () => {
		it.each([
			['offline', failure('network', null, "We can't reach the server.")],
			['a 500', failure('server', 500, 'Something went wrong on our side.')]
		])('keeps the details on screen with a problem line when %s', async (_, error) => {
			const { mine, posts } = make(error);
			await mine.load();
			expect(mine.status).toBe('confirm-details');
			await mine.confirmDetails();
			expect(posts).toEqual([]);
			expect(mine.status).toBe('confirm-details');
			expect(mine.signupDetails).toEqual(SHOWN);
			expect(mine.detailProblem).toBe(error.message);
			expect(mine.sending).toBe(false);
		});
	});
});

/** The gate words an `error` by its kind: only `network` blames the connection (frontend#867). */
describe('the kind of a failed load', () => {
	const failing = (kind: AppErrorKind) =>
		createMyCode({
			fetchMyPlayer: async () => {
				throw new AppError({ kind, status: null, code: kind, message: '', fields: {} });
			}
		});

	it.each(['network', 'server'] as const)('keeps %s, and a reset drops it', async (kind) => {
		const mine = failing(kind);
		await mine.load();
		expect(mine.status).toBe('error');
		expect(mine.errorKind).toBe(kind);
		mine.reset();
		expect(mine.errorKind).toBeNull();
	});

	it('is server for a fault in the app, and null for a refusal with its own status', async () => {
		const mine = createMyCode({ fetchMyPlayer: () => Promise.reject(new Error('boom')) });
		await mine.load();
		expect(mine.errorKind).toBe('server');
		const out = failing('unauthenticated');
		await out.load();
		expect(out.status).toBe('signed-out');
		expect(out.errorKind).toBeNull();
	});
});

/**
 * Review round 1, finding 1 (issue #448). (a) A load while a confirm's POST is in flight read
 * `GET me/player` before the create committed and `GET me/signup-details` after it, so a player
 * that exists got the empty form, and the 201 was dropped. (b) A change or submit while a
 * confirm was in flight was handed the confirm's `{}` create, so the edits were dropped.
 */
describe('a create in flight', () => {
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
			fetchMyPlayer: async (): Promise<MyPlayer | 'none'> => (created ? player() : 'none'),
			fetchMySignupDetails: async (): Promise<SignupDetails | 'none'> => {
				reads += 1;
				// The first read is the load's, and read 2 is the confirm's own re-read before it
				// posts. Later reads answer only after the create commits, as when the GET lands
				// just after it.
				if (reads > 2 && !created) await committed;
				return created ? 'none' : SHOWN;
			},
			createMyPlayer: async (body: PlayerCreateIn): Promise<CreateMyPlayerResult> => {
				posts.push(body);
				await committed;
				return { kind: 'created', player: player() };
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
			expect(mine.code).toBe(player().code);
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
});

/**
 * Review round 2, finding 5 (issue #448). A load started while a confirm or submit was in flight
 * dropped that send's result: the confirm's age refusal, a missing detail or a problem line was
 * lost, and the load showed the check view again with no message. A load must wait for the whole
 * send and keep its outcome. Made-up details.
 */
describe('a load during a send', () => {
	/** A backend whose create answers only when `answer` is called. */
	function slow() {
		let answer: (result: CreateMyPlayerResult) => void = () => undefined;
		let asked: () => void = () => undefined;
		const created = new Promise<void>((resolve) => (asked = resolve));
		const mine = createMyCode({
			fetchMyPlayer: async () => 'none',
			fetchMySignupDetails: async () => SHOWN,
			createMyPlayer: () =>
				new Promise<CreateMyPlayerResult>((resolve) => {
					answer = resolve;
					asked();
				})
		});
		return { mine, created, answer: (result: CreateMyPlayerResult) => answer(result) };
	}

	describe('a load during a confirm', () => {
		it('keeps the age refusal', async () => {
			const { mine, created, answer } = slow();
			await mine.load();
			const confirming = mine.confirmDetails();
			await created;
			const loading = mine.load();
			answer({ kind: 'refused' });
			await Promise.all([confirming, loading]);
			expect(mine.status).toBe('refused');
		});

		it('keeps the empty form for a missing detail', async () => {
			const { mine, created, answer } = slow();
			await mine.load();
			const confirming = mine.confirmDetails();
			await created;
			const loading = mine.load();
			answer({ kind: 'needs-details', fields: { birth_year: 'Enter your birth year.' } });
			await Promise.all([confirming, loading]);
			expect(mine.status).toBe('needs-details');
			expect(mine.signupDetails).toBeNull();
		});

		it('keeps the problem line of an invalid answer', async () => {
			const { mine, created, answer } = slow();
			await mine.load();
			const confirming = mine.confirmDetails();
			await created;
			const loading = mine.load();
			answer({ kind: 'invalid', fields: { city: 'Choose a city from the list.' } });
			await Promise.all([confirming, loading]);
			expect(mine.status).toBe('confirm-details');
			expect(mine.detailProblem).toBe('Choose a city from the list.');
		});
	});
});

/**
 * Review round 3, finding 1 (issue #448). The agreements notice is up and the check view shows.
 * The player taps "These are my details", then Accept in the notice. The accept answers first and
 * the layout loads again, which waits for the send. The send then gets the 403
 * `agreements_required` decided before the accept. The load kept that outcome and never read, so
 * the page asked for an accept with no notice left. A load must read again after a send that
 * ended in a state a load can lift: agreements, two-factor, or a problem reaching the server.
 * Made-up details.
 */
describe('a load after a send a load can lift', () => {
	function slow() {
		let fail: (error: unknown) => void = () => undefined;
		let asked: () => void = () => undefined;
		const created = new Promise<void>((resolve) => (asked = resolve));
		let playerReads = 0;
		const mine = createMyCode({
			fetchMyPlayer: async () => {
				playerReads += 1;
				return 'none';
			},
			fetchMySignupDetails: async () => SHOWN,
			createMyPlayer: () =>
				new Promise<CreateMyPlayerResult>((_, reject) => {
					fail = reject;
					asked();
				})
		});
		return { mine, created, fail: (error: unknown) => fail(error), reads: () => playerReads };
	}

	const error = (kind: 'forbidden' | 'network' | 'server', status: number | null, code: string) =>
		new AppError({ kind, status, code, message: 'x', fields: {} });

	describe('a load during a confirm that ends in a state a load can lift', () => {
		it.each([
			['agreements_required', error('forbidden', 403, AGREEMENTS_REQUIRED)],
			['mfa_required', error('forbidden', 403, MFA_REQUIRED)],
			['no connection', error('network', null, 'network')],
			['a 500', error('server', 500, 'server_error')]
		])('reads again after %s', async (_, failure) => {
			const { mine, created, fail, reads } = slow();
			await mine.load();
			const confirming = mine.confirmDetails();
			await created;
			const loading = mine.load();
			fail(failure);
			await Promise.all([confirming, loading]);
			expect(reads()).toBe(2);
			expect(mine.status).toBe('confirm-details');
			expect(mine.signupDetails).toEqual(SHOWN);
			expect(mine.detailProblem).toBeNull();
		});
	});
});

/**
 * Review round 4 (issue #448). A load during a confirm reads again after a failed send. These are
 * the signed-out (401) and unverified (403 with no code) cases, besides the ones in
 * the block above. The read gets the same answer, so the status stays.
 * Made-up details.
 */
describe('a load after a failed send', () => {
	function slow(failure: AppError) {
		let fail: (error: unknown) => void = () => undefined;
		let asked: () => void = () => undefined;
		const created = new Promise<void>((resolve) => (asked = resolve));
		let playerReads = 0;
		const mine = createMyCode({
			fetchMyPlayer: async () => {
				playerReads += 1;
				// The first read is the load before the confirm. Later ones get the send's answer.
				if (playerReads > 1) throw failure;
				return 'none';
			},
			fetchMySignupDetails: async () => SHOWN,
			createMyPlayer: () =>
				new Promise<CreateMyPlayerResult>((_, reject) => {
					fail = reject;
					asked();
				})
		});
		return { mine, created, fail: () => fail(failure), reads: () => playerReads };
	}

	describe('a load during a confirm that fails', () => {
		it.each([
			[
				'signed out (401)',
				new AppError({
					kind: 'unauthenticated',
					status: 401,
					code: 'unauthenticated',
					message: 'x',
					fields: {}
				}),
				'signed-out'
			],
			[
				'unverified (403 with no code)',
				new AppError({
					kind: 'forbidden',
					status: 403,
					code: 'forbidden',
					message: 'x',
					fields: {}
				}),
				'unverified'
			]
		] as const)('reads again when %s, and shows what the read says', async (_, failure, status) => {
			const { mine, created, fail, reads } = slow(failure);
			await mine.load();
			const confirming = mine.confirmDetails();
			await created;
			const loading = mine.load();
			fail();
			await Promise.all([confirming, loading]);
			expect(reads()).toBe(2);
			expect(mine.status).toBe(status);
			expect(mine.signupDetails).toBeNull();
			expect(mine.sending).toBe(false);
		});
	});
});

/**
 * Issue #448: an empty `POST me/player` now confirms the details the backend stored at sign-up
 * (backend ADR 0094). When those details were not used on verification, the password changed
 * first, so they may be a stranger's. `load()` must never send that POST: the player has not
 * seen the details.
 */
describe('load never posts', () => {
	describe('myCode.load for an account with no player', () => {
		it('never posts me/player', async () => {
			const posts: PlayerCreateIn[] = [];
			const deps = {
				fetchMyPlayer: async () => 'none' as const,
				fetchMySignupDetails: async () => 'none' as const,
				createMyPlayer: async (body: PlayerCreateIn = {}): Promise<CreateMyPlayerResult> => {
					posts.push(body);
					return { kind: 'needs-details', fields: {} };
				}
			};
			const mine = createMyCode(deps);
			await mine.load();
			expect(posts).toEqual([]);
		});
	});
});
