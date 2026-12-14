/**
 * Leaving an organizer after a two-factor code (frontend#517). Confirming the code starts a read of
 * the memberships beside the removal. When that read answers after the backend removed the member
 * and before the removal's own answer, it must not take the membership away here: the Members page
 * would show as not found before it can leave. Against the mocks, with made-up accounts only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { loadAccountState, reauthPrompt, session } from '#lib/features/auth/index.js';
// eslint-disable-next-line boundaries/dependencies -- what the code prompt itself calls
import { reauthenticateMfa } from '#lib/features/auth/services.js';
import {
	BRACKENMOOR,
	CAPTAIN_EMAIL,
	MALLOWFEN,
	MEMBER_PLAYERS,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	SCORER_EMAIL
} from '#lib/mocks/fixtures.js';
import { useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { changeMemberRole, removeMember } from './services.js';

useMockApi();

const codeOf = (email: string) => MEMBER_PLAYERS.find((p) => p.accountEmail === email)!.code;

function gate() {
	let open!: () => void;
	const opened = new Promise<void>((resolve) => (open = resolve));
	return { open, opened };
}

/** From here on, the read waits for the removal, and the removal's answer waits for `answer`. */
let holding = false;
const removed = gate();
const read = gate();
const answer = gate();

function browserApi(): Api {
	const jar = new Map<string, string>();
	const ordered: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		const { method, url } = request;
		const isRead = holding && method === 'GET' && url.endsWith('/organizer/organizers');
		if (isRead) await removed.opened;
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [name, ...value] = line.split(';')[0].split('=');
			jar.set(name.trim(), value.join('='));
		}
		if (isRead) read.open();
		if (holding && method === 'DELETE' && response.ok) {
			removed.open();
			await answer.opened;
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: ordered, getCookies });
}

let api: Api;
beforeEach(async () => {
	api = browserApi();
	session.reset();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: CAPTAIN_EMAIL, password: MOCK_PASSWORD }
	});
	await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
		params: allauthParams,
		body: { code: MOCK_TOTP_CODE }
	});
	session.apply({ status: 'signed_in', email: CAPTAIN_EMAIL });
	await loadAccountState({ api });
});
afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
});

it('keeps the membership until the caller has the answer and can leave', async () => {
	mockStore.turnOnTwoFactor(SCORER_EMAIL);
	await changeMemberRole(MALLOWFEN, codeOf(SCORER_EMAIL), 'admin', { api });
	mockStore.ageSteps();
	holding = true;
	const leaving = removeMember(MALLOWFEN, codeOf(CAPTAIN_EMAIL), { api });
	await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
	await reauthenticateMfa(MOCK_TOTP_CODE, { api });
	reauthPrompt.settle(true);

	await read.opened;
	// Time for the app to take the read's answer. The removal has none yet.
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(session.isMemberOf(MALLOWFEN)).toBe(true);

	answer.open();
	await leaving;
	expect(session.isMemberOf(MALLOWFEN)).toBe(true);
	// The next read, after the page is left, brings the change.
	await loadAccountState({ api });
	expect(session.organizers?.map((m) => m.organizer)).toEqual([BRACKENMOOR]);
});
