/**
 * A backend older than `v0.1.3` sends a match without `win_by` and `score_cap`, though the types say
 * both are always there (frontend#571). Made-up players.
 */
import { expect, it } from 'vitest';
import type { components } from '../api/generated/open';
import { buildCode } from './codes';
import { toMatch } from './mappers';

const older = {
	code: buildCode('match', 'MAT11111111'),
	my_team: null,
	my_decision: 'none',
	confirmed_by_team: null,
	created_at: '2026-06-01T18:00:00Z',
	status: 'pending',
	format: 'singles',
	played_on: '2026-06-01',
	best_of: 1,
	scoring_type: 'side_out',
	game_target: 11,
	team_a: [{ code: buildCode('player', 'AAAA111'), display_name: 'Sam Example' }],
	team_b: [{ code: buildCode('player', 'BBBB111'), display_name: 'Robin Example' }],
	games: [{ number: 1, team_a: 11, team_b: 5 }],
	event: null,
	club: null,
	viewer_state: null
} as unknown as components['schemas']['MatchOut'];

it('reads a match from an older backend as win by 2 with no cap', () => {
	const match = toMatch(older);
	expect(match.winBy).toBe(2);
	expect(match.scoreCap).toBeNull();
});

it('reads a match from an older backend as one the player can neither dispute nor withdraw from', () => {
	const match = toMatch({ ...older, my_team: 'A', my_decision: 'dispute', status: 'disputed' });
	expect(match.canDispute).toBe(false);
	expect(match.canWithdrawDispute).toBe(false);
});

it('reads a match from an older backend as one no app sent', () => {
	expect(toMatch(older).sentByApp).toBeNull();
});

it('reads a match from an older backend as one with no void dispute', () => {
	expect(toMatch({ ...older, status: 'voided' }).voidDispute).toBeNull();
});

it('reads a match from an older backend as one nobody called another match', () => {
	expect(toMatch(older).anotherMatch).toBe(false);
});
