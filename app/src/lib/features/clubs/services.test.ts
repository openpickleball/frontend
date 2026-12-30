/**
 * A club's profile, admins and organizers (frontend#518), against the mocks through the real
 * client. An invite, a removal and a grant ask for a two-factor step when the backend wants one,
 * and an answer that lands after another account signed in is dropped. Made-up names only.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import {
	ReauthCancelled,
	loadAccountState,
	reauthPrompt,
	session,
	settledClubs,
	takeClub
} from '#lib/features/auth/index.js';
import { AccountChanged } from '#lib/features/organizer/index.js';
import { CLUB_CREATE_LIMIT } from '#lib/mocks/clubs.js';
import {
	BRACKENMOOR,
	CARETAKER_EMAIL,
	CLUBS as CLUB_FIXTURES,
	CLUB_PLAYERS,
	GRANTED_CLUB,
	LARKSPUR,
	MOCK_KEYS,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	SECOND_ADMIN_EMAIL,
	TARNWICK_CLUB,
	UNVERIFIED_EMAIL,
	VERIFIED_EMAIL,
	WARDEN_EMAIL
} from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import {
	acceptClubInvite,
	allowOrganizer,
	createClub,
	inviteClubAdmin,
	listClubAdmins,
	listClubOrganizers,
	readClubs,
	removeClubAdmin,
	stopOrganizer,
	updateClub
} from './services.js';

useMockApi();

/** The real client with a cookie jar, signed in as someone. */
class TestBrowser {
	/** Each call since the last sign in, such as `GET /api/v1/clubs`. */
	readonly calls: string[] = [];
	/** Runs once the next answer is in, before the app reads it. Throwing loses the answer. */
	afterAnswer: (() => void) | null = null;
	readonly api: Api;
	#jar = new Map<string, string>();

	constructor() {
		this.api = createApi({
			baseUrl: 'http://localhost',
			fetch: (input, init) => this.#fetch(input, init),
			getCookies: () => [...this.#jar].map(([name, value]) => `${name}=${value}`).join('; ')
		});
	}

	async #fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
		const request = new Request(input, init);
		this.calls.push(`${request.method} ${new URL(request.url).pathname}`);
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			this.#jar.set(name.trim(), value.join('='));
		}
		const run = this.afterAnswer;
		this.afterAnswer = null;
		run?.();
		return response;
	}

	async signIn(email: string): Promise<void> {
		mockStore.logout();
		const login = await this.api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email, password: MOCK_PASSWORD }
		});
		if (login.response.status === 401) {
			await this.api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
				params: allauthParams,
				body: { code: MOCK_TOTP_CODE }
			});
		}
		session.apply({ status: 'signed_in', email });
		await loadAccountState({ api: this.api });
		await settledClubs({ api: this.api });
		this.calls.length = 0;
	}

	otherAccountSignsIn(): void {
		this.afterAnswer = () =>
			session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
	}

	loseTheAnswer(): void {
		this.afterAnswer = () => {
			throw new TypeError('Failed to fetch');
		};
	}
}

const CLUBS = 'GET /api/v1/clubs';
const TARNWICK = `/api/v1/clubs/${TARNWICK_CLUB}`;
const GRANTED = `/api/v1/clubs/${GRANTED_CLUB}`;
const codeOf = (email: string) => CLUB_PLAYERS.find((p) => p.accountEmail === email)!.code;
const WARDEN = codeOf(WARDEN_EMAIL);
const SECOND = codeOf(SECOND_ADMIN_EMAIL);
const NEW = { name: 'Osier Lane Club', city: 'Fenwater', region: '' };

/** The clubs the app has now. */
const clubCodes = () => (session.clubs ?? []).map((c) => c.club).sort();

let browser: TestBrowser;
const promptOpens = () => vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());

beforeEach(async () => {
	browser = new TestBrowser();
	session.reset();
	await browser.signIn(WARDEN_EMAIL);
});
afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
});

