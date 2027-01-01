/**
 * The player's clubs on Simple Home (frontend#993): a large link for each, right after Find a
 * player, and nothing at all with no club. Made-up clubs, players and ratings only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { PlayerCode } from '#lib/domain/index.js';
import { MyClubs } from '#lib/features/clubs/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import SimpleHome from './simple-home.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

type Clubs = MyClubs['clubs'];
const club = (n: number, name: string, home_club = false): Clubs[number] => ({
	club: `C-TEST-000${n}`,
	name,
	city: 'Fenwater',
	region: 'North Fen',
	picture: null,
	home_club
});
const OSIER = club(1, 'Osier Lane Club', true);
const ALDER = club(2, 'Alder Court');

const failure = (kind: AppError['kind'], code = 'x') =>
	new AppError({ kind, status: 500, code, message: 'x', fields: {} });
const UNREACHED = "We can't load your clubs right now. Check your connection and try again.";

/** Simple Home. Each answer is a list of clubs, one to come, or a failure to throw. */
async function open(...answers: (Clubs | Promise<Clubs> | Error)[]) {
	const read = vi.fn(async () => {
		const answer = answers.shift();
		if (answer instanceof Error) throw answer;
		return answer ?? [];
	});
	const clubs = new MyClubs(read);
	const screen = await render(SimpleHome, {
		ratings: new MyRatings(async () => null),
		clubs,
		waiting: { status: 'ready', count: 0, matches: [] },
		keptDraft: () => false
	});
	return { clubs, read, screen };
}

const link = (name: string | RegExp) => page.getByRole('link', { name });
const tryAgain = page.getByRole('button', { name: 'Try again', exact: true });
const loading = page.getByText('Loading your ratings…', { exact: true });
const clubLinks = () => [...document.querySelectorAll<HTMLElement>('a[href^="/clubs/"]')];
/** What the large buttons and links say, in order. */
const tasks = () =>
	[...document.querySelectorAll<HTMLElement>('a, button')].map((one) =>
		one.innerText.replace(/\s+/g, ' ').trim()
	);

beforeEach(() => {
	myCode.status = 'ready';
	myCode.code = 'P-TEST-0001' as PlayerCode;
	myCode.firstName = 'Wren';
});
afterEach(async () => {
	await cleanup();
	myCode.reset();
});

describe('The clubs on Simple Home', () => {
	it('are large links after Find a player and before Get help, in the order sent', async () => {
		await open([OSIER, ALDER]);
		await expect.element(link('Get help')).toBeVisible();
		expect(tasks()).toEqual([
			'Record a match',
			'Find a player',
			'Osier Lane Club Your home club',
			'Alder Court Your club',
			'Get help',
			'Use the standard view'
		]);
		expect(clubLinks().map((one) => one.getAttribute('href'))).toEqual([
			'/clubs/C-TEST-0001',
			'/clubs/C-TEST-0002'
		]);
		for (const one of clubLinks()) expect(one.classList).toContain('min-h-16');
	});

	it('leave one filled button on the page', async () => {
		await open([OSIER, ALDER]);
		await expect.element(link('Record a match')).toBeVisible();
		const filled = [...document.querySelectorAll('a, button')].filter((one) =>
			one.classList.contains('bg-secondary')
		);
		expect(filled.map((one) => one.textContent?.trim())).toEqual(['Record a match']);
	});

	it('show nothing with no club', async () => {
		await open([]);
		await expect.element(link('Get help')).toBeVisible();
		expect(document.body.textContent).not.toMatch(/club/i);
	});

	it('hold the page until they are in, and the ratings', async () => {
		const answer = Promise.withResolvers<Clubs>();
		await open(answer.promise);
		await expect.element(loading).toBeVisible();
		expect(link('Record a match').elements()).toHaveLength(0);
		expect(page.getByText(/You don't have a rating yet/).elements()).toHaveLength(0);
		answer.resolve([OSIER]);
		await expect.element(link(/^Osier Lane Club/)).toBeVisible();
		expect(loading.elements()).toHaveLength(0);
	});

	it('wait for the ratings too', async () => {
		const ratings = Promise.withResolvers<null>();
		const clubs = new MyClubs(async () => [OSIER]);
		await render(SimpleHome, {
			ratings: new MyRatings(() => ratings.promise),
			clubs,
			waiting: { status: 'ready', count: 0, matches: [] },
			keptDraft: () => false
		});
		await expect.poll(() => clubs.status).toBe('ready');
		await expect.element(loading).toBeVisible();
		expect(clubLinks()).toHaveLength(0);
		ratings.resolve(null);
		await expect.element(link(/^Osier Lane Club/)).toBeVisible();
	});
});

describe('The clubs on Simple Home after a failed read', () => {
	it('say so where the links would be, and keep the rest', async () => {
		await open(failure('network'));
		await expect.element(page.getByRole('alert')).toHaveTextContent(UNREACHED);
		expect(tasks()).toEqual([
			'Record a match',
			'Find a player',
			'Try again',
			'Get help',
			'Use the standard view'
		]);
	});

	it('name the updated terms when they held the read', async () => {
		const held = new AppError({
			kind: 'forbidden',
			status: 403,
			code: 'agreements_required',
			message: 'x',
			fields: {}
		});
		await open(held);
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Accept the updated terms at the top of the page, then try again.');
	});

	it('keep the message and a busy button while Try again reads, then focus the first club', async () => {
		const answer = Promise.withResolvers<Clubs>();
		const { read } = await open(failure('network'), answer.promise);
		await tryAgain.click();
		await expect.element(tryAgain).toHaveAttribute('aria-busy', 'true');
		await expect.element(page.getByRole('alert')).toHaveTextContent(UNREACHED);
		expect(loading.elements()).toHaveLength(0);
		(tryAgain.element() as HTMLElement).click();
		expect(read).toHaveBeenCalledTimes(2);
		answer.resolve([OSIER, ALDER]);
		await expect.element(link(/^Osier Lane Club/)).toHaveFocus();
		expect(tryAgain.elements()).toHaveLength(0);
	});

	it('put focus on the title when there are no clubs after all', async () => {
		await open(failure('network'), []);
		await tryAgain.click();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
		expect(tryAgain.elements()).toHaveLength(0);
	});

	it('keep focus on the button when it failed again', async () => {
		await open(failure('network'), failure('throttled'));
		await tryAgain.click();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent(
				"We can't load your clubs right now. Too many requests in a short time. Wait a minute, then try again."
			);
		await expect.element(tryAgain).toHaveAttribute('aria-busy', 'false');
		await expect.element(tryAgain).toHaveFocus();
	});

	it('move no focus once the page went away', async () => {
		const answer = Promise.withResolvers<Clubs>();
		const { screen } = await open(failure('network'), answer.promise);
		await tryAgain.click();
		await screen.unmount();
		const title = document.createElement('h1');
		title.tabIndex = -1;
		document.body.append(title);
		answer.resolve([OSIER]);
		await new Promise((done) => setTimeout(done));
		expect(document.activeElement).toBe(document.body);
		title.remove();
	});

	it('leave focus where the player moved it', async () => {
		const answer = Promise.withResolvers<Clubs>();
		await open(failure('network'), answer.promise);
		await tryAgain.click();
		(link('Get help').element() as HTMLElement).focus();
		answer.resolve([OSIER]);
		await expect.element(link(/^Osier Lane Club/)).toBeVisible();
		await expect.element(link('Get help')).toHaveFocus();
	});
});
