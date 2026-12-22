import { describe, expect, it } from 'vitest';
import {
	AGREEMENTS_REQUIRED,
	AGREEMENTS_REQUIRED_MESSAGE,
	AppError,
	failureAdvice,
	isAppError,
	loadFailedText,
	networkError,
	reauthFlowsOf,
	timeoutError,
	toAppError
} from './errors';

function res(status: number, body?: string, contentType = 'application/json'): Response {
	return new Response(body, { status, headers: { 'Content-Type': contentType } });
}

describe('toAppError: ninja errors', () => {
	it('maps a 422 and strips the body. prefix from field paths', () => {
		const error = toAppError(
			{
				code: 'validation_error',
				message: 'The request is not valid.',
				errors: [
					{ field: 'body.games.1', code: 'tie', message: 'Scores cannot be tied.' },
					{ field: 'body.games.1', code: 'not_won_by_two', message: 'Win by two.' },
					{ field: 'body.team_a.0', code: 'unknown_player', message: 'Unknown player.' }
				]
			},
			res(422)
		);
		expect(error).toEqual(
			new AppError({
				kind: 'validation',
				status: 422,
				code: 'validation_error',
				message: 'The request is not valid.',
				fields: {
					'games.1': ['Scores cannot be tied.', 'Win by two.'],
					'team_a.0': ['Unknown player.']
				},
				fieldCodes: { 'games.1': ['tie', 'not_won_by_two'], 'team_a.0': ['unknown_player'] }
			})
		);
	});

	it('maps the 401 unauthorized body', () => {
		const error = toAppError(
			{ code: 'unauthorized', message: 'Authentication required.', errors: [] },
			res(401)
		);
		expect(error).toMatchObject({ kind: 'unauthenticated', status: 401, code: 'unauthorized' });
	});

	it('maps a 403 CSRF failure to csrf', () => {
		const error = toAppError(
			{ code: 'forbidden', message: 'CSRF check Failed', errors: [] },
			res(403)
		);
		expect(error).toMatchObject({ kind: 'csrf', status: 403, code: 'forbidden' });
		expect(error.message).toBe('Your session check failed. Reload the page, then try again.');
	});

	it('maps any other 403 to forbidden, with our own message', () => {
		const error = toAppError(
			{ code: 'forbidden', message: 'You are not part of this match.', errors: [] },
			res(403)
		);
		expect(error).toMatchObject({
			kind: 'forbidden',
			message: "You can't do that. Only the players in a match can change it."
		});
	});

	it.each([
		[
			401,
			'unauthorized',
			'Authentication required.',
			"You're not signed in. Sign in, then try again."
		],
		[
			409,
			'conflict',
			'Conflict thing',
			"That can't be done right now. Reload the page to see the latest, then try again."
		],
		[429, 'throttled', 'Too many requests.', 'Too many attempts. Wait a moment and try again.'],
		[500, 'error', 'Internal', 'Something went wrong on our side. Wait a moment, then try again.']
	])('never shows the backend text for a %i', (status, code, text, message) => {
		const error = toAppError({ code, message: text, errors: [] }, res(status));
		expect(error.message).toBe(message);
	});

	it('keeps the backend text for a 422 with no field', () => {
		const error = toAppError(
			{ code: 'validation_error', message: 'A match needs at least one game.', errors: [] },
			res(422)
		);
		expect(error.message).toBe('A match needs at least one game.');
	});

	it('maps 404 not_found', () => {
		const error = toAppError({ code: 'not_found', message: 'Not found.', errors: [] }, res(404));
		expect(error).toMatchObject({ kind: 'not_found', status: 404 });
	});

	it('maps a 409 duplicate_match to duplicate and keeps the field', () => {
		const error = toAppError(
			{
				code: 'duplicate_match',
				message: 'This match was already recorded as M-ABCD-EFGH-JKMN.',
				errors: [
					{
						field: 'match',
						code: 'duplicate_match',
						message: 'This match was already recorded as M-ABCD-EFGH-JKMN.'
					}
				]
			},
			res(409)
		);
		expect(error.kind).toBe('duplicate');
		expect(error.code).toBe('duplicate_match');
		expect(error.fields).toEqual({
			match: ['This match was already recorded as M-ABCD-EFGH-JKMN.']
		});
	});

	it('keeps the earlier match code from the 409 item as existingCode', () => {
		const error = toAppError(
			{
				code: 'duplicate_match',
				message: 'This match was already recorded as M-ABCD-EFGH-JKMN.',
				errors: [
					{ field: 'match', code: 'other', message: 'Something else.' },
					{
						field: 'match',
						code: 'duplicate_match',
						message: 'This match was already recorded as M-ABCD-EFGH-JKMN.',
						existing_code: 'M-ABCD-EFGH-JKMN'
					}
				]
			},
			res(409)
		);
		expect(error.existingCode).toBe('M-ABCD-EFGH-JKMN');
	});

	it('leaves existingCode unset when no item has one', () => {
		const error = toAppError(
			{
				code: 'duplicate_match',
				message: 'This match was already recorded.',
				errors: [
					{
						field: 'match',
						code: 'duplicate_match',
						message: 'Already recorded.',
						existing_code: ''
					},
					{ field: 'match', code: 'duplicate_match', message: 'Again.', existing_code: null }
				]
			},
			res(409)
		);
		expect(error.existingCode).toBeUndefined();
		expect('existingCode' in error).toBe(false);
	});

	it('maps a repeated external id to duplicate', () => {
		const error = toAppError(
			{
				code: 'duplicate_match',
				message: 'Already recorded.',
				errors: [
					{ field: 'external_id', code: 'duplicate_external_id', message: 'Already recorded.' }
				]
			},
			res(409)
		);
		expect(error.kind).toBe('duplicate');
	});

	it('maps a 409 conflict', () => {
		const error = toAppError(
			{ code: 'conflict', message: 'Already disputed.', errors: [] },
			res(409)
		);
		expect(error).toMatchObject({ kind: 'conflict', status: 409, code: 'conflict' });
	});

	it('maps a ninja 429 to the throttled kind', () => {
		const error = toAppError({ code: 'throttled', message: 'Slow down.', errors: [] }, res(429));
		expect(error).toMatchObject({
			kind: 'throttled',
			status: 429,
			code: 'throttled',
			message: 'Too many attempts. Wait a moment and try again.'
		});
	});

	it('gives any 429 the throttled kind and message, whatever its code', () => {
		const error = toAppError({ code: 'rate_limited', message: 'Nope.', errors: [] }, res(429));
		expect(error).toMatchObject({ kind: 'throttled', code: 'rate_limited' });
		expect(error.message).toBe('Too many attempts. Wait a moment and try again.');
	});
});

