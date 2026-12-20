import { describe, expect, it, vi } from 'vitest';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { EmailSettingsStore } from './email-settings-store.svelte.js';
import type { EmailChoices, EmailKey } from './types.js';

const ON: EmailChoices = { recorded_match_emails: true, rating_change_emails: true };

const failure = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'network',
		status: null,
		code: 'network',
		message: "We can't reach the server.",
		fields: {},
		...fields
	});
const offline = () => failure({});

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

/** A loaded store whose saves answer when the test says so, in any order. */
async function loaded(held: EmailChoices = ON) {
	const answers: ReturnType<typeof deferred<EmailChoices>>[] = [];
	const updateMyEmail = vi.fn((key: EmailKey, on: boolean) => {
		void key;
		void on;
		const answer = deferred<EmailChoices>();
		answers.push(answer);
		return answer.promise;
	});
	const fetchMyEmails = vi.fn(async (): Promise<EmailChoices | null> => ({ ...held }));
	const store = new EmailSettingsStore({ fetchMyEmails, updateMyEmail });
	await store.load();
	return { store, answers, updateMyEmail, fetchMyEmails };
}

describe('EmailSettingsStore.load', () => {
	it('is loading until the backend answers, then ready with what it said', async () => {
		const answer = deferred<EmailChoices | null>();
		const store = new EmailSettingsStore({ fetchMyEmails: () => answer.promise });
		expect(store.status).toBe('idle');
		const loading = store.load();
		expect(store.status).toBe('loading');
		answer.resolve({ ...ON, rating_change_emails: false });
		await loading;
		expect(store.status).toBe('ready');
		expect(store.emails).toEqual({ recorded_match_emails: true, rating_change_emails: false });
	});

	it('is unavailable for an account with no player', async () => {
		const store = new EmailSettingsStore({ fetchMyEmails: async () => null });
		await store.load();
		expect(store.status).toBe('unavailable');
		expect(store.emails).toBeNull();
	});

	it('keeps the error code of a failed read, and loads again', async () => {
		const fetchMyEmails = vi
			.fn<() => Promise<EmailChoices | null>>()
			.mockRejectedValueOnce(
				failure({ kind: 'forbidden', status: 403, code: 'agreements_required' })
			)
			.mockResolvedValueOnce(ON);
		const store = new EmailSettingsStore({ fetchMyEmails });
		await store.load();
		expect(store.status).toBe('error');
		expect(store.errorCode).toBe('agreements_required');
		await store.load();
		expect(store.status).toBe('ready');
		expect(store.errorCode).toBeNull();
	});

	it('drops a late answer and a late failure from an earlier load', async () => {
		const reads = [deferred<EmailChoices | null>(), deferred<EmailChoices | null>()];
		const late = [...reads];
		const store = new EmailSettingsStore({ fetchMyEmails: () => reads.shift()!.promise });
		const first = store.load();
		const second = store.load();
		late[1].resolve({ ...ON, recorded_match_emails: false });
		await second;
		late[0].reject(offline());
		await first;
		expect(store.status).toBe('ready');
		expect(store.emails?.recorded_match_emails).toBe(false);
	});
});

describe('EmailSettingsStore.set', () => {
	it('moves the switch at once, sends that one choice, and keeps what the backend said', async () => {
		const { store, answers, updateMyEmail } = await loaded();
		const save = store.set('recorded_match_emails', false);
		expect(store.emails).toEqual({ ...ON, recorded_match_emails: false });
		expect(updateMyEmail.mock.calls).toEqual([['recorded_match_emails', false]]);
		answers[0].resolve({ ...ON, recorded_match_emails: false });
		await save;
		expect(store.emails).toEqual({ ...ON, recorded_match_emails: false });
		expect(store.error).toBeNull();
	});

	it('goes back and says why when the save fails, and clears it on the next change', async () => {
		const { store, answers } = await loaded();
		const save = store.set('rating_change_emails', false);
		answers[0].reject(offline());
		await save;
		expect(store.emails).toEqual(ON);
		expect(store.error).toBe("We can't reach the server.");
		void store.set('rating_change_emails', false);
		expect(store.error).toBeNull();
	});

	it("shows the backend's message for the choice it refused", async () => {
		const { store, answers } = await loaded();
		const save = store.set('rating_change_emails', false);
		answers[0].reject(
			failure({
				kind: 'validation',
				status: 422,
				message: 'Check the fields.',
				fields: { rating_change_emails: ['Choose on or off.'] }
			})
		);
		await save;
		expect(store.error).toBe('Choose on or off.');
	});

	it('takes from an answer only the choice it saved', async () => {
		const { store, answers } = await loaded();
		const recorded = store.set('recorded_match_emails', false);
		const rating = store.set('rating_change_emails', false);
		// The backend handled this one first, so its answer still has the other one on.
		answers[1].resolve({ recorded_match_emails: true, rating_change_emails: false });
		await rating;
		expect(store.emails).toEqual({ recorded_match_emails: false, rating_change_emails: false });
		answers[0].resolve({ recorded_match_emails: false, rating_change_emails: false });
		await recorded;
		expect(store.emails).toEqual({ recorded_match_emails: false, rating_change_emails: false });
	});

	it('puts back only the choice whose save failed', async () => {
		const { store, answers } = await loaded();
		const recorded = store.set('recorded_match_emails', false);
		const rating = store.set('rating_change_emails', false);
		answers[0].reject(offline());
		await recorded;
		expect(store.emails).toEqual({ recorded_match_emails: true, rating_change_emails: false });
		answers[1].resolve({ recorded_match_emails: true, rating_change_emails: false });
		await rating;
		expect(store.emails).toEqual({ recorded_match_emails: true, rating_change_emails: false });
	});

	it('keeps a newer answer when an older one for the same choice arrives after it', async () => {
		const { store, answers } = await loaded();
		const off = store.set('recorded_match_emails', false);
		const on = store.set('recorded_match_emails', true);
		answers[1].resolve(ON);
		await on;
		answers[0].resolve({ ...ON, recorded_match_emails: false });
		await off;
		expect(store.emails).toEqual(ON);
	});

	it('drops a save that answers after the settings were read again', async () => {
		const { store, answers } = await loaded();
		const save = store.set('recorded_match_emails', false);
		await store.load();
		answers[0].reject(offline());
		await save;
		expect(store.emails).toEqual(ON);
		expect(store.error).toBeNull();
	});

	it('sends nothing before the settings have loaded', async () => {
		const updateMyEmail = vi.fn(async () => ON);
		const store = new EmailSettingsStore({ fetchMyEmails: async () => ON, updateMyEmail });
		await store.set('recorded_match_emails', false);
		expect(updateMyEmail).not.toHaveBeenCalled();
	});
});
