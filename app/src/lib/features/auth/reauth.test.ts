import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, reauthCodeTypesOf, toAppError, type ReauthMethod } from '#lib/api/index.js';
import { ReauthCancelled, reauthPrompt, requestReauth, withReauth } from './reauth.svelte';
import { session } from './session.svelte';
import { stubPasskeys } from './testing/fake-passkeys';
import { allauthReauth, openReauth } from './testing/reauth';

describe('withReauth and requestReauth', () => {
	afterEach(() => {
		reauthPrompt.settle(false);
		session.reset();
	});

	/** Answer the prompt as the player would, once it opens. */
	async function answer(ok: boolean): Promise<void> {
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(ok);
	}

	describe('withReauth', () => {
		it('runs the call once when it needs no reauthentication', async () => {
			const call = vi.fn(async () => 'done');
			expect(await withReauth(call)).toBe('done');
			expect(call).toHaveBeenCalledOnce();
			expect(reauthPrompt.request).toBeNull();
		});

		it('asks, then sends the call once more after a reauthentication', async () => {
			const call = vi
				.fn<() => Promise<string>>()
				.mockRejectedValueOnce(allauthReauth(['reauthenticate']))
				.mockResolvedValueOnce('done');
			const result = withReauth(call);
			await answer(true);
			expect(await result).toBe('done');
			expect(call).toHaveBeenCalledTimes(2);
		});

		it('asks with the methods the error offers, for both error shapes', async () => {
			const first = withReauth(
				vi
					.fn<() => Promise<void>>()
					.mockRejectedValueOnce(allauthReauth(['mfa_reauthenticate']))
					.mockResolvedValueOnce()
			);
			await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
			reauthPrompt.settle(true);
			await first;
			const second = withReauth(
				vi.fn<() => Promise<void>>().mockRejectedValueOnce(openReauth()).mockResolvedValueOnce()
			);
			await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['password', 'code']));
			reauthPrompt.settle(true);
			await second;
		});

		it('throws ReauthCancelled on Cancel and does not send the call again', async () => {
			const call = vi.fn(async () => {
				throw allauthReauth(['reauthenticate']);
			});
			const result = withReauth(call);
			await answer(false);
			await expect(result).rejects.toBeInstanceOf(ReauthCancelled);
			expect(call).toHaveBeenCalledOnce();
		});

		it('throws any other error at once, without asking', async () => {
			const other = new AppError({
				kind: 'validation',
				status: 400,
				code: 'incorrect_code',
				message: 'x',
				fields: {}
			});
			await expect(withReauth(async () => Promise.reject(other))).rejects.toBe(other);
			expect(reauthPrompt.request).toBeNull();
		});
	});

	describe('withReauth with only', () => {
		it('asks only for the ways named, when the error offers them', async () => {
			const result = withReauth(
				vi.fn<() => Promise<void>>().mockRejectedValueOnce(openReauth()).mockResolvedValueOnce(),
				{ only: ['code'] }
			);
			await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
			reauthPrompt.settle(true);
			await result;
		});

		it('keeps the offered ways when none of them is named', async () => {
			const result = withReauth(
				vi
					.fn<() => Promise<void>>()
					.mockRejectedValueOnce(allauthReauth(['reauthenticate']))
					.mockResolvedValueOnce(),
				{ only: ['code'] }
			);
			await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['password']));
			reauthPrompt.settle(true);
			await result;
		});
	});

	describe('requestReauth', () => {
		it('leaves out the code for an account known to have no two-factor', async () => {
			session.apply({ status: 'signed_in', email: 'player@example.com' });
			session.mfaEnrolled = false;
			const asked = requestReauth(['password', 'code']);
			expect(reauthPrompt.request?.methods).toEqual(['password']);
			reauthPrompt.settle(true);
			expect(await asked).toBe(true);
		});

		it('shares one prompt between two calls that ask at the same time', async () => {
			const first = requestReauth(['password']);
			const second = requestReauth(['password']);
			reauthPrompt.settle(true);
			expect(await Promise.all([first, second])).toEqual([true, true]);
		});
	});
});

