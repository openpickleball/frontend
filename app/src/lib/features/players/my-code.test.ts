import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode, parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { createMyCode, type MyCode, type MyCodeDeps } from './my-code.svelte.js';
import type { CreateMyPlayerResult, PlayerCreateIn } from './services.js';
import type { MyPlayer, SignupDetails } from './types.js';

const CODE_A = buildCode('player', '4RWN8TQ') as PlayerCode;
const CODE_B = buildCode('player', '9HJD3XK') as PlayerCode;

function appError(kind: AppError['kind'], status: number | null): AppError {
	return new AppError({ kind, status, code: 'x', message: 'x', fields: {} });
}

const SERVER_PLAYER: MyPlayer = {
	code: CODE_A,
	displayName: 'Sample Player',
	firstName: 'Sample',
	division: null,
	city: '',
	region: '',
	picture: null
};

describe('myCode.showName', () => {
	it("shows the name the backend returned for this player's code", async () => {
		const mine = createMyCode({ fetchMyPlayer: async () => SERVER_PLAYER });
		await mine.load();
		mine.showName(CODE_A, 'Sample P.');
		expect(mine.displayName).toBe('Sample P.');
	});

	it("ignores a late name for another player, such as the previous account's", async () => {
		const mine = createMyCode({ fetchMyPlayer: async () => SERVER_PLAYER });
		await mine.load();
		mine.showName(CODE_B, 'Other P.');
		expect(mine.displayName).toBe('Sample Player');
	});

	it('does nothing before the code is known', () => {
		const mine = createMyCode({ fetchMyPlayer: async () => SERVER_PLAYER });
		mine.showName(CODE_A, 'Sample P.');
		expect(mine.displayName).toBeNull();
	});
});

describe('myCode birth', () => {
	it('holds the birth year and month from the same read as the code, and drops them on reset', async () => {
		const mine = createMyCode({
			fetchMyPlayer: async () => ({ ...SERVER_PLAYER, birthYear: 1988, birthMonth: 4 })
		});
		await mine.load();
		expect([mine.birthYear, mine.birthMonth]).toEqual([1988, 4]);
		mine.reset();
		expect([mine.birthYear, mine.birthMonth]).toEqual([null, null]);
	});

	it('is null when the backend sent none', async () => {
		const mine = createMyCode({ fetchMyPlayer: async () => SERVER_PLAYER });
		await mine.load();
		expect([mine.birthYear, mine.birthMonth]).toEqual([null, null]);
	});
});

describe('myCode place', () => {
	const PLACED: MyPlayer = { ...SERVER_PLAYER, city: 'Brook', region: 'Reeds' };

	it('holds the city and region from the same read as the code', async () => {
		const mine = createMyCode({ fetchMyPlayer: async () => PLACED });
		await mine.load();
		expect([mine.city, mine.region]).toEqual(['Brook', 'Reeds']);
		mine.reset();
		expect([mine.city, mine.region]).toEqual(['', '']);
	});

	it('shows a saved place for this player only', async () => {
		const mine = createMyCode({ fetchMyPlayer: async () => PLACED });
		await mine.load();
		mine.showPlace(CODE_B, 'Other', 'Elsewhere');
		expect([mine.city, mine.region]).toEqual(['Brook', 'Reeds']);
		mine.showPlace(CODE_A, 'Fenwick', 'North Fen');
		expect([mine.city, mine.region]).toEqual(['Fenwick', 'North Fen']);
	});
});

