/**
 * Review of frontend#574 (F2), against the mocks: the first passkey made recovery codes, but the
 * read gives none. The backend lists them once only, so a read sent again after a lost answer gets
 * a 200 with no codes. The player has not seen any, so the add says they could not be shown.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, PASSKEY_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { addPasskey } from './passkeys';
import { reauthPrompt } from './reauth.svelte';
import { login, reauthenticate, resetBootstrap } from './services';
import { session } from './session.svelte';
import { stubPasskeys } from './testing/fake-passkeys';

useMockApi();

let api: Api;

/** Runs `before` just before the recovery codes are read, with a way to read them itself. */
function beforeCodesRead(before: (read: () => Promise<unknown>) => Promise<void> | void) {
	const get = api.allauth.GET.bind(api.allauth) as (...args: unknown[]) => Promise<unknown>;
	api.allauth.GET = (async (...args: unknown[]) => {
		if (String(args[0]).includes('recovery-codes')) await before(() => get(...args));
		return get(...args);
	}) as typeof api.allauth.GET;
}

beforeEach(async () => {
	api = cookieJarApi();
	resetBootstrap();
	session.reset();
	stubPasskeys(() => ({ id: 'made-up-credential' }));
	await login({ email: PASSKEY_EMAIL, password: MOCK_PASSWORD }, { api });
	await reauthenticate(MOCK_PASSWORD, { api });
});

afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('a first passkey whose recovery codes the read does not give', () => {
	it('says they could not be shown when they were listed before', async () => {
		beforeCodesRead(async (read) => {
			await read();
		});
		const added = await addPasskey('Made-up phone', { api });
		expect(added).toEqual({ codes: null, codesUnread: true });
	});

	it('says they could not be shown on a 404', async () => {
		beforeCodesRead(() => {
			delete mockStore.accountByEmail(PASSKEY_EMAIL)!.recoveryCodes;
		});
		const added = await addPasskey('Made-up phone', { api });
		expect(added).toEqual({ codes: null, codesUnread: true });
	});
});
