/**
 * Delta review of frontend#440, against the mocks: an add whose session changed to another
 * account reads no recovery codes as that account (D4).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, PASSKEY_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { addPasskey } from './passkeys';
import { reauthPrompt } from './reauth.svelte';
import { login, reauthenticate, resetBootstrap } from './services';
import { session } from './session.svelte';
import { stubPasskeys } from './testing/fake-passkeys';

useMockApi();

let api: Api;

beforeEach(() => {
	api = cookieJarApi();
	resetBootstrap();
	session.reset();
	stubPasskeys(() => ({ id: 'made-up-credential' }));
});

afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('D4: another account signs in while a first passkey is added', () => {
	it('reads no recovery codes, and says they could not be shown', async () => {
		await login({ email: PASSKEY_EMAIL, password: MOCK_PASSWORD }, { api });
		await reauthenticate(MOCK_PASSWORD, { api });
		const post = api.allauth.POST.bind(api.allauth);
		api.allauth.POST = (async (...args: unknown[]) => {
			const result = await (post as (...a: unknown[]) => ReturnType<typeof post>)(...args);
			if (String(args[0]).includes('authenticators/webauthn')) {
				session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
			}
			return result;
		}) as typeof api.allauth.POST;
		const get = vi.spyOn(api.allauth, 'GET');
		const added = await addPasskey('Made-up phone', { api });
		expect(added).toEqual({ codes: null, codesUnread: true });
		const paths = get.mock.calls.map((call) => String(call[0]));
		expect(paths.some((path) => path.includes('recovery-codes'))).toBe(false);
	});
});
