/**
 * Your match list is read next to your profile (frontend#865), once, and only for the account and
 * the picks on the page. Made-up players only.
 */
import { flushSync, tick } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type MatchPage, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { matchCache, needsYou, type StateFilter } from '#lib/features/matches/index.js';
// eslint-disable-next-line boundaries/dependencies -- the made-up match the feature's own tests use
import { viewerMatch } from '#lib/features/matches/testing.js';
import { myCode } from '#lib/features/players/index.js';

const reads = vi.hoisted(() => ({
	listMyMatches: vi.fn(),
	listMyVoidDisputes: vi.fn(),
	fetchMyPlayer: vi.fn(),
	fetchPlayerProfile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));
vi.mock('#lib/features/matches/services.js', async (actual) => ({
	...(await actual<object>()),
	listMyMatches: reads.listMyMatches,
	listMyVoidDisputes: reads.listMyVoidDisputes
}));
vi.mock('#lib/features/players/services.js', async (actual) => ({
	...(await actual<object>()),
	fetchMyPlayer: reads.fetchMyPlayer,
	fetchPlayerProfile: reads.fetchPlayerProfile
}));

const { goto } = await import('$app/navigation');
const { default: Page } = await import('./+page.svelte');

const list = reads.listMyMatches;
const profile = reads.fetchPlayerProfile;
const MINE = buildCode('player', '4RWN8TQ') as PlayerCode;
const THEIRS = buildCode('player', '7QK2H9W') as PlayerCode;

const person = (code: string, displayName: string) => ({
	code,
	displayName,
	city: null,
	region: null,
	genderDivision: null,
	age: null,
	picture: null
});
const found = person(MINE, 'Odile Varnum');
const matches = (count: number): MatchPage => ({ items: [viewerMatch({ b: true })], count });
const failure = () => new Error('Made up.');

type Data = { page: number; states: StateFilter[]; format: null; preview: boolean };
const data = (over: Partial<Data> = {}): Data => ({
	page: 1,
	states: [],
	format: null,
	preview: false,
	...over
});
const open = (code: string = MINE, over: Partial<Data> = {}) =>
	render(Page, { params: { code }, data: data(over) } as never);

function signIn(email: string, code: PlayerCode, displayName: string) {
	session.apply({ status: 'signed_in', email });
	myCode.reset();
	myCode.code = code;
	myCode.displayName = displayName;
	myCode.status = 'ready';
}

const range = () => page.getByTestId('range');
const header = (name = 'Odile Varnum') => page.getByRole('heading', { level: 1, name });

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.setOwnerSource(() => (session.email && myCode.code ? session.email : null));
	profile.mockResolvedValue(found);
	list.mockResolvedValue(matches(1));
	reads.listMyVoidDisputes.mockResolvedValue({ items: [], count: 0 });
	signIn('odile@example.com', MINE, 'Odile Varnum');
});

afterEach(async () => {
	await cleanup();
	matchCache.reset();
	needsYou.reset();
	myCode.reset();
	session.reset();
});

it('starts the list before the profile has answered, and no later than its read', async () => {
	const answer = Promise.withResolvers<typeof found>();
	profile.mockReturnValue(answer.promise);
	await open();
	await vi.waitFor(() => expect(profile).toHaveBeenCalledOnce());
	expect(list).toHaveBeenCalledOnce();
	expect(list.mock.invocationCallOrder[0]).toBeLessThan(profile.mock.invocationCallOrder[0]);

	answer.resolve(found);
	await expect.element(range()).toHaveTextContent('1–1 of 1');
	await expect.element(header()).toBeVisible();
	// Showing the list does not read it again.
	expect(list).toHaveBeenCalledOnce();
	expect(profile).toHaveBeenCalledOnce();
});

it('shows the header and the list together', async () => {
	const answer = Promise.withResolvers<MatchPage>();
	list.mockReturnValue(answer.promise);
	await open();
	await expect.element(page.getByText('Loading your matches…')).toBeInTheDocument();
	expect(header().elements()).toHaveLength(0);
	answer.resolve(matches(1));
	await expect.element(range()).toBeVisible();
	await expect.element(header()).toBeVisible();
});

it('shows the profile error when the profile fails, and Try again keeps the list', async () => {
	profile.mockRejectedValueOnce(failure());
	await open();
	await expect.element(page.getByText("Your matches didn't load.")).toBeVisible();
	expect(range().elements()).toHaveLength(0);
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect.element(range()).toHaveTextContent('1–1 of 1');
	expect(profile).toHaveBeenCalledTimes(2);
	expect(list).toHaveBeenCalledOnce();
});

