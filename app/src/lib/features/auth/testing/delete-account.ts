/**
 * For tests only. What the delete-account tests share: the addresses they stub, the error a call
 * rejects with, a proxy's error page and the check for a plain expiry.
 */
import { HttpResponse } from 'msw';
import { expect } from 'vitest';
import { isAppError, type Api, type AppError } from '#lib/api/index.js';
import { session } from '../session.svelte';
import { deleteAccount } from '../services';

export const BASE = 'http://localhost';
export const ME = `${BASE}/api/v1/accounts/me`;
export const SESSION = `${BASE}/_allauth/browser/v1/auth/session`;

/** The error a promise rejects with. */
export async function failure(promise: Promise<unknown>): Promise<AppError> {
	try {
		await promise;
	} catch (cause) {
		if (isAppError(cause)) return cause;
		throw cause;
	}
	throw new Error('expected the call to fail');
}

/** What a proxy in front of the backend sends: an HTML page, not JSON. */
export const proxyPage = (status: number) =>
	new HttpResponse(`<html><body>${status}</body></html>`, {
		status,
		headers: { 'Content-Type': 'text/html' }
	});

/**
 * A plain expiry: the 401 is thrown, nothing is deleted and the watcher's expiry stands. `heard`
 * is what the sign-out listeners heard so far.
 */
export async function expectPlainExpiry(api: Api, heard: (string | null)[]): Promise<void> {
	const error = await failure(deleteAccount({ api }));
	expect(error.status).toBe(401);
	expect(heard).toEqual([]);
	expect(session.accountDeleted).toBeNull();
	expect(session.expired).toBe(true);
}
