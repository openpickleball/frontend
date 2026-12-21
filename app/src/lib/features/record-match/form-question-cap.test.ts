/**
 * Delta review 5 of frontend#783: a match can name at most 10 earlier reports. With 7 named, the
 * record form asked about 10 more, and Yes named only 3 of them, so the next send named 10 and
 * posted without asking about the other 7 the player had seen. Made-up players and matches.
 */
import { expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import {
	MAX_SEPARATE_FROM,
	buildCode,
	type MatchCode,
	type PlayerCode
} from '#lib/domain/index.js';
import { RecordForm } from './form.svelte.js';
import { submitMatch, type SubmitFn } from './service.js';

const [own, partner, b1, b2] = ['SAM1111', 'AJX1111', 'RBN1111', 'KEN1111'].map(
	(random) => buildCode('player', random) as PlayerCode
);
const matchCode = (n: number) =>
	buildCode('match', `MAT1111${String(n).padStart(4, 'A').replaceAll('0', 'A')}`) as MatchCode;
const player = (code: string) => ({ code, display_name: 'Sam Example' });

it('asks about no more matches than Yes can name, and Yes names every one it showed', async () => {
	const form = new RecordForm(own);
	form.partner.code = partner;
	form.opponents[0].code = b1;
	form.opponents[1].code = b2;
	form.games[0] = { a: '11', b: '7' };
	const day = form.playedOn;
	/** Another report of the same match, as the API sends it. */
	const dto = (n: number) => ({
		code: matchCode(n),
		my_team: 'A',
		my_decision: 'confirm',
		another_match: false,
		confirmed_by_team: { a: true, b: false },
		created_at: `${day}T10:00:${String(n).padStart(2, '0')}Z`,
		status: 'pending',
		format: 'doubles',
		played_on: day,
		best_of: 1,
		scoring_type: 'side_out',
		game_target: 11,
		win_by: 2,
		score_cap: null,
		team_a: [player(own), player(partner)],
		team_b: [player(b1), player(b2)],
		games: [{ number: 1, team_a: 11, team_b: 7 }],
		event: null,
		club: null,
		sent_by_app: null,
		void_dispute: null,
		viewer_state: 'waiting',
		can_dispute: true,
		can_withdraw_dispute: false,
		rating_change: null
	});
	let reports = 7;
	const posted: { separate_from: string[] }[] = [];
	const api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => 'csrftoken=made-up-token',
		fetch: async (input, init) => {
			const request = new Request(input, init);
			const headers = { 'Content-Type': 'application/json' };
			if (request.method === 'POST') {
				posted.push(await request.json());
				return new Response(JSON.stringify(dto(50)), { status: 201, headers });
			}
			const items = Array.from({ length: reports }, (_, i) => dto(i + 1));
			return new Response(JSON.stringify({ items, count: items.length }), { headers });
		}
	});
	const submit: SubmitFn = (input, player, options) =>
		submitMatch(input, player, { ...options, api });

	// The first send asks about 7, and Yes names them.
	await form.send(submit);
	expect(form.question).toHaveLength(7);
	reports = 17;
	await form.answerAgain(submit);
	expect(form.named).toHaveLength(7);

	// The resend finds 10 more, and the match can name only 3 of them.
	const shown = form.question?.map((match) => match.code) ?? [];
	expect(shown).toHaveLength(MAX_SEPARATE_FROM - 7);

	await form.answerAgain(submit);
	expect(posted).toHaveLength(1);
	expect(posted[0].separate_from).toHaveLength(MAX_SEPARATE_FROM);
	expect(posted[0].separate_from).toEqual(expect.arrayContaining(shown));
});
