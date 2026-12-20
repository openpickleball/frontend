import { describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import { sendQueued } from './send.js';
import type { MatchBody } from './types.js';

// Made-up players.
const OWN = buildCode('player', 'SAM1111');
const OTHER = buildCode('player', 'AJX1111');
const EXISTING = 'M-9QF6-RD2K-X3BP';
const body: MatchBody = {
	format: 'singles',
	played_on: '2026-11-14',
	team_a: [OWN],
	team_b: [OTHER],
	games: [{ team_a: 11, team_b: 6 }]
};

const json = (status: number, payload: unknown) =>
	new Response(JSON.stringify(payload), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});

/** An organizer's match between the same two, as `GET matches/{code}` gives it. */
const organized = {
	code: EXISTING,
	my_team: 'A',
	my_decision: null,
	another_match: false,
	confirmed_by_team: { a: false, b: false },
	created_at: '2026-11-14T10:00:00Z',
	status: 'confirmed',
	format: 'singles',
	played_on: '2026-11-14',
	best_of: 1,
	scoring_type: 'side_out',
	game_target: 11,
	win_by: 2,
	score_cap: null,
	team_a: [{ code: OWN, display_name: 'Sam Example' }],
	team_b: [{ code: OTHER, display_name: 'Alex Example' }],
	games: [{ number: 1, team_a: 11, team_b: 6 }],
	event: { code: 'E-1', name: 'Made-up League', organizer: 'O-1' },
	club: null,
	sent_by_app: null,
	void_dispute: null,
	viewer_state: 'confirmed',
	can_dispute: true,
	can_withdraw_dispute: false,
	rating_change: null
};
const reported = { ...organized, event: null };

/**
 * A client whose every post to `matches/` gets `answer`. The player's matches on that day are
 * `earlier`, and any one match is `one`. The CSRF cookie is already set.
 */
function apiAnswering(
	answer: () => Response | Promise<Response>,
	{ earlier = [], one = organized }: { earlier?: unknown[]; one?: unknown } = {}
) {
	const calls: Request[] = [];
	const api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => 'csrftoken=made-up-token',
		fetch: async (input, init) => {
			const request = new Request(input, init);
			const { pathname } = new URL(request.url);
			if (pathname === '/api/v1/me/matches')
				return json(200, { items: earlier, count: earlier.length });
			if (request.method === 'GET') return json(200, one);
			calls.push(request);
			return answer();
		}
	});
	return { api, calls };
}

const ninja = (code: string, message: string, errors: unknown[] = []) => ({
	code,
	message,
	errors
});

describe('sendQueued', () => {
	it('sends the body as it was queued, with the CSRF header', async () => {
		const { api, calls } = apiAnswering(() => json(500, ninja('error', 'Internal')));
		await sendQueued(body, { api });
		expect(calls).toHaveLength(1);
		expect(calls[0].method).toBe('POST');
		expect(new URL(calls[0].url).pathname).toBe('/api/v1/matches/');
		expect(calls[0].headers.get('X-CSRFToken')).toBe('made-up-token');
		expect(await calls[0].json()).toEqual({ ...body, separate_from: [] });
	});

	it('2xx that cannot be read still counts as sent', async () => {
		const { api } = apiAnswering(() => json(201, { code: 'not a code' }));
		expect(await sendQueued(body, { api })).toEqual({ kind: 'sent', match: null });
	});

	it('sends the earlier matches the player named, as they were stored', async () => {
		const { api, calls } = apiAnswering(() => json(500, ninja('error', 'Internal')));
		await sendQueued({ ...body, separate_from: [EXISTING] }, { api });
		expect((await calls[0].json()).separate_from).toEqual([EXISTING]);
	});

	it('asks, and sends nothing, when the same two already have a match that day', async () => {
		const { api, calls } = apiAnswering(() => json(201, {}), { earlier: [reported] });
		const outcome = await sendQueued(body, { api });
		expect(outcome).toMatchObject({ kind: 'ask', earlier: [{ code: EXISTING }] });
		expect(calls).toEqual([]);
	});

	it('leaves a body that is not whole to the backend', async () => {
		const { api, calls } = apiAnswering(() => json(422, ninja('validation_error', 'Not valid.')));
		expect(await sendQueued({} as MatchBody, { api })).toMatchObject({ kind: 'refused' });
		expect(calls).toHaveLength(1);
	});

	it('409 about a match that can be another one asks', async () => {
		const { api } = apiAnswering(
			() =>
				json(
					409,
					ninja('duplicate_match', 'x', [
						{ field: 'match', code: 'duplicate_match', message: 'x', existing_code: EXISTING }
					])
				),
			{ one: reported }
		);
		expect(await sendQueued(body, { api })).toMatchObject({
			kind: 'ask',
			earlier: [{ code: EXISTING }]
		});
	});

	it("409 about an organizer's match is refused, with its code to open", async () => {
		const { api } = apiAnswering(() =>
			json(
				409,
				ninja('duplicate_match', 'This match was already submitted as M-9QF6-RD2K-X3BP.', [
					{
						field: 'match',
						code: 'duplicate_match',
						message: 'x',
						existing_code: 'M-9QF6-RD2K-X3BP'
					}
				])
			)
		);
		expect(await sendQueued(body, { api })).toMatchObject({
			kind: 'refused',
			problem: { kind: 'duplicate', code: EXISTING }
		});
	});

	it('409 duplicate_match that names no match is refused, for the player to see', async () => {
		const { api } = apiAnswering(() =>
			json(
				409,
				ninja('duplicate_match', 'This match was already submitted.', [
					{ field: 'match', code: 'duplicate_match', message: 'x' }
				])
			)
		);
		const outcome = await sendQueued(body, { api });
		expect(outcome).toMatchObject({ kind: 'refused', problem: { kind: 'duplicate' } });
	});

	it('401 waits for sign-in', async () => {
		const { api } = apiAnswering(() =>
			json(401, ninja('unauthorized', 'Authentication required.'))
		);
		expect(await sendQueued(body, { api })).toEqual({ kind: 'signin' });
	});

	it('422 is refused with the field errors', async () => {
		const { api } = apiAnswering(() =>
			json(
				422,
				ninja('validation_error', 'The request is not valid.', [
					{ field: 'body.team_b.0', code: 'unknown_player', message: 'No player has this code.' }
				])
			)
		);
		expect(await sendQueued(body, { api })).toEqual({
			kind: 'refused',
			problem: {
				kind: 'invalid',
				message: "Some details weren't accepted.",
				fields: { 'team_b.0': ['No player has this code.'] }
			}
		});
	});

	it('403 forbidden is refused', async () => {
		const { api } = apiAnswering(() => json(403, ninja('forbidden', 'Not allowed.')));
		expect(await sendQueued(body, { api })).toMatchObject({
			kind: 'refused',
			problem: { kind: 'refused' }
		});
	});

	it('5xx, 429 and a CSRF failure keep it for later', async () => {
		for (const response of [
			() => json(500, ninja('error', 'Internal')),
			() => new Response('<h1>Bad gateway</h1>', { status: 502 }),
			() => json(429, ninja('throttled', 'Too many.')),
			() => json(403, ninja('forbidden', 'CSRF check Failed'))
		]) {
			const { api } = apiAnswering(response);
			expect(await sendQueued(body, { api })).toEqual({ kind: 'retry', offline: false });
		}
	});

	it('no answer keeps it as offline', async () => {
		const { api } = apiAnswering(() => Promise.reject(new TypeError('Failed to fetch')));
		expect(await sendQueued(body, { api })).toEqual({ kind: 'retry', offline: true });
	});
});
