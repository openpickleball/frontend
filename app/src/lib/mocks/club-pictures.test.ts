/**
 * The mock of a club's picture (backend#885): the upload, the removal, the image and the report, with
 * the refusals in the backend's order. Every image is a made-up generated SVG.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api, type OpenComponents } from '../api';
import { CLUB_PICTURE_REPORTS_A_DAY, CLUB_PICTURE_UPLOADS_A_DAY } from './club-pictures';
import { findClub } from './clubs';
import { requestDataExport, takeDataExport } from './data-export';
import {
	CARETAKER_EMAIL,
	GRANTED_CLUB,
	MOCK_KEYS,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL,
	WARDEN_EMAIL,
	type FixtureClub
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { PICTURE_MAX_BYTES } from './pictures';
import { mockStore } from './store';

useMockApi();

type Reason = OpenComponents['schemas']['ClubPictureReportReason'];
const UNKNOWN = 'C-ZZZZ-0000';
const club = (code = GRANTED_CLUB): FixtureClub => findClub(mockStore, code)!;
const picture = { version: 'made-up' };

async function signedIn(email: string): Promise<Api> {
	mockStore.logout();
	const api = cookieJarApi();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	if (login.response.status === 401) {
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
	}
	return api;
}

/** Only the size and type of the file matter to the mock. */
const file = (size = 4, type = 'image/jpeg') => new Blob([new Uint8Array(size)], { type });

const upload = (api: Api, code = GRANTED_CLUB, sent: Blob | null = file()) =>
	api.upload.POST('/api/v1/clubs/{code}/picture', {
		params: { path: { code } },
		body: { file: 'picture.jpg' },
		bodySerializer: () => {
			const form = new FormData();
			if (sent) form.set('file', sent, 'picture.jpg');
			return form;
		}
	});
const remove = (api: Api, code = GRANTED_CLUB) =>
	api.open.DELETE('/api/v1/clubs/{code}/picture', { params: { path: { code } } });
const read = (api: Api, code = GRANTED_CLUB) =>
	api.open.GET('/api/v1/clubs/{code}', { params: { path: { code } } });
const report = (api: Api, code = GRANTED_CLUB, reason: Reason = 'other') =>
	api.open.POST('/api/v1/clubs/{code}/picture/reports', {
		params: { path: { code } },
		body: { reason }
	});
/** As an `<img>` reads it, with the session cookie. */
const image = (api: Api, url: string) => api.uploadFetch(new Request(`http://localhost${url}`));

it('has no picture for any club at first', async () => {
	const api = await signedIn(VERIFIED_EMAIL);
	expect((await read(api)).data?.picture).toBeNull();
});

/** Who is in a club changes nothing about its picture (backend#884). */
it("is in the player's own clubs too, and stays through a join and a leave", async () => {
	const shown = (await upload(await signedIn(WARDEN_EMAIL))).data!.picture;
	const api = await signedIn(VERIFIED_EMAIL);
	const params = { path: { code: GRANTED_CLUB } };
	const joined = await api.open.PUT('/api/v1/clubs/{code}/membership', { params });
	expect(joined.data?.picture).toEqual(shown);
	const mine = (await api.open.GET('/api/v1/me/clubs')).data!;
	expect(mine.find((one) => one.club === GRANTED_CLUB)?.picture).toEqual(shown);
	expect((await read(api)).data).toMatchObject({ is_member: true, picture: shown });
	await api.open.DELETE('/api/v1/clubs/{code}/membership', { params });
	expect((await read(api)).data).toMatchObject({ is_member: false, picture: shown });
});

describe('POST /api/v1/clubs/{code}/picture', () => {
	it('gives the club with a new picture, for everyone who reads it', async () => {
		const api = await signedIn(WARDEN_EMAIL);
		const first = (await upload(api)).data;
		expect(first).toMatchObject({ club: GRANTED_CLUB, name: 'Juniper Court Club' });
		const base = `/api/v1/clubs/${GRANTED_CLUB}/picture/`;
		expect(first?.picture?.small).toMatch(new RegExp(`^${base}[^/]+/128$`));
		expect(first?.picture?.large).toMatch(new RegExp(`^${base}[^/]+/512$`));
		expect((await api.open.GET('/api/v1/clubs')).data?.[0].picture).toEqual(first?.picture);
		const second = (await upload(api)).data;
		expect(second?.picture).not.toEqual(first?.picture);
		const player = await signedIn(VERIFIED_EMAIL);
		expect((await read(player)).data?.picture).toEqual(second?.picture);
		expect((await image(player, first!.picture!.large)).status).toBe(404);
	});

	it('counts every request of the day first, then wants a file', async () => {
		const api = await signedIn(CARETAKER_EMAIL);
		expect((await upload(api, UNKNOWN, null)).response.status).toBe(422);
		for (let i = 1; i < CLUB_PICTURE_UPLOADS_A_DAY; i++) await upload(api, UNKNOWN, null);
		const past = await upload(api, UNKNOWN, null);
		expect(past.response.status).toBe(429);
		expect(past.response.headers.get('Retry-After')).toBe('86400');
	});

	it('wants two-factor before it looks for the club', async () => {
		const result = await upload(await signedIn(CARETAKER_EMAIL), UNKNOWN);
		expect(result.response.status).toBe(403);
		expect(result.error).toMatchObject({ code: 'mfa_required' });
	});

	it('is the same 404 for an unknown club and one of somebody else, whatever the file', async () => {
		club(UNGRANTED_CLUB).takenDown = true;
		const api = await signedIn(WARDEN_EMAIL);
		const unknown = await upload(api, UNKNOWN, file(4, 'text/plain'));
		const other = await upload(api, UNGRANTED_CLUB, file(4, 'text/plain'));
		expect([unknown, other].map((r) => r.response.status)).toEqual([404, 404]);
		expect(other.error).toEqual(unknown.error);
	});

	it('is a 409 for a club taken down, then for a blocked one, before the file is read', async () => {
		const api = await signedIn(WARDEN_EMAIL);
		club().pictureBlocked = true;
		const blocked = await upload(api, GRANTED_CLUB, file(PICTURE_MAX_BYTES + 1));
		expect(blocked.response.status).toBe(409);
		expect(blocked.error).toMatchObject({ code: 'picture_upload_blocked' });
		club().takenDown = true;
		const down = await upload(api, GRANTED_CLUB, file(PICTURE_MAX_BYTES + 1));
		expect(down.response.status).toBe(409);
		expect(down.error).toMatchObject({ code: 'club_taken_down' });
	});

	it('is a 413 for a file that is too large, then a 422 for one that is no picture', async () => {
		const api = await signedIn(WARDEN_EMAIL);
		const large = await upload(api, GRANTED_CLUB, file(PICTURE_MAX_BYTES + 1, 'text/plain'));
		expect(large.response.status).toBe(413);
		expect((await upload(api, GRANTED_CLUB, file(4, 'text/plain'))).response.status).toBe(422);
		expect(club().picture).toBeUndefined();
	});
});

