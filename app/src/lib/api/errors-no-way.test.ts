import { describe, expect, it } from 'vitest';
import { NO_WAY_TO_CONFIRM, REAUTH_FAILED_CODE, endsSession, toAppError } from './index';

const answer = (status: number, body: object) => toAppError(body, new Response(null, { status }));

/** allauth's 401, with these flows, for a session that is signed in or not. */
const allauth401 = (ids: string[], signedIn: boolean) =>
	answer(401, {
		status: 401,
		data: { flows: ids.map((id) => ({ id })) },
		meta: { is_authenticated: signedIn }
	});

describe('a 401 for a signed-in account with no way to confirm it is them', () => {
	it('has its own code and says to set a password', () => {
		const error = allauth401([], true);
		expect(error.code).toBe(NO_WAY_TO_CONFIRM);
		expect(error.kind).toBe('forbidden');
		expect(error.message).toBe(
			"Your account has no password, so we can't confirm it's you. Set a password in Password and security, then try again."
		);
	});

	it('is not one when the account has a way, or when nobody is signed in', () => {
		expect(allauth401(['reauthenticate'], true).code).toBe('unauthenticated');
		expect(allauth401(['mfa_reauthenticate'], true).code).toBe('unauthenticated');
		expect(allauth401(['login', 'signup'], false).code).toBe('unauthenticated');
		expect(answer(401, { status: 401, data: { flows: [] } }).code).toBe('unauthenticated');
	});
});

describe('endsSession', () => {
	it('is true for a 401 that asks for nothing', () => {
		expect(endsSession(allauth401(['login'], false))).toBe(true);
		expect(endsSession(answer(401, { code: 'unauthorized', message: 'x', errors: [] }))).toBe(true);
	});

	it('is false for a request to reauthenticate, a refused confirmation, or no way to confirm', () => {
		expect(endsSession(allauth401(['reauthenticate'], true))).toBe(false);
		expect(endsSession(allauth401([], true))).toBe(false);
		const failed = allauth401(['reauthenticate'], true);
		failed.code = REAUTH_FAILED_CODE;
		failed.flows = undefined;
		expect(endsSession(failed)).toBe(false);
	});

	it('is false for any other status', () => {
		expect(endsSession(answer(403, { code: 'forbidden', message: 'x', errors: [] }))).toBe(false);
		expect(endsSession(answer(410, { status: 410 }))).toBe(false);
	});
});
