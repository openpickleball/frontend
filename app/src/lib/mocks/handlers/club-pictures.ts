import { HttpResponse } from 'msw';
import type { components } from '../../api/generated/open';
import {
	clubPictureImage,
	clubPictureReportThrottled,
	clubPictureUploadThrottled,
	removeClubPicture,
	reportClubPicture,
	uploadClubPicture,
	type ClubPictureRefusal
} from '../club-pictures';
import { csrfValid, openHttp as http, readJson } from '../http';
import {
	csrfFailed,
	enrolledIn,
	ninjaError,
	notFound,
	throttledForADay,
	unauthorized,
	validationError
} from '../responses';
import type { MockStore } from '../store';
import { clubPictureReportIssues } from '../validation';

/** Fixed texts for a club's picture. */
const REFUSALS: Record<ClubPictureRefusal, () => Response> = {
	not_found: notFound,
	club_taken_down: () =>
		ninjaError(
			409,
			'club_taken_down',
			'OPEN moderators took this club down, so it cannot be changed.'
		),
	picture_upload_blocked: () =>
		ninjaError(
			409,
			'picture_upload_blocked',
			'OPEN moderators do not let this club upload a picture.'
		),
	too_large: () => ninjaError(413, 'too_large', 'The picture is too large.'),
	invalid: () =>
		validationError([
			{ field: 'file', code: 'invalid', message: 'Upload a JPEG, PNG, or WebP picture.' }
		]),
	picture_report_exists: () =>
		ninjaError(409, 'picture_report_exists', "Your earlier report on this club's picture is open.")
};

/**
 * The operations of a club's picture (backend#885). Placed after the OPEN handlers in
 * `createHandlers`, as the clubs' own are. The rules are in `../club-pictures`.
 */
export function createClubPictureHandlers(store: MockStore) {
	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	const mfaRequired = () =>
		ninjaError(403, 'mfa_required', 'Two-factor authentication is required.');

	return [
		// `upload_club_picture`: the limit of a day counts every request and comes first. Then the form,
		// as ninja reads it: no file is a 422. Then two-factor, with no recent step needed.
		http.post('/api/v1/clubs/{code}/picture', async ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (clubPictureUploadThrottled(store, email)) return response.untyped(throttledForADay());
			const file = await request
				.formData()
				.then((form) => form.get('file'))
				.catch(() => null);
			if (!(file instanceof File)) {
				return response.untyped(
					validationError([{ field: 'file', code: 'missing', message: 'Field required' }])
				);
			}
			if (!enrolledIn(store, email)) return response.untyped(mfaRequired());
			const result = uploadClubPicture(store, email, params.code, file);
			if (!result.ok) return response.untyped(REFUSALS[result.kind]());
			return response(200).json(result.value);
		}),

		// `delete_club_picture`: 204 whether or not there was one.
		http.delete('/api/v1/clubs/{code}/picture', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			if (!enrolledIn(store, email)) return response.untyped(mfaRequired());
			if (!removeClubPicture(store, email, params.code)) return response.untyped(notFound());
			return response(204).empty();
		}),

		// `get_club_picture`: the made-up SVG.
		http.get(
			'/api/v1/clubs/{code}/picture/{version}/{size}',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const svg = clubPictureImage(store, email, params.code, params.version, params.size);
				if (svg === undefined) return response.untyped(notFound());
				return response.untyped(
					new HttpResponse(svg, {
						headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, no-cache' }
					})
				);
			}
		),

		// `report_club_picture`: the limit of a day counts every request and comes first. Any account
		// with a player, and no two-factor needed.
		http.post(
			'/api/v1/clubs/{code}/picture/reports',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (clubPictureReportThrottled(store, email)) return response.untyped(throttledForADay());
				const body = await readJson(request);
				const shape = clubPictureReportIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const { reason } = body as components['schemas']['ClubPictureReportIn'];
				const result = reportClubPicture(store, email, params.code, reason);
				if (!result.ok) return response.untyped(REFUSALS[result.kind]());
				const { club, createdAt } = result.value;
				return response(201).json({ club, reason, created_at: createdAt });
			}
		)
	];
}
