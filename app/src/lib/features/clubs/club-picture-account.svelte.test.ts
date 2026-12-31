/**
 * What comes before a change of a club's picture is sent (frontend#993): the page is still there, and
 * the account is still the one that opened it. Made-up clubs only.
 */
import { describe, expect, it, vi } from 'vitest';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { ClubPictureChange } from './club-picture.svelte.js';

const refusal = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'The server says so.',
		fields: {},
		...fields
	});

function setup() {
	const stillSameAccount = vi.fn(async () => true);
	const upload = vi.fn(async () => {});
	const remove = vi.fn(async () => {});
	const change = new ClubPictureChange('C-TEST-0001', { stillSameAccount, upload, remove });
	const sent = () => upload.mock.calls.length + remove.mock.calls.length;
	return { change, stillSameAccount, sent };
}
type Change = ReturnType<typeof setup>['change'];

describe.each([
	['an upload', (change: Change) => change.upload(new Blob(['x'])), 'saved', 'over', 'retry'],
	['a removal', (change: Change) => change.remove(), true, false, false]
] as const)('%s', (_, send, done, stopped, failed) => {
	it('asks who is signed in first, and is busy meanwhile', async () => {
		const { change, stillSameAccount, sent } = setup();
		const check = Promise.withResolvers<boolean>();
		stillSameAccount.mockReturnValueOnce(check.promise);
		const out = send(change);
		await vi.waitFor(() => expect(stillSameAccount).toHaveBeenCalledOnce());
		expect(change.busy).toBe(true);
		expect(sent()).toBe(0);
		check.resolve(true);
		expect(await out).toBe(done);
		expect(sent()).toBe(1);
		expect(change.busy).toBe(false);
	});

	it('sends nothing for another account, and says nothing', async () => {
		const { change, stillSameAccount, sent } = setup();
		stillSameAccount.mockResolvedValueOnce(false);
		expect(await send(change)).toBe(stopped);
		expect(sent()).toBe(0);
		expect(change.error).toBeNull();
		expect(change.busy).toBe(false);
	});

	it('sends nothing, and asks nothing, once the page went away', async () => {
		const { change, stillSameAccount, sent } = setup();
		change.cancel();
		expect(await send(change)).toBe(stopped);
		expect(stillSameAccount).not.toHaveBeenCalled();
		expect(sent()).toBe(0);
	});

	it.each([
		['answers', (check: PromiseWithResolvers<boolean>) => check.resolve(true)],
		['fails', (check: PromiseWithResolvers<boolean>) => check.reject(refusal({}))]
	])('sends nothing when the page goes while the check is out, which then %s', async (_, end) => {
		const { change, stillSameAccount, sent } = setup();
		const check = Promise.withResolvers<boolean>();
		stillSameAccount.mockReturnValueOnce(check.promise);
		const out = send(change);
		change.cancel();
		end(check);
		expect(await out).toBe(stopped);
		expect(sent()).toBe(0);
		expect(change.error).toBeNull();
	});

	// Nothing was sent, so no failure may read as one of the change, or as an unclear answer.
	it.each([
		['no connection', { kind: 'network', status: null }, 'The server says so.'],
		['a 503', { status: 503 }, 'The server says so.'],
		['a 409', { kind: 'conflict', status: 409 }, 'The server says so.'],
		[
			'a 429',
			{ kind: 'throttled', status: 429, retryAfter: 7200 },
			'Too many requests. Try again in 2 hours.'
		]
	] as const)(
		'sends nothing when the check fails with %s, and can try again',
		async (_, e, text) => {
			const { change, stillSameAccount, sent } = setup();
			stillSameAccount.mockRejectedValueOnce(refusal(e));
			expect(await send(change)).toBe(failed);
			expect(sent()).toBe(0);
			expect(change.error).toBe(text);
			expect(change.busy).toBe(false);
			expect(await send(change)).toBe(done);
			expect(change.error).toBeNull();
		}
	);
});
