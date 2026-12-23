import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import {
	fetchMyPlayer,
	fetchMyProfile,
	fetchMySettings,
	fetchPlayerProfile,
	removeMyPicture,
	reportPicture,
	updateMySettings,
	uploadMyPicture
} from './services.js';
import type { PictureReportReason } from './types.js';

useMockApi();

const tamsin = PLAYERS.find((p) => p.key === 'tamsin') as (typeof PLAYERS)[number];
const oren = PLAYERS.find((p) => p.key === 'oren') as (typeof PLAYERS)[number];

const PICTURE = {
	small: `/api/v1/players/${tamsin.code}/picture/7/128`,
	large: `/api/v1/players/${tamsin.code}/picture/7/512`
};

let api: Api;

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(login.response.status).toBe(200);
});

/** Tamsin's `me/player` as the mock sends it, with these fields in place. */
function myPlayerOut(fields: Record<string, unknown>) {
	return { ...mockStore.myPlayerOut(mockStore.playerByCode(tamsin.code)!), ...fields };
}

function answerMyPlayer(fields: Record<string, unknown>) {
	server.use(
		http.get('*/api/v1/me/player', () => HttpResponse.json(myPlayerOut(fields)), { once: true })
	);
}

function errorAnswer(status: number, headers: Record<string, string> = {}) {
	return HttpResponse.json(
		{ code: 'refused', message: 'Refused.', errors: [] },
		{ status, headers }
	);
}

describe('the picture in me/player', () => {
	it('maps the picture and the upload permission to the player and the profile', async () => {
		answerMyPlayer({ picture: PICTURE, picture_upload_allowed: true });
		expect(await fetchMyPlayer({ api, fresh: true })).toMatchObject({ picture: PICTURE });
		answerMyPlayer({ picture: PICTURE, picture_upload_allowed: true });
		expect(await fetchMyProfile({ api, fresh: true })).toMatchObject({
			picture: PICTURE,
			pictureUploadAllowed: true
		});
	});

	it('keeps no picture as null, and a refused upload as false', async () => {
		answerMyPlayer({ picture: null, picture_upload_allowed: false });
		expect(await fetchMyPlayer({ api, fresh: true })).toMatchObject({ picture: null });
		answerMyPlayer({ picture: null, picture_upload_allowed: false });
		expect(await fetchMyProfile({ api, fresh: true })).toMatchObject({
			picture: null,
			pictureUploadAllowed: false
		});
	});

	it('reads the picture setting, and says the switch matters only with a picture or an upload', async () => {
		answerMyPlayer({ picture: null, picture_upload_allowed: false });
		const off = await fetchMySettings({ api, fresh: true });
		expect(off?.privacy.picture).toBe('signed_in');
		expect(off?.pictureRelevant).toBe(false);

		answerMyPlayer({ picture: null, picture_upload_allowed: true });
		expect((await fetchMySettings({ api, fresh: true }))?.pictureRelevant).toBe(true);

		answerMyPlayer({ picture: PICTURE, picture_upload_allowed: false });
		expect((await fetchMySettings({ api, fresh: true }))?.pictureRelevant).toBe(true);
	});

	it('sends the picture setting as picture_visibility, and saves it', async () => {
		let sent: unknown;
		server.use(
			http.patch(
				'*/api/v1/me/player',
				async ({ request }) => {
					sent = await request.clone().json();
					return undefined;
				},
				{ once: true }
			)
		);
		const saved = await updateMySettings({ privacy: { picture: 'private' } }, { api });
		expect(sent).toEqual({ privacy: { picture_visibility: 'private' } });
		expect(saved.privacy.picture).toBe('private');
		expect(mockStore.playerByCode(tamsin.code)?.privacy.picture_visibility).toBe('private');
	});
});

describe("the picture on another player's profile", () => {
	it('maps the picture the backend sent', async () => {
		const shown = {
			small: `/api/v1/players/${oren.code}/picture/3/128`,
			large: `/api/v1/players/${oren.code}/picture/3/512`
		};
		server.use(
			http.get(
				'*/api/v1/players/:code',
				() =>
					HttpResponse.json({
						...mockStore.publicProfile(oren.code, VERIFIED_EMAIL),
						picture: shown
					}),
				{ once: true }
			)
		);
		expect(await fetchPlayerProfile(oren.code, { api })).toMatchObject({ picture: shown });
	});

	it('keeps a hidden or missing picture as null', async () => {
		server.use(
			http.get(
				'*/api/v1/players/:code',
				() =>
					HttpResponse.json({
						...mockStore.publicProfile(oren.code, VERIFIED_EMAIL),
						picture: null
					}),
				{ once: true }
			)
		);
		expect(await fetchPlayerProfile(oren.code, { api })).toMatchObject({ picture: null });
	});
});

