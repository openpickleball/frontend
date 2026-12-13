/**
 * The three calls of the Platforms page (frontend#519), against the mocks through the real client. A
 * grant and a removal ask for a two-factor step when the backend wants one, a 404 reads the
 * memberships again, and an answer that lands after another account signed in is dropped. Made-up
 * organizers and platforms only.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { ReauthCancelled, reauthPrompt, session } from '#lib/features/auth/index.js';
import {
	LARKSPUR,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLATFORM_IDS
} from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import {
	AccountChanged,
	grantPlatform,
	listOrganizerPlatforms,
	removePlatformGrant
} from './services.js';

useMockApi();

const MEMBERSHIPS = 'GET /api/v1/organizer/organizers';
const GRANTS = `/api/v1/organizer/organizers/${LARKSPUR}/application-grants`;
let api: Api;
let calls: string[];
/** Runs once the next answer is in, before the app reads it. */
let afterAnswer: (() => void) | null;

function browserApi(): Api {
	const jar = new Map<string, string>();
	const withJar: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		calls.push(`${request.method} ${new URL(request.url).pathname}`);
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		const run = afterAnswer;
		afterAnswer = null;
		run?.();
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: withJar, getCookies });
}

async function signIn(email: string) {
	mockStore.logout();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
		params: allauthParams,
		body: { code: MOCK_TOTP_CODE }
	});
	session.apply({ status: 'signed_in', email });
	session.mfaEnrolled = true;
	calls.length = 0;
}

const otherAccountSignsIn = () => {
	afterAnswer = () => session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
};
const promptOpens = () => vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
const granted = async () =>
	(await listOrganizerPlatforms(LARKSPUR, { api }))
		.filter((row) => row.relation === 'grant')
		.map((row) => row.application);

beforeEach(async () => {
	calls = [];
	afterAnswer = null;
	api = browserApi();
	session.reset();
	mockStore.turnOnTwoFactor(ORGANIZER_EMAIL);
	await signIn(ORGANIZER_EMAIL);
});
afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
});

describe('listOrganizerPlatforms', () => {
	it('gives the rows as the backend sends them, in one call', async () => {
		const rows = await listOrganizerPlatforms(LARKSPUR, { api });
		expect(rows).toEqual(mockStore.organizerPlatforms(ORGANIZER_EMAIL, LARKSPUR));
		expect(calls).toEqual([`GET /api/v1/organizer/organizers/${LARKSPUR}/partner-applications`]);
	});

	it('reads the memberships again on a 404, then throws it', async () => {
		mockStore.removeMembership(ORGANIZER_EMAIL, LARKSPUR);
		await expect(listOrganizerPlatforms(LARKSPUR, { api })).rejects.toMatchObject({ status: 404 });
		expect(calls).toContain(MEMBERSHIPS);
		expect(session.organizers).toEqual([]);
	});

	it('drops an answer for another account', async () => {
		otherAccountSignsIn();
		await expect(listOrganizerPlatforms(LARKSPUR, { api })).rejects.toBeInstanceOf(AccountChanged);
	});
});

