import { HttpResponse } from 'msw';
import { normalizeCode } from '../../domain/codes';
import { openHttp as http, csrfValid, readJson } from '../http';
import type { components } from '../../api/generated/open';
import {
	addEventMatch,
	correctEventMatch,
	eventMatchOut,
	listEventMatches,
	voidEventMatch
} from '../event-matches';
import {
	clubGrants,
	createEvent,
	deleteEvent,
	eventOut,
	organizerEvents,
	updateEvent,
	type EventResult
} from '../events';
import { readResultsFileVoid, voidResultsFile } from '../results-file-void';
import {
	createResultsFile,
	listEventResultsFiles,
	previewResultsFile,
	readResultsFile,
	resultsFileOut,
	type ResultsInput,
	type ResultsRefusal
} from '../results-files';
import {
	csrfFailed,
	enrolledIn,
	ninjaError,
	notFound,
	organizerChangeRefusal,
	stepUpRefusal,
	unauthorized,
	validationError
} from '../responses';
import type { MockStore } from '../store';
import {
	eventCorrectionIssues,
	eventCreateIssues,
	eventMatchesQuery,
	eventUpdateIssues,
	matchCreateIssues,
	organizerReasonIssues,
	pageQuery,
	resultsUploadIssues
} from '../validation';

type EventCreateIn = components['schemas']['EventCreateIn'];
type EventUpdateIn = components['schemas']['EventUpdateIn'];
type MatchCreateIn = components['schemas']['MatchCreateIn'];
type DisputeCorrectionIn = components['schemas']['DisputeCorrectionIn'];

/** Fixed texts, as `apps/events/api.py` and `apps/matches/api.py` have them. */
const EVENT_FORBIDDEN = "You may not manage this organizer's events.";
const EVENT_LOCKED = 'This event has matches, so its name and dates cannot change.';
const EVENT_PROTECTED = 'This event has matches or uploads, so it cannot be deleted.';
const FILE_TOO_LARGE = 'The file is too large.';
const CAP_NOT_ABOVE_TARGET = {
	field: 'form.score_cap',
	code: 'invalid',
	message: 'The score cap must be above the game target.'
};
const UNKNOWN_RESULTS_FILE = {
	field: 'query.results_file',
	code: 'invalid',
	message: 'This Event has no results file with this OPEN Code.'
};

/**
 * The club profile, the organizer's Events and club grants, an Event's matches and CSV results
 * files. Placed after the OPEN handlers in `createHandlers`, so the `mfa_required` and agreements
 * gates in `open.ts` run first. Their paths overlap with no handler in `open.ts` or after this
 * one (`/organizer/events/{code}/matches` and `/results-files` differ from
 * `/organizer/events/{code}`, and `/organizer/matches/{code}/...` is not under
 * `/organizer/organizers`), so the order changes no answer. The rules are in `../events`,
 * `../event-matches` and `../results-files`.
 */
