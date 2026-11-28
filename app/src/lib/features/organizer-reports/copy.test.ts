import { describe, expect, it } from 'vitest';
import openJson from '../../api/schema/open.json?raw';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import * as copy from './copy.js';
import { REASON_LABELS, REASON_ORDER, REPORT_NOTE, STATE_TEXT, reportProblem } from './copy.js';

const schemaReasons = (
	JSON.parse(openJson) as { components: { schemas: Record<string, { enum?: string[] }> } }
).components.schemas.OrganizerReportReason.enum;

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {}, ...fields });

describe('report reasons', () => {
	it('lists every reason the schema has, once, in the agreed order', () => {
		expect([...REASON_ORDER].sort()).toEqual([...(schemaReasons ?? [])].sort());
		expect(REASON_ORDER).toEqual([
			'wrong_results',
			'fake_matches',
			'ignores_disputes',
			'misuses_player_data',
			'other'
		]);
	});

	it('labels each reason in plain words', () => {
		expect(REASON_ORDER.map((r) => REASON_LABELS[r])).toEqual([
			'It records wrong results',
			"It records matches that didn't happen",
			'It ignores disputes',
			'It misuses player data',
			'Something else'
		]);
	});
});

describe('report copy', () => {
	it('says what a report does and does not do', () => {
		expect(REPORT_NOTE).toBe(
			"The organizer never learns who reported it. A report doesn't change any match or rating by itself. OPEN Moderators review it and decide whether the organizer stays verified."
		);
	});

	it('says where things stand after each final answer', () => {
		expect(STATE_TEXT).toEqual({
			sent: "You reported this event's organizer. OPEN Moderators will review it.",
			exists: 'You already have an open report on this organizer. OPEN Moderators will review it.',
			unavailable: "This organizer can't be reported now. It may no longer be verified."
		});
	});

	it('has no em dash and never says OPEN rating', () => {
		const texts = JSON.stringify(copy);
		expect(texts).not.toContain('\u2014');
		expect(texts).not.toMatch(/OPEN rating/i);
	});
});

describe('reportProblem', () => {
	it('gives the wait from Retry-After on a 429', () => {
		const cause = error({ kind: 'throttled', status: 429, retryAfter: 3 * 3600 });
		expect(reportProblem(cause)).toEqual({
			text: "You've sent too many reports today. Try again in 3 hours.",
			signIn: false
		});
	});

	it('says in a minute on a 429 without Retry-After', () => {
		expect(reportProblem(error({ kind: 'throttled', status: 429 })).text).toBe(
			"You've sent too many reports today. Try again in a minute."
		);
	});

	it('asks the player to sign in again on a 401', () => {
		expect(reportProblem(error({ kind: 'unauthenticated', status: 401 }))).toEqual({
			text: 'Your session ended. Sign in again to send the report.',
			signIn: true
		});
	});

	it('shows the message of a 403 mfa_required', () => {
		const message = 'This needs two-factor authentication. Set it up, then try again.';
		const cause = error({ kind: 'forbidden', status: 403, code: 'mfa_required', message });
		expect(reportProblem(cause).text).toBe(message);
	});

	it('asks for a connection when there was no answer', () => {
		expect(reportProblem(error({ kind: 'network', status: null })).text).toBe(
			'This needs a connection. Check it, then try again.'
		);
	});

	it.each([
		['a server error', error({})],
		['a plain 403', error({ kind: 'forbidden', status: 403, code: 'forbidden' })],
		['a 422', error({ kind: 'validation', status: 422 })],
		['something thrown that is not an AppError', new Error('boom')]
	])('says to try again on %s', (_name, cause) => {
		expect(reportProblem(cause)).toEqual({
			text: "We couldn't send the report. Try again.",
			signIn: false
		});
	});
});
