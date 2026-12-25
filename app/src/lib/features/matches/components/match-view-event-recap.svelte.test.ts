import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { TAMSIN, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// The way from your own match to its event's recap (frontend#915): only on a confirmed match with an
// event that you played in, and only once the backend says that the recap is ready. Each test that
// shows nothing differs in one thing from the first. Made-up event and counts.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	confirmMatch: vi.fn(),
	findHold: vi.fn(),
	getMatch: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const PLAYED = { a: true, b: true, decision: 'confirm' } as const;
const confirmed = viewerMatch(PLAYED, { status: 'confirmed', event: EVENT, ratingChange: null });

const recap = (state: string) => ({
	event: { code: EVENT.code, name: EVENT.name },
	state,
	minimum: 2,
	needed: 0,
	matches_played: 4,
	days_played: 1,
	best_win_streak: 2,
	close_games: { won: 1, lost: 1 },
	partner: null
});

let reads: string[];
let answer: () => Response;

beforeEach(() => {
	vi.resetAllMocks();
	reads = [];
	answer = () => Response.json(recap('ready'));
	vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
		const url = new URL(input instanceof Request ? input.url : String(input), location.href);
		if (!url.pathname.includes('/insights/recap')) return Response.json({}, { status: 500 });
		reads.push(url.pathname);
		return answer();
	});
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
});
afterEach(async () => {
	await cleanup();
	session.reset();
	vi.unstubAllGlobals();
});

const section = () => page.getByRole('region', { name: 'Event recap', exact: true });
const PATH = `/api/v1/me/insights/recap/events/${EVENT.code}`;

async function open(match: Match) {
	mocked.getMatch.mockResolvedValue(match);
	await render(MatchView, { code: match.code });
	await expect.element(page.getByRole('region', { name: 'Details' })).toBeVisible();
}
/** Time for a read or an answer that must not be there. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

it('links to the recap last on the page, after one read', async () => {
	await open(confirmed);
	await expect
		.element(section())
		.toMatchTextContent('Your matches at Test Winter League, in numbers.');
	await expect
		.element(section().getByRole('link', { name: 'See your event recap' }))
		.toHaveAttribute('href', `/players/${TAMSIN}/insights/recap/events/${EVENT.code}`);
	expect(page.getByRole('region').elements().at(-1)).toBe(section().element());
	expect(page.getByRole('region', { name: 'Event organizer' }).elements()).toHaveLength(1);
	await settle();
	expect(reads).toEqual([PATH]);
});

it.each([
	['is not confirmed', { ...confirmed, status: 'pending' }],
	['is disputed', { ...confirmed, status: 'disputed' }],
	['is voided', { ...confirmed, status: 'voided' }],
	['has no event', { ...confirmed, event: null }],
	['is one you did not play in', { ...confirmed, viewerSide: null }]
] as [string, Match][])('asks for nothing when the match %s', async (_, match) => {
	await open(match);
	await settle();
	expect(section().elements()).toHaveLength(0);
	expect(reads).toEqual([]);
});

it.each([
	['is sparse', () => Response.json(recap('sparse'))],
	[
		'is not there',
		() => Response.json({ code: 'not_found', message: 'No.', errors: [] }, { status: 404 })
	],
	['fails', () => Response.json({ code: 'x', message: 'No.', errors: [] }, { status: 500 })]
])('shows nothing when the recap %s', async (_, with_) => {
	answer = with_;
	await open(confirmed);
	await expect.poll(() => reads).toEqual([PATH]);
	await settle();
	expect(section().elements()).toHaveLength(0);
});

it('asks once the player confirms the match', async () => {
	await open(viewerMatch({ b: true }, { event: EVENT, ratingChange: null }));
	await settle();
	expect(reads).toEqual([]);
	mocked.confirmMatch.mockResolvedValue(confirmed);
	mocked.getMatch.mockResolvedValue(confirmed);
	await page.getByRole('button', { name: 'Confirm score' }).click();
	await expect.element(section()).toBeVisible();
	expect(reads).toEqual([PATH]);
});