describe('toAppError: allauth errors', () => {
	it('maps a 400 and keeps param as the field', () => {
		const error = toAppError(
			{
				status: 400,
				errors: [
					{ code: 'invalid', param: 'email', message: 'Enter a valid email address.' },
					{ code: 'too_short', param: 'password', message: 'Too short.' }
				]
			},
			res(400)
		);
		expect(error).toEqual(
			new AppError({
				kind: 'validation',
				status: 400,
				code: 'invalid',
				message: 'Enter a valid email address.',
				fields: { email: ['Enter a valid email address.'], password: ['Too short.'] },
				fieldCodes: { email: ['invalid'], password: ['too_short'] }
			})
		);
	});

	it('keeps an error with no param as the message only', () => {
		const error = toAppError(
			{
				status: 400,
				errors: [{ code: 'email_password_mismatch', message: 'The email or password is wrong.' }]
			},
			res(400)
		);
		expect(error).toMatchObject({
			kind: 'validation',
			code: 'email_password_mismatch',
			message: 'The email or password is wrong.',
			fields: {}
		});
	});

	it('hands back a 401 with flows as session state', () => {
		const error = toAppError(
			{
				status: 401,
				data: { flows: [{ id: 'verify_email', is_pending: true }, { id: 'login' }] },
				meta: { is_authenticated: false }
			},
			res(401)
		);
		expect(error.kind).toBe('unauthenticated');
		expect(error.status).toBe(401);
		expect(error.flows).toEqual([{ id: 'verify_email', is_pending: true }, { id: 'login' }]);
	});

	it('maps a 410 gone session to unauthenticated', () => {
		const error = toAppError(
			{ status: 410, data: {}, meta: { is_authenticated: false } },
			res(410)
		);
		expect(error).toMatchObject({ kind: 'unauthenticated', status: 410 });
	});

	it('maps an allauth 409 to conflict', () => {
		const error = toAppError({ status: 409 }, res(409));
		expect(error).toMatchObject({ kind: 'conflict', status: 409 });
	});

	it('never sets existingCode for an allauth error', () => {
		const error = toAppError(
			{
				status: 409,
				errors: [{ code: 'duplicate', message: 'Taken.', existing_code: 'M-ABCD-EFGH-JKMN' }]
			},
			res(409)
		);
		expect(error.existingCode).toBeUndefined();
	});

	it('maps an allauth {status: 429} to the throttled kind', () => {
		const error = toAppError({ status: 429 }, res(429));
		expect(error).toMatchObject({
			kind: 'throttled',
			status: 429,
			code: 'throttled',
			message: 'Too many attempts. Wait a moment and try again.'
		});
	});

	it('maps an allauth login lockout to the throttled kind and keeps its text', () => {
		const error = toAppError(
			{
				status: 400,
				errors: [{ code: 'too_many_login_attempts', message: 'Too many failed login attempts.' }]
			},
			res(400)
		);
		expect(error).toMatchObject({
			kind: 'throttled',
			status: 400,
			code: 'too_many_login_attempts',
			message: 'Too many failed login attempts.'
		});
	});

	it('gives an allauth {status: 410} the session_gone code', () => {
		expect(toAppError({ status: 410 }, res(410))).toMatchObject({
			kind: 'unauthenticated',
			code: 'session_gone'
		});
	});

	it('maps an allauth JSON 403 to forbidden', () => {
		const error = toAppError({ status: 403 }, res(403));
		expect(error).toMatchObject({ kind: 'forbidden', status: 403 });
	});
});

