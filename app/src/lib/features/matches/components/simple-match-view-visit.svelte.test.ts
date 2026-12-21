/**
 * The Simple score check belongs to one account and to the newest read or action (frontend#760):
 * another account never sees or sends the last one's check, and an older read never undoes an
 * action's answer.
 */
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import { fakePage, startAt } from '../simple-check-history.svelte.js';
import { signInTamsin, toCheck } from '../simple-check-testing.js';
import { BEA, viewerMatch } from '../testing.js';
import SimpleMatchView from './simple-match-view.svelte';

const notFound = () =>
	new AppError({
		kind: 'not_found',
		status: 404,
		code: 'not_found',
		message: 'Not found.',
		fields: {}
	});

const serverError = () =>
	new AppError({ kind: 'server', status: 500, code: 'server', message: 'Oops.', fields: {} });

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
	vi.spyOn(needsYou, 'read').mockResolvedValue([toCheck()]);
});

afterEach(() => {
	session.reset();
	vi.restoreAllMocks();
});

const h1 = (name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const button = (name: string) => page.getByRole('button', { name, exact: true });

const confirmed = (match: Match): Match => ({
	...match,
	status: 'confirmed',
	viewerState: 'confirmed',
	viewerDecision: 'confirm',
	confirmedBySide: { a: true, b: true },
	canDispute: true
});

/** Another account signs in on the same tab, as the root layout resets the app for it. */
function signInBea() {
	session.apply({ status: 'signed_in', email: 'bea@example.com' });
	matchCache.reset();
	needsYou.reset();
	myCode.reset();
	myCode.code = BEA;
	myCode.status = 'ready';
}

/** The same match from Bea's side, on the other team, with her check still to make. */
const forBea = (match: Match): Match =>
	viewerMatch(
		{ a: true },
		{
			...match,
			viewerSide: 'b',
			confirmedBySide: { a: true, b: false },
			viewerState: 'needs-you',
			viewerDecision: 'none'
		}
	);

const settle = () => new Promise((done) => setTimeout(done, 100));

async function open(match: Match) {
	have(match);
	startAt(match.code);
	await render(SimpleMatchView, { code: match.code });
	await expect.element(h1('Is this score right?')).toBeVisible();
}

describe('another account signs in on the page', () => {
	it('drops the last account check of the match while the new read is out', async () => {
		const match = toCheck();
		await open(match);
		mocked.getMatch.mockReturnValue(new Promise(() => {}));
		signInBea();
		await settle();
		await expect.element(page.getByText('You and Oren Quill')).not.toBeInTheDocument();
		await expect.element(button('Yes, the score is right')).not.toBeInTheDocument();
	});

	it('drops the last account ending and next match', async () => {
		const match = toCheck();
		mocked.confirmMatch.mockResolvedValue(confirmed(match));
		await open(match);
		await button('Yes, the score is right').click();
		await expect.element(h1('Thank you. The score is confirmed.')).toBeVisible();
		have();
		signInBea();
		await expect.element(h1("We couldn't find this match")).toBeVisible();
		await expect.element(h1('Thank you. The score is confirmed.')).not.toBeInTheDocument();
	});

	it('never offers the last account correction to send', async () => {
		const match = toCheck();
		await open(match);
		await button('No, something is wrong').click();
		await button('The score is wrong').click();
		await button('Check the new score').click();
		await expect.element(h1('Send the right score?')).toBeVisible();
		have(forBea(match));
		signInBea();
		await expect.element(h1('Is this score right?')).toBeVisible();
		await expect.element(h1('Send the right score?')).not.toBeInTheDocument();
		expect(fakePage.state.simpleCheck).toBe('fix-ask');
	});
});

describe('a read and an action at once', () => {
	it('never takes back a confirm with a first read that answers after it', async () => {
		const match = toCheck();
		matchCache.remember(match);
		const first = Promise.withResolvers<Match>();
		mocked.getMatch.mockReturnValue(first.promise);
		mocked.confirmMatch.mockResolvedValue(confirmed(match));
		startAt(match.code);
		await render(SimpleMatchView, { code: match.code });
		await button('Yes, the score is right').click();
		await expect.element(h1('Thank you. The score is confirmed.')).toBeVisible();
		first.resolve(match);
		// Wait for the stale read itself, not a timer: the page's own wait on it was queued first,
		// so once this one is done and the page has flushed, the read has been dealt with.
		await Promise.allSettled([first.promise]);
		await tick();
		expect(matchCache.get(match.code)?.status).toBe('confirmed');
		await expect.element(h1('Thank you. The score is confirmed.')).toBeVisible();
	});

	it('keeps a step the player opened when the first read fails after it', async () => {
		const match = toCheck();
		matchCache.remember(match);
		const first = Promise.withResolvers<Match>();
		mocked.getMatch.mockReturnValue(first.promise);
		startAt(match.code);
		await render(SimpleMatchView, { code: match.code });
		await button('No, something is wrong').click();
		await expect.element(h1('What is wrong?')).toBeVisible();
		first.reject(serverError());
		await settle();
		await expect.element(h1('What is wrong?')).toBeVisible();
	});
});
