/**
 * The mock of profile pictures (backend ADR 0107, plan `profile-pictures`, criterion 11): the
 * upload, the removal, the image route and the report, with the age and privacy rules. Every
 * image is a made-up generated SVG.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api, type OpenComponents } from '../api';
import { MINOR_PLAYER, MOCK_PASSWORD, PICTURE_PLAYER, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { PICTURE_REPORTS_A_DAY, PICTURE_UPLOADS_A_DAY } from './pictures';
import { mockStore } from './store';

useMockApi();

type Reason = OpenComponents['schemas']['PictureReportReason'];

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const BASE = 'http://localhost';

/** Sign in as `email`. The mock keeps one session, so this signs out whoever was signed in. */
async function signedIn(email = VERIFIED_EMAIL): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	return api;
}

/** A made-up JPEG body: only its size and type matter to the mock. */
function jpeg(size = 4, type = 'image/jpeg'): Blob {
	return new Blob([new Uint8Array(size)], { type });
}

function upload(api: Api, file: Blob | null) {
	return api.upload.POST('/api/v1/me/player/picture', {
		body: { file: 'picture.jpg' },
		bodySerializer: () => {
			const form = new FormData();
			if (file) form.set('file', file, 'picture.jpg');
			return form;
		}
	});
}

const remove = (api: Api) => api.open.DELETE('/api/v1/me/player/picture');

const report = (api: Api, code: string, reason: Reason = 'other') =>
	api.open.POST('/api/v1/players/{code}/picture/reports', {
		params: { path: { code } },
		body: { reason }
	});

const profile = async (api: Api, code: string) =>
	(await api.open.GET('/api/v1/players/{code}', { params: { path: { code } } })).data;

const mine = async (api: Api) => (await api.open.GET('/api/v1/me/player')).data;

/** Fetch a picture URL the way an `<img>` would, with the session cookie. */
async function image(api: Api, url: string): Promise<Response> {
	return api.uploadFetch(new Request(`${BASE}${url}`));
}

describe('the picture fixtures', () => {
	it('gives the signed-in player no picture and lets them upload', async () => {
		const api = await signedIn();
		expect(await mine(api)).toMatchObject({ picture: null, picture_upload_allowed: true });
	});

	it('gives one adult a picture shown to signed-in players', async () => {
		expect(PICTURE_PLAYER.privacy.picture_visibility).toBe('signed_in');
		const api = await signedIn();
		const shown = (await profile(api, PICTURE_PLAYER.code))?.picture;
		expect(shown?.small).toMatch(
			new RegExp(`^/api/v1/players/${PICTURE_PLAYER.code}/picture/[^/]+/128$`)
		);
		expect(shown?.large).toMatch(
			new RegExp(`^/api/v1/players/${PICTURE_PLAYER.code}/picture/[^/]+/512$`)
		);
		// Every other fixture player has none.
		expect((await profile(api, oren.code))?.picture).toBeNull();
	});

	it('has a player aged 13 to 17 who may not upload', async () => {
		expect(MINOR_PLAYER.privacy.picture_visibility).toBe('private');
		const api = await signedIn(MINOR_PLAYER.accountEmail);
		expect(await mine(api)).toMatchObject({
			name_format_locked: true,
			picture: null,
			picture_upload_allowed: false
		});
	});
});

describe('GET /api/v1/players/{code}/picture/{version}/{size}', () => {
	it('serves a made-up SVG in each size', async () => {
		const api = await signedIn();
		const shown = (await profile(api, PICTURE_PLAYER.code))?.picture;
		for (const [url, size] of [
			[shown!.small, '128'],
			[shown!.large, '512']
		] as const) {
			const response = await image(api, url);
			expect(response.status).toBe(200);
			expect(response.headers.get('Content-Type')).toBe('image/svg+xml');
			const body = await response.text();
			expect(body).toMatch(/^<svg /);
			expect(body).toContain(`width="${size}"`);
		}
	});

	it('is a 401 for nobody signed in', async () => {
		// The mock keeps one session, so read the URL from the store without signing in.
		const url = mockStore.publicProfile(PICTURE_PLAYER.code, VERIFIED_EMAIL)!.picture!.small;
		const response = await image(cookieJarApi(), url);
		expect(response.status).toBe(401);
	});

	it('hides the picture and answers 404 while the setting is private, but not to the player', async () => {
		const api = await signedIn();
		const url = (await profile(api, PICTURE_PLAYER.code))!.picture!.small;
		mockStore.playerByCode(PICTURE_PLAYER.code)!.privacy.picture_visibility = 'private';
		expect((await profile(api, PICTURE_PLAYER.code))?.picture).toBeNull();
		expect((await image(api, url)).status).toBe(404);

		const owner = await signedIn(PICTURE_PLAYER.accountEmail);
		expect((await mine(owner))?.picture?.small).toBe(url);
		expect((await image(owner, url)).status).toBe(200);
	});

	it('is a 404 for another version, another size, or a player with no picture', async () => {
		const api = await signedIn();
		const url = (await profile(api, PICTURE_PLAYER.code))!.picture!.small;
		expect((await image(api, url.replace(/\/[^/]+\/128$/, '/old/128'))).status).toBe(404);
		expect((await image(api, url.replace(/128$/, '64'))).status).toBe(404);
		expect((await image(api, `/api/v1/players/${oren.code}/picture/1/128`)).status).toBe(404);
	});
});