describe('uploadMyPicture', () => {
	it('sends one multipart POST with the file as `file`, named picture.jpg, and maps the answer', async () => {
		const seen: { method: string; type: string | null; name: string; size: number }[] = [];
		server.use(
			http.post(
				'*/api/v1/me/player/picture',
				async ({ request }) => {
					const form = await request.formData();
					const file = form.get('file');
					if (!(file instanceof File)) throw new Error('no file');
					seen.push({
						method: request.method,
						type: request.headers.get('Content-Type'),
						name: file.name,
						size: file.size
					});
					return HttpResponse.json(myPlayerOut({ picture: PICTURE, picture_upload_allowed: true }));
				},
				{ once: true }
			)
		);
		const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
		const profile = await uploadMyPicture(blob, { api });
		expect(seen).toEqual([
			{
				method: 'POST',
				type: expect.stringMatching(/^multipart\/form-data; boundary=/),
				name: 'picture.jpg',
				size: 4
			}
		]);
		expect(profile).toMatchObject({
			displayName: tamsin.displayName,
			picture: PICTURE,
			pictureUploadAllowed: true
		});
	});

	it.each([403, 413, 422, 503])('throws an AppError with status %i', async (status) => {
		server.use(http.post('*/api/v1/me/player/picture', () => errorAnswer(status), { once: true }));
		const sent = uploadMyPicture(new Blob(['x'], { type: 'image/jpeg' }), { api });
		await expect(sent).rejects.toBeInstanceOf(AppError);
		await expect(sent).rejects.toMatchObject({ status });
	});

	it('keeps the Retry-After of a 429', async () => {
		server.use(
			http.post('*/api/v1/me/player/picture', () => errorAnswer(429, { 'Retry-After': '3600' }), {
				once: true
			})
		);
		const sent = uploadMyPicture(new Blob(['x'], { type: 'image/jpeg' }), { api });
		await expect(sent).rejects.toMatchObject({ status: 429, retryAfter: 3600 });
	});

	it('throws a network error when no answer comes', async () => {
		server.use(http.post('*/api/v1/me/player/picture', () => HttpResponse.error(), { once: true }));
		const sent = uploadMyPicture(new Blob(['x'], { type: 'image/jpeg' }), { api });
		await expect(sent).rejects.toMatchObject({ kind: 'network' });
	});
});

describe('removeMyPicture', () => {
	it('sends DELETE and resolves on a 204', async () => {
		const seen: string[] = [];
		server.use(
			http.delete(
				'*/api/v1/me/player/picture',
				({ request }) => {
					seen.push(request.method);
					return new HttpResponse(null, { status: 204 });
				},
				{ once: true }
			)
		);
		await expect(removeMyPicture({ api })).resolves.toBeUndefined();
		expect(seen).toEqual(['DELETE']);
	});

	it('keeps the Retry-After of a 429', async () => {
		server.use(
			http.delete('*/api/v1/me/player/picture', () => errorAnswer(429, { 'Retry-After': '60' }), {
				once: true
			})
		);
		await expect(removeMyPicture({ api })).rejects.toMatchObject({
			status: 429,
			retryAfter: 60
		});
	});
});

describe('reportPicture', () => {
	it('posts the reason and resolves on a 201', async () => {
		const sent: { path: string; body: unknown }[] = [];
		server.use(
			http.post(
				'*/api/v1/players/:code/picture/reports',
				async ({ request }) => {
					sent.push({ path: new URL(request.url).pathname, body: await request.json() });
					return HttpResponse.json(
						{ player: oren.code, reason: 'other', created_at: '2026-12-08T12:00:00Z' },
						{ status: 201 }
					);
				},
				{ once: true }
			)
		);
		const reason: PictureReportReason = 'not_this_player';
		await expect(reportPicture(oren.code, reason, { api })).resolves.toBeUndefined();
		expect(sent).toEqual([
			{
				path: `/api/v1/players/${oren.code}/picture/reports`,
				body: { reason: 'not_this_player' }
			}
		]);
	});

	it.each([404, 409])('throws an AppError with status %i', async (status) => {
		server.use(
			http.post('*/api/v1/players/:code/picture/reports', () => errorAnswer(status), {
				once: true
			})
		);
		const sent = reportPicture(oren.code, 'other', { api });
		await expect(sent).rejects.toBeInstanceOf(AppError);
		await expect(sent).rejects.toMatchObject({ status });
	});

	it('keeps the Retry-After of a 429', async () => {
		server.use(
			http.post(
				'*/api/v1/players/:code/picture/reports',
				() => errorAnswer(429, { 'Retry-After': '86400' }),
				{ once: true }
			)
		);
		await expect(reportPicture(oren.code, 'sexual_content', { api })).rejects.toMatchObject({
			status: 429,
			retryAfter: 86400
		});
	});
});