describe('DELETE /api/v1/clubs/{code}/picture', () => {
	it('is a 204 with a picture and without, and while the club is taken down or blocked', async () => {
		Object.assign(club(), { picture, takenDown: true, pictureBlocked: true });
		const api = await signedIn(WARDEN_EMAIL);
		expect((await remove(api)).response.status).toBe(204);
		expect((await read(api)).data?.picture).toBeNull();
		expect((await remove(api)).response.status).toBe(204);
	});

	it('is a 403 with no two-factor, and a 404 for a club of somebody else', async () => {
		club(UNGRANTED_CLUB).picture = picture;
		expect((await remove(await signedIn(CARETAKER_EMAIL))).response.status).toBe(403);
		const api = await signedIn(WARDEN_EMAIL);
		expect((await remove(api, UNGRANTED_CLUB)).response.status).toBe(404);
		expect(club(UNGRANTED_CLUB).picture).toEqual(picture);
	});
});

describe('GET /api/v1/clubs/{code}/picture/{version}/{size}', () => {
	it('serves a made-up SVG, and only its admins get one of a club taken down', async () => {
		club().picture = picture;
		const player = await signedIn(VERIFIED_EMAIL);
		const { small, large } = (await read(player)).data!.picture!;
		for (const [url, size] of [
			[small, '128'],
			[large, '512']
		]) {
			const answer = await image(player, url);
			expect(answer.headers.get('Content-Type')).toBe('image/svg+xml');
			expect(await answer.text()).toContain(`width="${size}"`);
		}
		expect((await image(player, large.replace('/512', '/300'))).status).toBe(404);
		club().takenDown = true;
		expect((await image(player, large)).status).toBe(404);
		expect((await image(await signedIn(WARDEN_EMAIL), large)).status).toBe(200);
		mockStore.logout();
		expect((await image(cookieJarApi(), large)).status).toBe(401);
	});
});

describe('POST /api/v1/clubs/{code}/picture/reports', () => {
	it('is a 201 with the report, then a 409 while it is open', async () => {
		club().picture = picture;
		const api = await signedIn(VERIFIED_EMAIL);
		const first = await report(api, GRANTED_CLUB, 'shows_a_person');
		expect(first.response.status).toBe(201);
		expect(first.data).toMatchObject({ club: GRANTED_CLUB, reason: 'shows_a_person' });
		expect(mockStore.state.clubPictureReports).toEqual([
			{
				email: VERIFIED_EMAIL,
				club: GRANTED_CLUB,
				reason: 'shows_a_person',
				createdAt: first.data?.created_at
			}
		]);
		const again = await report(api);
		expect(again.response.status).toBe(409);
		expect(again.error).toMatchObject({ code: 'picture_report_exists' });
	});

	it('is one 404 for an unknown club, no picture, a club taken down and no player', async () => {
		club(UNGRANTED_CLUB).picture = picture;
		const noPlayer = await report(await signedIn(CARETAKER_EMAIL), UNGRANTED_CLUB);
		const api = await signedIn(VERIFIED_EMAIL);
		const unknown = await report(api, UNKNOWN);
		const none = await report(api, GRANTED_CLUB);
		club(UNGRANTED_CLUB).takenDown = true;
		const down = await report(api, UNGRANTED_CLUB);
		for (const result of [noPlayer, unknown, none, down]) {
			expect(result.response.status).toBe(404);
			expect(result.error).toEqual(unknown.error);
		}
	});

	it('counts every request of the day first, then reads the body, then looks for the club', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await report(api, UNKNOWN, 'spam' as Reason)).response.status).toBe(422);
		for (let i = 1; i < CLUB_PICTURE_REPORTS_A_DAY; i++) await report(api, UNKNOWN);
		expect((await report(api, UNKNOWN, 'spam' as Reason)).response.status).toBe(429);
	});
});

it('gives the account its reports in its data export', async () => {
	club().picture = picture;
	await report(await signedIn(VERIFIED_EMAIL), GRANTED_CLUB, 'not_this_club');
	requestDataExport(mockStore, VERIFIED_EMAIL);
	expect(takeDataExport(mockStore, VERIFIED_EMAIL, MOCK_KEYS.dataExport)).toMatchObject({
		club_picture_reports: [{ club: GRANTED_CLUB, reason: 'not_this_club', closed_at: null }]
	});
});
