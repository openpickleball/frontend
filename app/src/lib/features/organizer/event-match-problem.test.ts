/** What each refusal of a change says, and whether trying again could help (criteria 9 and 10). */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { REAUTH_FAILED_CODE, session } from '#lib/features/auth/index.js';
import { changeProblem, uploadVoidProblem } from './event-match-problem.js';
import { signInMember } from './event-match-testing.js';

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'From the API.',
		fields: {},
		...fields
	});

beforeEach(() => signInMember());
afterEach(() => session.reset());

describe('uploadVoidProblem', () => {
	it('says it cannot tell after a lost answer, and lets the member try again', () => {
		for (const kind of ['network', 'server'] as const) {
			expect(uploadVoidProblem(error({ kind }))).toMatchObject({
				kind: 'retry',
				text: "We can't tell if the void started. Reload this page before you try again."
			});
		}
		expect(uploadVoidProblem(new Error('x')).kind).toBe('retry');
	});

	it('reads the state again when another void runs', () => {
		const cause = error({ kind: 'conflict', status: 409, code: 'conflict' });
		expect(uploadVoidProblem(cause).kind).toBe('stale');
	});
});

describe('changeProblem', () => {
	it('claims no more than the app knows for a 404', () => {
		const cause = error({ kind: 'not_found', status: 404, code: 'not_found' });
		expect(changeProblem(cause, 'change')).toEqual({
			kind: 'stale',
			text: "You can't change this match. If you played in it and it was disputed, another member of your organizer has to change it.",
			twoFactorLink: false
		});
		expect(changeProblem(cause, 'add')).toEqual({
			kind: 'final',
			text: "You can't add a match to this Event. It may have been deleted, or you may no longer manage it.",
			twoFactorLink: false
		});
	});

	it('says a match was already changed for a conflict, and asks to read it again', () => {
		const cause = error({ kind: 'conflict', status: 409, code: 'conflict' });
		expect(changeProblem(cause, 'change')).toEqual({
			kind: 'stale',
			text: 'This match was already corrected or voided, so nothing was changed now.',
			twoFactorLink: false
		});
	});

	it('covers the trial and a match recorded during it', () => {
		const cause = error({ kind: 'conflict', status: 409, code: 'organizer_trial' });
		expect(changeProblem(cause, 'change')).toMatchObject({
			kind: 'final',
			text: "You can't change this match. Your organizer is in its trial, or the match was recorded during it."
		});
		expect(changeProblem(cause, 'add')).toMatchObject({
			kind: 'final',
			text: "You can't add or change matches one by one while your organizer is in its trial."
		});
	});

	it('says the 30 days are over', () => {
		const cause = error({ kind: 'conflict', status: 409, code: 'change_window_closed' });
		expect(changeProblem(cause, 'change')).toMatchObject({
			kind: 'final',
			text: 'This Event ended more than 30 days ago, so you can no longer add or change its matches.'
		});
	});

	it.each([
		['a lost connection', { kind: 'network', status: null, code: 'network' }],
		['a server error', { kind: 'server', status: 502, code: 'error' }]
	] as const)('says to look at the matches first after %s', (_name, fields) => {
		expect(changeProblem(error(fields), 'change')).toEqual({
			kind: 'retry',
			text: "We can't tell if this was saved. Check the Event's matches before you try again.",
			twoFactorLink: false
		});
	});

	it('says how long to wait', () => {
		const cause = error({ kind: 'throttled', status: 429, code: 'throttled', retryAfter: 30 });
		expect(changeProblem(cause, 'change')).toMatchObject({
			kind: 'retry',
			text: 'Too many requests. Try again in 30 seconds.'
		});
	});

	it('links to two-factor only for an account without it', () => {
		const cause = error({ kind: 'forbidden', status: 403, code: 'mfa_required' });
		expect(changeProblem(cause, 'change')).toEqual({
			kind: 'final',
			text: 'From the API.',
			twoFactorLink: false
		});
		session.mfaEnrolled = false;
		expect(changeProblem(cause, 'change').twoFactorLink).toBe(true);
	});

	it.each([
		['a step that failed', { kind: 'forbidden', status: 403, code: REAUTH_FAILED_CODE }],
		['updated terms', { kind: 'forbidden', status: 403, code: 'agreements_required' }],
		['an ended session', { kind: 'unauthenticated', status: 401, code: 'unauthenticated' }],
		['a 422 with no field', { kind: 'validation', status: 422, code: 'validation_error' }]
	] as const)('passes on the message for %s, to try again', (_name, fields) => {
		expect(changeProblem(error(fields), 'change')).toMatchObject({
			kind: 'retry',
			text: 'From the API.'
		});
	});

	it('does not invent a reason for something that is no API error', () => {
		expect(changeProblem(new Error('x'), 'change')).toMatchObject({
			kind: 'retry',
			text: "We can't tell if this was saved. Check the Event's matches before you try again."
		});
	});
});
