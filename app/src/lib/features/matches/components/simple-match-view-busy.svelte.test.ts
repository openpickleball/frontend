/**
 * While an action is out on a Simple step, the step's other buttons do nothing, and the answer
 * shows on the step it was pressed on, or where the player went (frontend#760).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import * as recordMatch from '#lib/features/record-match/index.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import { back, fakePage, gotos, startAt } from '../simple-check-history.svelte.js';
import { signInTamsin, toCheck } from '../simple-check-testing.js';
import { DISPUTE_USED } from '../status.js';
import SimpleMatchView from './simple-match-view.svelte';

vi.mock('#lib/features/record-match/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/record-match/index.js')>()),
	correctMatch: vi.fn()
}));
const correctMatch = vi.mocked(recordMatch.correctMatch);

const notFound = () =>
	new AppError({
		kind: 'not_found',
		status: 404,
		code: 'not_found',
		message: 'Not found.',
		fields: {}
	});

// The services, the router and the page state are stand-ins (`simple-check-history`).
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	confirmMatch: vi.fn(),
	disputeMatch: vi.fn(),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn()
}));
vi.mock('$app/navigation', async () => ({
	goto: (await import('../simple-check-history.svelte.js')).fakeGoto
}));
vi.mock('$app/state', async () => ({
	page: (await import('../simple-check-history.svelte.js')).fakePage
}));
vi.mock('../step-back.js', async () => ({
	stepBack: (await import('../simple-check-history.svelte.js')).back
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
const mocked = vi.mocked(services);

function have(...matches: Match[]) {
	mocked.getMatch.mockImplementation(async (code) => {
		const found = matches.find((m) => m.code === code);
		if (!found) throw notFound();
		return found;
	});
}

beforeEach(() => {
	vi.resetAllMocks();
	signInTamsin();
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(null);
	mocked.findOrganizerVoidDispute.mockResolvedValue(null);
	vi.spyOn(needsYou, 'refresh').mockResolvedValue();
	vi.spyOn(needsYou, 'read').mockResolvedValue([]);
});

afterEach(() => {
	session.reset();
	vi.restoreAllMocks();
});

const h1 = (name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const button = (name: string) => page.getByRole('button', { name, exact: true });

const offline = () =>
	new AppError({ kind: 'network', status: 0, code: 'network', message: 'Offline.', fields: {} });

const validation = (fields: Record<string, string[]>) =>
	new AppError({ kind: 'validation', status: 422, code: 'invalid', message: 'Invalid.', fields });

async function open(match: Match) {
	have(match);
	startAt(match.code);
	await render(SimpleMatchView, { code: match.code });
	await expect.element(h1('Is this score right?')).toBeVisible();
}

async function toDispute(match: Match) {
	await open(match);
	await button('No, something is wrong').click();
	await button('The match did not happen, or the players are wrong').click();
	await expect.element(h1('Say this match is wrong?')).toBeVisible();
}

async function toSend(match: Match) {
	await open(match);
	await button('No, something is wrong').click();
	await button('The score is wrong').click();
	await button('Check the new score').click();
	await expect.element(h1('Send the right score?')).toBeVisible();
}

describe('the other buttons while an action is out', () => {
	it('holds No on the check page while a confirm is out, and shows the refusal there', async () => {
		const answer = Promise.withResolvers<Match>();
		mocked.confirmMatch.mockReturnValue(answer.promise);
		await open(toCheck());
		await button('Yes, the score is right').click();
		const no = button('No, something is wrong');
		await expect.element(no).toHaveAttribute('aria-disabled', 'true');
		// The browser test's click waits for an enabled button; a real tap reaches this one.
		(no.element() as HTMLElement).click();
		expect(fakePage.state.simpleCheck).toBeUndefined();
		answer.reject(offline());
		await expect.element(page.getByRole('alert')).toBeVisible();
		await expect.element(h1('Is this score right?')).toBeVisible();
	});

	it('holds No, keep the match while a dispute is out, and shows the refusal on the step', async () => {
		const answer = Promise.withResolvers<Match>();
		mocked.disputeMatch.mockReturnValue(answer.promise);
		await toDispute(toCheck());
		await button('Yes, say the match is wrong').click();
		const keep = button('No, keep the match');
		await expect.element(keep).toHaveAttribute('aria-disabled', 'true');
		// The browser test's click waits for an enabled button; a real tap reaches this one.
		(keep.element() as HTMLElement).click();
		expect(fakePage.state.simpleCheck).toBe('dispute');
		answer.reject(offline());
		await expect.element(page.getByRole('alert')).toBeVisible();
		await expect.element(h1('Say this match is wrong?')).toBeVisible();
	});

	it('holds No, change it again while a send is out, and goes back to the fix once on a 422', async () => {
		const answer = Promise.withResolvers<never>();
		correctMatch.mockReturnValue(answer.promise);
		await toSend(toCheck());
		await button('Yes, send the right score').click();
		const again = button('No, change it again');
		await expect.element(again).toHaveAttribute('aria-disabled', 'true');
		// The browser test's click waits for an enabled button; a real tap reaches this one.
		(again.element() as HTMLElement).click();
		expect(fakePage.state.simpleCheck).toBe('fix-ask');
		answer.reject(validation({ 'games.1': ['Game 2: a score is wrong.'] }));
		await expect.element(h1('What was the right score?')).toBeVisible();
		await expect.element(page.getByText('Game 2: a score is wrong.')).toBeVisible();
		expect(fakePage.state.simpleCheck).toBe('fix');
	});
});

describe('where a refusal shows', () => {
	it('says the player disputed once already on the dispute step', async () => {
		const match = toCheck();
		mocked.disputeMatch.mockResolvedValue({ ...match, canDispute: false });
		await toDispute(match);
		await button('Yes, say the match is wrong').click();
		await expect.element(page.getByRole('alert')).toHaveTextContent(DISPUTE_USED);
		await expect.element(h1('Say this match is wrong?')).toBeVisible();
	});

	it('shows a refusal on the step the back button went to during the action', async () => {
		const answer = Promise.withResolvers<Match>();
		mocked.disputeMatch.mockReturnValue(answer.promise);
		await toDispute(toCheck());
		await button('Yes, say the match is wrong').click();
		back();
		answer.reject(offline());
		await expect.element(h1('What is wrong?')).toBeVisible();
		await expect.element(page.getByRole('alert')).toBeVisible();
		expect(gotos.filter((g) => g.opts.replace).length).toBe(0);
	});
});
