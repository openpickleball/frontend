import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import { EmailChangeStore, SAME_ADDRESS, type EmailChangeDeps } from './email-change.svelte.js';

// Made-up addresses.
const ME = 'fern@example.com';
const NEW = 'fern.new@example.net';

function appError(overrides: Partial<ConstructorParameters<typeof AppError>[0]> = {}): AppError {
	return new AppError({
		kind: 'validation',
		status: 400,
		code: 'x',
		message: 'Something went wrong.',
		fields: {},
		...overrides
	});
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => (resolve = res));
	return { promise, resolve };
}

function setup(deps: Partial<EmailChangeDeps> = {}) {
	const who = { email: ME as string | null };
	const request = vi.fn(async (email: string) => email);
	const onEnded = vi.fn();
	const store = new EmailChangeStore({
		fetchPending: async () => null,
		request,
		resend: async () => true,
		cancel: async () => {},
		reauth: (call) => call(),
		account: () => who.email,
		onEnded,
		...deps
	});
	return { store, who, request, onEnded };
}

describe('EmailChangeStore load', () => {
	it('reads the pending address', async () => {
		const { store } = setup({ fetchPending: async () => NEW });
		await store.load();
		expect(store).toMatchObject({ pending: NEW, loaded: true });
	});

	it('leaves it unknown but ready when the read fails, with no message', async () => {
		const { store } = setup({
			fetchPending: async () => {
				throw appError({ kind: 'network', status: null });
			}
		});
		await store.load();
		expect(store).toMatchObject({ pending: null, loaded: true, problem: '' });
	});

	it('drops an answer that lands after another account signed in', async () => {
		const read = deferred<string | null>();
		const { store, who } = setup({ fetchPending: () => read.promise });
		const loading = store.load();
		who.email = 'other@example.com';
		read.resolve(NEW);
		await loading;
		expect(store).toMatchObject({ pending: null, loaded: false });
	});
});

describe('EmailChangeStore send', () => {
	it('sends the address in lower case, then shows it as pending and closes the form', async () => {
		const { store, request } = setup();
		store.show();
		expect(await store.send('  Fern.New@Example.net ')).toBe(true);
		expect(request).toHaveBeenCalledExactlyOnceWith(NEW);
		expect(store).toMatchObject({ pending: NEW, open: false, busy: null });
	});

	it('checks the address before sending anything', async () => {
		const { store, request } = setup();
		expect(await store.send('nope')).toBe(false);
		expect(store.fieldError).toBe('Enter a valid email address.');
		expect(request).not.toHaveBeenCalled();
	});

	it('refuses the address the player signs in with, whatever its case', async () => {
		const { store, request } = setup();
		expect(await store.send('FERN@example.com')).toBe(false);
		expect(store.fieldError).toBe(SAME_ADDRESS);
		expect(request).not.toHaveBeenCalled();
	});

	it('names no sign-in with the address to a player with no password', async () => {
		session.apply({ status: 'signed_in', email: ME, passwordless: true });
		try {
			const { store, request } = setup();
			expect(await store.send(ME)).toBe(false);
			expect(store.fieldError).toBe("That's your account's address now. Enter a different one.");
			expect(request).not.toHaveBeenCalled();
		} finally {
			session.reset();
		}
	});

	it('asks to be reauthenticated through reauth, and shows nothing when the player cancels', async () => {
		const reauth = vi.fn(async () => {
			throw new ReauthCancelled();
		});
		const { store } = setup({ reauth: reauth as EmailChangeDeps['reauth'] });
		store.show();
		expect(await store.send(NEW)).toBe(false);
		expect(store).toMatchObject({
			pending: null,
			open: true,
			fieldError: '',
			problem: '',
			busy: null
		});
	});

	it("shows the backend's message for the address under the field", async () => {
		const { store } = setup({
			request: async () => {
				throw appError({ fields: { email: ['Enter a valid email address.'] } });
			}
		});
		store.show();
		await store.send(NEW);
		expect(store).toMatchObject({ fieldError: 'Enter a valid email address.', open: true });
	});

	it('says only that the change failed for add_email_blocked on the field', async () => {
		const { store } = setup({
			request: async () => {
				throw appError({ code: 'add_email_blocked', fieldCodes: { email: ['add_email_blocked'] } });
			}
		});
		await store.send(NEW);
		expect(store.problem).toBe("We couldn't change your email. Try again.");
		expect(store.fieldError).toBe('');
	});

	it('says only that the change failed when add_email_blocked is the top-level code', async () => {
		const { store } = setup({
			request: async () => {
				throw appError({ code: 'add_email_blocked' });
			}
		});
		await store.send(NEW);
		expect(store.problem).toBe("We couldn't change your email. Try again.");
	});

	it('says to wait after a 429', async () => {
		const { store } = setup({
			request: async () => {
				throw appError({ kind: 'throttled', status: 429, retryAfter: 30 });
			}
		});
		await store.send(NEW);
		expect(store.problem).toBe('Too many tries. Try again in 30 seconds.');
	});

	it('says to wait a minute after a 429 with no wait given', async () => {
		const { store } = setup({
			request: async () => {
				throw appError({ kind: 'throttled', status: 429 });
			}
		});
		await store.send(NEW);
		expect(store.problem).toBe('Too many tries. Try again in a minute.');
	});

	it('shows any other failure with its message', async () => {
		const { store } = setup({
			request: async () => {
				throw appError({ kind: 'network', status: null, message: 'No connection.' });
			}
		});
		await store.send(NEW);
		expect(store.problem).toBe('No connection.');
	});

	it('treats a 401 that is not a reauthentication as an ended session', async () => {
		const { store, onEnded } = setup({
			request: async () => {
				throw appError({ kind: 'unauthenticated', status: 401 });
			}
		});
		await store.send(NEW);
		expect(onEnded).toHaveBeenCalledOnce();
		expect(store.problem).toBe('');
	});

	it('sends once while a send is waiting', async () => {
		const sent = deferred<string>();
		const request = vi.fn(() => sent.promise);
		const { store } = setup({ request });
		const first = store.send(NEW);
		expect(store.busy).toBe('send');
		expect(await store.send(NEW)).toBe(false);
		sent.resolve(NEW);
		await first;
		expect(request).toHaveBeenCalledTimes(1);
	});

	it('ends nothing for the same player signed in again after a late 401 (frontend#609)', async () => {
		const sent = deferred<string>();
		const { store, onEnded } = setup({
			request: () =>
				sent.promise.then(() => {
					throw appError({ kind: 'unauthenticated', status: 401 });
				})
		});
		session.reset();
		session.apply({ status: 'signed_in', email: ME });
		try {
			const sending = store.send(NEW);
			session.apply({ status: 'signed_out' });
			session.apply({ status: 'signed_in', email: ME });
			sent.resolve(NEW);
			expect(await sending).toBe(false);
			expect(onEnded).not.toHaveBeenCalled();
			expect(store.problem).toBe('');
		} finally {
			session.reset();
		}
	});

	it('passes the mark from when the call was sent to onEnded', async () => {
		const { store, onEnded } = setup({
			request: async () => {
				throw appError({ kind: 'unauthenticated', status: 401 });
			}
		});
		const before = session.mark();
		await store.send(NEW);
		const [sentMark] = onEnded.mock.calls[0];
		expect(session.isCurrent(sentMark)).toBe(true);
		expect(sentMark).toEqual(before);
	});

	it('drops an answer that lands after sign-out', async () => {
		const sent = deferred<string>();
		const { store, who } = setup({ request: () => sent.promise });
		const sending = store.send(NEW);
		who.email = null;
		sent.resolve(NEW);
		expect(await sending).toBe(false);
		expect(store.pending).toBeNull();
	});
});