describe('POST /api/v1/me/player/picture', () => {
	it('stores a new made-up picture and answers with the player', async () => {
		const api = await signedIn();
		const result = await upload(api, jpeg());
		expect(result.response.status).toBe(200);
		expect(result.data).toMatchObject({
			code: tamsin.code,
			picture: {
				small: expect.stringMatching(new RegExp(`^/api/v1/players/${tamsin.code}/picture/`)),
				large: expect.stringMatching(/\/512$/)
			},
			picture_upload_allowed: true
		});
		expect((await mine(api))?.picture).toEqual(result.data?.picture);
		expect((await image(api, result.data!.picture!.small)).status).toBe(200);
	});

	it('gives a replaced picture new URLs, and the old ones answer 404', async () => {
		const api = await signedIn();
		const first = (await upload(api, jpeg())).data!.picture!;
		const second = (await upload(api, jpeg())).data!.picture!;
		expect(second.small).not.toBe(first.small);
		expect((await image(api, first.small)).status).toBe(404);
		expect((await image(api, second.small)).status).toBe(200);
	});

	it('is a 403 for a player aged 13 to 17', async () => {
		const api = await signedIn(MINOR_PLAYER.accountEmail);
		const result = await upload(api, jpeg());
		expect(result.response.status).toBe(403);
		expect((await mine(api))?.picture).toBeNull();
	});

	it('is a 403 for a player whose birth month and year are not known', async () => {
		const player = mockStore.playerByCode(tamsin.code)!;
		player.birthYear = 0;
		player.birthMonth = 0;
		const api = await signedIn();
		expect((await mine(api))?.picture_upload_allowed).toBe(false);
		expect((await upload(api, jpeg())).response.status).toBe(403);
	});

	it('is a 422 with no file, or a file that is not a picture', async () => {
		const api = await signedIn();
		expect((await upload(api, null)).response.status).toBe(422);
		expect((await upload(api, jpeg(4, 'text/plain'))).response.status).toBe(422);
	});

	it('is a 413 for a file over 5 MiB', async () => {
		const api = await signedIn();
		expect((await upload(api, jpeg(5 * 1024 * 1024 + 1))).response.status).toBe(413);
	});

	it('is a 429 with Retry-After past the day limit', async () => {
		const api = await signedIn();
		for (let i = 0; i < PICTURE_UPLOADS_A_DAY; i += 1) {
			expect((await upload(api, jpeg())).response.status).toBe(200);
		}
		const refused = await upload(api, jpeg());
		expect(refused.response.status).toBe(429);
		expect(Number(refused.response.headers.get('Retry-After'))).toBeGreaterThan(0);
	});
});

describe('DELETE /api/v1/me/player/picture', () => {
	it('removes the picture (204), and its URLs answer 404', async () => {
		const api = await signedIn(PICTURE_PLAYER.accountEmail);
		const url = (await mine(api))!.picture!.small;
		const result = await remove(api);
		expect(result.response.status).toBe(204);
		expect((await mine(api))?.picture).toBeNull();
		expect((await image(api, url)).status).toBe(404);
	});

	it('is a 204 when there is no picture too', async () => {
		const api = await signedIn();
		expect((await remove(api)).response.status).toBe(204);
	});
});

describe('POST /api/v1/players/{code}/picture/reports', () => {
	it('is a 201 that names no reporter, and a 409 for a second report while it is open', async () => {
		const api = await signedIn();
		const first = await report(api, PICTURE_PLAYER.code, 'not_this_player');
		expect(first.response.status).toBe(201);
		expect(first.data).toEqual({
			player: PICTURE_PLAYER.code,
			reason: 'not_this_player',
			created_at: expect.any(String)
		});
		const again = await report(api, PICTURE_PLAYER.code, 'other');
		expect(again.response.status).toBe(409);
		expect(again.error).toMatchObject({ code: 'picture_report_exists' });
		// Another account may still report it.
		const other = await signedIn(oren.accountEmail);
		expect((await report(other, PICTURE_PLAYER.code)).response.status).toBe(201);
	});

	it('is a 404 for a player with no picture, a hidden picture, or your own', async () => {
		const api = await signedIn();
		expect((await report(api, oren.code)).response.status).toBe(404);
		mockStore.playerByCode(PICTURE_PLAYER.code)!.privacy.picture_visibility = 'private';
		expect((await report(api, PICTURE_PLAYER.code)).response.status).toBe(404);
		const owner = await signedIn(PICTURE_PLAYER.accountEmail);
		mockStore.playerByCode(PICTURE_PLAYER.code)!.privacy.picture_visibility = 'signed_in';
		expect((await report(owner, PICTURE_PLAYER.code)).response.status).toBe(404);
	});

	it('is a 422 for a reason not on the list', async () => {
		const api = await signedIn();
		const result = await report(api, PICTURE_PLAYER.code, 'rude' as Reason);
		expect(result.response.status).toBe(422);
	});

	it('is a 429 with Retry-After past the day limit', async () => {
		const api = await signedIn();
		for (let i = 0; i < PICTURE_REPORTS_A_DAY; i += 1) await report(api, oren.code);
		const refused = await report(api, PICTURE_PLAYER.code);
		expect(refused.response.status).toBe(429);
		expect(Number(refused.response.headers.get('Retry-After'))).toBeGreaterThan(0);
	});
});

describe('PATCH /api/v1/me/player picture_visibility', () => {
	it('saves private and signed_in for an adult', async () => {
		const api = await signedIn();
		const result = await api.open.PATCH('/api/v1/me/player', {
			body: { privacy: { picture_visibility: 'private' } }
		});
		expect(result.data?.privacy.picture_visibility).toBe('private');
	});

	it('refuses signed_in for a player aged 13 to 17', async () => {
		const api = await signedIn(MINOR_PLAYER.accountEmail);
		const result = await api.open.PATCH('/api/v1/me/player', {
			body: { privacy: { picture_visibility: 'signed_in' } }
		});
		expect(result.response.status).toBe(422);
	});
});
