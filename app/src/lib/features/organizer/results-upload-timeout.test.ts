/**
 * The upload shared every call's 20 s answer timeout, so a large file on a slow
 * connection was cut off every time. The upload must wait longer than other calls, and every
 * other call keeps its own timeout.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApi, isAppError, type Api } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { MANAGER_EMAIL, MOCK_PASSWORD, MOCK_TOTP_CODE } from '#lib/mocks/fixtures.js';
import { useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { createResultsFile, getResultsFile, previewResultsFile } from './services.js';

useMockApi();

/** Every answer takes 100 ms, five times this client's 20 ms timeout. */
function slowApi(): Api {
	const jar = new Map<string, string>();
	const slow: typeof fetch = async (input, init) => {
		await new Promise((resolve) => setTimeout(resolve, 100));
		const response = await fetch(input, init);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: slow, getCookies, timeoutMs: 20 });
}

beforeEach(() => {
	// Days after the Event, so its results are still in time.
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-20T12:00:00Z') });
	mockStore.login(MANAGER_EMAIL, MOCK_PASSWORD);
	mockStore.completeMfaLogin(MOCK_TOTP_CODE);
	session.apply({ status: 'signed_in', email: MANAGER_EMAIL });
	session.mfaEnrolled = true;
});
afterEach(() => {
	session.reset();
	vi.useRealTimers();
});

const input = {
	file: new File(['matchType,scoreType\nS,RALLY'], 'r.csv', { type: 'text/csv' }),
	gameTarget: 11,
	winBy: 2,
	scoreCap: null,
	location: ''
} as const;
const upload = (api: Api) => createResultsFile('E-SEED-0002', input, { api });

it('waits longer for the upload than the client waits for other calls', async () => {
	const file = await upload(slowApi());
	expect(file.status).toBe('pending');
});

it('waits as long for the preview, which sends the same file', async () => {
	const preview = await previewResultsFile('E-SEED-0002', input, { api: slowApi() });
	expect(preview.error).toBe('bad_header');
});

it('keeps the short timeout for every other call', async () => {
	const error = await getResultsFile('F-NONE-0000', { api: slowApi() }).catch((e: unknown) => e);
	expect(isAppError(error) && error.code).toBe('timeout');
});
