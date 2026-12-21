import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the layout check needs the app styles
/** Simple view's "Is this score right?" page (frontend#760). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import { startAt } from '../simple-check-history.svelte.js';
import { signInTamsin, toCheck } from '../simple-check-testing.js';
import { CORRECT_EVENT_NOTE } from '../status.js';
import SimpleMatchView from './simple-match-view.svelte';

const notFound = () =>
	new AppError({
		kind: 'not_found',
		status: 404,
		code: 'not_found',
		message: 'Not found.',
		fields: {}
	});

// The services, the router and the page state are stand-ins. `simple-check-testing` keeps a
// made-up history, so the steps and the back button can be checked.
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

/** The API has these matches, and none is held. */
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

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };

async function open(match: Match) {
	have(match);
	startAt(match.code);
	await render(SimpleMatchView, { code: match.code });
	await expect.element(h1('Is this score right?')).toBeVisible();
}

describe('the check page', () => {
	it('says the match in words', async () => {
		await open(toCheck());
		await expect.element(h1('Is this score right?')).toHaveFocus();
		for (const line of [
			'The other team confirmed this score, and the match counts once your team does too.',
			'Doubles. Saturday 14 November 2026.',
			'You and Oren Quill',
			'Bea Marlowe and Kit Ashdown',
			'Game 1: your team 11, other team 7',
			'Game 3: your team 11, other team 4',
			'Your team won, 2 games to 1.'
		]) {
			await expect.element(page.getByText(line, { exact: true })).toBeVisible();
		}
		await expect.element(button('Yes, the score is right')).toBeVisible();
		await expect.element(button('No, something is wrong')).toBeVisible();
		// The status sentence says who confirmed. The summary does not say it again.
		await expect
			.element(page.getByText('The other team confirmed this score already.'))
			.not.toBeInTheDocument();
	});

	it('names the event an event match was played at', async () => {
		await open(toCheck({ event: EVENT }));
		await expect.element(page.getByText('Played at Test Winter League.')).toBeVisible();
	});

	it('offers no No when the player can neither correct nor dispute, and says why', async () => {
		await open(toCheck({ event: EVENT, canDispute: false, viewerDecision: 'withdraw' }));
		await expect
			.element(page.getByText("You withdrew your dispute, so you can't dispute this match again."))
			.toBeVisible();
		await expect.element(button('No, something is wrong')).not.toBeInTheDocument();
	});

	it('says why there is no No when the status sentence does not', async () => {
		await open(toCheck({ event: EVENT, canDispute: false }));
		await expect.element(button('No, something is wrong')).not.toBeInTheDocument();
		await expect.element(page.getByText(CORRECT_EVENT_NOTE)).toBeVisible();
	});
});

describe('the Yes and No buttons', () => {
	for (const width of [320, 1280]) {
		it(`never share a row at ${width}px`, async () => {
			await page.viewport(width, 900);
			await open(toCheck());
			const yes = button('Yes, the score is right').element().getBoundingClientRect();
			const no = button('No, something is wrong').element().getBoundingClientRect();
			// No is below Yes, with a large gap (3rem at the default text size).
			expect(no.top).toBeGreaterThanOrEqual(yes.bottom + 48);
		});
	}
});
