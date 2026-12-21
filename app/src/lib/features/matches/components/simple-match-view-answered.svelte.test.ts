/**
 * What a Simple visit already owns wins over a later answer (frontend#760): the "Right score sent"
 * ending over a failed read, and a refused repeat dispute over another press.
 */
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import { fakeGoto, startAt } from '../simple-check-history.svelte.js';
import { signInTamsin, toCheck } from '../simple-check-testing.js';
import { DISPUTE_USED } from '../status.js';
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
	vi.spyOn(needsYou, 'read').mockResolvedValue([]);
});

afterEach(() => {
	session.reset();
	vi.restoreAllMocks();
});

const h1 = (name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const button = (name: string) => page.getByRole('button', { name, exact: true });

describe('the Right score sent ending', () => {
	it('stays when the new match first read fails', async () => {
		const old = toCheck();
		const correction = toCheck({
			code: buildCode('match', 'FXD00000009') as MatchCode,
			confirmedBySide: { a: true, b: false },
			viewerDecision: 'confirm',
			viewerState: 'waiting'
		});
		// The send kept the correction and went to its page with the ending as its state.
		services.rememberCorrection(correction, old.code);
		startAt(old.code);
		await fakeGoto(`/matches/${correction.code}`, {
			replace: true,
			state: { simpleCheck: 'fix-sent' }
		});
		const first = Promise.withResolvers<Match>();
		mocked.getMatch.mockReturnValue(first.promise);
		await render(SimpleMatchView, { code: correction.code });
		await expect.element(h1('Right score sent')).toBeVisible();
		first.reject(serverError());
		await Promise.allSettled([first.promise]);
		await tick();
		await expect.element(h1('Right score sent')).toBeVisible();
		await expect.element(page.getByText("This match didn't load.")).not.toBeInTheDocument();
	});
});

describe('a refused repeat dispute', () => {
	it('can not be sent again from the step that refused it', async () => {
		const match = toCheck();
		have(match);
		mocked.disputeMatch.mockResolvedValue({ ...match, canDispute: false });
		startAt(match.code);
		await render(SimpleMatchView, { code: match.code });
		await button('No, something is wrong').click();
		await button('The match did not happen, or the players are wrong').click();
		await button('Yes, say the match is wrong').click();
		await expect.element(page.getByRole('alert')).toHaveTextContent(DISPUTE_USED);
		await expect.element(h1('Say this match is wrong?')).toBeVisible();
		// Pressed the way a tap does, if the button is still there.
		const yes = button('Yes, say the match is wrong').query();
		if (yes) (yes as HTMLElement).click();
		await tick();
		expect(mocked.disputeMatch).toHaveBeenCalledTimes(1);
		await expect.element(page.getByRole('alert')).toHaveTextContent(DISPUTE_USED);
	});
});
