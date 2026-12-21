/**
 * The backend puts a correction on hold when another match has the same teams and date
 * (frontend#472). The answer to the correction doesn't say so, but `GET me/matches/holds` does, so
 * the toast must not say that the corrected match counts when that list has it.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { api, type OpenComponents } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, sampleMatch } from '../testing.js';
import SettleView from './settle-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn()
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });
const CORRECTED = sampleMatch({
	code: buildCode('match', 'X4NC2GHJ9VQ') as MatchCode,
	status: 'confirmed',
	event: EVENT
});

/** The correction as the API sends it. */
const HELD: OpenComponents['schemas']['MatchOut'] = {
	code: CORRECTED.code,
	my_team: null,
	my_decision: 'none',
	another_match: false,
	confirmed_by_team: null,
	created_at: CORRECTED.createdAt,
	status: 'confirmed',
	format: 'doubles',
	played_on: CORRECTED.playedOn,
	best_of: 3,
	scoring_type: 'side_out',
	game_target: 11,
	win_by: 2,
	score_cap: null,
	team_a: CORRECTED.teamA.players.map((p) => ({ code: p.code, display_name: p.displayName })),
	team_b: CORRECTED.teamB.players.map((p) => ({ code: p.code, display_name: p.displayName })),
	games: CORRECTED.games.map((g) => ({ number: g.number, team_a: g.teamA, team_b: g.teamB })),
	event: EVENT,
	club: null,
	sent_by_app: null,
	void_dispute: null,
	viewer_state: null,
	can_dispute: false,
	can_withdraw_dispute: false
};

beforeEach(() => {
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [
		{
			organizer: EVENT.organizer,
			name: 'Test Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
	myCode.code = KIT;
	myCode.status = 'ready';
	vi.mocked(services.findOrganizerDispute).mockResolvedValue(MATCH);
});
afterEach(() => {
	vi.restoreAllMocks();
	session.reset();
});

it('says that a held correction is on hold, not that it counts', async () => {
	const read = api.open.GET;
	vi.spyOn(api.open, 'GET').mockImplementation(((path: string, ...rest: unknown[]) =>
		path === '/api/v1/me/matches/holds'
			? Promise.resolve({
					data: { items: [{ match: HELD, vouched: false }], count: 1 },
					response: new Response()
				})
			: (read as (...args: unknown[]) => unknown)(path, ...rest)) as unknown as typeof read);

	await render(SettleView, { code: MATCH.code, settle: async () => ({ match: CORRECTED }) });
	await page.getByRole('textbox', { name: 'Reason' }).fill('Checked the sheet.');
	await page.getByRole('button', { name: 'Save the correction' }).click();

	await vi.waitFor(() => expect(toast).toHaveBeenCalled());
	expect(vi.mocked(toast).mock.calls).toEqual([
		["Correction saved. The corrected match is on hold, so it doesn't count yet. See Held matches."]
	]);
});