it('reads both again with one Try again when both failed', async () => {
	profile.mockRejectedValueOnce(failure());
	list.mockRejectedValueOnce(failure());
	await open();
	await expect.element(page.getByText("Your matches didn't load.")).toBeVisible();
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect.element(range()).toHaveTextContent('1–1 of 1');
	expect(list).toHaveBeenCalledTimes(2);
});

it("shows the list's own error under the header when only the list fails", async () => {
	list.mockRejectedValueOnce(failure());
	await open();
	await expect.element(header()).toBeVisible();
	await expect.element(page.getByRole('heading', { name: 'Your matches' })).toBeVisible();
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect.element(range()).toHaveTextContent('1–1 of 1');
	// Only the list is read again.
	expect(list).toHaveBeenCalledTimes(2);
	expect(profile).toHaveBeenCalledOnce();
});

it('drops a list that answers after another account signed in', async () => {
	const late = Promise.withResolvers<MatchPage>();
	list.mockReturnValueOnce(late.promise);
	const { rerender } = await open();
	await vi.waitFor(() => expect(list).toHaveBeenCalledOnce());

	// The next account's page, on the same route.
	list.mockResolvedValue(matches(7));
	profile.mockResolvedValue(person(THEIRS, 'Bram Sorrel'));
	signIn('bram@example.com', THEIRS, 'Bram Sorrel');
	flushSync();
	await rerender({ params: { code: THEIRS }, data: data() } as never);
	await expect.element(range()).toHaveTextContent('1–1 of 7');
	late.resolve(matches(3));
	await late.promise;
	await tick();
	await expect.element(range()).toHaveTextContent('1–1 of 7');
	await expect.element(header('Bram Sorrel')).toBeVisible();
});

it('takes the list away at once when the account changes on the open page', async () => {
	reads.fetchMyPlayer.mockReturnValue(new Promise(() => {}));
	const late = Promise.withResolvers<MatchPage>();
	list.mockReturnValueOnce(late.promise);
	await open();
	await vi.waitFor(() => expect(list).toHaveBeenCalledOnce());
	session.apply({ status: 'signed_in', email: 'bram@example.com' });
	myCode.reset();
	flushSync();
	late.resolve(matches(3));
	await late.promise;
	await tick();
	expect(range().elements()).toHaveLength(0);
	expect(page.getByTestId('matches-section').elements()).toHaveLength(0);
	expect(list).toHaveBeenCalledOnce();
});

it('drops the list at a sign out, and reads nothing while it is not confirmed', async () => {
	const late = Promise.withResolvers<MatchPage>();
	list.mockReturnValueOnce(late.promise);
	await open();
	await vi.waitFor(() => expect(list).toHaveBeenCalledOnce());
	session.beginSignOut();
	myCode.reset();
	flushSync();
	late.resolve(matches(3));
	await late.promise;
	await tick();
	expect(range().elements()).toHaveLength(0);
	session.markSignOutUnconfirmed();
	session.endSignOut();
	flushSync();
	await tick();
	expect(list).toHaveBeenCalledOnce();
	expect(reads.fetchMyPlayer).not.toHaveBeenCalled();
	expect(range().elements()).toHaveLength(0);
});

it.each([
	['the page', { page: 2 }, [[], 20]],
	['the status', { states: ['disputed'] as StateFilter[] }, [['disputed'], 0]]
] as const)(
	'reads once more when %s in the address changes, and no profile',
	async (_, over, asked) => {
		const { rerender } = await open();
		await expect.element(range()).toBeVisible();
		await rerender({ params: { code: MINE }, data: data(over as Partial<Data>) } as never);
		await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
		expect(list.mock.lastCall?.slice(0, 2)).toEqual(asked);
		await expect.element(range()).toBeVisible();
		// The same picks in a new object are no new pick.
		await rerender({ params: { code: MINE }, data: data(over as Partial<Data>) } as never);
		await tick();
		expect(list).toHaveBeenCalledTimes(2);
		expect(profile).toHaveBeenCalledOnce();
	}
);

it.each([
	["another player's", THEIRS, false, `/players/${THEIRS}`],
	['your own preview', MINE, true, `/players/${MINE}?preview=1`]
] as const)('never reads your list on %s address, and leaves', async (_, code, preview, target) => {
	await open(code, { preview });
	await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(target, { replaceState: true }));
	expect(list).not.toHaveBeenCalled();
	expect(page.getByTestId('matches-section').elements()).toHaveLength(0);
});