describe('myCode picture', () => {
	const PICTURED: MyPlayer = {
		...SERVER_PLAYER,
		picture: {
			small: '/api/v1/players/x/picture/a1/128',
			large: '/api/v1/players/x/picture/a1/512'
		}
	};
	const NEW_PICTURE = {
		small: '/api/v1/players/x/picture/a2/128',
		large: '/api/v1/players/x/picture/a2/512'
	};

	it('holds the picture from the same read as the code, and forgets it on reset', async () => {
		const mine = createMyCode({ fetchMyPlayer: async () => PICTURED });
		expect(mine.picture).toBeNull();
		await mine.load();
		expect(mine.picture).toEqual(PICTURED.picture);
		mine.reset();
		expect(mine.picture).toBeNull();
	});

	it('shows a new picture, or none, for this player only', async () => {
		const mine = createMyCode({ fetchMyPlayer: async () => PICTURED });
		await mine.load();
		mine.showPicture(CODE_B, NEW_PICTURE);
		expect(mine.picture).toEqual(PICTURED.picture);
		mine.showPicture(CODE_A, NEW_PICTURE);
		expect(mine.picture).toEqual(NEW_PICTURE);
		mine.showPicture(CODE_A, null);
		expect(mine.picture).toBeNull();
	});

	it('does nothing before the code is known', () => {
		const mine = createMyCode({ fetchMyPlayer: async () => PICTURED });
		mine.showPicture(CODE_A, NEW_PICTURE);
		expect(mine.picture).toBeNull();
	});

	it('forgets the picture when a load finds no player', async () => {
		let found: MyPlayer | 'none' = PICTURED;
		const mine = createMyCode({
			fetchMyPlayer: async () => found,
			fetchMySignupDetails: async () => 'none'
		});
		await mine.load();
		found = 'none';
		await mine.load();
		expect(mine.picture).toBeNull();
	});
});

describe('myCode with me/player available', () => {
	it('uses the server code', async () => {
		const mine = createMyCode({ fetchMyPlayer: async () => SERVER_PLAYER });
		await mine.load();
		expect(mine.status).toBe('ready');
		expect(mine.code).toBe(CODE_A);
		expect(mine.displayName).toBe('Sample Player');
	});
});

describe('myCode reset', () => {
	it('never shows account A code to account B after a reset', async () => {
		let player: MyPlayer = SERVER_PLAYER;
		const mine = createMyCode({ fetchMyPlayer: async () => player });
		await mine.load();
		expect(mine.code).toBe(CODE_A);

		mine.reset();
		expect(mine.status).toBe('idle');
		expect(mine.code).toBeNull();
		expect(mine.displayName).toBeNull();

		player = {
			code: CODE_B,
			displayName: 'Other Player',
			firstName: 'Other',
			division: null,
			city: '',
			region: '',
			picture: null
		};
		await mine.load();
		expect(mine.code).toBe(CODE_B);
	});

	it('drops a load that was in flight when reset ran', async () => {
		let release: (player: MyPlayer) => void = () => {};
		const mine = createMyCode({
			fetchMyPlayer: () => new Promise<MyPlayer>((resolve) => (release = resolve))
		});
		const pending = mine.load();
		mine.reset();
		release(SERVER_PLAYER);
		await pending;
		expect(mine.status).toBe('idle');
		expect(mine.code).toBeNull();
	});
});

describe('myCode when me/player fails', () => {
	it('is signed out on a 401', async () => {
		const mine = createMyCode({
			fetchMyPlayer: async () => {
				throw appError('unauthenticated', 401);
			}
		});
		await mine.load();
		expect(mine.status).toBe('signed-out');
	});

	it('is an error on a network failure (offline), with no code', async () => {
		const mine = createMyCode({
			fetchMyPlayer: async () => {
				throw appError('network', null);
			}
		});
		await mine.load();
		expect(mine.status).toBe('error');
		expect(mine.code).toBeNull();
	});

	it('is an error on a 405, and does not post', async () => {
		const createMyPlayer = vi.fn(async (): Promise<CreateMyPlayerResult> => ({ kind: 'conflict' }));
		const mine = createMyCode({
			fetchMyPlayer: async () => {
				throw appError('server', 405);
			},
			createMyPlayer
		});
		await mine.load();
		expect(mine.status).toBe('error');
		expect(createMyPlayer).not.toHaveBeenCalled();
	});

	it('is an error on a 5xx', async () => {
		const mine = createMyCode({
			fetchMyPlayer: async () => {
				throw appError('server', 500);
			}
		});
		await mine.load();
		expect(mine.status).toBe('error');
	});

	it('only the latest load counts', async () => {
		let release: (player: MyPlayer) => void = () => {};
		let calls = 0;
		const mine = createMyCode({
			fetchMyPlayer: () => {
				calls += 1;
				return calls === 1
					? new Promise<MyPlayer>((resolve) => (release = resolve))
					: Promise.resolve({
							code: CODE_B,
							displayName: 'Second',
							firstName: 'Second',
							division: null,
							city: '',
							region: '',
							picture: null
						});
			}
		});
		const first = mine.load();
		await mine.load();
		release(SERVER_PLAYER);
		await first;
		expect(mine.code).toBe(CODE_B);
	});
});