export function createEventHandlers(store: MockStore) {
	function guard(request: Request, cookies: Record<string, string | undefined>): Response | string {
		const account = store.currentAccount();
		if (!account) return unauthorized();
		if (!csrfValid(request, cookies, store)) return csrfFailed();
		return account.email;
	}

	/** The account, file and options of a results upload or its preview, or the first refusal. */
	async function sentFile(
		request: Request,
		cookies: Record<string, string | undefined>
	): Promise<{ ok: true; email: string; input: ResultsInput } | { ok: false; refusal: Response }> {
		const email = guard(request, cookies);
		if (typeof email !== 'string') return { ok: false, refusal: email };
		const form = await request.formData().catch(() => new FormData());
		const shape = resultsUploadIssues(form);
		if (!shape.ok) return { ok: false, refusal: validationError(shape.issues) };
		const { file, ...options } = shape.value;
		const bytes = new Uint8Array(await file.arrayBuffer());
		return { ok: true, email, input: { bytes, ...options } };
	}

	/** Why a results file is not taken, for its preview too. */
	function resultsRefusal(refused: ResultsRefusal, email: string): Response {
		switch (refused.kind) {
			case 'reauthenticate':
				return stepUpRefusal(store, email);
			case 'not_found':
				return notFound();
			case 'too_large':
				return ninjaError(413, 'too_large', FILE_TOO_LARGE);
			case 'cap_not_above_target':
				return validationError([CAP_NOT_ABOVE_TARGET]);
			case 'change_window_closed':
				return organizerChangeRefusal(store, { ok: false, kind: refused.kind }, email);
		}
	}

	/** An Event operation's refusal as the backend sends it, or the Event with `status`. */
	function eventAnswer(
		result: EventResult,
		status: 200 | 201 | 204,
		response: { untyped(r: Response): Response }
	): Response {
		if (result.ok) {
			return response.untyped(HttpResponse.json(eventOut(result.event), { status }));
		}
		switch (result.kind) {
			case 'forbidden':
				return response.untyped(ninjaError(403, 'forbidden', EVENT_FORBIDDEN));
			case 'not_found':
				return response.untyped(notFound());
			case 'conflict':
				return response.untyped(
					ninjaError(409, 'conflict', status === 204 ? EVENT_PROTECTED : EVENT_LOCKED)
				);
			case 'validation':
				return response.untyped(validationError(result.issues));
		}
	}

	return [
		// `get_club`: any signed-in account reads a club's public profile, and only its
		// admins one that is taken down.
		http.get('/api/v1/clubs/{code}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const club = store.club(email, params.code);
			if (!club) return response.untyped(notFound());
			return response(200).json(club);
		}),

		// `list_organizer_events`: every Event of every organizer the account is a member of,
		// either role, verified or not.
		http.get('/api/v1/organizer/events', ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const url = new URL(request.url);
			const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
			if (!page.ok) return response.untyped(validationError(page.issues));
			const all = organizerEvents(store, email);
			const { limit, offset } = page.value;
			return response(200).json({
				items: all.slice(offset, offset + limit).map((e) => eventOut(e)),
				count: all.length
			});
		}),

		// `create_organizer_event`: a verified organizer the account is a member of, and two-factor
		// on the account. Anything else is the same plain 403, before the club is read.
		http.post('/api/v1/organizer/events', async ({ request, cookies, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const body = await readJson(request);
			const shape = eventCreateIssues(body);
			if (shape.length > 0) return response.untyped(validationError(shape));
			const result = createEvent(store, email, body as EventCreateIn);
			return eventAnswer(result, 201, response);
		}),

		// `update_organizer_event`: anyone who may not manage the Event gets the same 404.
		http.patch(
			'/api/v1/organizer/events/{code}',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = eventUpdateIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const result = updateEvent(store, email, params.code, body as EventUpdateIn);
				return eventAnswer(result, 200, response);
			}
		),

		http.delete('/api/v1/organizer/events/{code}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const result = deleteEvent(store, email, params.code);
			if (!result.ok) return eventAnswer(result, 204, response);
			return response(204).empty();
		}),

		// `list_organizer_club_grants`: an account without two-factor gets `mfa_required` before
		// any lookup, then a member on the new member hold, or no member at all, gets 404.
		http.get(
			'/api/v1/organizer/organizers/{code}/club-grants',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				if (!enrolledIn(store, email)) {
					return response.untyped(
						ninjaError(403, 'mfa_required', 'Two-factor authentication is required.')
					);
				}
				const grants = clubGrants(store, email, params.code);
				if (!grants) return response.untyped(notFound());
				return response(200).json(grants);
			}
		),

		// An Event's matches, for its organizer (backend ADR 0126 and 0130). Each change checks the
		// body, then the two-factor step before any lookup, as `apps/matches/api.py` does.
		http.get(
			'/api/v1/organizer/events/{code}/matches',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const url = new URL(request.url);
				const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
				const filters = eventMatchesQuery(url.searchParams);
				const issues = [...(page.ok ? [] : page.issues), ...(filters.ok ? [] : filters.issues)];
				if (!page.ok || !filters.ok) return response.untyped(validationError(issues));
				const { limit, offset } = page.value;
				const found = listEventMatches(store, email, params.code, limit, offset, filters.value);
				if (!found) return response.untyped(notFound());
				if (found === 'unknown_file') {
					return response.untyped(validationError([UNKNOWN_RESULTS_FILE]));
				}
				return response(200).json({
					items: found.items.map((match) => eventMatchOut(store, match, email)),
					count: found.count
				});
			}
		),

		http.post(
			'/api/v1/organizer/events/{code}/matches',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = matchCreateIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const result = addEventMatch(store, email, params.code, body as MatchCreateIn);
				if (!result.ok) return response.untyped(organizerChangeRefusal(store, result, email));
				return response(result.created ? 201 : 200).json(store.matchOut(result.match, email));
			}
		),

		http.post(
			'/api/v1/organizer/matches/{code}/correction',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const body = await readJson(request);
				const shape = eventCorrectionIssues(body);
				if (shape.length > 0) return response.untyped(validationError(shape));
				const code = normalizeCode(params.code, 'match');
				const result = correctEventMatch(
					store,
					email,
					code.ok ? code.value : null,
					body as DisputeCorrectionIn
				);
				if (!result.ok) return response.untyped(organizerChangeRefusal(store, result, email));
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		http.post(
			'/api/v1/organizer/matches/{code}/void',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const shape = organizerReasonIssues(await readJson(request));
				if (shape.length > 0) return response.untyped(validationError(shape));
				const code = normalizeCode(params.code, 'match');
				const result = voidEventMatch(store, email, code.ok ? code.value : null);
				if (!result.ok) return response.untyped(organizerChangeRefusal(store, result, email));
				return response(200).json(store.matchOut(result.match, email));
			}
		),

		// `create_results_file`: the form's schema (422), then a recent two-factor step (403, before
		// the Event lookup), then who may manage the Event (404), then the size (413), then the
		// 30 days after the Event (409). 202 with the file pending.
		http.post(
			'/api/v1/organizer/events/{code}/results-files',
			async ({ request, cookies, params, response }) => {
				const sent = await sentFile(request, cookies);
				if (!sent.ok) return response.untyped(sent.refusal);
				const result = createResultsFile(store, sent.email, params.code, sent.input);
				if (!result.ok) return response.untyped(resultsRefusal(result, sent.email));
				return response(202).json(resultsFileOut(result.file, 'accepted'));
			}
		),

		// `preview_results_file`: what an upload of the file would do, with nothing stored. It refuses
		// what the upload refuses, in the same order.
		http.post(
			'/api/v1/organizer/events/{code}/results-files/preview',
			async ({ request, cookies, params, response }) => {
				const sent = await sentFile(request, cookies);
				if (!sent.ok) return response.untyped(sent.refusal);
				const result = previewResultsFile(store, sent.email, params.code, sent.input);
				if (!result.ok) return response.untyped(resultsRefusal(result, sent.email));
				return response(200).json(result.preview);
			}
		),

		// `list_event_results_files`: any member who may manage the Event. No recent step is needed.
		http.get(
			'/api/v1/organizer/events/{code}/results-files',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const url = new URL(request.url);
				const page = pageQuery(url.searchParams.get('limit'), url.searchParams.get('offset'));
				if (!page.ok) return response.untyped(validationError(page.issues));
				const { limit, offset } = page.value;
				const found = listEventResultsFiles(store, email, params.code, limit, offset);
				if (!found) return response.untyped(notFound());
				return response(200).json(found);
			}
		),

		// `void_results_file`: the reason (422), a recent two-factor step before any lookup (403), who
		// may manage the Event (404), the change window, then a void that still runs (409).
		http.post(
			'/api/v1/organizer/results-files/{code}/void',
			async ({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const shape = organizerReasonIssues(await readJson(request));
				if (shape.length > 0) return response.untyped(validationError(shape));
				const result = voidResultsFile(store, email, params.code);
				if (!result.ok) return response.untyped(organizerChangeRefusal(store, result, email));
				return response(202).json(result.run);
			}
		),

		http.get(
			'/api/v1/organizer/results-files/{code}/void',
			({ request, cookies, params, response }) => {
				const email = guard(request, cookies);
				if (typeof email !== 'string') return response.untyped(email);
				const run = readResultsFileVoid(store, email, params.code);
				if (!run) return response.untyped(notFound());
				return response(200).json(run);
			}
		),

		// `get_results_file`: the uploader only. Anyone else gets the same 404 as an unknown code.
		http.get('/api/v1/organizer/results-files/{code}', ({ request, cookies, params, response }) => {
			const email = guard(request, cookies);
			if (typeof email !== 'string') return response.untyped(email);
			const file = readResultsFile(store, email, params.code);
			if (!file) return response.untyped(notFound());
			return response(200).json(file);
		})
	];
}