describe('toAppError: non-JSON responses', () => {
	const html = '<!DOCTYPE html><html><body>Secret internal detail</body></html>';

	it('maps Django HTML 404 to not_found with a generic message', () => {
		const error = toAppError(html, res(404, html, 'text/html'));
		expect(error).toMatchObject({ kind: 'not_found', status: 404, code: 'non_json_response' });
		expect(error.message).not.toContain('Secret');
	});

	it('maps a plain-text 405 to server', () => {
		const error = toAppError('Method not allowed', res(405, 'Method not allowed', 'text/plain'));
		expect(error).toMatchObject({ kind: 'server', status: 405 });
		expect(error.message).not.toContain('Method');
	});

	it('maps an HTML 500 to server', () => {
		const error = toAppError(html, res(500, html, 'text/html'));
		expect(error).toMatchObject({ kind: 'server', status: 500 });
	});

	it('maps Django HTML 403 (allauth CSRF failure) to csrf', () => {
		const error = toAppError(html, res(403, html, 'text/html'));
		expect(error).toMatchObject({ kind: 'csrf', status: 403, code: 'csrf_failed' });
	});

	it('maps an empty error body by status', () => {
		expect(toAppError(undefined, res(502))).toMatchObject({ kind: 'server', status: 502 });
		expect(toAppError(undefined, res(404))).toMatchObject({ kind: 'not_found' });
	});

	it('does not point at highlighted fields when a 400 has none', () => {
		const error = toAppError('{oops', res(400, '{oops', 'text/plain'));
		expect(error).toMatchObject({ kind: 'validation', fields: {} });
		expect(error.message).toBe("Something you entered wasn't accepted. Check it and try again.");
		expect(toAppError({ status: 400 }, res(400)).message).toBe(error.message);
	});

	it('maps an unknown JSON shape by status', () => {
		expect(toAppError({ detail: 'x' }, res(500))).toMatchObject({ kind: 'server', status: 500 });
	});

	it('maps a 429 with no JSON to the throttled kind', () => {
		expect(toAppError('Too many', res(429, 'Too many', 'text/plain'))).toMatchObject({
			kind: 'throttled',
			code: 'throttled'
		});
	});
});

