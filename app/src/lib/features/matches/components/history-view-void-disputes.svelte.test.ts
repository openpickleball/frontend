import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import { STATE_FILTERS, type StateFilter } from '../filter.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import { KIT, TAMSIN, voidedMatch } from '../testing.js';
import HistoryView from './history-view.svelte';

// Matches with the Disputed pill on also lists the matches whose void is disputed, in their own
// section (plan `void-disputes`). The match itself stays voided, so the Disputed list hasn't got it.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listMatches: vi.fn(),
	listMyMatches: vi.fn(),
	listMyVoidDisputes: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));
const mocked = vi.mocked(services);
const list = mocked.listMyVoidDisputes;

const disputedVoid = (random = '7QK2H9WD3NF') =>
	voidedMatch(
		{ open: true, endsOn: '2027-01-11', mine: 'open', canDisputeUntil: null },
		{ code: buildCode('match', random) as MatchCode }
	);
const pageOf = (...items: Match[]) => ({ items, count: items.length });
const failure = () =>
	new AppError({ kind: 'server', status: 500, code: 'server_error', message: 'x', fields: {} });

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	needsYou.reset();
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.listMatches.mockResolvedValue(pageOf());
	mocked.listMyMatches.mockResolvedValue(pageOf());
	list.mockResolvedValue(pageOf());
});
afterEach(() => session.reset());

const open = (states: StateFilter[] = ['disputed'], number = 1) =>
	render(HistoryView, { page: number, states });
const section = page.getByRole('region', { name: 'Disputed voids' });
const rows = section.getByRole('list', { name: 'Disputed voids' }).getByRole('link');

describe('Disputed voids on Matches', () => {
	it('lists them under the matches, and says the matches stay voided', async () => {
		const match = disputedVoid();
		list.mockResolvedValue(pageOf(match));
		await open();
		await expect.element(rows.first()).toHaveAttribute('href', `/matches/${match.code}`);
		await expect
			.element(
				section.getByText(
					/^These matches stay voided while the dispute is open\. For some event matches, the event's organizer can settle it\.$/
				)
			)
			.toBeVisible();
		// Under an empty list of disputed matches too.
		await expect.element(page.getByText('No disputed matches')).toBeVisible();
	});

	it('is on every page of the list, and with another pill on', async () => {
		list.mockResolvedValue(pageOf(disputedVoid()));
		await open(['needs-you', 'disputed'], 2);
		await expect.element(rows.first()).toBeVisible();
	});

	it.each([
		['no pill', []],
		['another pill', ['confirmed']],
		['every pill', STATE_FILTERS.map(({ value }) => value)]
	] as [string, StateFilter[]][])('is not there, nor asked for, with %s on', async (_, states) => {
		list.mockResolvedValue(pageOf(disputedVoid()));
		await open(states);
		await expect.element(page.getByTestId('matches-section')).toBeVisible();
		await expect
			.poll(() => mocked.listMatches.mock.calls.length + mocked.listMyMatches.mock.calls.length)
			.toBeGreaterThan(0);
		await expect.element(section).not.toBeInTheDocument();
		expect(list).not.toHaveBeenCalled();
	});

	it('is not there when there are none', async () => {
		await open();
		await expect.poll(() => list.mock.calls.length).toBe(1);
		await expect.element(page.getByText('No disputed matches')).toBeVisible();
		await expect.element(section).not.toBeInTheDocument();
	});

	it('says they did not load, next to the matches that did, and tries again', async () => {
		list.mockRejectedValueOnce(failure()).mockResolvedValue(pageOf(disputedVoid()));
		await open();
		await expect.element(section.getByRole('alert')).toBeVisible();
		await expect.element(page.getByText('No disputed matches')).toBeVisible();
		await section.getByRole('button', { name: 'Try again' }).click();
		await expect.element(rows.first()).toBeVisible();
	});

	it('pages 20 at a time, without changing the address', async () => {
		const first = Array.from({ length: 20 }, (_, i) =>
			disputedVoid(`7QK2H9WD3${'23456789ABCDEFGHJKMN'[i]}F`)
		);
		list.mockImplementation(async (offset = 0) =>
			offset === 0
				? { items: first, count: 21 }
				: { items: [disputedVoid('X4NC2GHJ9VQ')], count: 21 }
		);
		const before = location.href;
		await open();
		await section.getByRole('button', { name: 'Older' }).click();
		await expect.element(section.getByText('21–21 of 21')).toBeVisible();
		expect(location.href).toBe(before);
	});

	it("drops A's list when B's player is signed in before it comes", async () => {
		const late = Promise.withResolvers<{ items: Match[]; count: number }>();
		list.mockReturnValueOnce(late.promise);
		await open();
		await expect.poll(() => list.mock.calls.length).toBe(1);
		session.apply({ status: 'signed_in', email: 'b@example.com' });
		myCode.code = KIT;
		await expect.poll(() => list.mock.calls.length).toBe(2);
		late.resolve(pageOf(disputedVoid()));
		await new Promise((resolve) => setTimeout(resolve, 50));
		await expect.element(section).not.toBeInTheDocument();
	});
});
