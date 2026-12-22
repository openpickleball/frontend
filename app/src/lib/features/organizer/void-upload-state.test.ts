/**
 * Voiding an upload with no clear answer compared the void's state with what the page knew, which
 * can be old. So another member's void, started after the page opened, showed as this one. The
 * state is now read right before each send.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { reauthPrompt, session } from '#lib/features/auth/index.js';
import {
	DURING,
	adminWithTwoFactor,
	leagueMatch,
	leagueUpload
} from '#lib/mocks/event-matches-testing.js';
import { MANAGER_EMAIL, MOCK_PASSWORD, MOCK_TOTP_CODE } from '#lib/mocks/fixtures.js';
import { useMockApi } from '#lib/mocks/node.js';
import type { MockResultsFile } from '#lib/mocks/results-files.js';
import { mockStore } from '#lib/mocks/store.js';
import { uploadVoidProblem } from './event-match-problem.js';
import { voidUpload } from './services.js';

const server = useMockApi();

const FILE = 'F-MOCK-0100';
const VOID = `/api/v1/organizer/results-files/${FILE}/void`;
let api: Api;
/** What reached the backend. */
let calls: string[];
/** Runs before a call leaves. Throwing keeps it from the backend. */
let beforeSend: ((call: string) => void) | null;
let file: MockResultsFile;

function browserApi(): Api {
	const jar = new Map<string, string>();
	const withJar: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		const call = `${request.method} ${new URL(request.url).pathname}`;
		beforeSend?.(call);
		calls.push(call);
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: withJar, getCookies });
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	calls = [];
	beforeSend = null;
	const email = adminWithTwoFactor();
	mockStore.logout();
	api = browserApi();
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
	file = leagueUpload(FILE, [leagueMatch('B0000000001')]);
	calls = [];
});
afterEach(() => {
	session.reset();
	vi.useRealTimers();
});

const loses = (method: 'GET' | 'POST') => (call: string) => {
	if (call === `${method} ${VOID}`) throw new TypeError('Failed to fetch');
};
/** Another member voided the file, and that void is over. */
function anotherVoid() {
	const at = new Date().toISOString();
	const codes = file.recorded.map((row) => row.match);
	file.voidRun = {
		by: MANAGER_EMAIL,
		createdAt: at,
		finishedAt: at,
		codes,
		done: codes.length,
		voided: [],
		alreadyVoided: 0,
		refused: codes.length
	};
}
// The page opened before any void. A caller can no longer say so, and it makes no difference.
const options = () => ({ known: null, api });
const send = () =>
	voidUpload(FILE, 'The wrong file.', options()).then(
		(run) => ({ run, says: null }),
		(cause: unknown) => ({ run: null, says: uploadVoidProblem(cause) })
	);
const posts = () => calls.filter((call) => call === `POST ${VOID}`);

it("does not take another member's void for this one when the request got lost", async () => {
	anotherVoid();
	beforeSend = loses('POST');
	const { run, says } = await send();
	expect(run).toBeNull();
	expect(says).toMatchObject({ kind: 'retry', text: expect.stringMatching(/^We can't tell/) });
	expect(posts()).toEqual([]);
});

it('reads the state again before the send that follows the two-factor step', async () => {
	mockStore.ageSteps();
	const sent = send();
	await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
	await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/reauthenticate', {
		params: allauthParams,
		body: { code: MOCK_TOTP_CODE }
	});
	anotherVoid();
	beforeSend = loses('POST');
	reauthPrompt.settle(true);
	const { run, says } = await sent;
	expect(run).toBeNull();
	expect(says?.text).toMatch(/^We can't tell/);
	expect(posts()).toHaveLength(1);
});

it('sends nothing when the state could not be read, and says so', async () => {
	beforeSend = loses('GET');
	const { run, says } = await send();
	expect(run).toBeNull();
	expect(says).toMatchObject({
		kind: 'retry',
		text: "The void wasn't sent. Check your connection, then try again."
	});
	expect(posts()).toEqual([]);
});

it('says that nothing was sent when the two-factor check after a refusal failed', async () => {
	// An account with no password, whose two-factor the app doesn't know yet.
	session.passwordless = true;
	session.mfaEnrolled = null;
	server.use(
		http.post(`*${VOID}`, () => {
			anotherVoid();
			return HttpResponse.json(
				{ code: 'reauthentication_required', message: 'Confirm it is you.', errors: [] },
				{ status: 403 }
			);
		})
	);
	const { run, says } = await send();
	expect(run).toBeNull();
	expect(says?.text).toBe("The void wasn't sent. Check your connection, then try again.");
	expect(posts()).toHaveLength(1);
});