describe('toAppError: failures with no response', () => {
	it('keeps the network error the client made from a fetch rejection', () => {
		const cause = new TypeError('Failed to fetch');
		const error = toAppError(networkError(cause));
		expect(error).toEqual(
			new AppError({
				kind: 'network',
				status: null,
				code: 'network_error',
				message: "We can't reach the server. Check your connection and try again.",
				fields: {},
				cause
			})
		);
	});

	it('maps a body that is not JSON to server, not network', () => {
		const cause = new SyntaxError('Unexpected token < in JSON');
		expect(toAppError(cause)).toEqual(
			new AppError({
				kind: 'server',
				status: null,
				code: 'bad_response',
				message: 'Something went wrong on our side. Wait a moment, then try again.',
				fields: {},
				cause
			})
		);
	});

	it('maps an aborted request to server with the aborted code', () => {
		const error = toAppError(new DOMException('The operation was aborted.', 'AbortError'));
		expect(error).toMatchObject({ kind: 'server', status: null, code: 'aborted' });
	});

	it('maps any other thrown error, such as a middleware TypeError, to server', () => {
		const error = toAppError(new TypeError("Cannot read properties of undefined (reading 'x')"));
		expect(error).toMatchObject({ kind: 'server', status: null, code: 'unexpected' });
	});

	it('returns an AppError unchanged', () => {
		const original = toAppError(new TypeError('x'));
		expect(toAppError(original)).toBe(original);
		expect(isAppError(original)).toBe(true);
		expect(isAppError({ kind: 'x' })).toBe(false);
	});
});

describe('AppError', () => {
	it('is a real Error with a stack, a name and the cause', () => {
		const cause = new TypeError('Failed to fetch');
		const error = networkError(cause);
		expect(error).toBeInstanceOf(Error);
		expect(error).toBeInstanceOf(AppError);
		expect(error.name).toBe('AppError');
		expect(error.stack).toContain('AppError');
		expect(error.cause).toBe(cause);
	});

	it('is what every failure becomes, with or without a response', () => {
		expect(toAppError({ code: 'x', message: 'y', errors: [] }, res(500))).toBeInstanceOf(AppError);
		expect(toAppError({ status: 400, errors: [] }, res(400))).toBeInstanceOf(AppError);
		expect(toAppError('<html>', res(502, '<html>', 'text/html'))).toBeInstanceOf(AppError);
		expect(toAppError(new SyntaxError('bad'))).toBeInstanceOf(AppError);
	});

	it('turns a plain object with the same fields into a real AppError', () => {
		const plain = { kind: 'network', status: null, code: 'x', message: 'm', fields: {} } as const;
		expect(isAppError(plain)).toBe(true);
		const error = toAppError(plain);
		expect(error).toBeInstanceOf(AppError);
		expect(error).toMatchObject(plain);
	});
});

describe('timeoutError', () => {
	it('is a network error with its own code and a message that says what to do', () => {
		expect(timeoutError()).toMatchObject({
			kind: 'network',
			status: null,
			code: 'timeout',
			message: 'The server is taking too long to answer. Check your connection and try again.'
		});
	});
});