describe('createClub', () => {
	it('gives the club, and the app has it at once', async () => {
		await browser.signIn(VERIFIED_EMAIL);
		expect(session.canOrganize).toBe(false);
		const made = await createClub(NEW, browser);
		expect(made).toMatchObject(NEW);
		expect(session.clubs).toEqual([made]);
		expect(session.canOrganize).toBe(true);
		expect(browser.calls).toEqual(['POST /api/v1/clubs']);
	});

	it('has the new club also when the clubs could not be read', async () => {
		await browser.signIn(VERIFIED_EMAIL);
		server.use(http.get('*/api/v1/clubs', () => HttpResponse.error()));
		session.clubs = null;
		session.clubsFailed = true;
		const made = await createClub(NEW, browser);
		expect(session.clubs).toEqual([made]);
		// There may be others, which the next read brings.
		expect(session.clubsFailed).toBe(true);
	});

	it('reads the others first when the clubs had not been read', async () => {
		session.clubs = null;
		session.clubsFailed = true;
		const made = await createClub(NEW, browser);
		expect(clubCodes()).toEqual([GRANTED_CLUB, TARNWICK_CLUB, made.club].sort());
		expect(session.clubsFailed).toBe(false);
	});

	it('reads only the clubs then, not the memberships', async () => {
		session.clubs = null;
		await createClub(NEW, browser);
		expect(browser.calls).toEqual(['POST /api/v1/clubs', CLUBS]);
	});

	it('is refused for an unverified address and past the limit', async () => {
		for (let made = 2; made < CLUB_CREATE_LIMIT; made++) await createClub(NEW, browser);
		await expect(createClub(NEW, browser)).rejects.toMatchObject({ code: 'create_limit' });
		await browser.signIn(UNVERIFIED_EMAIL);
		session.apply({ status: 'signed_in', email: UNVERIFIED_EMAIL });
		await expect(createClub(NEW, browser)).rejects.toThrow();
		expect(session.clubs ?? []).toEqual([]);
	});

	it('changes nothing for an account that signed in meanwhile', async () => {
		browser.otherAccountSignsIn();
		await expect(createClub(NEW, browser)).rejects.toBeInstanceOf(AccountChanged);
		expect(session.clubs).toBeNull();
	});
});

describe('updateClub', () => {
	it('sends only what it was given, and the app has the new profile', async () => {
		let sent: unknown;
		server.events.on('request:start', async ({ request }) => {
			if (request.method === 'PATCH') sent = await request.clone().json();
		});
		await updateClub(TARNWICK_CLUB, { city: '' }, browser);
		expect(sent).toEqual({ city: '' });
		expect(browser.calls).toEqual([`PATCH ${TARNWICK}`]);
		expect(session.clubFor(TARNWICK_CLUB)).toMatchObject({
			name: 'Tarnwick Paddle Club',
			city: '',
			region: 'North Fen'
		});
		expect(session.clubFor(GRANTED_CLUB)?.name).toBe('Juniper Court Club');
	});

	it('asks for no code after an old two-factor step', async () => {
		mockStore.ageSteps();
		await updateClub(TARNWICK_CLUB, { name: 'Tarnwick Club' }, browser);
		expect(reauthPrompt.request).toBeNull();
	});

	it('throws a locked name, and reads the clubs again on a 404', async () => {
		await expect(updateClub(GRANTED_CLUB, { name: 'Other' }, browser)).rejects.toMatchObject({
			code: 'name_locked'
		});
		expect(browser.calls).not.toContain(CLUBS);
		mockStore.removeClubAdmin(WARDEN_EMAIL, TARNWICK_CLUB);
		await expect(updateClub(TARNWICK_CLUB, { name: 'Other' }, browser)).rejects.toMatchObject({
			status: 404
		});
		expect(browser.calls).toEqual([`PATCH ${GRANTED}`, `PATCH ${TARNWICK}`, CLUBS]);
		expect(session.isAdminOfClub(TARNWICK_CLUB)).toBe(false);
	});

	/** The picture has changes of its own, so an edit's answer can hold an older one (frontend#993). */
	describe('and the picture', () => {
		const shown = () => session.clubFor(TARNWICK_CLUB)!;
		const NEWER = { small: '/made-up/newer-128.png', large: '/made-up/newer-512.png' };
		const edit = () => updateClub(TARNWICK_CLUB, { name: 'Tarnwick Club' }, browser);

		it.each([
			['added', NEWER],
			['removed', null]
		])('keeps one that was %s here while the edit was out', async (_, picture) => {
			takeClub({ ...shown(), picture: { small: '/made-up/128.png', large: '/made-up/512.png' } });
			browser.afterAnswer = () => takeClub({ ...shown(), picture });
			await edit();
			expect(shown()).toMatchObject({ name: 'Tarnwick Club', picture });
		});

		it("takes the answer's when nothing changed here, as from another admin", async () => {
			mockStore.state.clubs = structuredClone([...CLUB_FIXTURES]).map((club) => ({
				...club,
				picture: { version: 'v9' }
			}));
			await edit();
			expect(shown().picture?.large).toContain('/v9/');
		});

		it('brings no picture back that was removed here meanwhile', async () => {
			mockStore.state.clubs = structuredClone([...CLUB_FIXTURES]).map((club) => ({
				...club,
				picture: { version: 'v9' }
			}));
			takeClub({ ...shown(), picture: NEWER });
			browser.afterAnswer = () => takeClub({ ...shown(), picture: null });
			await edit();
			expect(shown()).toMatchObject({ name: 'Tarnwick Club', picture: null });
		});

		it('takes the whole answer when the app has the club no more', async () => {
			browser.afterAnswer = () => (session.clubs = []);
			await edit();
			expect(shown().name).toBe('Tarnwick Club');
		});
	});
});