describe('myCode keeps a known code through a failed reload (frontend#249)', () => {
	async function loaded(fail: () => Error) {
		let broken = false;
		const mine = createMyCode({
			fetchMyPlayer: async () => {
				if (broken) throw fail();
				return SERVER_PLAYER;
			}
		});
		await mine.load();
		broken = true;
		return mine;
	}

	it('keeps the code and stays ready when the reload gets no answer', async () => {
		const mine = await loaded(() => appError('network', null));
		await mine.load();
		expect(mine.status).toBe('ready');
		expect(mine.code).toBe(CODE_A);
		expect(mine.displayName).toBe('Sample Player');
	});

	it('stays ready while the reload is waiting', async () => {
		let release: (player: MyPlayer) => void = () => {};
		let calls = 0;
		const mine = createMyCode({
			fetchMyPlayer: () =>
				++calls === 1 ? Promise.resolve(SERVER_PLAYER) : new Promise((r) => (release = r))
		});
		await mine.load();
		const pending = mine.load();
		expect(mine.status).toBe('ready');
		expect(mine.code).toBe(CODE_A);
		release(SERVER_PLAYER);
		await pending;
		expect(mine.status).toBe('ready');
	});

	it('clears the code on a 401', async () => {
		const mine = await loaded(() => appError('unauthenticated', 401));
		await mine.load();
		expect(mine.status).toBe('signed-out');
		expect(mine.code).toBeNull();
	});

	it('clears the code on a 5xx', async () => {
		const mine = await loaded(() => appError('server', 500));
		await mine.load();
		expect(mine.status).toBe('error');
		expect(mine.code).toBeNull();
	});

	it('clears the code on reset after a failed reload', async () => {
		const mine = await loaded(() => appError('network', null));
		await mine.load();
		mine.reset();
		expect(mine.status).toBe('idle');
		expect(mine.code).toBeNull();
	});

	it('is still an error with no code when the first load gets no answer', async () => {
		const mine = createMyCode({
			fetchMyPlayer: async () => {
				throw appError('network', null);
			}
		});
		await mine.load();
		expect(mine.status).toBe('error');
		expect(mine.code).toBeNull();
	});
});

describe('codes in these tests', () => {
	it('are valid player codes', () => {
		expect(parsePlayerCode(CODE_A).ok).toBe(true);
		expect(parsePlayerCode(CODE_B).ok).toBe(true);
	});
});