describe('toAppError: two-factor 403s', () => {
	it('explains a 403 mfa_required and keeps its code', () => {
		const error = toAppError(
			{ code: 'mfa_required', message: 'Two-factor authentication is required.', errors: [] },
			res(403)
		);
		expect(error).toMatchObject({ kind: 'forbidden', status: 403, code: 'mfa_required' });
		expect(error.message).toBe(
			'This needs two-factor authentication. Set it up or confirm with a code, then try again.'
		);
	});

	it('explains a 403 reauthentication_required and keeps its code', () => {
		const error = toAppError(
			{ code: 'reauthentication_required', message: 'Reauthenticate.', errors: [] },
			res(403)
		);
		expect(error).toMatchObject({ kind: 'forbidden', code: 'reauthentication_required' });
		expect(error.message).toBe("Confirm it's you, then try again.");
	});
});

describe('reauthFlowsOf', () => {
	function allauth401(flows: unknown[]) {
		return toAppError(
			{ status: 401, data: { flows, user: {}, methods: [] }, meta: { is_authenticated: true } },
			res(401)
		);
	}

	it('reads the password flow', () => {
		expect(reauthFlowsOf(allauth401([{ id: 'reauthenticate' }]))).toEqual(['password']);
	});

	it('reads the code flow', () => {
		const flows = [{ id: 'mfa_reauthenticate', types: ['totp', 'recovery_codes'] }];
		expect(reauthFlowsOf(allauth401(flows))).toEqual(['code']);
	});

	it('reads both, password first', () => {
		const flows = [{ id: 'mfa_reauthenticate' }, { id: 'reauthenticate' }];
		expect(reauthFlowsOf(allauth401(flows))).toEqual(['password', 'code']);
	});

	it('treats an OPEN 403 reauthentication_required as both', () => {
		const error = toAppError(
			{ code: 'reauthentication_required', message: 'x', errors: [] },
			res(403)
		);
		expect(reauthFlowsOf(error)).toEqual(['password', 'code']);
	});

	it('is null for a signed-out 401, a pending login and any other error', () => {
		expect(reauthFlowsOf(allauth401([{ id: 'login' }, { id: 'signup' }]))).toBeNull();
		expect(reauthFlowsOf(allauth401([{ id: 'mfa_authenticate', is_pending: true }]))).toBeNull();
		expect(
			reauthFlowsOf(toAppError({ code: 'mfa_required', message: 'x', errors: [] }, res(403)))
		).toBeNull();
		expect(reauthFlowsOf(networkError())).toBeNull();
	});
});

describe('toAppError: Retry-After', () => {
	function withRetry(status: number, value: string): Response {
		return new Response(null, {
			status,
			headers: { 'Content-Type': 'application/json', 'Retry-After': value }
		});
	}

	it('reads delta seconds on an allauth 429', () => {
		expect(toAppError({ status: 429 }, withRetry(429, '120')).retryAfter).toBe(120);
	});

	it('reads delta seconds on a ninja 429', () => {
		const error = toAppError(
			{ code: 'throttled', message: 'Slow down.', errors: [] },
			withRetry(429, '3600')
		);
		expect(error.retryAfter).toBe(3600);
	});

	it('reads delta seconds on a non-JSON response', () => {
		expect(toAppError('Too many', withRetry(429, '30')).retryAfter).toBe(30);
	});

	it('turns an HTTP date into whole seconds from now, rounded up', () => {
		const at = new Date(Date.now() + 90_500).toUTCString();
		const seconds = toAppError({ status: 429 }, withRetry(429, at)).retryAfter;
		// toUTCString drops the milliseconds, so the wait is 89 or 90 seconds.
		expect(seconds).toBeGreaterThanOrEqual(89);
		expect(seconds).toBeLessThanOrEqual(91);
		expect(Number.isInteger(seconds)).toBe(true);
	});

	it('counts an HTTP date in the past as 0', () => {
		const at = new Date(Date.now() - 60_000).toUTCString();
		expect(toAppError({ status: 429 }, withRetry(429, at)).retryAfter).toBe(0);
	});

	it.each(['', '   ', 'soon', '-5', '1.5'])('leaves it unset for %j', (value) => {
		expect(toAppError({ status: 429 }, withRetry(429, value)).retryAfter).toBeUndefined();
	});

	it('leaves it unset with no header', () => {
		expect(toAppError({ status: 429 }, res(429)).retryAfter).toBeUndefined();
	});

	it('keeps it when an AppError is rebuilt from a plain object', () => {
		const plain = {
			kind: 'throttled',
			status: 429,
			code: 'throttled',
			message: 'm',
			fields: {},
			retryAfter: 60
		} as const;
		expect(toAppError(plain).retryAfter).toBe(60);
	});
});