/** OPEN takes one of the clubs down while the app is open (frontend#993). */
describe('after OPEN took the club down', () => {
	beforeEach(() => {
		mockStore.state.clubs = structuredClone([...CLUB_FIXTURES]).map((club) => ({
			...club,
			takenDown: club.code === TARNWICK_CLUB
		}));
	});

	it.each([
		['an edit', () => updateClub(TARNWICK_CLUB, { city: 'Fenwater' }, browser)],
		['an invite', () => inviteClubAdmin(TARNWICK_CLUB, 'new.person@example.com', browser)],
		['a grant', () => allowOrganizer(TARNWICK_CLUB, LARKSPUR, browser)]
	])('%s is refused, and the clubs are read again', async (_, run) => {
		expect(session.clubFor(TARNWICK_CLUB)?.taken_down).toBe(false);
		await expect(run()).rejects.toMatchObject({ status: 409, code: 'club_taken_down' });
		expect(browser.calls.filter((call) => call === CLUBS)).toHaveLength(1);
		expect(session.clubFor(TARNWICK_CLUB)?.taken_down).toBe(true);
		expect(session.clubFor(GRANTED_CLUB)?.taken_down).toBe(false);
	});

	it('another conflict reads nothing', async () => {
		await expect(allowOrganizer(GRANTED_CLUB, LARKSPUR, browser)).rejects.toMatchObject({
			status: 409,
			code: 'already_granted'
		});
		expect(browser.calls).not.toContain(CLUBS);
	});
});

