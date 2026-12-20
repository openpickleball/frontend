/** The note on a match reported as another one between the same teams (frontend#783). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import * as sameTeams from '#lib/features/same-teams/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { BEA, TAMSIN, games, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	getMatch: vi.fn()
}));
vi.mock('#lib/features/same-teams/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/same-teams/index.js')>()),
	findEarlierReports: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
const mocked = vi.mocked(services);
const find = vi.mocked(sameTeams.findEarlierReports);

const NOTE =
	'Reported as another match between these teams on this day, not the same one sent twice.';
const code = (last: string) => buildCode('match', `MAT1111AAA${last}`) as MatchCode;
const at = (hour: string) => ({ createdAt: `2026-11-14T${hour}:00:00Z` });
const SECOND = viewerMatch({ b: true }, { code: code('B'), anotherMatch: true, ...at('18') });
const FIRST = viewerMatch({}, { code: code('A'), games: games([11, 6], [8, 11]), ...at('17') });
const LATER = viewerMatch({}, { code: code('C'), games: games([11, 1]), ...at('19') });

/** The page reads each of these as it is here. */
function have(...matches: Match[]) {
	matchCache.rememberAll(matches);
	mocked.getMatch.mockImplementation(async (wanted) => matches.find((m) => m.code === wanted)!);
}

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(null);
	find.mockResolvedValue([]);
});
afterEach(() => session.reset());

describe('a match reported as another one between these teams', () => {
	it('says so above Confirm, with the earlier match and not itself or a later one', async () => {
		have(SECOND);
		find.mockResolvedValue([LATER, SECOND, FIRST]);
		await render(MatchView, { code: SECOND.code });
		const note = page.getByText(NOTE);
		await expect.element(note).toBeVisible();
		const link = page.getByRole('link', { name: /^Earlier match/ });
		await expect.element(link).toHaveTextContent('Earlier match: 11-6, 8-11');
		await expect.element(link).toHaveAttribute('href', `/matches/${FIRST.code}`);
		expect(link.elements()).toHaveLength(1);
		const confirm = page.getByRole('button', { name: 'Confirm score' }).element();
		expect(
			link.element().compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('keeps the note without links when the read fails', async () => {
		have(SECOND);
		find.mockRejectedValue(new Error('No answer.'));
		await render(MatchView, { code: SECOND.code });
		await expect.element(page.getByText(NOTE)).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: /^Earlier match/ }))
			.not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Confirm score' })).toBeVisible();
	});

	it.each<[string, Match]>([
		['an ordinary match', { ...SECOND, anotherMatch: false }],
		["one the viewer's team confirmed", viewerMatch({ a: true }, { anotherMatch: true })],
		['a disputed one', viewerMatch({ b: true }, { anotherMatch: true, status: 'disputed' })],
		['a voided one', viewerMatch({ b: true }, { anotherMatch: true, status: 'voided' })]
	])('says nothing on %s, and reads nothing', async (_, match) => {
		have(match);
		await render(MatchView, { code: match.code });
		await expect.element(page.getByTestId('status-panel')).toBeVisible();
		await expect.element(page.getByText(NOTE)).not.toBeInTheDocument();
		expect(find).not.toHaveBeenCalled();
	});

	it('drops a late answer for the match, and for the account, the page left', async () => {
		const next = { ...SECOND, code: code('D') };
		have(SECOND, next);
		const late = Promise.withResolvers<Match[]>();
		find.mockReturnValueOnce(late.promise);
		const screen = await render(MatchView, { code: SECOND.code });
		await vi.waitFor(() => expect(find).toHaveBeenCalledTimes(1));
		await screen.rerender({ code: next.code });
		await vi.waitFor(() => expect(find).toHaveBeenCalledTimes(2));
		late.resolve([FIRST]);
		await late.promise;
		await expect.element(page.getByText(NOTE)).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: /^Earlier match/ }))
			.not.toBeInTheDocument();

		find.mockResolvedValue([FIRST]);
		myCode.code = BEA;
		matchCache.rememberAll([next]);
		await vi.waitFor(() => expect(find).toHaveBeenCalledTimes(3));
	});
});