describe('toAppError: fieldCodes', () => {
	it('keeps the allauth codes for each param', () => {
		const error = toAppError(
			{
				status: 400,
				errors: [
					{ code: 'password_too_common', param: 'password', message: 'Too common.' },
					{ code: 'password_breached', param: 'password', message: 'Breached.' },
					{ code: 'invalid', param: 'email', message: 'Bad email.' },
					{ code: 'email_password_mismatch', message: 'Wrong.' }
				]
			},
			res(400)
		);
		expect(error.fieldCodes).toEqual({
			password: ['password_too_common', 'password_breached'],
			email: ['invalid']
		});
	});

	it('keeps the ninja codes for each field, without the body. prefix', () => {
		const error = toAppError(
			{
				code: 'validation_error',
				message: 'Not valid.',
				errors: [
					{ field: 'body.new_password', code: 'password_breached', message: 'Breached.' },
					{ field: 'body.games.1', code: 'tie', message: 'Tied.' }
				]
			},
			res(422)
		);
		expect(error.fieldCodes).toEqual({ new_password: ['password_breached'], 'games.1': ['tie'] });
	});

	it('is unset when no field has a code', () => {
		expect(toAppError({ status: 429 }, res(429)).fieldCodes).toBeUndefined();
	});

	it('is not needed for isAppError', () => {
		expect(
			isAppError({ kind: 'validation', status: 400, code: 'x', message: 'm', fields: {} })
		).toBe(true);
	});
});

describe('toAppError: agreements_required', () => {
	it('points to the notice and keeps its code', () => {
		const error = toAppError(
			{
				code: 'agreements_required',
				message: 'Accept the current Terms of Service and Privacy Policy to continue.',
				errors: []
			},
			res(403)
		);
		expect(error).toMatchObject({ kind: 'forbidden', status: 403, code: AGREEMENTS_REQUIRED });
		expect(error.message).toBe(AGREEMENTS_REQUIRED_MESSAGE);
		expect(error.message).toBe('Accept the updated terms at the top of the page, then try again.');
	});
});

describe('failureAdvice and loadFailedText', () => {
	it('asks to check the connection only for a lost connection, a timeout included', () => {
		const text = "We can't load your details right now. Check your connection and try again.";
		expect(loadFailedText(networkError().kind, 'your details')).toBe(text);
		expect(loadFailedText(timeoutError().kind, 'your details')).toBe(text);
	});

	it('says a 5xx went wrong on our side', () => {
		const error = toAppError('<html>', new Response(null, { status: 500 }));
		expect(loadFailedText(error.kind, 'your details')).toBe(
			"We can't load your details right now. Something went wrong on our side. Wait a moment, then try again."
		);
	});

	it.each([
		'unauthenticated',
		'forbidden',
		'csrf',
		'not_found',
		'conflict',
		'duplicate',
		'validation',
		'throttled',
		'server',
		null
	] as const)('never blames the connection for %s', (kind) => {
		expect(failureAdvice(kind)).not.toMatch(/connection/);
	});
});
