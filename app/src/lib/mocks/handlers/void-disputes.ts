import { normalizeCode } from '../../domain/codes';
import type { components } from '../../api/generated/open';
import { csrfValid, openHttp as http, readJson } from '../http';
import {
	csrfFailed,
	notFound,
	organizerChangeRefusal,
	stateConflict,
	unauthorized,
	validationError
} from '../responses';
import type { MockStore } from '../store';
import { eventCorrectionIssues, pageQuery, voidResolutionIssues } from '../validation';
import {
	correctDisputedVoid,
	disputeVoid,
	listMyVoidDisputes,
	listOrganizerVoidDisputes,
	resolveVoidDispute,
	withdrawVoidDispute
} from '../void-disputes';

type VoidDisputeResolutionIn = components['schemas']['VoidDisputeResolutionIn'];
type DisputeCorrectionIn = components['schemas']['DisputeCorrectionIn'];

/**
 * Disputing an organizer's void and settling that dispute (backend ADR 0131). Placed after the
 * OPEN handlers in `createHandlers`, so the `mfa_required` and agreements gates in `open.ts` run
 * first. Their paths (`/matches/{code}/void-dispute*` and `/me/matches/*void-disputes`) are
 * literal and overlap with no other handler, so the order changes no answer. The rules are in
 * `../void-disputes`.
 */
export function createVoidDisputeHandlers(store: MockStore) {
	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	return [
		// `dispute_match_void` and `withdraw_void_dispute`: a player disputes the organizer's void of
		// their match once, and may withdraw. The match stays voided (backend ADR 0131).
		http.post('/api/v1/matches/{code}/void-dispute', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const code = normalizeCode(params.code, 'match');
			if (!code.ok) return response.untyped(notFound());
			const result = disputeVoid(store, email, code.value);
			if (!result.ok) {
				return response.untyped(result.kind === 'conflict' ? stateConflict() : notFound());
			}
			return response(200).json(store.matchOut(result.match, email));
		}),
		http.post(
			'/api/v1/matches/{code}/void-dispute/withdraw',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const code = normalizeCode(params.code, 'match');
				if (!code.ok) return response.untyped(notFound());
				const result = withdrawVoidDispute(store, email, code.value);
				if (!result.ok) {
					return response.untyped(result.kind === 'conflict' ? stateConflict() : notFound());
				}
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		// `resolve_void_dispute` and `correct_disputed_void`: a member settles the dispute of the void.
		// A restore and a correction answer with the new match.
		http.post(
			'/api/v1/matches/{code}/void-dispute/resolve',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = voidResolutionIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const code = normalizeCode(params.code, 'match');
				if (!code.ok) return response.untyped(notFound());
				const { outcome } = body as VoidDisputeResolutionIn;
				const result = resolveVoidDispute(store, email, code.value, outcome);
				if (!result.ok) return response.untyped(organizerChangeRefusal(store, result, email));
				return response(200).json(store.matchOut(result.match, email));
			}
		),
		http.post(
			'/api/v1/matches/{code}/void-dispute/correction',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = eventCorrectionIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const code = normalizeCode(params.code, 'match');
				if (!code.ok) return response.untyped(notFound());
				const result = correctDisputedVoid(store, email, code.value, body as DisputeCorrectionIn);
				if (!result.ok) return response.untyped(organizerChangeRefusal(store, result, email));
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		// `list_my_void_disputes`: the player's matches whose void has an open dispute.
		http.get('/api/v1/me/matches/void-disputes', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const result = listMyVoidDisputes(store, email, page.value.limit, page.value.offset);
			return response(200).json({
				items: result.items.map((match) => store.matchOut(match, email)),
				count: result.count
			});
		}),

		// `list_organizer_void_disputes`: the disputed voids the account may settle. Anyone else gets
		// an empty page.
		http.get('/api/v1/me/matches/organizer-void-disputes', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const result = listOrganizerVoidDisputes(store, email, page.value.limit, page.value.offset);
			return response(200).json({
				items: result.items.map((match) => store.matchOut(match, email)),
				count: result.count
			});
		})
	];
}