describe('the admins', () => {
	it('are listed with yourself', async () => {
		const rows = await listClubAdmins(TARNWICK_CLUB, browser);
		expect(rows).toHaveLength(2);
		expect(rows.find((row) => row.you)?.player).toBe(WARDEN);
	});

	it('a 404 reads the clubs again', async () => {
		mockStore.removeClubAdmin(WARDEN_EMAIL, TARNWICK_CLUB);
		await expect(listClubAdmins(TARNWICK_CLUB, browser)).rejects.toMatchObject({ status: 404 });
		expect(session.isAdminOfClub(TARNWICK_CLUB)).toBe(false);
	});

	it.each([['new.person@example.com'], [SECOND_ADMIN_EMAIL], [WARDEN_EMAIL]])(
		'an invite to %s gives nothing back',
		async (address) => {
			expect(await inviteClubAdmin(TARNWICK_CLUB, address, browser)).toBeUndefined();
			expect(browser.calls).toEqual([`POST ${TARNWICK}/invites`]);
		}
	);

	it('a removal leaves the clubs of the app alone', async () => {
		await removeClubAdmin(TARNWICK_CLUB, SECOND, browser);
		expect(await listClubAdmins(TARNWICK_CLUB, browser)).toHaveLength(1);
		expect(browser.calls).not.toContain(CLUBS);
	});

	it('your own removal does not take the club away before the page is left', async () => {
		mockStore.turnOnTwoFactor(SECOND_ADMIN_EMAIL);
		await removeClubAdmin(TARNWICK_CLUB, WARDEN, browser);
		expect(session.isAdminOfClub(TARNWICK_CLUB)).toBe(true);
		expect((await readClubs(browser)).map((c) => c.club)).toEqual([GRANTED_CLUB]);
		expect(session.isAdminOfClub(TARNWICK_CLUB)).toBe(true);
	});

	it('the last one with two-factor stays', async () => {
		await expect(removeClubAdmin(TARNWICK_CLUB, WARDEN, browser)).rejects.toMatchObject({
			code: 'last_admin'
		});
	});
});

describe('the organizers', () => {
	it('are listed, allowed and stopped by their OPEN Code', async () => {
		expect((await listClubOrganizers(GRANTED_CLUB, browser)).map((row) => row.organizer)).toEqual([
			LARKSPUR
		]);
		const row = await allowOrganizer(GRANTED_CLUB, BRACKENMOOR.toLowerCase(), browser);
		expect(row.organizer).toBe(BRACKENMOOR);
		await stopOrganizer(GRANTED_CLUB, LARKSPUR, browser);
		expect((await listClubOrganizers(GRANTED_CLUB, browser)).map((r) => r.organizer)).toEqual([
			BRACKENMOOR
		]);
	});

	it('an unknown code and a lost club are the same 404, and the clubs tell them apart', async () => {
		await expect(allowOrganizer(TARNWICK_CLUB, 'G-NONE-0000', browser)).rejects.toMatchObject({
			status: 404
		});
		expect(browser.calls).toContain(CLUBS);
		expect(session.isAdminOfClub(TARNWICK_CLUB)).toBe(true);
		mockStore.removeClubAdmin(WARDEN_EMAIL, TARNWICK_CLUB);
		await expect(allowOrganizer(TARNWICK_CLUB, LARKSPUR, browser)).rejects.toMatchObject({
			status: 404
		});
		expect(session.isAdminOfClub(TARNWICK_CLUB)).toBe(false);
	});
});

describe.each([
	['an invite', () => inviteClubAdmin(TARNWICK_CLUB, 'new.person@example.com', browser)],
	['a removal', () => removeClubAdmin(TARNWICK_CLUB, SECOND, browser)],
	['a grant', () => allowOrganizer(TARNWICK_CLUB, LARKSPUR, browser)],
	['the end of a grant', () => stopOrganizer(GRANTED_CLUB, LARKSPUR, browser)]
])('%s', (_, run) => {
	it('asks for a code after an old two-factor step, and sends once more', async () => {
		mockStore.ageSteps();
		const done = run();
		await promptOpens();
		expect(reauthPrompt.request?.methods).toEqual(['code']);
		mockStore.state.session!.mfaAt = Date.now() / 1000;
		reauthPrompt.settle(true);
		await done;
	});

	it('is over on Cancel', async () => {
		mockStore.ageSteps();
		const done = run();
		const over = expect(done).rejects.toBeInstanceOf(ReauthCancelled);
		await promptOpens();
		reauthPrompt.settle(false);
		await over;
	});

	it('is dropped when another account signed in', async () => {
		browser.otherAccountSignsIn();
		await expect(run()).rejects.toBeInstanceOf(AccountChanged);
		expect(session.clubs).toBeNull();
	});
});

