/**
 * A backend error on a game goes once a setting that decides the score changes (frontend#571).
 * Made-up players.
 */
import { describe, expect, it } from 'vitest';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { RecordForm } from './form.svelte.js';

const own = buildCode('player', 'AAAA111') as PlayerCode;
const other = buildCode('player', 'BBBB111') as PlayerCode;
const MESSAGE = 'The backend refused this game.';

/** Two games the rules here accept, and a backend error on the first. */
function refused() {
	const form = new RecordForm(own);
	form.restore({
		format: 'singles',
		playedOn: '2026-05-01',
		gameTarget: 11,
		scoringType: 'side_out',
		winBy: 2,
		scoreCap: '',
		partner: { code: null, name: '' },
		opponents: [
			{ code: other, name: 'Robin Example' },
			{ code: null, name: '' }
		],
		games: [
			{ a: '11', b: '5' },
			{ a: '11', b: '6' }
		]
	});
	form.showServerErrors({ 'games.0': [MESSAGE] });
	expect(form.errors['games.0']).toEqual([MESSAGE]);
	return form;
}

describe('a backend error on a game', () => {
	it.each([
		['score cap', (form: RecordForm) => (form.scoreCap = '15')],
		['win by', (form: RecordForm) => (form.winBy = 1)],
		['game target', (form: RecordForm) => (form.gameTarget = 15)]
	])('goes when the %s changes', (_, change) => {
		const form = refused();
		change(form);
		expect(form.serverErrors).toEqual({});
	});

	it('goes for a key inside the game too', () => {
		const form = refused();
		form.showServerErrors({ 'games.0.team_a': [MESSAGE] });
		form.scoreCap = '15';
		expect(form.serverErrors).toEqual({});
	});
});
