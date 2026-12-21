/** Confirming a score in Simple view, its ending and its refusals (frontend#760). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { matchCache } from '../cache.svelte.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import { fakePage, gotos, startAt } from '../simple-check-history.svelte.js';
import { conflict, signInTamsin, toCheck } from '../simple-check-testing.js';
import SimpleMatchView from './simple-match-view.svelte';

const notFound = () =>
	new AppError({
		kind: 'not_found',
		status: 404,
		code: 'not_found',
		message: 'Not found.',
		fields: {}
	});
import { buildCode, type MatchCode } from '#lib/domain/index.js';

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

const confirmed = (match: Match): Match => ({
	...match,
	status: 'confirmed',
	viewerState: 'confirmed',
	viewerDecision: 'confirm',
	confirmedBySide: { a: true, b: true },
	canDispute: true
});

async function open(match: Match) {
	have(match);
	startAt(match.code);
	await render(SimpleMatchView, { code: match.code });
	await expect.element(h1('Is this score right?')).toBeVisible();
}

describe('Yes, the score is right', () => {
	it('confirms the match and says it counts now', async () => {
		const match = toCheck();
		mocked.confirmMatch.mockResolvedValue(confirmed(match));
		await open(match);
		await button('Yes, the score is right').click();
		await expect.element(h1('Thank you. The score is confirmed.')).toBeVisible();
		await expect.element(h1('Thank you. The score is confirmed.')).toHaveFocus();
		await expect
			.element(page.getByText('You confirmed this score, and it counts in your match history.'))
			.toBeVisible();
		expect(mocked.confirmMatch).toHaveBeenCalledWith(match.code);
		// The ending replaces the entry it was pressed on, so back never confirms again.
		expect(gotos.at(-1)?.opts).toMatchObject({ shallow: true, replace: true });
		expect(fakePage.state.simpleCheck).toBe('confirmed');
	});

	it('never says a held match counts', async () => {
		const match = toCheck();
		mocked.confirmMatch.mockImplementation(async () => {
			matchCache.rememberHolds([{ match: confirmed(match), vouched: false }]);
			return confirmed(match);
		});
		await open(match);
		await button('Yes, the score is right').click();
		await expect.element(h1('Thank you. The score is confirmed.')).toBeVisible();
		await expect.element(page.getByText(/counts in your match history/)).not.toBeInTheDocument();
	});

	it('shows Confirming while the answer is on its way', async () => {
		const match = toCheck();
		const answer = Promise.withResolvers<Match>();
		mocked.confirmMatch.mockReturnValue(answer.promise);
		await open(match);
		await button('Yes, the score is right').click();
		await expect.element(button('Confirming…')).toHaveAttribute('aria-disabled', 'true');
		answer.resolve(confirmed(match));
		await expect.element(h1('Thank you. The score is confirmed.')).toBeVisible();
	});

	it('says why on the page and puts focus on it when the confirm fails', async () => {
		const match = toCheck();
		mocked.confirmMatch.mockRejectedValue(new Error('network'));
		await open(match);
		await button('Yes, the score is right').click();
		const alert = page.getByRole('alert');
		await expect.element(alert).toHaveTextContent("We couldn't confirm the score. Try again.");
		await expect.element(alert).toHaveFocus();
		await expect.element(h1('Is this score right?')).toBeVisible();
	});

	it('shows where the match stands after a 409', async () => {
		const match = toCheck();
		const disputed: Match = {
			...match,
			status: 'disputed',
			viewerState: 'disputed',
			canDispute: true
		};
		mocked.confirmMatch.mockRejectedValue(conflict());
		await open(match);
		have(disputed);
		await button('Yes, the score is right').click();
		await expect.element(h1('This match changed')).toBeVisible();
		await expect.element(page.getByText('Disputed', { exact: true })).toBeVisible();
		await expect
			.element(page.getByText("A player disputed this match, so it doesn't count for now."))
			.toBeVisible();
		await expect
			.element(
				page.getByText(
					"This match can't be changed any more. Check where it stands, then try again."
				)
			)
			.toBeVisible();
		await button('See the match').click();
		await expect.element(h1('Doubles · Sat 14 Nov')).toBeVisible();
	});

	it('does nothing with an answer that lands after the account changed', async () => {
		const match = toCheck();
		const answer = Promise.withResolvers<Match>();
		mocked.confirmMatch.mockReturnValue(answer.promise);
		await open(match);
		await button('Yes, the score is right').click();
		session.apply({ status: 'signed_in', email: 'someone@example.com' });
		answer.reject(new Error('network'));
		await new Promise((resolve) => setTimeout(resolve, 100));
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		await expect.element(h1('Thank you. The score is confirmed.')).not.toBeInTheDocument();
	});
});

describe('the next match', () => {
	it('offers the next match that needs the player', async () => {
		const match = toCheck();
		const next = toCheck({ code: buildCode('match', 'FXD00000001') as MatchCode });
		const later = toCheck({ code: buildCode('match', 'FXD00000002') as MatchCode });
		vi.mocked(needsYou.read).mockResolvedValue([match, next, later]);
		mocked.confirmMatch.mockResolvedValue(confirmed(match));
		await open(match);
		await button('Yes, the score is right').click();
		const link = page.getByRole('link', { name: 'Go to the next match that needs you' });
		await expect.element(link).toHaveAttribute('href', `/matches/${next.code}`);
		await expect.element(page.getByText('2 matches still need you.')).toBeVisible();
		expect(needsYou.refresh).toHaveBeenCalled();
	});

	it('offers nothing when no other match needs the player, or the read fails', async () => {
		const match = toCheck();
		vi.mocked(needsYou.read).mockRejectedValue(new Error('network'));
		mocked.confirmMatch.mockResolvedValue(confirmed(match));
		await open(match);
		await button('Yes, the score is right').click();
		await expect.element(h1('Thank you. The score is confirmed.')).toBeVisible();
		await new Promise((resolve) => setTimeout(resolve, 50));
		await expect
			.element(page.getByRole('link', { name: 'Go to the next match that needs you' }))
			.not.toBeInTheDocument();
	});
});
