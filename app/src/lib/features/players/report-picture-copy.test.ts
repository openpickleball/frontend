import { describe, expect, it } from 'vitest';
import {
	AGREEMENTS_REQUIRED,
	AppError,
	MFA_REQUIRED,
	type AppErrorFields
} from '#lib/api/index.js';
import {
	REPORT_REASON_LABELS,
	REPORT_REASON_ORDER,
	REPORT_SENT_TOAST,
	reportPictureProblem
} from './report-picture-copy.js';

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Refused.',
		fields: {},
		...fields
	});

describe('report picture copy', () => {
	it('lists the four reasons in order, in plain words', () => {
		expect(REPORT_REASON_ORDER.map((reason) => [reason, REPORT_REASON_LABELS[reason]])).toEqual([
			['sexual_content', 'Sexual content'],
			['violence_or_hate', 'Violence or hate'],
			['not_this_player', "This isn't the player"],
			['other', 'Something else']
		]);
	});

	it('thanks the player once a report is sent', () => {
		expect(REPORT_SENT_TOAST).toBe('Thanks. OPEN Moderators will review this picture.');
	});

	it.each([
		[
			'a second report (409)',
			error({ kind: 'conflict', status: 409, code: 'picture_report_exists' }),
			'You already reported this picture. OPEN Moderators will review it.'
		],
		[
			'a picture that is gone or hidden (404)',
			error({ kind: 'not_found', status: 404, code: 'not_found' }),
			"This picture isn't shown anymore."
		],
		[
			'too many reports (429)',
			error({ kind: 'throttled', status: 429, code: 'throttled', retryAfter: 3600 }),
			'Too many reports today. Try again in 1 hour.'
		],
		[
			'no connection',
			error({
				kind: 'network',
				status: null,
				code: 'network',
				message: "We can't reach the server. Check your connection and try again."
			}),
			"We can't reach the server. Check your connection and try again."
		],
		[
			'a server failure',
			error({ kind: 'server', status: 500 }),
			"We couldn't send the report. Try again."
		],
		[
			'something that is not an AppError',
			new Error('boom'),
			"We couldn't send the report. Try again."
		]
	])('says what happened for %s', (_, cause, text) => {
		expect(reportPictureProblem(cause)).toEqual({ text, signIn: false });
	});

	it('offers Sign in when the session ended', () => {
		expect(
			reportPictureProblem(
				error({ kind: 'unauthenticated', status: 401, code: 'not_authenticated' })
			)
		).toEqual({ text: 'Your session ended. Sign in again to send the report.', signIn: true });
	});

	it.each([MFA_REQUIRED, AGREEMENTS_REQUIRED])('shows the backend words for %s', (code) => {
		const cause = error({ kind: 'forbidden', status: 403, code, message: 'Do this first.' });
		expect(reportPictureProblem(cause)).toEqual({ text: 'Do this first.', signIn: false });
	});

	it('never names who reported', () => {
		const words = [
			...Object.values(REPORT_REASON_LABELS),
			REPORT_SENT_TOAST,
			reportPictureProblem(error({ kind: 'conflict', status: 409 })).text
		].join(' ');
		expect(words).not.toMatch(/reported by|reporter/i);
	});
});
