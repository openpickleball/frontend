/**
 * The organizer area's "Held matches" (plan `organizer-held-matches`, criteria 1, 3 and 4): the
 * held matches of the member's Events, under its two lists of disputes, and their tags.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, sampleMatch, voidedMatch } from '../testing.js';
import MatchView from './match-view.svelte';
import OrganizerDisputes from './organizer-disputes.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	getMatch: vi.fn(),
	listOrganizerDisputes: vi.fn(),
	listOrganizerHolds: vi.fn(),
	listOrganizerVoidDisputes: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const held = (last: string, overrides: Partial<Match> = {}) =>
	sampleMatch({
		code: buildCode('match', `7QK2H9WD3N${last}`) as MatchCode,
		status: 'confirmed',
		event: EVENT,
		...overrides
	});
const NONE = { items: [], count: 0 };
const failure = new AppError({
	kind: 'server',
	status: 500,
	code: 'server_error',
	message: 'x',
	fields: {}
});

const INTRO =
	'Each of these has the same teams and date as another match, but other scores. None of them counts before both matches are vouched for. Open a match to see what it needs.';
const section = page.getByRole('region', { name: 'Held matches' });
const rows = section.getByRole('list', { name: 'Held matches' }).getByRole('link');

/** What the list does: the matches and their holds go in the cache. */
function holds(...listed: [Match, boolean][]) {
	mocked.listOrganizerHolds.mockImplementation(async () => {
		matchCache.rememberHolds(listed.map(([match, vouched]) => ({ match, vouched })));
		return { items: listed.map(([match]) => match), count: listed.length };
	});
}

beforeEach(() => {
	vi.resetAllMocks();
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
	mocked.listOrganizerDisputes.mockResolvedValue(NONE);
	mocked.listOrganizerVoidDisputes.mockResolvedValue(NONE);
	mocked.listOrganizerHolds.mockResolvedValue(NONE);
});
afterEach(() => session.reset());

describe('Held matches', () => {
	it('lists each match with a link to its page and a tag for where its vouch stands', async () => {
		holds([held('A'), false], [held('B'), true], [held('C', { status: 'disputed' }), false]);
		await render(OrganizerDisputes);
		await expect.element(section.getByText(INTRO)).toBeVisible();
		await expect.element(rows.nth(0)).toHaveAttribute('href', `/matches/${held('A').code}`);
		await expect.element(rows.nth(0)).toHaveAccessibleName(/ Needs your vouch\.$/);
		await expect.element(rows.nth(1)).toHaveAccessibleName(/ On hold\.$/);
		await expect.element(rows.nth(2)).toHaveAccessibleName(/ Disputed\.$/);
		await expect
			.element(rows.nth(0).getByTestId('match-tags'))
			.toHaveTextContent('Needs your vouch');
		await expect.element(rows.nth(1).getByTestId('match-tags')).toHaveTextContent('On hold');
	});

	it('comes after the two lists of disputes', async () => {
		mocked.listOrganizerVoidDisputes.mockResolvedValue({
			items: [voidedMatch({ open: true }, { event: EVENT })],
			count: 1
		});
		holds([held('A'), false]);
		await render(OrganizerDisputes);
		await expect.element(section).toBeVisible();
		await expect
			.poll(() => [...document.querySelectorAll('h2')].map((h) => h.textContent?.trim()))
			.toEqual([
				'Disputes to settle',
				'No disputes to settle',
				'Disputed voids to settle',
				'Held matches'
			]);
	});

	it('is not there with no held match', async () => {
		await render(OrganizerDisputes);
		await expect.element(page.getByText('No disputes to settle')).toBeVisible();
		await vi.waitFor(() => expect(mocked.listOrganizerHolds).toHaveBeenCalledWith(0));
		await expect.element(section).not.toBeInTheDocument();
	});

	it('is there when the list did not load, with Try again', async () => {
		mocked.listOrganizerHolds.mockRejectedValueOnce(failure);
		await render(OrganizerDisputes);
		await expect.element(section.getByRole('alert')).toBeVisible();
		await expect.element(section.getByText(INTRO)).not.toBeInTheDocument();
		holds([held('A'), false]);
		await section.getByRole('button', { name: 'Try again' }).click();
		await expect.element(rows).toHaveLength(1);
	});

	it.each([
		['two-factor is off', () => (session.mfaEnrolled = false)],
		['the account is no member', () => (session.organizers = [])]
	])('is not there, and asks for nothing, when %s', async (_, setUp) => {
		setUp();
		holds([held('A'), false]);
		await render(OrganizerDisputes);
		await new Promise((done) => setTimeout(done, 50));
		await expect.element(section).not.toBeInTheDocument();
		expect(mocked.listOrganizerHolds).not.toHaveBeenCalled();
	});

	it('pages 20 at a time with Newer and Older, in the page', async () => {
		const first = Array.from('0123456789ABCDEFGHJK', (last) => held(last));
		const older = Promise.withResolvers<{ items: Match[]; count: number }>();
		mocked.listOrganizerHolds
			.mockResolvedValueOnce({ items: first, count: 21 })
			.mockReturnValueOnce(older.promise);
		const before = location.href;
		await render(OrganizerDisputes);
		const pages = section.getByRole('navigation', { name: 'Held match pages' });
		await expect.element(pages.getByText('1–20 of 21')).toBeVisible();
		await pages.getByRole('button', { name: 'Older' }).click();
		await expect.element(section.getByText('Loading held matches…')).toBeVisible();
		older.resolve({ items: [held('M')], count: 21 });
		await expect.element(pages.getByText('21–21 of 21')).toBeVisible();
		expect(mocked.listOrganizerHolds).toHaveBeenLastCalledWith(20);
		expect(location.href).toBe(before);
	});

	it('says that a page past the end has no held matches, and goes back', async () => {
		const first = Array.from('0123456789ABCDEFGHJK', (last) => held(last));
		mocked.listOrganizerHolds
			.mockResolvedValueOnce({ items: first, count: 21 })
			.mockResolvedValueOnce({ items: [], count: 20 })
			.mockResolvedValueOnce({ items: first, count: 20 });
		await render(OrganizerDisputes);
		await section.getByRole('button', { name: 'Older' }).click();
		await expect.element(section.getByText('There are no held matches on this page')).toBeVisible();
		await section.getByRole('button', { name: 'Back to the newest' }).click();
		await expect.element(rows.first()).toBeVisible();
	});
});

describe("a held match's page, for a member who did not play", () => {
	it.each([
		[false, 'Needs your vouch'],
		[true, 'On hold']
	])('has the same tag as the row (vouched: %s)', async (vouched, label) => {
		const match = held('A');
		mocked.getMatch.mockRejectedValue(
			new AppError({ kind: 'not_found', status: 404, code: 'x', message: 'No.', fields: {} })
		);
		mocked.findHold.mockImplementation(async () => {
			matchCache.rememberHolds([{ match, vouched }]);
			return { match, vouched };
		});
		await render(MatchView, { code: match.code });
		await expect.element(page.getByTestId('match-tags')).toHaveTextContent(label);
		await expect.element(page.getByTestId('match-tags')).not.toHaveTextContent('Confirmed');
	});
});