describe('myCode for an account with no player (backend#124, ADR 0094)', () => {
	const DETAILS: PlayerCreateIn = {
		first_name: 'Fern',
		last_name: 'Mock',
		birth_year: 1990,
		birth_month: 6,
		gender_division: 'womens'
	};
	const WAITING: SignupDetails = {
		firstName: 'Odile',
		lastName: 'Varnum',
		birthYear: 1988,
		birthMonth: 3,
		genderDivision: 'womens',
		city: 'Larchmere',
		region: 'Fennmoor',
		estimatedRating: null
	};
	let gets: number;
	let posts: PlayerCreateIn[];
	let detailReads: number;

	/**
	 * A MyCode whose GET me/player answers `found` in turn (the last one repeats), GET
	 * me/signup-details answers `waiting`, and POST answers `create`.
	 */
	function make(
		found: (MyPlayer | 'none' | AppError)[],
		create: (body: PlayerCreateIn) => Promise<CreateMyPlayerResult>,
		waiting: SignupDetails | 'none' | AppError = 'none'
	): MyCode {
		return createMyCode({
			fetchMyPlayer: async () => {
				const answer = found[Math.min(gets, found.length - 1)];
				gets += 1;
				if (answer instanceof AppError) throw answer;
				return answer;
			},
			fetchMySignupDetails: async () => {
				detailReads += 1;
				if (waiting instanceof AppError) throw waiting;
				return waiting;
			},
			createMyPlayer: (body = {}) => {
				posts.push(body);
				return create(body);
			}
		});
	}

	const created = async (): Promise<CreateMyPlayerResult> => ({
		kind: 'created',
		player: SERVER_PLAYER
	});

	beforeEach(() => {
		gets = 0;
		posts = [];
		detailReads = 0;
	});

	describe('load', () => {
		it('asks for the waiting details on a 404, and never posts', async () => {
			const mine = make(['none'], created, WAITING);
			await mine.load();
			expect(detailReads).toBe(1);
			expect(posts).toEqual([]);
			expect(mine.status).toBe('confirm-details');
			expect(mine.signupDetails).toEqual(WAITING);
			expect(mine.code).toBeNull();
		});

		it('asks for the details with an empty form when none wait', async () => {
			const mine = make(['none'], created, 'none');
			await mine.load();
			expect(posts).toEqual([]);
			expect(mine.status).toBe('needs-details');
			expect(mine.signupDetails).toBeNull();
			expect(mine.detailErrors).toEqual({});
		});

		it('does not ask for details when the account has a player', async () => {
			const mine = make([SERVER_PLAYER], created, WAITING);
			await mine.load();
			expect(detailReads).toBe(0);
			expect(mine.status).toBe('ready');
		});

		it.each([
			['unauthenticated', 401, null, 'signed-out'],
			['forbidden', 403, 'mfa_required', 'mfa-required'],
			['forbidden', 403, 'agreements_required', 'agreements-required'],
			['forbidden', 403, 'x', 'unverified'],
			['server', 500, 'x', 'error'],
			['server', 405, 'x', 'error'],
			['network', null, 'x', 'error']
		] as const)(
			'handles a %s (%s, %s) from me/signup-details as from me/player',
			async (kind, status, code, expected) => {
				const error = new AppError({ kind, status, code: code ?? 'x', message: 'x', fields: {} });
				const mine = make(['none'], created, error);
				await mine.load();
				expect(mine.status).toBe(expected);
				expect(mine.signupDetails).toBeNull();
				expect(posts).toEqual([]);
			}
		);

		it('keeps a known code when me/signup-details gets no answer', async () => {
			const mine = make([SERVER_PLAYER, 'none'], created, appError('network', null));
			await mine.load();
			await mine.load();
			expect(mine.status).toBe('ready');
			expect(mine.code).toBe(CODE_A);
		});

		it('drops a late answer from me/signup-details after a newer load', async () => {
			let release: (details: SignupDetails) => void = () => {};
			let reads = 0;
			const mine = createMyCode({
				fetchMyPlayer: async () => (reads === 0 ? 'none' : SERVER_PLAYER),
				fetchMySignupDetails: () => {
					reads += 1;
					return new Promise<SignupDetails>((resolve) => (release = resolve));
				}
			});
			const first = mine.load();
			await vi.waitFor(() => expect(reads).toBe(1));
			await mine.load();
			release(WAITING);
			await first;
			expect(mine.status).toBe('ready');
			expect(mine.signupDetails).toBeNull();
		});
	});

	describe('confirmDetails', () => {
		it('posts {} and shows the code on a 201 or a 200', async () => {
			const mine = make(['none'], created, WAITING);
			await mine.load();
			await mine.confirmDetails();
			expect(posts).toEqual([{}]);
			expect(mine.status).toBe('ready');
			expect(mine.code).toBe(CODE_A);
			expect(mine.signupDetails).toBeNull();
		});

		it('sends nothing and ends as a load would when the read before it fails', async () => {
			const failing = createMyCode({
				fetchMyPlayer: async () => 'none',
				fetchMySignupDetails: async () => {
					detailReads += 1;
					if (detailReads > 1) throw appError('unauthenticated', 401);
					return WAITING;
				},
				createMyPlayer: (body) => {
					posts.push(body);
					return created();
				}
			});
			detailReads = 0;
			await failing.load();
			await failing.confirmDetails();
			expect(posts).toEqual([]);
			expect(failing.status).toBe('signed-out');
			expect(failing.signupDetails).toBeNull();
		});

		it('does nothing unless the details are shown to confirm', async () => {
			const mine = make(['none'], created, 'none');
			await mine.load();
			await mine.confirmDetails();
			expect(posts).toEqual([]);
		});

		it('reads the player again after a 409 from an older backend', async () => {
			const mine = make(['none', SERVER_PLAYER], async () => ({ kind: 'conflict' }), WAITING);
			await mine.load();
			await mine.confirmDetails();
			expect(mine.status).toBe('ready');
			expect(mine.code).toBe(CODE_A);
		});

		it('is refused on the age refusal', async () => {
			const mine = make(['none'], async () => ({ kind: 'refused' }), WAITING);
			await mine.load();
			await mine.confirmDetails();
			expect(mine.status).toBe('refused');
		});

		it('opens the empty form when the details went meanwhile (a missing item)', async () => {
			const mine = make(
				['none'],
				async () => ({ kind: 'needs-details', fields: { first_name: 'Enter your first name.' } }),
				WAITING
			);
			await mine.load();
			await mine.confirmDetails();
			expect(mine.status).toBe('needs-details');
			expect(mine.signupDetails).toBeNull();
			expect(mine.detailErrors).toEqual({});
			expect(mine.detailProblem).toBeNull();
		});

		it('keeps the details on screen with every other 422 message as a problem', async () => {
			const mine = make(
				['none'],
				async () => ({
					kind: 'invalid',
					fields: { display_name: 'Too long.', city: 'Bad city.' }
				}),
				WAITING
			);
			await mine.load();
			await mine.confirmDetails();
			expect(mine.status).toBe('confirm-details');
			expect(mine.signupDetails).toEqual(WAITING);
			expect(mine.detailProblem).toBe('Too long. Bad city.');
		});

		it('says something went wrong for a 422 with no message', async () => {
			const mine = make(['none'], async () => ({ kind: 'invalid', fields: {} }), WAITING);
			await mine.load();
			await mine.confirmDetails();
			expect(mine.status).toBe('confirm-details');
			expect(mine.detailProblem).toBe(
				'Something went wrong on our side. Wait a moment, then try again.'
			);
		});

		it.each([
			['unauthenticated', 401, 'x', 'signed-out'],
			['forbidden', 403, 'mfa_required', 'mfa-required'],
			['forbidden', 403, 'agreements_required', 'agreements-required'],
			['forbidden', 403, 'x', 'unverified']
		] as const)('goes to its status on a %s (%s, %s)', async (kind, status, code, expected) => {
			const mine = make(
				['none'],
				async () => {
					throw new AppError({ kind, status, code, message: 'x', fields: {} });
				},
				WAITING
			);
			await mine.load();
			await mine.confirmDetails();
			expect(mine.status).toBe(expected);
			expect(mine.signupDetails).toBeNull();
		});

		it.each([
			['network', null, 'No connection.'],
			['server', 500, 'Server trouble.']
		] as const)(
			'keeps the details on screen with a problem on a %s failure',
			async (kind, status, message) => {
				const mine = make(
					['none'],
					async () => {
						throw new AppError({ kind, status, code: 'x', message, fields: {} });
					},
					WAITING
				);
				await mine.load();
				await mine.confirmDetails();
				expect(mine.status).toBe('confirm-details');
				expect(mine.signupDetails).toEqual(WAITING);
				expect(mine.detailProblem).toBe(message);
			}
		);

		it('clears the last problem when it tries again', async () => {
			let fail = true;
			const mine = make(
				['none'],
				async () => {
					if (fail) throw appError('network', null);
					return { kind: 'created', player: SERVER_PLAYER };
				},
				WAITING
			);
			await mine.load();
			await mine.confirmDetails();
			expect(mine.detailProblem).not.toBeNull();
			fail = false;
			await mine.confirmDetails();
			expect(mine.detailProblem).toBeNull();
			expect(mine.status).toBe('ready');
		});

		it('sends one POST for two confirms at once', async () => {
			let release: (result: CreateMyPlayerResult) => void = () => {};
			const mine = make(
				['none'],
				() => new Promise<CreateMyPlayerResult>((resolve) => (release = resolve)),
				WAITING
			);
			await mine.load();
			const first = mine.confirmDetails();
			const second = mine.confirmDetails();
			await vi.waitFor(() => expect(posts).toHaveLength(1));
			release({ kind: 'created', player: SERVER_PLAYER });
			await Promise.all([first, second]);
			expect(posts).toHaveLength(1);
			expect(mine.status).toBe('ready');
		});

		it('never lets a late confirm overwrite a reset', async () => {
			let release: (result: CreateMyPlayerResult) => void = () => {};
			const mine = make(
				['none'],
				() => new Promise<CreateMyPlayerResult>((resolve) => (release = resolve)),
				WAITING
			);
			await mine.load();
			const pending = mine.confirmDetails();
			await vi.waitFor(() => expect(posts).toHaveLength(1));
			mine.reset();
			release({ kind: 'created', player: SERVER_PLAYER });
			await pending;
			expect(mine.status).toBe('idle');
			expect(mine.code).toBeNull();
		});
	});

	describe('changeDetails', () => {
		it('opens the form, keeps the details to fill it in, and clears the last problem', async () => {
			const mine = make(
				['none'],
				async () => ({ kind: 'invalid', fields: { x: 'Bad.' } }),
				WAITING
			);
			await mine.load();
			await mine.confirmDetails();
			expect(mine.detailProblem).toBe('Bad.');
			mine.changeDetails();
			expect(mine.status).toBe('needs-details');
			expect(mine.signupDetails).toEqual(WAITING);
			expect(mine.detailProblem).toBeNull();
			expect(mine.detailErrors).toEqual({});
		});

		it('does nothing unless the details are shown to confirm', async () => {
			const mine = make([SERVER_PLAYER], created, WAITING);
			await mine.load();
			mine.changeDetails();
			expect(mine.status).toBe('ready');
		});

		it('sends the values from the form, never {}', async () => {
			const mine = make(['none'], created, WAITING);
			await mine.load();
			mine.changeDetails();
			await mine.submitDetails(DETAILS);
			expect(posts).toEqual([DETAILS]);
			expect(mine.status).toBe('ready');
			expect(mine.signupDetails).toBeNull();
		});
	});

	describe('submitDetails', () => {
		it('posts the details and shows the code', async () => {
			const mine = make(['none'], created);
			await mine.load();
			await mine.submitDetails(DETAILS);
			expect(posts).toEqual([DETAILS]);
			expect(mine.status).toBe('ready');
			expect(mine.code).toBe(CODE_A);
		});

		it('shows each field error from a 422, and other errors as a problem', async () => {
			const mine = make(['none'], async () => ({
				kind: 'needs-details',
				fields: {
					first_name: 'Too long.',
					last_name: 'Both too long.',
					birth_year: 'Too early.',
					estimated_rating: 'Not a number.',
					city: 'Bad city.'
				}
			}));
			await mine.load();
			await mine.submitDetails(DETAILS);
			expect(mine.status).toBe('needs-details');
			expect(mine.detailErrors).toEqual({
				first_name: 'Too long.',
				last_name: 'Both too long.',
				birth_year: 'Too early.',
				estimated_rating: 'Not a number.'
			});
			expect(mine.detailProblem).toBe('Bad city.');
		});

		it('shows the field errors of a 422 with nothing missing on the form', async () => {
			const mine = make(['none'], async () => ({
				kind: 'invalid',
				fields: { gender_division: 'Choose one of the listed options.' }
			}));
			await mine.load();
			await mine.submitDetails(DETAILS);
			expect(mine.status).toBe('needs-details');
			expect(mine.detailErrors).toEqual({ gender_division: 'Choose one of the listed options.' });
		});

		it('is refused on the age refusal', async () => {
			const mine = make(['none'], async () => ({ kind: 'refused' }));
			await mine.load();
			await mine.submitDetails(DETAILS);
			expect(mine.status).toBe('refused');
		});

		it('reads the player again after a 409, and is an error when there is still none', async () => {
			const found = make(['none', SERVER_PLAYER], async () => ({ kind: 'conflict' }));
			await found.load();
			await found.submitDetails(DETAILS);
			expect(found.status).toBe('ready');
			expect(found.code).toBe(CODE_A);

			gets = 0;
			const missing = make(['none'], async () => ({ kind: 'conflict' }));
			await missing.load();
			await missing.submitDetails(DETAILS);
			expect(missing.status).toBe('error');
		});

		it('keeps the form with a problem when a submit fails to reach the server', async () => {
			const mine = make(['none'], async () => {
				throw new AppError({
					kind: 'network',
					status: null,
					code: 'network_error',
					message: 'No connection.',
					fields: {}
				});
			});
			await mine.load();
			await mine.submitDetails(DETAILS);
			expect(mine.status).toBe('needs-details');
			expect(mine.detailProblem).toBe('No connection.');
		});

		it.each([
			['unauthenticated', 401, 'x', 'signed-out'],
			['forbidden', 403, 'mfa_required', 'mfa-required'],
			['forbidden', 403, 'agreements_required', 'agreements-required'],
			['forbidden', 403, 'x', 'unverified']
		] as const)('goes to its status on a %s (%s, %s)', async (kind, status, code, expected) => {
			const mine = make(['none'], async () => {
				throw new AppError({ kind, status, code, message: 'x', fields: {} });
			});
			await mine.load();
			await mine.submitDetails(DETAILS);
			expect(mine.status).toBe(expected);
		});
	});

	it('clears the details state on reset', async () => {
		const mine = make(['none'], async () => ({ kind: 'invalid', fields: { x: 'Bad.' } }), WAITING);
		await mine.load();
		await mine.confirmDetails();
		mine.reset();
		expect(mine.status).toBe('idle');
		expect(mine.signupDetails).toBeNull();
		expect(mine.detailErrors).toEqual({});
		expect(mine.detailProblem).toBeNull();
	});
});

