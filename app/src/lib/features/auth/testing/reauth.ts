/**
 * For tests only. The refusals that ask for a reauthentication, in both shapes: allauth's 401 with
 * its flows, and the OPEN API's 403 `reauthentication_required`.
 */
import { toAppError } from '#lib/api/index.js';

/** allauth's 401, listing the flows with these ids. */
export const allauthReauth = (ids: string[]) =>
	toAppError(
		{
			status: 401,
			data: { flows: ids.map((id) => ({ id })), user: {}, methods: [] },
			meta: { is_authenticated: true }
		},
		new Response(null, { status: 401 })
	);

/** The OPEN API's 403, which lists nothing of the account. */
export const openReauth = () =>
	toAppError(
		{ code: 'reauthentication_required', message: 'x', errors: [] },
		new Response(null, { status: 403 })
	);