describe('the account leaving while a call waits', () => {
	const ME = 'player@example.com';
	const OTHER = 'other@example.com';

	const allauthAsks = () =>
		toAppError(
			{
				status: 401,
				data: { flows: [{ id: 'reauthenticate' }] },
				meta: { is_authenticated: true }
			},
			new Response(null, { status: 401 })
		);

	const openAsks = () =>
		toAppError(
			{ code: 'reauthentication_required', message: 'Confirm it is you.', errors: [] },
			new Response(null, { status: 403 })
		);

	const signIn = (email: string) => session.apply({ status: 'signed_in', email });
	const signOut = () => session.apply({ status: 'signed_out' });

	const LEAVES: [string, () => void][] = [
		['nobody is signed in', signOut],
		['another player is signed in', () => signIn(OTHER)],
		[
			'the same player signed out and in again',
			() => {
				signOut();
				signIn(ME);
			}
		]
	];

	/** Let every promise that can settle do so. */
	const settled = () => new Promise((resolve) => setTimeout(resolve));

	/** A call whose first answer waits for `refuse`. Any later call goes through. */
	function setup() {
		let refuse!: (error: Error) => void;
		const first = new Promise<string>((_, reject) => (refuse = reject));
		const call = vi
			.fn<() => Promise<string>>()
			.mockReturnValueOnce(first)
			.mockResolvedValue('done');
		const outcome = withReauth(call).catch((error: unknown) => error);
		return { call, outcome, refuse };
	}

	beforeEach(() => signIn(ME));

	afterEach(() => {
		if (reauthPrompt.request) reauthPrompt.settle(false);
		session.reset();
	});

	describe('a request to reauthenticate that arrives after the account left', () => {
		it.each(LEAVES)('opens no prompt and sends nothing more when %s', async (_, leave) => {
			const { call, outcome, refuse } = setup();
			leave();
			refuse(allauthAsks());
			await settled();
			expect(reauthPrompt.request).toBeNull();
			expect(await outcome).toBeInstanceOf(ReauthCancelled);
			expect(call).toHaveBeenCalledTimes(1);
		});

		it("does the same for the OPEN API's 403", async () => {
			const { call, outcome, refuse } = setup();
			signIn(OTHER);
			refuse(openAsks());
			await settled();
			expect(reauthPrompt.request).toBeNull();
			expect(await outcome).toBeInstanceOf(ReauthCancelled);
			expect(call).toHaveBeenCalledTimes(1);
		});

		it('still throws any other error as it came', async () => {
			const { outcome, refuse } = setup();
			const ended = toAppError({ status: 401, data: {} }, new Response(null, { status: 401 }));
			signOut();
			refuse(ended);
			expect(await outcome).toBe(ended);
		});
	});

	describe('the account leaving between the confirmation and the second call', () => {
		it.each(LEAVES)('sends nothing more when %s', async (_, leave) => {
			const { call, outcome, refuse } = setup();
			refuse(allauthAsks());
			await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
			reauthPrompt.settle(true);
			leave();
			expect(await outcome).toBeInstanceOf(ReauthCancelled);
			expect(call).toHaveBeenCalledTimes(1);
		});
	});

	describe('the account that stays', () => {
		it('confirms and sends once more, also when its session is read again meanwhile', async () => {
			const { call, outcome, refuse } = setup();
			signIn(ME);
			refuse(allauthAsks());
			await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
			signIn(ME);
			reauthPrompt.settle(true);
			expect(await outcome).toBe('done');
			expect(call).toHaveBeenCalledTimes(2);
		});

		it('is not held back by an account that left before the call', async () => {
			signOut();
			signIn(OTHER);
			const { call, outcome, refuse } = setup();
			refuse(allauthAsks());
			await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
			reauthPrompt.settle(true);
			expect(await outcome).toBe('done');
			expect(call).toHaveBeenCalledTimes(2);
		});
	});
});

