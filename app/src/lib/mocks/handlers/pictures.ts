import { HttpResponse } from 'msw';
import { normalizeCode } from '../../domain/codes';
import type { components } from '../../api/generated/open';
import { csrfValid, openHttp as http, readJson } from '../http';
import {
	pictureImage,
	pictureReportThrottled,
	pictureUploadThrottled,
	removePicture,
	reportPicture,
	uploadPicture
} from '../pictures';
import {
	csrfFailed,
	ninjaError,
	notFound,
	throttledForADay,
	unauthorized,
	validationError
} from '../responses';
import type { MockStore } from '../store';
import { pictureReportIssues } from '../validation';

type PictureReportIn = components['schemas']['PictureReportIn'];

/** Fixed texts for profile pictures (backend ADR 0107). */
const PICTURE_UPLOAD_FORBIDDEN = "You can't upload a profile picture.";
const PICTURE_TOO_LARGE = 'The picture is too large.';
const PICTURE_NOT_USABLE = 'Upload a JPEG, PNG, or WebP picture.';
const PICTURE_REPORT_EXISTS = "Your earlier report on this player's picture is open.";

/**
 * The profile picture operations (backend ADR 0107): upload, remove, the made-up SVG and the
 * report of a picture. Placed after the OPEN handlers in `createHandlers`, so the `mfa_required`
 * and agreements gates in `open.ts` run first. The rules are in `../pictures`.
 */
export function createPictureHandlers(store: MockStore) {
	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	return [
		// `upload_my_player_picture`, after the `mfa_required` catch-all in `open.ts` and `guard`. The
		// throttle counts every request of the account and comes first. Then the form, as ninja
		// reads it before the view: no file is a 422. Then no player (404), a player who may not
		// upload (403), a file over 5 MiB (413) and a file that is not a JPEG, PNG or WebP (422).
		// The answer is the player with the new picture.
		http.post('/api/v1/me/player/picture', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (pictureUploadThrottled(store, email)) return response.untyped(throttledForADay());
			// A body that is not multipart has no file, the same as a form without one.
			const file = await request
				.formData()
				.then((form) => form.get('file'))
				.catch(() => null);
			if (!(file instanceof File)) {
				return response.untyped(
					validationError([{ field: 'file', code: 'missing', message: 'Field required' }])
				);
			}
			const result = uploadPicture(store, email, file);
			if (result.ok) return response(200).json(store.myPlayerOut(result.player));
			switch (result.kind) {
				case 'not_found':
					return response.untyped(notFound());
				case 'forbidden':
					return response.untyped(ninjaError(403, 'forbidden', PICTURE_UPLOAD_FORBIDDEN));
				case 'too_large':
					return response.untyped(ninjaError(413, 'too_large', PICTURE_TOO_LARGE));
				case 'invalid':
					return response.untyped(
						validationError([{ field: 'file', code: 'invalid', message: PICTURE_NOT_USABLE }])
					);
			}
		}),

		// `delete_my_player_picture`: 204 whether or not there was one, 404 with no player.
		http.delete('/api/v1/me/player/picture', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (!removePicture(store, email)) return response.untyped(notFound());
			return response(204).empty();
		}),

		// `get_player_picture`: the made-up SVG. An unknown player, another version, a size the
		// backend does not keep and a picture hidden from the viewer all get the same 404.
		http.get(
			'/api/v1/players/{code}/picture/{version}/{size}',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const code = normalizeCode(params.code, 'player');
				if (!code.ok) return response.untyped(notFound());
				const svg = pictureImage(store, code.value, params.version, params.size, email);
				if (svg === undefined) return response.untyped(notFound());
				return response.untyped(
					new HttpResponse(svg, {
						headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, no-cache' }
					})
				);
			}
		),

		// `report_player_picture`, after the `mfa_required` catch-all above and `guard`. The
		// throttle counts every request of the account and comes first, then the body (422), then
		// a picture the account can't see now, its own picture or no player (404), then an open
		// report by this account on that player's picture (409).
		http.post(
			'/api/v1/players/{code}/picture/reports',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (pictureReportThrottled(store, email)) return response.untyped(throttledForADay());
				const body = await readJson(request);
				const shape = pictureReportIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const { reason } = body as PictureReportIn;
				const code = normalizeCode(params.code, 'player');
				if (!code.ok) return response.untyped(notFound());
				const result = reportPicture(store, email, code.value, reason);
				if (!result.ok) {
					return response.untyped(
						result.kind === 'conflict'
							? ninjaError(409, 'picture_report_exists', PICTURE_REPORT_EXISTS)
							: notFound()
					);
				}
				const { player, createdAt } = result.report;
				return response(201).json({ player, reason, created_at: createdAt });
			}
		)
	];
}
