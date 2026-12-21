/**
 * Simple view's match page after a correction saved on the standard correction page: the standard
 * match page still says once that the player just corrected it (frontend#760).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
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

describe('a correction saved on the standard correction page', () => {
	it('keeps the standard page note that the player just corrected the match', async () => {
		const old = toCheck();
		// The correction waits for the other team: the Simple page does not check it.
		const correction = toCheck({
			code: buildCode('match', 'FXD00000009') as MatchCode,
			confirmedBySide: { a: true, b: false },
			viewerDecision: 'confirm',
			viewerState: 'waiting'
		});
		have(old, correction);
		services.rememberCorrection(correction, old.code);
		// The correction page goes to the new match with no Simple step.
		startAt(correction.code);
		await render(SimpleMatchView, { code: correction.code });
		await expect
			.element(
				page.getByText(
					'You just corrected this match, so it has a new code and the old match is voided.'
				)
			)
			.toBeVisible();
	});
});
