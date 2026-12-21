/** Simple view's match page hands every match it does not check to the standard page (frontend#760). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { matchCache } from '../cache.svelte.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import { startAt } from '../simple-check-history.svelte.js';
import { signInTamsin, toCheck } from '../simple-check-testing.js';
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

/** The standard page's own title for the made-up match. */
const standardTitle = () => h1('Doubles · Sat 14 Nov');

describe('SimpleMatchView with a match it does not check', () => {
	it('opens the standard page for a held match', async () => {
		const match = toCheck();
		have(match);
		mocked.findHold.mockImplementation(async (code) => {
			matchCache.rememberHolds([{ match, vouched: false }]);
			return code === match.code ? { match, vouched: false } : null;
		});
		startAt(match.code);
		await render(SimpleMatchView, { code: match.code });
		await expect.element(standardTitle()).toBeVisible();
		await expect.element(h1('Is this score right?')).not.toBeInTheDocument();
	});

	it('opens the standard page for a confirmed match', async () => {
		const match = toCheck({
			status: 'confirmed',
			viewerState: 'confirmed',
			viewerDecision: 'confirm',
			confirmedBySide: { a: true, b: true }
		});
		have(match);
		startAt(match.code);
		await render(SimpleMatchView, { code: match.code });
		await expect.element(standardTitle()).toBeVisible();
	});

	it('opens the standard page for a match that waits for the other team', async () => {
		const match = toCheck({ confirmedBySide: { a: true, b: false }, viewerState: 'waiting' });
		have(match);
		startAt(match.code);
		await render(SimpleMatchView, { code: match.code });
		await expect.element(standardTitle()).toBeVisible();
	});

	it('opens the standard page for a match it can not find', async () => {
		const match = toCheck();
		have();
		startAt(match.code);
		await render(SimpleMatchView, { code: match.code });
		await expect.element(h1("We couldn't find this match")).toBeVisible();
	});

	it('opens the standard page when the match does not load', async () => {
		const match = toCheck();
		mocked.getMatch.mockRejectedValue(
			new AppError({ kind: 'server', status: 500, code: 'server', message: 'Oops.', fields: {} })
		);
		startAt(match.code);
		await render(SimpleMatchView, { code: match.code });
		await expect.element(page.getByText("This match didn't load.")).toBeVisible();
	});

	it('shows a cached match to check at once, and the standard page once the read finds it held', async () => {
		const match = toCheck();
		matchCache.remember(match);
		const read = Promise.withResolvers<Match>();
		mocked.getMatch.mockReturnValue(read.promise);
		startAt(match.code);
		await render(SimpleMatchView, { code: match.code });
		await expect.element(h1('Is this score right?')).toBeVisible();

		matchCache.rememberHolds([{ match, vouched: false }]);
		read.resolve(match);
		await expect.element(standardTitle()).toBeVisible();
	});
});
