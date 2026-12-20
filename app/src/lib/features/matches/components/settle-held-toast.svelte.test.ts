/**
 * A held match doesn't count, also after its dispute is settled as confirmed (frontend#472). The
 * answer to the settle doesn't say that the match is held, but `GET me/matches/holds` does, so
 * the toast must not say that the match counts when that list has it.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { api, type OpenComponents } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { sampleMatch } from '../testing.js';
import SettleSection from './settle-section.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	resolveDispute: vi.fn()
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });

/** The match as the API sends it once it is confirmed. */
const HELD: OpenComponents['schemas']['MatchOut'] = {
	code: MATCH.code,
	my_team: null,
	my_decision: 'none',
	another_match: false,
	confirmed_by_team: null,
	created_at: MATCH.createdAt,
	status: 'confirmed',
	format: 'doubles',
	played_on: MATCH.playedOn,
	best_of: 3,
	scoring_type: 'side_out',
	game_target: 11,
	win_by: 2,
	score_cap: null,
	team_a: MATCH.teamA.players.map((p) => ({ code: p.code, display_name: p.displayName })),
	team_b: MATCH.teamB.players.map((p) => ({ code: p.code, display_name: p.displayName })),
	games: MATCH.games.map((g) => ({ number: g.number, team_a: g.teamA, team_b: g.teamB })),
	event: EVENT,
	club: null,
	sent_by_app: null,
	void_dispute: null,
	viewer_state: null,
	can_dispute: false,
	can_withdraw_dispute: false
};

beforeEach(() => session.apply({ status: 'signed_in', email: 'manager@example.com' }));
afterEach(() => {
	vi.restoreAllMocks();
	session.reset();
});

it('says that a held match is on hold, not that it counts', async () => {
	vi.spyOn(api.open, 'GET').mockImplementation((async (path: string) => {
		if (path !== '/api/v1/me/matches/holds') throw new Error(`unexpected read of ${path}`);
		return {
			data: { items: [{ match: HELD, vouched: false }], count: 1 },
			response: new Response()
		};
	}) as unknown as typeof api.open.GET);
	vi.mocked(services.resolveDispute).mockResolvedValue({ ...MATCH, status: 'confirmed' });

	await render(SettleSection, { code: MATCH.code, onconflict: () => {} });
	await page.getByRole('button', { name: 'Confirm or void' }).click();
	const dialog = page.getByRole('dialog', { name: 'Settle this dispute' });
	await dialog.getByRole('radio', { name: /Confirm the score/ }).click();
	await dialog.getByRole('textbox', { name: 'Reason' }).fill('Checked the score sheet.');
	await dialog.getByRole('button', { name: 'Settle the dispute' }).click();

	await vi.waitFor(() => expect(toast).toHaveBeenCalled());
	expect(vi.mocked(toast).mock.calls).toEqual([
		["Dispute settled. The match is on hold, so it doesn't count yet. See Held matches."]
	]);
});