describe('grantPlatform', () => {
	it('sends the client ID once and gives the new row', async () => {
		const row = await grantPlatform(LARKSPUR, PLATFORM_IDS.planner, { api });
		expect(row).toMatchObject({
			application: PLATFORM_IDS.planner,
			name: 'Paddle Planner',
			relation: 'grant'
		});
		expect(calls).toEqual([`POST ${GRANTS}`]);
		expect(await granted()).toContain(PLATFORM_IDS.planner);
	});

	it('asks for a two-factor code after an old step, then sends it once more', async () => {
		mockStore.ageSteps();
		const call = grantPlatform(LARKSPUR, PLATFORM_IDS.planner, { api });
		await promptOpens();
		expect(reauthPrompt.request?.methods).toEqual(['code']);
		mockStore.state.session!.mfaAt = Date.now() / 1000;
		reauthPrompt.settle(true);
		await expect(call).resolves.toMatchObject({ application: PLATFORM_IDS.planner });
		expect(calls).toEqual([`POST ${GRANTS}`, `POST ${GRANTS}`]);
	});

	it('grants nothing when the code is cancelled', async () => {
		mockStore.ageSteps();
		const call = grantPlatform(LARKSPUR, PLATFORM_IDS.planner, { api });
		const refused = expect(call).rejects.toBeInstanceOf(ReauthCancelled);
		await promptOpens();
		reauthPrompt.settle(false);
		await refused;
		expect(await granted()).not.toContain(PLATFORM_IDS.planner);
	});

	it('reads the memberships again on a 404 only', async () => {
		await expect(grantPlatform(LARKSPUR, 'unknown', { api })).rejects.toMatchObject({
			status: 422,
			fields: { application: [expect.any(String)] }
		});
		await expect(grantPlatform(LARKSPUR, PLATFORM_IDS.bracketwren, { api })).rejects.toMatchObject({
			status: 409,
			code: 'already_granted'
		});
		expect(calls).not.toContain(MEMBERSHIPS);
		await signIn(MANAGER_EMAIL);
		await expect(grantPlatform(LARKSPUR, PLATFORM_IDS.planner, { api })).rejects.toMatchObject({
			status: 404
		});
		expect(calls).toContain(MEMBERSHIPS);
	});

	it('drops an answer, and a refusal, for another account', async () => {
		otherAccountSignsIn();
		await expect(grantPlatform(LARKSPUR, PLATFORM_IDS.planner, { api })).rejects.toBeInstanceOf(
			AccountChanged
		);
		await signIn(ORGANIZER_EMAIL);
		otherAccountSignsIn();
		await expect(grantPlatform(LARKSPUR, 'unknown', { api })).rejects.toBeInstanceOf(
			AccountChanged
		);
		expect(calls).not.toContain(MEMBERSHIPS);
	});
});

describe('removePlatformGrant', () => {
	it('removes that grant with one call', async () => {
		await expect(
			removePlatformGrant(LARKSPUR, PLATFORM_IDS.bracketwren, { api })
		).resolves.toBeUndefined();
		expect(calls).toEqual([`DELETE ${GRANTS}/${PLATFORM_IDS.bracketwren}`]);
		expect(await granted()).not.toContain(PLATFORM_IDS.bracketwren);
	});

	it('asks for a two-factor code after an old step, and Cancel removes nothing', async () => {
		mockStore.ageSteps();
		const call = removePlatformGrant(LARKSPUR, PLATFORM_IDS.bracketwren, { api });
		const refused = expect(call).rejects.toBeInstanceOf(ReauthCancelled);
		await promptOpens();
		expect(reauthPrompt.request?.methods).toEqual(['code']);
		reauthPrompt.settle(false);
		await refused;
		expect(await granted()).toContain(PLATFORM_IDS.bracketwren);
	});

	it('reads the memberships again on a 404, then throws it', async () => {
		await expect(
			removePlatformGrant(LARKSPUR, PLATFORM_IDS.courtBoard, { api })
		).rejects.toMatchObject({ status: 404 });
		expect(calls).toContain(MEMBERSHIPS);
	});

	it('encodes the client ID, so it can never name another path', async () => {
		server.use(http.delete('*', () => new HttpResponse(null, { status: 204 })));
		await removePlatformGrant(LARKSPUR, 'a/../b?c', { api });
		expect(calls).toEqual([`DELETE ${GRANTS}/a%2F..%2Fb%3Fc`]);
	});

	it('drops an answer for another account', async () => {
		otherAccountSignsIn();
		await expect(
			removePlatformGrant(LARKSPUR, PLATFORM_IDS.bracketwren, { api })
		).rejects.toBeInstanceOf(AccountChanged);
	});
});