describe('with no two-factor', () => {
	it('everything but the clubs themselves is refused', async () => {
		await browser.signIn(CARETAKER_EMAIL);
		expect(session.isAdminOfClub(GRANTED_CLUB)).toBe(true);
		for (const run of [
			() => listClubAdmins(GRANTED_CLUB, browser),
			() => listClubOrganizers(GRANTED_CLUB, browser),
			() => updateClub(GRANTED_CLUB, { city: 'Fenwater' }, browser)
		]) {
			await expect(run()).rejects.toMatchObject({ code: 'mfa_required' });
		}
	});
});

describe('acceptClubInvite', () => {
	const KEY = MOCK_KEYS.clubInvite;
	const ACCEPT = 'POST /api/v1/clubs/invites/accept';
	const CLUBS_READ = http.get('*/api/v1/clubs', () => HttpResponse.json({}, { status: 500 }));

	it('sends the key once, in the body only, and the app has the club', async () => {
		await browser.signIn(VERIFIED_EMAIL);
		const club = await acceptClubInvite(KEY, [], browser);
		expect(club.club).toBe(TARNWICK_CLUB);
		expect(browser.calls).toEqual([ACCEPT]);
		expect(session.isAdminOfClub(TARNWICK_CLUB)).toBe(true);
	});

	it('counts a lost answer as accepted when the club is new in the list', async () => {
		await browser.signIn(VERIFIED_EMAIL);
		browser.loseTheAnswer();
		expect((await acceptClubInvite(KEY, [], browser)).club).toBe(TARNWICK_CLUB);
		expect(browser.calls).toEqual([ACCEPT, CLUBS]);
	});

	it('does not count a club the account had before', async () => {
		await browser.signIn(SECOND_ADMIN_EMAIL);
		server.use(http.post('*/api/v1/clubs/invites/accept', () => HttpResponse.error()));
		await expect(acceptClubInvite(KEY, [TARNWICK_CLUB], browser)).rejects.toMatchObject({
			kind: 'network'
		});
	});

	it('counts a 404 as accepted only after a lost answer', async () => {
		await browser.signIn(VERIFIED_EMAIL);
		await acceptClubInvite(KEY, [], browser);
		await expect(acceptClubInvite(KEY, [], browser)).rejects.toMatchObject({ status: 404 });
		const club = await acceptClubInvite(KEY, [], { api: browser.api, retry: true });
		expect(club.club).toBe(TARNWICK_CLUB);
	});

	it('gives the failed read when a 404 after a lost answer can not be settled', async () => {
		await browser.signIn(VERIFIED_EMAIL);
		await acceptClubInvite(KEY, [], browser);
		server.use(CLUBS_READ);
		await expect(
			acceptClubInvite(KEY, [], { api: browser.api, retry: true })
		).rejects.toMatchObject({ kind: 'server' });
	});

	it('reads the clubs again on a 409 already_admin', async () => {
		await browser.signIn(VERIFIED_EMAIL);
		server.use(
			http.post('*/api/v1/clubs/invites/accept', () =>
				HttpResponse.json({ code: 'already_admin', message: 'No.', errors: [] }, { status: 409 })
			)
		);
		await expect(acceptClubInvite(KEY, [], browser)).rejects.toMatchObject({
			code: 'already_admin'
		});
		expect(browser.calls).toContain(CLUBS);
	});

	it('drops an answer for another account, and never puts the key in an error', async () => {
		await browser.signIn(VERIFIED_EMAIL);
		browser.otherAccountSignsIn();
		const failure = await acceptClubInvite(KEY, [], browser).catch((error: unknown) => error);
		expect(failure).toBeInstanceOf(AccountChanged);
		expect(session.clubs).toBeNull();
		await browser.signIn(WARDEN_EMAIL);
		const refused = await acceptClubInvite(KEY, [], browser).catch((error: unknown) => error);
		expect(`${refused} ${JSON.stringify(refused)} ${(refused as Error).stack}`).not.toContain(KEY);
	});
});
