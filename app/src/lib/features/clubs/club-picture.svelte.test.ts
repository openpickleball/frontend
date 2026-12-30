/** The state behind a club's picture on its admin page (frontend#993). Made-up clubs only. */
import { describe, expect, it, vi } from 'vitest';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { AccountChanged } from '#lib/features/organizer/index.js';
import { ClubPictureChange } from './club-picture.svelte.js';
import { UnclearPictureChange } from './picture-services.js';

const FILE = new Blob(['x']);
const refusal = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'The server says so.',
		fields: {},
		...fields
	});
const conflict = (code: string) => refusal({ kind: 'conflict', status: 409, code });
const unclear = (read: boolean) =>
	new UnclearPictureChange(refusal({ kind: 'network', status: null }), read);

function setup(error?: unknown) {
	const upload = vi.fn(async () => {
		if (error) throw error;
	});
	const remove = vi.fn(async () => {
		if (error) throw error;
	});
	const stillSameAccount = async () => true;
	const change = new ClubPictureChange('C-TEST-0001', { stillSameAccount, upload, remove });
	return { change, upload, remove };
}

it('sends the picture of its own club, and says it was saved', async () => {
	const { change, upload, remove } = setup();
	expect(await change.upload(FILE)).toBe('saved');
	expect(upload).toHaveBeenCalledExactlyOnceWith('C-TEST-0001', FILE);
	expect(await change.remove()).toBe(true);
	expect(remove).toHaveBeenCalledExactlyOnceWith('C-TEST-0001');
	expect(change.error).toBeNull();
	expect(change.busy).toBe(false);
});

const NOT_NOW = "You can't change this club's picture right now. You may not be an admin any more.";
const UNUSABLE = "We couldn't use this picture. Choose a JPEG, PNG or WebP photo.";

describe('a refused upload', () => {
	it.each([
		['413', refusal({ kind: 'server', status: 413 }), 'retry', UNUSABLE],
		['422', refusal({ kind: 'validation', status: 422 }), 'retry', UNUSABLE],
		[
			'429',
			refusal({ kind: 'throttled', status: 429, retryAfter: 7200 }),
			'retry',
			'Too many picture changes today. Try again in 2 hours.'
		],
		['503', refusal({ status: 503 }), 'retry', "We couldn't save the picture. Try again later."],
		['404', refusal({ kind: 'not_found', status: 404 }), 'over', NOT_NOW],
		['403', refusal({ kind: 'forbidden', status: 403, code: 'forbidden' }), 'over', NOT_NOW],
		[
			'403 for the updated terms',
			refusal({ kind: 'forbidden', status: 403, code: 'agreements_required' }),
			'over',
			'The server says so.'
		],
		[
			'409 for a club taken down',
			conflict('club_taken_down'),
			'over',
			"OPEN took this club's page down, so you can't add or change its picture now."
		],
		[
			'409 for blocked uploads',
			conflict('picture_upload_blocked'),
			'over',
			'OPEN Moderators have stopped picture uploads for this club.'
		],
		[
			'lost answer',
			unclear(true),
			'over',
			"We can't tell if that worked. The club shows here as OPEN has it now."
		],
		[
			'lost answer with the clubs unread',
			unclear(false),
			'over',
			"We can't tell if that worked. Open this page again to check."
		]
	])('%s: says why, and whether the crop stays', async (_, error, outcome, text) => {
		const { change } = setup(error);
		expect(await change.upload(FILE)).toBe(outcome);
		expect(change.error).toBe(text);
		expect(change.error).not.toMatch(/report/i);
		expect(change.busy).toBe(false);
	});

	it('403 mfa_required: asks for two-factor, until the next change', async () => {
		const { change, upload } = setup();
		upload.mockRejectedValueOnce(refusal({ kind: 'forbidden', status: 403, code: 'mfa_required' }));
		expect(await change.upload(FILE)).toBe('over');
		expect(change.needsTwoFactor).toBe(true);
		expect(change.error).toBeNull();
		change.clear();
		expect(change.needsTwoFactor).toBe(false);
	});
});

it('keeps saying that uploads are blocked, also after a removal', async () => {
	const { change, upload } = setup();
	upload.mockRejectedValueOnce(conflict('picture_upload_blocked'));
	expect(change.blocked).toBe(false);
	await change.upload(FILE);
	expect(change.blocked).toBe(true);
	expect(await change.remove()).toBe(true);
	expect(change.error).toBe('OPEN Moderators have stopped picture uploads for this club.');
});

it('says why a removal failed, and forgets it at the next change', async () => {
	const { change, remove } = setup();
	remove.mockRejectedValueOnce(refusal({ kind: 'not_found', status: 404 }));
	expect(await change.remove()).toBe(false);
	expect(change.error).toBe(NOT_NOW);
	expect(await change.remove()).toBe(true);
	expect(change.error).toBeNull();
});

// The backend limits uploads to a few a day, and removals only by its general limit.
it('names no daily limit after a 429 to a removal', async () => {
	const { change, remove } = setup();
	remove.mockRejectedValueOnce(refusal({ kind: 'throttled', status: 429, retryAfter: 120 }));
	expect(await change.remove()).toBe(false);
	expect(change.error).toBe('Too many requests. Try again in 2 minutes.');
});

it('sends one change at a time', async () => {
	const { change, upload, remove } = setup();
	const out = Promise.withResolvers<void>();
	upload.mockReturnValueOnce(out.promise);
	const first = change.upload(FILE);
	expect(change.busy).toBe(true);
	expect(await change.remove()).toBe(false);
	expect(await change.upload(FILE)).toBe('retry');
	await vi.waitFor(() => expect(upload).toHaveBeenCalled());
	out.resolve();
	expect(await first).toBe('saved');
	expect(upload).toHaveBeenCalledOnce();
	expect(remove).not.toHaveBeenCalled();
});

it.each([
	['a saved picture', null],
	['a refusal', conflict('picture_upload_blocked')]
])('says nothing about %s after the page went away', async (_, error) => {
	const { change, upload } = setup();
	const out = Promise.withResolvers<void>();
	upload.mockReturnValueOnce(out.promise);
	const first = change.upload(FILE);
	await vi.waitFor(() => expect(upload).toHaveBeenCalled());
	change.cancel();
	if (error) out.reject(error);
	else out.resolve();
	expect(await first).toBe('over');
	expect(change.error).toBeNull();
	expect(change.blocked).toBe(false);
});

it('says nothing to another account', async () => {
	const { change } = setup(new AccountChanged());
	expect(await change.upload(FILE)).toBe('over');
	expect(await change.remove()).toBe(false);
	expect(change.error).toBeNull();
});