describe('the prompt clearing what was typed', () => {
	afterEach(() => reauthPrompt.settle(false));

	describe('the prompt forgets what was typed when it closes', () => {
		it.each([
			['a confirm', true],
			['a cancel', false]
		])('clears the password and the code after %s', (_, ok) => {
			void requestReauth(['password', 'code']);
			reauthPrompt.password = 'made-up-password';
			reauthPrompt.code = '123456';
			reauthPrompt.settle(ok);
			expect(reauthPrompt.password).toBe('');
			expect(reauthPrompt.code).toBe('');
		});
	});
});

describe('the kinds of code', () => {
	afterEach(() => reauthPrompt.settle(false));

	const codeFlow = (types?: string[]) =>
		toAppError(
			{
				status: 401,
				data: {
					flows: [{ id: 'mfa_reauthenticate', ...(types ? { types } : {}) }],
					user: {},
					methods: []
				},
				meta: { is_authenticated: true }
			},
			new Response(null, { status: 401 })
		);

	describe('reauthCodeTypesOf', () => {
		it('reads the kinds of code the flow takes', () => {
			expect(reauthCodeTypesOf(codeFlow(['totp']))).toEqual(['totp']);
			expect(reauthCodeTypesOf(codeFlow(['totp', 'recovery_codes']))).toEqual([
				'totp',
				'recovery_codes'
			]);
		});

		it('takes a code from the app when the flow names none', () => {
			expect(reauthCodeTypesOf(codeFlow())).toEqual(['totp']);
		});
	});

	describe('withReauth', () => {
		it('opens the prompt with the kinds of code the backend offers', async () => {
			const result = withReauth(
				vi
					.fn<() => Promise<void>>()
					.mockRejectedValueOnce(codeFlow(['totp']))
					.mockResolvedValueOnce()
			);
			await vi.waitFor(() => expect(reauthPrompt.request?.codeTypes).toEqual(['totp']));
			reauthPrompt.settle(true);
			await result;
		});
	});
});

describe('joining and refusing again', () => {
	afterEach(() => {
		reauthPrompt.settle(false);
		session.reset();
	});

	describe('joining an open prompt', () => {
		it('offers every way either call asked for, the password first', async () => {
			const first = requestReauth(['code']);
			const second = requestReauth(['password']);
			expect(reauthPrompt.request?.methods).toEqual(['password', 'code']);
			reauthPrompt.settle(true);
			expect(await Promise.all([first, second])).toEqual([true, true]);
		});
	});

	describe('a second refusal after the retry', () => {
		it('says the confirmation did not work, not that the player is signed out', async () => {
			const call = vi
				.fn<() => Promise<void>>()
				.mockRejectedValueOnce(allauthReauth(['reauthenticate']))
				.mockRejectedValueOnce(allauthReauth(['reauthenticate']));
			const result = withReauth(call);
			await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
			reauthPrompt.settle(true);
			await expect(result).rejects.toMatchObject({
				message: "We couldn't confirm it's you. Try again."
			});
			expect(call).toHaveBeenCalledTimes(2);
			expect(reauthPrompt.request).toBeNull();
		});
	});
});