describe('EmailChangeStore resend and cancel', () => {
	it('sends the link again and says so', async () => {
		const resend = vi.fn(async () => true);
		const { store } = setup({ fetchPending: async () => NEW, resend });
		await store.load();
		expect(await store.resend()).toBe(true);
		expect(resend).toHaveBeenCalledExactlyOnceWith(NEW);
		expect(store.notice).toBe(`We sent the link again to ${NEW}.`);
	});

	it('says so when the backend sent no link', async () => {
		const { store } = setup({ fetchPending: async () => NEW, resend: async () => false });
		await store.load();
		expect(await store.resend()).toBe(false);
		expect(store.problem).toBe("We couldn't send the link again. Wait a minute and try again.");
		expect(store.notice).toBe('');
	});

	it('says to wait after a 429 on resend', async () => {
		const { store } = setup({
			fetchPending: async () => NEW,
			resend: async () => {
				throw appError({ kind: 'throttled', status: 429 });
			}
		});
		await store.load();
		await store.resend();
		expect(store.problem).toBe('Too many tries. Try again in a minute.');
	});

	it('cancels through reauth and clears the pending address', async () => {
		const cancel = vi.fn(async () => {});
		const reauth = vi.fn((call: () => Promise<unknown>) =>
			call()
		) as unknown as EmailChangeDeps['reauth'];
		const { store } = setup({ fetchPending: async () => NEW, cancel, reauth });
		await store.load();
		expect(await store.cancel()).toBe(true);
		expect(cancel).toHaveBeenCalledExactlyOnceWith(NEW);
		expect(reauth).toHaveBeenCalledOnce();
		expect(store.pending).toBeNull();
		expect(store.notice).toBe('Change cancelled. You still sign in with the same address.');
	});

	it('keeps the pending address when the player cancels the reauthentication', async () => {
		const { store } = setup({
			fetchPending: async () => NEW,
			reauth: (async () => {
				throw new ReauthCancelled();
			}) as EmailChangeDeps['reauth']
		});
		await store.load();
		expect(await store.cancel()).toBe(false);
		expect(store).toMatchObject({ pending: NEW, problem: '', notice: '' });
	});
});