describe('myCode.peek', () => {
	it('reads the code of an account that has a player, and creates nothing', async () => {
		const createMyPlayer = vi.fn();
		const mine = createMyCode({
			fetchMyPlayer: async () => SERVER_PLAYER,
			createMyPlayer: createMyPlayer as unknown as MyCodeDeps['createMyPlayer']
		});
		await mine.peek();
		expect(mine.status).toBe('ready');
		expect(mine.code).toBe(CODE_A);
		expect(createMyPlayer).not.toHaveBeenCalled();
	});

	it('leaves the status alone for an account with no player, and creates nothing', async () => {
		const createMyPlayer = vi.fn();
		const mine = createMyCode({
			fetchMyPlayer: async () => 'none',
			createMyPlayer: createMyPlayer as unknown as MyCodeDeps['createMyPlayer']
		});
		await mine.peek();
		expect(mine.status).toBe('idle');
		expect(createMyPlayer).not.toHaveBeenCalled();
	});

	it('leaves the status alone when the read fails, or a load has started', async () => {
		const failing = createMyCode({
			fetchMyPlayer: async () => {
				throw appError('network', null);
			}
		});
		await failing.peek();
		expect(failing.status).toBe('idle');

		const mine = createMyCode({ fetchMyPlayer: async () => SERVER_PLAYER });
		const peeking = mine.peek();
		mine.status = 'loading';
		await peeking;
		expect(mine.status).toBe('loading');
	});
});