describe('the passkey in the prompt', () => {
	beforeEach(() => {
		session.apply({ status: 'signed_in', email: 'passkey@example.com' });
	});

	afterEach(() => {
		if (reauthPrompt.request) reauthPrompt.settle(false);
		session.reset();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	const methods = () => reauthPrompt.request?.methods;
	const codeTypes = () => reauthPrompt.request?.codeTypes;

	describe('requestReauth with a passkey', () => {
		it('keeps the passkey first where the browser has passkeys', () => {
			stubPasskeys(() => ({ id: 'made-up' }));
			void requestReauth(['passkey', 'password', 'code']);
			expect(methods()).toEqual(['passkey', 'password', 'code']);
		});

		it('drops the passkey where the browser has none, and keeps the rest', () => {
			void requestReauth(['passkey', 'password', 'code']);
			expect(methods()).toEqual(['password', 'code']);
		});

		it('adds the passkey to a code step-up for an account known to have one', () => {
			stubPasskeys(() => ({ id: 'made-up' }));
			session.mfaEnrolled = true;
			session.passkeys = 1;
			void requestReauth(['code']);
			expect(methods()).toEqual(['passkey', 'code']);
		});

		it('adds no passkey for an account with none', () => {
			stubPasskeys(() => ({ id: 'made-up' }));
			session.mfaEnrolled = true;
			session.passkeys = 0;
			void requestReauth(['code']);
			expect(methods()).toEqual(['code']);
		});

		it('asks for a recovery code, not an app code, from an account with no app', () => {
			stubPasskeys(() => ({ id: 'made-up' }));
			session.mfaEnrolled = true;
			session.totp = false;
			session.passkeys = 1;
			void requestReauth(['code']);
			expect(codeTypes()).toEqual(['recovery_codes']);
		});

		it('puts a joining passkey first', () => {
			stubPasskeys(() => ({ id: 'made-up' }));
			void requestReauth(['password']);
			void requestReauth(['passkey']);
			expect(methods()).toEqual(['passkey', 'password']);
		});
	});
});

describe('the session ending', () => {
	afterEach(() => {
		reauthPrompt.settle(false);
		session.reset();
	});

	describe('the reauthentication prompt when the session ends', () => {
		it('closes and answers false on a sign out', async () => {
			session.apply({ status: 'signed_in', email: 'player@example.com' });
			const asked = requestReauth(['password']);
			session.apply({ status: 'signed_out' });
			expect(await asked).toBe(false);
			expect(reauthPrompt.request).toBeNull();
		});

		it('closes and answers false when the session expires', async () => {
			session.apply({ status: 'signed_in', email: 'player@example.com' });
			const asked = requestReauth(['code']);
			session.expire(session.mark());
			expect(await asked).toBe(false);
			expect(reauthPrompt.request).toBeNull();
		});

		it('stays open while the same account is applied again', () => {
			session.apply({ status: 'signed_in', email: 'player@example.com' });
			void requestReauth(['password']);
			session.apply({ status: 'signed_in', email: 'player@example.com' });
			expect(reauthPrompt.request).not.toBeNull();
		});
	});
});

describe('two-factor turned on elsewhere', () => {
	beforeEach(() => {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		session.mfaEnrolled = false;
		session.totp = false;
		session.passkeys = 0;
	});

	afterEach(() => {
		if (reauthPrompt.request) reauthPrompt.settle(false);
		session.reset();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	const asks = (...types: string[]) =>
		toAppError(
			{
				status: 401,
				data: { flows: [{ id: 'reauthenticate' }, { id: 'mfa_reauthenticate', types }] },
				meta: { is_authenticated: true }
			},
			new Response(null, { status: 401 })
		);

	const openAsks = () =>
		toAppError(
			{ code: 'reauthentication_required', message: 'Confirm it is you.', errors: [] },
			new Response(null, { status: 403 })
		);

	/** What the prompt offers after this refusal. */
	async function offered(refusal: Error, only?: ReauthMethod[]) {
		const call = vi.fn<() => Promise<void>>().mockRejectedValueOnce(refusal).mockResolvedValue();
		void withReauth(call, { only }).catch(() => {});
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		return { methods: reauthPrompt.request?.methods, codeTypes: reauthPrompt.request?.codeTypes };
	}

	describe('a 401 that lists a code while this tab thinks two-factor is off', () => {
		it('offers the code beside the passkey, for a call that takes no password', async () => {
			stubPasskeys(() => ({ id: 'made-up' }));
			expect(
				await offered(asks('recovery_codes', 'totp', 'webauthn'), ['passkey', 'code'])
			).toEqual({
				methods: ['passkey', 'code'],
				codeTypes: ['recovery_codes', 'totp']
			});
		});

		it('offers the code beside the password, for a call that takes either', async () => {
			expect((await offered(asks('recovery_codes', 'totp'))).methods).toEqual(['password', 'code']);
		});

		it("still leaves the code out after the OPEN API's 403", async () => {
			expect((await offered(openAsks())).methods).toEqual(['password']);
		});
	});
});
